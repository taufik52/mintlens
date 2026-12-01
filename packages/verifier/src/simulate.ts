/**
 * Verifier stage: simulate the standard mint entry points with eth_call.
 *
 * Every simulation is read-only with value 0. A revert is evidence, not a
 * failure: its reason (or 4-byte custom-error selector) is recorded. The
 * value is never raised silently — if a sim reverts because the price is
 * non-zero, that tells us the price, it is not a reason to pay.
 */
import { RpcClient, encodeAddress, encodeUint } from "./rpc.js";
import { MINT_CANDIDATES } from "./selectors.js";
import type { MintSim, TraceEvent } from "./types.js";

/** Neutral sender for probe calls (the burn address). */
export const PROBE_SENDER = "0x000000000000000000000000000000000000dEaD";

export function mintCalldata(
  sig: string,
  selector: string,
  args: "none" | "qty" | "wallet" | "wallet-qty",
  wallet: string,
  qty = 1,
): string {
  switch (args) {
    case "none":
      return selector;
    case "qty":
      return selector + encodeUint(qty);
    case "wallet":
      return selector + encodeAddress(wallet);
    case "wallet-qty":
      return selector + encodeAddress(wallet) + encodeUint(qty);
    default:
      return selector;
  }
}

export async function runMintSims(
  client: RpcClient,
  address: string,
  wallet: string,
  trace: (e: Omit<TraceEvent, "at">) => void,
  /** Deployed bytecode to filter candidates by. Without it, all are tried. */
  code?: string,
): Promise<MintSim[]> {
  // A contract with a permissive fallback (e.g. WETH-style) answers ANY
  // selector with success, so a bare eth_call cannot prove a mint function
  // exists. Filter candidates to selectors that actually appear in the
  // deployed bytecode (Solidity/Vyper dispatchers embed them as PUSH4).
  const haystack = code?.toLowerCase();
  const candidates = haystack
    ? MINT_CANDIDATES.filter((c) => haystack.includes(c.selector.slice(2).toLowerCase()))
    : MINT_CANDIDATES;
  if (haystack && candidates.length === 0) {
    trace({
      stage: "T5 mint sim",
      agent: "verifier",
      message: "No known mint selector appears in the contract bytecode — skipping simulations.",
    });
    return [];
  }
  const sims = await Promise.all(
    candidates.map(async (c): Promise<MintSim> => {
      const data = mintCalldata(c.sig, c.selector, c.args, wallet, 1);
      const res = await client.ethCall(address, data, wallet);
      return {
        sig: c.sig,
        selector: c.selector,
        ok: res.ok,
        revertReason: res.ok ? undefined : res.reason,
        revertSelector: res.ok ? undefined : res.selector,
      };
    }),
  );
  const passed = sims.filter((s) => s.ok);
  trace({
    stage: "T5 mint sim",
    agent: "verifier",
    message:
      passed.length > 0
        ? `${passed.length} mint path(s) simulated OK with value 0: ${passed.map((s) => s.sig).join(", ")}.`
        : "No mint path simulated OK with value 0; revert reasons recorded as evidence.",
  });
  return sims;
}
