/**
 * MintLens agent loop.
 *
 * Three lightweight agents cooperate on one verification:
 * - scout: what is this contract? (code, proxy, standard, identity)
 * - verifier: what does the chain say? (supply, price, sale state, mint sims)
 * - analyst: what does it mean? (verdict + reasons)
 *
 * Everything is read-only. No transaction is ever built, no signature is
 * ever requested, no wallet is ever required (an optional wallet address
 * only enables an eligibility read).
 */
import { RpcClient, decodeBool, decodeU256 } from "./rpc.js";
import { introspect, walletBalance } from "./introspect.js";
import { PROBE_SENDER, runMintSims } from "./simulate.js";
import { buildChecks, decideVerdict, type VerdictFacts } from "./verdict.js";
import { CAP_VIEWS, PRICE_VIEWS, VIEW_BOOL, VIEW_U256 } from "./selectors.js";
import type { CheckResult, TraceEvent, VerificationReport, VerifyOptions } from "./types.js";

const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;

function isAddress(v: string): boolean {
  return ADDRESS_RE.test(v);
}

export async function verifyMint(rawAddress: string, opts: VerifyOptions = {}): Promise<VerificationReport> {
  const started = Date.now();
  const address = rawAddress.trim();
  if (!isAddress(address)) {
    throw new Error(`Invalid BSC address: ${rawAddress}`);
  }
  const wallet = opts.wallet && isAddress(opts.wallet) ? opts.wallet : PROBE_SENDER;
  const client = new RpcClient(opts.timeoutMs ?? 12000);
  const events: TraceEvent[] = [];
  const trace = (e: Omit<TraceEvent, "at">) => {
    const ev: TraceEvent = { ...e, at: Date.now() - started };
    events.push(ev);
    opts.onTrace?.(ev);
  };

  trace({ stage: "start", agent: "scout", message: `Verifying ${address} on BSC (chain 56), read-only.` });

  const ms: Record<string, number> = {};
  const timed = async <T>(key: string, fn: () => Promise<T>): Promise<T> => {
    const t0 = Date.now();
    try {
      return await fn();
    } finally {
      ms[key] = Date.now() - t0;
    }
  };

  // T1+T2 — scout.
  const info = await timed("T1", () => introspect(client, address, trace));
  ms.T2 = ms.T1;

  // T3 — supply views (parallel).
  const supply = await timed("T3", async () => {
    const out: Record<string, bigint | undefined> = {};
    await Promise.all(
      (["totalSupply", ...CAP_VIEWS, "freeSupply", "freeClaimed", "totalMinted"] as const).map(async (label) => {
        const res = await client.ethCall(address, VIEW_U256[label]);
        if (res.ok) {
          const v = decodeU256(res.data ?? "0x");
          if (v !== null) out[label] = v;
        }
      }),
    );
    return out;
  });

  // T4 — price + sale-state views (parallel).
  const sale = await timed("T4", async () => {
    const out: { priceWei?: bigint; paused?: boolean; saleActive?: boolean } = {};
    await Promise.all([
      (async () => {
        for (const label of PRICE_VIEWS) {
          const res = await client.ethCall(address, VIEW_U256[label]);
          if (res.ok) {
            const v = decodeU256(res.data ?? "0x");
            if (v !== null) {
              out.priceWei = v;
              return;
            }
          }
        }
      })(),
      (async () => {
        const res = await client.ethCall(address, VIEW_BOOL.paused);
        if (res.ok) {
          const v = decodeBool(res.data ?? "0x");
          if (v !== null) out.paused = v;
        }
        if (out.paused === undefined) {
          const alt = await client.ethCall(address, VIEW_BOOL.isPaused);
          if (alt.ok) {
            const v = decodeBool(alt.data ?? "0x");
            if (v !== null) out.paused = v;
          }
        }
      })(),
      (async () => {
        for (const label of ["saleActive", "publicSaleActive", "mintActive"] as const) {
          const res = await client.ethCall(address, VIEW_BOOL[label]);
          if (res.ok) {
            const v = decodeBool(res.data ?? "0x");
            if (v !== null) {
              out.saleActive = v;
              return;
            }
          }
        }
      })(),
    ]);
    trace({
      stage: "T4 sale state",
      agent: "verifier",
      message:
        `price ${out.priceWei !== undefined ? `${out.priceWei} wei` : "unreadable"}` +
        `, paused ${out.paused === undefined ? "unknown" : String(out.paused)}` +
        `, sale active ${out.saleActive === undefined ? "unknown" : String(out.saleActive)}.`,
    });
    return out;
  });

  // T5 — mint simulations (parallel). For proxies the logic lives in the
  // implementation, so its bytecode decides which selectors are real.
  const codeForSelectors = info.implementationCode ?? info.code;
  const sims = await timed("T5", () => runMintSims(client, address, wallet, trace, codeForSelectors));
  const primaryMint = sims.find((s) => s.ok)?.sig;

  // T6 — wallet eligibility read (only when a real wallet was given).
  let walletHeld: bigint | null = null;
  if (opts.wallet && isAddress(opts.wallet)) {
    walletHeld = await timed("T6", () => walletBalance(client, address, opts.wallet as string));
    trace({
      stage: "T6 wallet",
      agent: "verifier",
      message:
        walletHeld === null
          ? `Wallet ${opts.wallet}: balance unreadable (no balanceOf or call reverted).`
          : `Wallet ${opts.wallet} already holds ${walletHeld} token(s) of this contract.`,
    });
  } else {
    ms.T6 = 0;
  }

  const maxSupply = supply.maxSupply ?? supply.MAX_SUPPLY;
  const facts: VerdictFacts = {
    hasCode: info.hasCode,
    isProxy: info.isProxy,
    implementationHasCode: info.implementationHasCode,
    standard: info.standard,
    totalSupply: supply.totalSupply,
    maxSupply,
    freeSupply: supply.freeSupply,
    freeClaimed: supply.freeClaimed,
    priceWei: sale.priceWei,
    paused: sale.paused,
    saleActive: sale.saleActive,
    sims,
    primaryMint,
    identitySeen: info.name !== undefined || info.symbol !== undefined || info.decimals !== undefined,
  };

  const { verdict, reasons } = decideVerdict(facts);
  const checks: CheckResult[] = buildChecks({ ...facts, ms });
  if (walletHeld !== null) {
    checks.push({
      id: "wallet",
      label: "Wallet balance",
      status: "pass",
      evidence: `Wallet holds ${walletHeld} token(s).`,
      ms: ms.T6 ?? 0,
    });
  }

  trace({
    stage: "verdict",
    agent: "analyst",
    message: `Verdict: ${verdict}. ${reasons[0] ?? ""}`,
  });

  const priceWei = sale.priceWei;
  const report: VerificationReport = {
    address,
    chain: "BNB Smart Chain",
    chainId: 56,
    name: info.name,
    symbol: info.symbol,
    decimals: info.decimals,
    standard: info.standard,
    isProxy: info.isProxy,
    implementation: info.implementation,
    implementationHasCode: info.implementationHasCode,
    totalSupply: supply.totalSupply?.toString(),
    maxSupply: maxSupply?.toString(),
    priceWei: priceWei?.toString(),
    priceBnb:
      priceWei !== undefined
        ? (Number(priceWei) / 1e18).toFixed(6).replace(/\.?0+$/, "") || "0"
        : undefined,
    paused: sale.paused,
    saleActive: sale.saleActive,
    mintFunctions: sims,
    primaryMint,
    checks,
    verdict,
    reasons,
    durationMs: Date.now() - started,
  };
  return report;
}
