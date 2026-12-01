/**
 * Scout stage: what is this contract?
 *
 * Reads bytecode, EIP-1967 proxy slots, ERC-165 interfaces and the basic
 * identity views (name / symbol / decimals) — all read-only, all in parallel.
 */
import { RpcClient, decodeBool, decodeString, decodeU256 } from "./rpc.js";
import {
  BALANCE_OF_SELECTOR,
  DECIMALS_SELECTOR,
  EIP1967_BEACON_SLOT,
  EIP1967_IMPLEMENTATION_SLOT,
  ERC1155_INTERFACE_ID,
  ERC721_INTERFACE_ID,
  SUPPORTS_INTERFACE_SELECTOR,
  VIEW_STRING,
  addressFromSlot,
} from "./selectors.js";
import type { TraceEvent } from "./types.js";

export interface Introspection {
  hasCode: boolean;
  /** Deployed bytecode (0x...) of the contract itself. */
  code: string;
  isProxy: boolean;
  implementation?: string;
  implementationHasCode?: boolean;
  /** Bytecode of the implementation, when this is a proxy. */
  implementationCode?: string;
  standard: "ERC721" | "ERC1155" | "ERC20" | "UNKNOWN";
  name?: string;
  symbol?: string;
  decimals?: number;
}

function padBytes4(id: string): string {
  return id.replace(/^0x/, "").padEnd(64, "0");
}

/** EIP-1167 minimal proxy: 363d3d373d3d3d363d73 <20-byte impl> 5af43d... */
const MINIMAL_PROXY_PREFIX = "363d3d373d3d3d363d73";

function minimalProxyImplementation(code: string): string | null {
  const clean = code.replace(/^0x/, "").toLowerCase();
  if (clean.startsWith(MINIMAL_PROXY_PREFIX) && clean.length >= 60) {
    return "0x" + clean.slice(20, 60);
  }
  return null;
}

export async function introspect(
  client: RpcClient,
  address: string,
  trace: (e: Omit<TraceEvent, "at">) => void,
): Promise<Introspection> {
  const [code, implSlot, beaconSlot, erc721, erc1155, nameRes, symbolRes, decimalsRes] =
    await Promise.all([
      client.getCode(address),
      client.getStorageAt(address, EIP1967_IMPLEMENTATION_SLOT),
      client.getStorageAt(address, EIP1967_BEACON_SLOT),
      client.ethCall(address, SUPPORTS_INTERFACE_SELECTOR + padBytes4(ERC721_INTERFACE_ID)),
      client.ethCall(address, SUPPORTS_INTERFACE_SELECTOR + padBytes4(ERC1155_INTERFACE_ID)),
      client.ethCall(address, VIEW_STRING.name),
      client.ethCall(address, VIEW_STRING.symbol),
      client.ethCall(address, DECIMALS_SELECTOR),
    ]);

  const hasCode = code !== "0x" && code.length > 2;
  const implementation =
    addressFromSlot(implSlot) ??
    addressFromSlot(beaconSlot) ??
    minimalProxyImplementation(code) ??
    undefined;
  const isProxy = implementation !== undefined && implementation.toLowerCase() !== address.toLowerCase();

  let implementationHasCode: boolean | undefined;
  let implementationCode: string | undefined;
  if (isProxy && implementation) {
    implementationCode = await client.getCode(implementation);
    implementationHasCode = implementationCode !== "0x" && implementationCode.length > 2;
    trace({
      stage: "T1 code+proxy",
      agent: "scout",
      message: implementationHasCode
        ? `Proxy detected, implementation ${implementation} has code.`
        : `Proxy detected, but implementation ${implementation} has NO code.`,
    });
  } else {
    trace({ stage: "T1 code+proxy", agent: "scout", message: hasCode ? "Contract has bytecode." : "No bytecode at this address." });
  }

  const supports721 = erc721.ok && decodeBool(erc721.data ?? "0x") === true;
  const supports1155 = erc1155.ok && decodeBool(erc1155.data ?? "0x") === true;
  const name = nameRes.ok ? decodeString(nameRes.data ?? "0x") ?? undefined : undefined;
  const symbol = symbolRes.ok ? decodeString(symbolRes.data ?? "0x") ?? undefined : undefined;
  const decimals = decimalsRes.ok ? Number(decodeU256(decimalsRes.data ?? "0x") ?? NaN) : undefined;

  let standard: Introspection["standard"] = "UNKNOWN";
  if (supports721) standard = "ERC721";
  else if (supports1155) standard = "ERC1155";
  else if (name !== undefined || symbol !== undefined || decimals !== undefined) standard = "ERC20";

  trace({
    stage: "T2 identity",
    agent: "scout",
    message:
      standard === "UNKNOWN"
        ? "Standard unrecognized: no ERC-721 / ERC-1155 interface and no identity views."
        : `Standard ${standard}` +
          (name ? `, name "${name}"` : "") +
          (symbol ? ` (${symbol})` : ""),
  });

  return {
    hasCode,
    code,
    isProxy,
    implementation,
    implementationHasCode,
    implementationCode,
    standard,
    name,
    symbol,
    decimals: Number.isFinite(decimals) ? decimals : undefined,
  };
}

/** Balance probe for an optional wallet (never signs, read-only). */
export async function walletBalance(
  client: RpcClient,
  address: string,
  wallet: string,
): Promise<bigint | null> {
  const data = BALANCE_OF_SELECTOR + wallet.toLowerCase().replace(/^0x/, "").padStart(64, "0");
  const res = await client.ethCall(address, data);
  if (!res.ok) return null;
  return decodeU256(res.data ?? "0x");
}
