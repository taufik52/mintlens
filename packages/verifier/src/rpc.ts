/**
 * Minimal JSON-RPC client for BSC (read-only).
 *
 * Tries public dataseed endpoints in order with a per-call timeout, and falls
 * back to the BscScan proxy API (GET, no key) when every POST endpoint fails.
 * The client never sends a transaction and never asks for a signature.
 */

const ENDPOINTS = [
  "https://bsc-dataseed.binance.org/",
  "https://bsc-dataseed1.defibit.io/",
  "https://bsc-dataseed1.ninicoin.io/",
  "https://bsc-dataseed2.defibit.io/",
];

const BSCSCAN_PROXY = "https://api.bscscan.com/api";

export interface EthCallResult {
  ok: boolean;
  /** Raw return data (0x...) when the call succeeded. */
  data?: string;
  /** Revert reason string when one could be extracted. */
  reason?: string;
  /** 4-byte custom-error selector (0x........) when the revert carried one. */
  selector?: string;
}

function timeoutSignal(ms: number): { signal: AbortSignal; done: () => void } {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  return { signal: ctrl.signal, done: () => clearTimeout(t) };
}

/** Decode an ABI-encoded string, or a 32-byte UTF-8 value (old-style name/symbol). */
export function decodeString(hex: string): string | null {
  if (!hex || hex === "0x") return null;
  const clean = hex.startsWith("0x") ? hex.slice(2) : hex;
  try {
    if (clean.length === 64) {
      const bytes = Buffer.from(clean, "hex");
      const text = bytes.toString("utf8").replace(/\0+$/, "").trim();
      return text.length > 0 ? text : null;
    }
    if (clean.length < 128) return null;
    const len = Number.parseInt(clean.slice(64, 128), 16);
    if (!Number.isFinite(len) || len <= 0 || len > 1024) return null;
    const bytes = Buffer.from(clean.slice(128, 128 + len * 2), "hex");
    const text = bytes.toString("utf8").trim();
    return text.length > 0 ? text : null;
  } catch {
    return null;
  }
}

export function decodeU256(hex: string): bigint | null {
  if (!hex || hex === "0x") return null;
  try {
    return BigInt(hex);
  } catch {
    return null;
  }
}

export function decodeBool(hex: string): boolean | null {
  if (!hex || hex === "0x") return null;
  try {
    return BigInt(hex) !== 0n;
  } catch {
    return null;
  }
}

export function encodeAddress(addr: string): string {
  return addr.toLowerCase().replace(/^0x/, "").padStart(64, "0");
}

export function encodeUint(value: bigint | number): string {
  return BigInt(value).toString(16).padStart(64, "0");
}

/**
 * Pull a human-readable reason out of a JSON-RPC error, or a 4-byte custom
 * error selector when the revert carried no string (e.g. 0x788a686f).
 */
export function parseRevert(error: unknown): { reason?: string; selector?: string } {
  const raw = error instanceof Error ? error.message : String(error ?? "");
  const dataMatch = raw.match(/0x[0-9a-fA-F]{8,}/);
  if (dataMatch) {
    const data = dataMatch[0];
    if (data.toLowerCase().startsWith("0x08c379a0") && data.length >= 138) {
      const text = decodeString("0x" + data.slice(10));
      if (text) return { reason: text };
    }
    if (data.length === 10) return { selector: data.toLowerCase() };
  }
  const m = raw.match(/execution reverted(?::\s*)?([^,\]}]+)?/i);
  if (m?.[1]?.trim()) return { reason: m[1].trim().slice(0, 200) };
  if (/revert/i.test(raw)) return { reason: raw.slice(0, 200) };
  return { reason: raw ? raw.slice(0, 200) : "unknown error" };
}

export class RpcClient {
  constructor(private timeoutMs = 12000) {}

  private async post(endpoint: string, method: string, params: unknown[]): Promise<unknown> {
    const { signal, done } = timeoutSignal(this.timeoutMs);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} from ${endpoint}`);
      const json = (await res.json()) as { result?: unknown; error?: { message?: string; data?: string } };
      if (json.error) {
        const err = new Error(json.error.message ?? "RPC error");
        (err as Error & { data?: string }).data = json.error.data;
        throw err;
      }
      return json.result;
    } finally {
      done();
    }
  }

  private async bscscanEthCall(to: string, data: string): Promise<string> {
    const url =
      `${BSCSCAN_PROXY}?module=proxy&action=eth_call` +
      `&to=${to}&data=${data}&tag=latest`;
    const { signal, done } = timeoutSignal(this.timeoutMs);
    try {
      const res = await fetch(url, { signal });
      if (!res.ok) throw new Error(`HTTP ${res.status} from BscScan`);
      const json = (await res.json()) as { result?: string; error?: { message?: string } };
      if (json.error || typeof json.result !== "string") {
        throw new Error(json.error?.message ?? "BscScan eth_call failed");
      }
      return json.result;
    } finally {
      done();
    }
  }

  /** Generic JSON-RPC call with endpoint failover. */
  async call(method: string, params: unknown[]): Promise<unknown> {
    let lastErr: unknown = null;
    for (const endpoint of ENDPOINTS) {
      try {
        return await this.post(endpoint, method, params);
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
  }

  async getCode(address: string): Promise<string> {
    const code = await this.call("eth_getCode", [address, "latest"]);
    return typeof code === "string" ? code : "0x";
  }

  async getStorageAt(address: string, slot: string): Promise<string> {
    const value = await this.call("eth_getStorageAt", [address, slot, "latest"]);
    return typeof value === "string" ? value : "0x" + "0".repeat(64);
  }

  /**
   * Read-only eth_call. A revert is data, not a failure: it is returned as
   * `{ ok: false }` with the reason/selector when one can be extracted.
   */
  async ethCall(to: string, data: string, from?: string): Promise<EthCallResult> {
    const tx: Record<string, string> = { to, data };
    if (from) tx.from = from;
    let lastErr: unknown = null;
    for (const endpoint of ENDPOINTS) {
      try {
        const result = await this.post(endpoint, "eth_call", [tx, "latest"]);
        return { ok: true, data: typeof result === "string" ? result : "0x" };
      } catch (err) {
        const parsed = parseRevert(err);
        if (parsed.reason || parsed.selector) {
          return { ok: false, reason: parsed.reason, selector: parsed.selector };
        }
        lastErr = err;
      }
    }
    // Last resort: BscScan proxy API over GET. Its errors do not carry revert
    // reasons, so a failure here is reported as an unknown revert.
    try {
      const result = await this.bscscanEthCall(to, data);
      return { ok: true, data: result };
    } catch {
      return { ok: false, reason: lastErr ? String(lastErr).slice(0, 200) : "eth_call failed" };
    }
  }
}
