/** Shared types for the MintLens verifier core. */

export type Verdict = "SAFE" | "CAUTION" | "AVOID" | "NEEDS_REVIEW";

export type CheckStatus = "pass" | "warn" | "fail" | "skip";

export interface CheckResult {
  id: string;
  label: string;
  status: CheckStatus;
  /** Human-readable evidence, e.g. "totalSupply 10000 / maxSupply 10000". */
  evidence: string;
  /** Stage duration in ms. */
  ms: number;
}

export type AgentName = "scout" | "verifier" | "analyst";

export interface TraceEvent {
  /** ms since verification started. */
  at: number;
  stage: string;
  agent: AgentName;
  message: string;
}

export interface MintSim {
  sig: string;
  selector: string;
  /** True when eth_call with value 0 did not revert. */
  ok: boolean;
  revertReason?: string;
  revertSelector?: string;
}

export interface VerificationReport {
  address: string;
  chain: string;
  chainId: number;
  name?: string;
  symbol?: string;
  decimals?: number;
  standard: "ERC721" | "ERC1155" | "ERC20" | "UNKNOWN";
  isProxy: boolean;
  implementation?: string;
  implementationHasCode?: boolean;
  totalSupply?: string;
  maxSupply?: string;
  priceWei?: string;
  priceBnb?: string;
  paused?: boolean;
  saleActive?: boolean;
  mintFunctions: MintSim[];
  primaryMint?: string;
  checks: CheckResult[];
  verdict: Verdict;
  reasons: string[];
  durationMs: number;
}

export interface VerifyOptions {
  /** Optional wallet to check eligibility for. Never signs anything. */
  wallet?: string;
  onTrace?: (event: TraceEvent) => void;
  timeoutMs?: number;
}
