/**
 * Function selectors used by the verifier.
 *
 * Generated 2026-12-01 with `cast sig "<signature>"` (Foundry) and
 * cross-checked against well-known values: name() 0x06fdde03,
 * symbol() 0x95d89b41, totalSupply() 0x18160ddd, owner() 0x8da5cb5b,
 * paused() 0x5c975abb, supportsInterface(bytes4) 0x01ffc9a7,
 * balanceOf(address) 0x70a08231, mint() 0x1249c58b.
 */

export interface MintCandidate {
  sig: string;
  selector: string;
  /** How to build the calldata for a probe call. */
  args: "none" | "qty" | "wallet" | "wallet-qty";
}

/** Mint entry points, tried in priority order. */
export const MINT_CANDIDATES: MintCandidate[] = [
  { sig: "mint()", selector: "0x1249c58b", args: "none" },
  { sig: "mint(uint256)", selector: "0xa0712d68", args: "qty" },
  { sig: "mint(address,uint256)", selector: "0x40c10f19", args: "wallet-qty" },
  { sig: "mint(address)", selector: "0x6a627842", args: "wallet" },
  { sig: "freeMint()", selector: "0x5b70ea9f", args: "none" },
  { sig: "freeMint(uint256)", selector: "0x7c928fe9", args: "qty" },
  { sig: "claim()", selector: "0x4e71d92d", args: "none" },
  { sig: "claim(uint256)", selector: "0x379607f5", args: "qty" },
  { sig: "publicMint(uint256)", selector: "0x2db11544", args: "qty" },
  { sig: "publicMint()", selector: "0x26092b83", args: "none" },
];

/** Read-only uint256 views, keyed by label. First hit wins per group. */
export const VIEW_U256: Record<string, string> = {
  totalSupply: "0x18160ddd",
  maxSupply: "0xd5abeb01",
  MAX_SUPPLY: "0x32cb6b0c",
  cost: "0x13faede6",
  mintPrice: "0x6817c76c",
  price: "0xa035b1fe",
  mintCost: "0xbdb4b848",
  maxPerWallet: "0x453c2310",
  MAX_PER_WALLET: "0x0f2cdd6c",
  maxMintPerWallet: "0xb228d925",
  freeSupply: "0x24a6ab0c",
  freeClaimed: "0x1b47ec3a",
  totalMinted: "0xa2309ff8",
};

export const PRICE_VIEWS = ["cost", "mintPrice", "price", "mintCost"];
export const CAP_VIEWS = ["maxSupply", "MAX_SUPPLY"];

/** Read-only boolean views, keyed by label. */
export const VIEW_BOOL: Record<string, string> = {
  paused: "0x5c975abb",
  isPaused: "0xb187bd26",
  saleActive: "0x68428a1b",
  publicSaleActive: "0xbc8893b4",
  mintActive: "0x25fd90f3",
};

/** String views (name / symbol). */
export const VIEW_STRING: Record<string, string> = {
  name: "0x06fdde03",
  symbol: "0x95d89b41",
};

export const DECIMALS_SELECTOR = "0x313ce567";
export const OWNER_SELECTOR = "0x8da5cb5b";
export const BALANCE_OF_SELECTOR = "0x70a08231";
export const TOKEN_URI_SELECTOR = "0xc87b56dd";
export const SUPPORTS_INTERFACE_SELECTOR = "0x01ffc9a7";

export const ERC721_INTERFACE_ID = "0x80ac58cd";
export const ERC1155_INTERFACE_ID = "0xd9b67a26";

/** EIP-1967 proxy slots. */
export const EIP1967_IMPLEMENTATION_SLOT =
  "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc";
export const EIP1967_BEACON_SLOT =
  "0xa3f0ad74e5423aebfd80d3ef4346578335a9a72aeaee59ff6cb3582b35133d";

export function addressFromSlot(slotValue: string): string | null {
  const clean = slotValue.replace(/^0x/, "");
  if (!clean || /^0+$/.test(clean)) return null;
  return "0x" + clean.slice(-40);
}
