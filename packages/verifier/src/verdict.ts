/**
 * Analyst stage: turn the collected facts into one verdict.
 *
 * Rules (documented, deterministic, no guessing):
 * - AVOID: no code | sold out | paused | proxy implementation has no code |
 *   every mint sim reverts with an explicit sold-out / not-active reason.
 * - NEEDS_REVIEW: the contract is an ERC-20 token (not an NFT mint), or its
 *   shape is unrecognized and no mint path could be probed.
 * - SAFE: at least one mint path simulates OK with value 0 and no warning
 *   flag is set.
 * - CAUTION: everything else — a mint path exists but something deserves a
 *   second look (paid mint, proxy whose implementation is only bytecode,
 *   signature-gated mint, free pool exhausted, sims all revert with reasons).
 */
import type { CheckResult, MintSim, Verdict } from "./types.js";

export interface VerdictFacts {
  hasCode: boolean;
  isProxy: boolean;
  implementationHasCode?: boolean;
  standard: "ERC721" | "ERC1155" | "ERC20" | "UNKNOWN";
  totalSupply?: bigint;
  maxSupply?: bigint;
  freeSupply?: bigint;
  freeClaimed?: bigint;
  priceWei?: bigint;
  paused?: boolean;
  saleActive?: boolean;
  sims: MintSim[];
  primaryMint?: string;
  /** Did any identity view (name/symbol/decimals) answer at all? */
  identitySeen: boolean;
}

const SOLD_OUT_RE = /sold\s*out|minted\s*out|cap\s*reached|supply\s*(exceeded|reached)|max\s*supply/i;
const NOT_ACTIVE_RE = /not\s*(active|started|live|open)|sale\s*(not|isn'?t)\s*(active|live|open)|paused|mint(ing)?\s*(not|isn'?t)\s*(active|live|open)|presale/i;
const SIGNATURE_RE = /signature|merkle|allowlist|whitelist|proof/i;
const PRICE_RE = /value|price|payment|pay(ment)?|exact|insufficient\s*(funds|value|bnb|eth)|wrong\s*value/i;

function formatBnb(wei: bigint): string {
  const whole = wei / 10n ** 18n;
  const frac = wei % 10n ** 18n;
  if (frac === 0n) return `${whole} BNB`;
  const fracStr = frac.toString().padStart(18, "0").replace(/0+$/, "").slice(0, 6);
  return `${whole}.${fracStr} BNB`;
}

export function decideVerdict(f: VerdictFacts): { verdict: Verdict; reasons: string[] } {
  const reasons: string[] = [];

  if (!f.hasCode) {
    return { verdict: "AVOID", reasons: ["No contract code at this address — nothing to mint from."] };
  }
  if (f.isProxy && f.implementationHasCode === false) {
    return {
      verdict: "AVOID",
      reasons: ["Proxy points to an implementation address with no code — the mint logic is missing."],
    };
  }
  if (f.maxSupply !== undefined && f.maxSupply > 0n && f.totalSupply !== undefined && f.totalSupply >= f.maxSupply) {
    return {
      verdict: "AVOID",
      reasons: [`Sold out: totalSupply ${f.totalSupply} has reached maxSupply ${f.maxSupply}.`],
    };
  }
  if (f.paused === true) {
    return { verdict: "AVOID", reasons: ["Contract is paused — minting is disabled on-chain."] };
  }
  if (
    f.freeSupply !== undefined &&
    f.freeSupply > 0n &&
    f.freeClaimed !== undefined &&
    f.freeClaimed >= f.freeSupply &&
    !f.primaryMint
  ) {
    return {
      verdict: "AVOID",
      reasons: [`Free pool exhausted: ${f.freeClaimed} of ${f.freeSupply} free mints already claimed.`],
    };
  }
  if (f.standard === "ERC20") {
    return {
      verdict: "NEEDS_REVIEW",
      reasons: ["This is an ERC-20 token contract, not an NFT mint — no NFT mint function was found."],
    };
  }
  if (f.standard === "UNKNOWN" && !f.identitySeen && !f.primaryMint) {
    return {
      verdict: "NEEDS_REVIEW",
      reasons: [
        "Unrecognized contract shape: no standard interface and no identity views answered.",
        "Read the verified source (BscScan / Sourcify) before minting — do not guess the mint function.",
      ],
    };
  }

  const succeeded = f.sims.filter((s) => s.ok);
  if (succeeded.length > 0 && f.primaryMint) {
    reasons.push(`Mint path ${f.primaryMint} simulates OK with value 0 (read-only eth_call).`);
    if (f.priceWei !== undefined && f.priceWei > 0n) {
      reasons.push(`Paid mint: price is ${formatBnb(f.priceWei)} (${f.priceWei} wei) — do not expect it free.`);
    } else {
      reasons.push("Price reads as 0 — the mint looks free on-chain.");
    }
    if (f.totalSupply !== undefined && f.maxSupply !== undefined) {
      reasons.push(`Supply ${f.totalSupply} / ${f.maxSupply} — ${(f.maxSupply - f.totalSupply).toString()} left.`);
    }
    if (f.isProxy) {
      reasons.push("Note: this is a proxy — the mint logic lives in the implementation contract.");
      return { verdict: "CAUTION", reasons };
    }
    if (
      f.freeSupply !== undefined &&
      f.freeSupply > 0n &&
      f.freeClaimed !== undefined &&
      f.freeClaimed >= f.freeSupply
    ) {
      reasons.push("Free pool is exhausted, but a paid mint path still simulates OK.");
      return { verdict: "CAUTION", reasons };
    }
    return { verdict: "SAFE", reasons };
  }

  // No mint path simulated OK.
  const withReason = f.sims.filter((s) => !s.ok && (s.revertReason || s.revertSelector));
  const joined = withReason.map((s) => `${s.sig}: ${s.revertReason ?? s.revertSelector ?? ""}`).join(" | ");
  if (withReason.some((s) => SOLD_OUT_RE.test(s.revertReason ?? ""))) {
    return { verdict: "AVOID", reasons: [`Mint reverts as sold out — ${joined}`] };
  }
  if (withReason.some((s) => NOT_ACTIVE_RE.test(s.revertReason ?? ""))) {
    return { verdict: "AVOID", reasons: [`Mint reverts as not active — ${joined}`] };
  }
  if (withReason.some((s) => SIGNATURE_RE.test(s.revertReason ?? ""))) {
    return {
      verdict: "CAUTION",
      reasons: [
        "Mint looks signature / allowlist gated — a plain public mint is not possible.",
        `Reverts observed: ${joined}`,
      ],
    };
  }
  if (withReason.some((s) => PRICE_RE.test(s.revertReason ?? ""))) {
    return {
      verdict: "CAUTION",
      reasons: [
        "Mint reverts on value — the price is non-zero and the probe used value 0.",
        f.priceWei !== undefined
          ? `On-chain price reads ${formatBnb(f.priceWei)}.`
          : "No price view answered; read the price from the project docs before paying.",
        `Reverts observed: ${joined}`,
      ],
    };
  }
  if (withReason.length > 0) {
    return {
      verdict: "CAUTION",
      reasons: [`No mint path simulated OK. Reverts observed: ${joined}`],
    };
  }
  return {
    verdict: "NEEDS_REVIEW",
    reasons: [
      "No mint function answered at all — the contract may use a custom mint, a gate, or no public mint.",
      "Read the verified source before minting; do not guess the mint function.",
    ],
  };
}

/** Build the check rows for the report from the same facts. */
export function buildChecks(f: VerdictFacts & { ms: Record<string, number> }): CheckResult[] {
  const checks: CheckResult[] = [];
  const ms = (k: string) => f.ms[k] ?? 0;
  checks.push({
    id: "code",
    label: "Contract code",
    status: f.hasCode ? "pass" : "fail",
    evidence: f.hasCode ? "Bytecode present at the address." : "No bytecode at the address.",
    ms: ms("T1"),
  });
  if (f.isProxy) {
    checks.push({
      id: "proxy",
      label: "Proxy implementation",
      status: f.implementationHasCode ? "warn" : "fail",
      evidence: f.implementationHasCode
        ? "Proxy implementation has code (logic lives there)."
        : "Proxy implementation has NO code.",
      ms: ms("T1"),
    });
  }
  checks.push({
    id: "standard",
    label: "Token standard",
    status: f.standard === "UNKNOWN" ? "warn" : "pass",
    evidence: `Detected ${f.standard}${f.identitySeen ? " (identity views answered)" : ""}.`,
    ms: ms("T2"),
  });
  if (f.totalSupply !== undefined && f.maxSupply !== undefined) {
    const soldOut = f.maxSupply > 0n && f.totalSupply >= f.maxSupply;
    checks.push({
      id: "supply",
      label: "Supply vs cap",
      status: soldOut ? "fail" : "pass",
      evidence: `totalSupply ${f.totalSupply} / maxSupply ${f.maxSupply}.`,
      ms: ms("T3"),
    });
  }
  if (f.priceWei !== undefined) {
    checks.push({
      id: "price",
      label: "Mint price",
      status: "pass",
      evidence: `${formatBnb(f.priceWei)} (${f.priceWei} wei).`,
      ms: ms("T4"),
    });
  }
  if (f.paused !== undefined) {
    checks.push({
      id: "paused",
      label: "Paused",
      status: f.paused ? "fail" : "pass",
      evidence: f.paused ? "paused() is true." : "paused() is false.",
      ms: ms("T4"),
    });
  }
  if (f.sims.length === 0) {
    checks.push({
      id: "mint-sim",
      label: "Mint simulation (value 0)",
      status: "skip",
      evidence: "No known mint selector present in the contract bytecode.",
      ms: ms("T5"),
    });
    return checks;
  }
  checks.push({
    id: "mint-sim",
    label: "Mint simulation (value 0)",
    status: f.primaryMint ? "pass" : f.sims.some((s) => s.ok) ? "pass" : "warn",
    evidence: f.primaryMint
      ? `${f.primaryMint} simulates OK.`
      : "No mint path simulated OK; see revert reasons.",
    ms: ms("T5"),
  });
  return checks;
}
