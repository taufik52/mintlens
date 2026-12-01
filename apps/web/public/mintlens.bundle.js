"use strict";
var MintLens = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // packages/verifier/src/index.ts
  var index_exports = {};
  __export(index_exports, {
    MINT_CANDIDATES: () => MINT_CANDIDATES,
    PROBE_SENDER: () => PROBE_SENDER,
    RpcClient: () => RpcClient,
    VIEW_BOOL: () => VIEW_BOOL,
    VIEW_STRING: () => VIEW_STRING,
    VIEW_U256: () => VIEW_U256,
    buildChecks: () => buildChecks,
    decideVerdict: () => decideVerdict,
    decodeBool: () => decodeBool,
    decodeString: () => decodeString,
    decodeU256: () => decodeU256,
    introspect: () => introspect,
    mintCalldata: () => mintCalldata,
    runMintSims: () => runMintSims,
    verifyMint: () => verifyMint,
    walletBalance: () => walletBalance
  });

  // packages/verifier/src/rpc.ts
  var ENDPOINTS = [
    "https://bsc-dataseed.binance.org/",
    "https://bsc-dataseed1.defibit.io/",
    "https://bsc-dataseed1.ninicoin.io/",
    "https://bsc-dataseed2.defibit.io/"
  ];
  var BSCSCAN_PROXY = "https://api.bscscan.com/api";
  function timeoutSignal(ms) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), ms);
    return { signal: ctrl.signal, done: () => clearTimeout(t) };
  }
  function decodeString(hex) {
    if (!hex || hex === "0x") return null;
    const clean = hex.startsWith("0x") ? hex.slice(2) : hex;
    try {
      if (clean.length === 64) {
        const bytes2 = Buffer.from(clean, "hex");
        const text2 = bytes2.toString("utf8").replace(/\0+$/, "").trim();
        return text2.length > 0 ? text2 : null;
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
  function decodeU256(hex) {
    if (!hex || hex === "0x") return null;
    try {
      return BigInt(hex);
    } catch {
      return null;
    }
  }
  function decodeBool(hex) {
    if (!hex || hex === "0x") return null;
    try {
      return BigInt(hex) !== 0n;
    } catch {
      return null;
    }
  }
  function encodeAddress(addr) {
    return addr.toLowerCase().replace(/^0x/, "").padStart(64, "0");
  }
  function encodeUint(value) {
    return BigInt(value).toString(16).padStart(64, "0");
  }
  function parseRevert(error) {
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
  var RpcClient = class {
    constructor(timeoutMs = 12e3) {
      this.timeoutMs = timeoutMs;
    }
    async post(endpoint, method, params) {
      const { signal, done } = timeoutSignal(this.timeoutMs);
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
          signal
        });
        if (!res.ok) throw new Error(`HTTP ${res.status} from ${endpoint}`);
        const json = await res.json();
        if (json.error) {
          const err = new Error(json.error.message ?? "RPC error");
          err.data = json.error.data;
          throw err;
        }
        return json.result;
      } finally {
        done();
      }
    }
    async bscscanEthCall(to, data) {
      const url = `${BSCSCAN_PROXY}?module=proxy&action=eth_call&to=${to}&data=${data}&tag=latest`;
      const { signal, done } = timeoutSignal(this.timeoutMs);
      try {
        const res = await fetch(url, { signal });
        if (!res.ok) throw new Error(`HTTP ${res.status} from BscScan`);
        const json = await res.json();
        if (json.error || typeof json.result !== "string") {
          throw new Error(json.error?.message ?? "BscScan eth_call failed");
        }
        return json.result;
      } finally {
        done();
      }
    }
    /** Generic JSON-RPC call with endpoint failover. */
    async call(method, params) {
      let lastErr = null;
      for (const endpoint of ENDPOINTS) {
        try {
          return await this.post(endpoint, method, params);
        } catch (err) {
          lastErr = err;
        }
      }
      throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
    }
    async getCode(address) {
      const code = await this.call("eth_getCode", [address, "latest"]);
      return typeof code === "string" ? code : "0x";
    }
    async getStorageAt(address, slot) {
      const value = await this.call("eth_getStorageAt", [address, slot, "latest"]);
      return typeof value === "string" ? value : "0x" + "0".repeat(64);
    }
    /**
     * Read-only eth_call. A revert is data, not a failure: it is returned as
     * `{ ok: false }` with the reason/selector when one can be extracted.
     */
    async ethCall(to, data, from) {
      const tx = { to, data };
      if (from) tx.from = from;
      let lastErr = null;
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
      try {
        const result = await this.bscscanEthCall(to, data);
        return { ok: true, data: result };
      } catch {
        return { ok: false, reason: lastErr ? String(lastErr).slice(0, 200) : "eth_call failed" };
      }
    }
  };

  // packages/verifier/src/selectors.ts
  var MINT_CANDIDATES = [
    { sig: "mint()", selector: "0x1249c58b", args: "none" },
    { sig: "mint(uint256)", selector: "0xa0712d68", args: "qty" },
    { sig: "mint(address,uint256)", selector: "0x40c10f19", args: "wallet-qty" },
    { sig: "mint(address)", selector: "0x6a627842", args: "wallet" },
    { sig: "freeMint()", selector: "0x5b70ea9f", args: "none" },
    { sig: "freeMint(uint256)", selector: "0x7c928fe9", args: "qty" },
    { sig: "claim()", selector: "0x4e71d92d", args: "none" },
    { sig: "claim(uint256)", selector: "0x379607f5", args: "qty" },
    { sig: "publicMint(uint256)", selector: "0x2db11544", args: "qty" },
    { sig: "publicMint()", selector: "0x26092b83", args: "none" }
  ];
  var VIEW_U256 = {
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
    totalMinted: "0xa2309ff8"
  };
  var PRICE_VIEWS = ["cost", "mintPrice", "price", "mintCost"];
  var CAP_VIEWS = ["maxSupply", "MAX_SUPPLY"];
  var VIEW_BOOL = {
    paused: "0x5c975abb",
    isPaused: "0xb187bd26",
    saleActive: "0x68428a1b",
    publicSaleActive: "0xbc8893b4",
    mintActive: "0x25fd90f3"
  };
  var VIEW_STRING = {
    name: "0x06fdde03",
    symbol: "0x95d89b41"
  };
  var DECIMALS_SELECTOR = "0x313ce567";
  var BALANCE_OF_SELECTOR = "0x70a08231";
  var SUPPORTS_INTERFACE_SELECTOR = "0x01ffc9a7";
  var ERC721_INTERFACE_ID = "0x80ac58cd";
  var ERC1155_INTERFACE_ID = "0xd9b67a26";
  var EIP1967_IMPLEMENTATION_SLOT = "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc";
  var EIP1967_BEACON_SLOT = "0xa3f0ad74e5423aebfd80d3ef4346578335a9a72aeaee59ff6cb3582b35133d";
  function addressFromSlot(slotValue) {
    const clean = slotValue.replace(/^0x/, "");
    if (!clean || /^0+$/.test(clean)) return null;
    return "0x" + clean.slice(-40);
  }

  // packages/verifier/src/introspect.ts
  function padBytes4(id) {
    return id.replace(/^0x/, "").padEnd(64, "0");
  }
  var MINIMAL_PROXY_PREFIX = "363d3d373d3d3d363d73";
  function minimalProxyImplementation(code) {
    const clean = code.replace(/^0x/, "").toLowerCase();
    if (clean.startsWith(MINIMAL_PROXY_PREFIX) && clean.length >= 60) {
      return "0x" + clean.slice(20, 60);
    }
    return null;
  }
  async function introspect(client, address, trace) {
    const [code, implSlot, beaconSlot, erc721, erc1155, nameRes, symbolRes, decimalsRes] = await Promise.all([
      client.getCode(address),
      client.getStorageAt(address, EIP1967_IMPLEMENTATION_SLOT),
      client.getStorageAt(address, EIP1967_BEACON_SLOT),
      client.ethCall(address, SUPPORTS_INTERFACE_SELECTOR + padBytes4(ERC721_INTERFACE_ID)),
      client.ethCall(address, SUPPORTS_INTERFACE_SELECTOR + padBytes4(ERC1155_INTERFACE_ID)),
      client.ethCall(address, VIEW_STRING.name),
      client.ethCall(address, VIEW_STRING.symbol),
      client.ethCall(address, DECIMALS_SELECTOR)
    ]);
    const hasCode = code !== "0x" && code.length > 2;
    const implementation = addressFromSlot(implSlot) ?? addressFromSlot(beaconSlot) ?? minimalProxyImplementation(code) ?? void 0;
    const isProxy = implementation !== void 0 && implementation.toLowerCase() !== address.toLowerCase();
    let implementationHasCode;
    let implementationCode;
    if (isProxy && implementation) {
      implementationCode = await client.getCode(implementation);
      implementationHasCode = implementationCode !== "0x" && implementationCode.length > 2;
      trace({
        stage: "T1 code+proxy",
        agent: "scout",
        message: implementationHasCode ? `Proxy detected, implementation ${implementation} has code.` : `Proxy detected, but implementation ${implementation} has NO code.`
      });
    } else {
      trace({ stage: "T1 code+proxy", agent: "scout", message: hasCode ? "Contract has bytecode." : "No bytecode at this address." });
    }
    const supports721 = erc721.ok && decodeBool(erc721.data ?? "0x") === true;
    const supports1155 = erc1155.ok && decodeBool(erc1155.data ?? "0x") === true;
    const name = nameRes.ok ? decodeString(nameRes.data ?? "0x") ?? void 0 : void 0;
    const symbol = symbolRes.ok ? decodeString(symbolRes.data ?? "0x") ?? void 0 : void 0;
    const decimals = decimalsRes.ok ? Number(decodeU256(decimalsRes.data ?? "0x") ?? NaN) : void 0;
    let standard = "UNKNOWN";
    if (supports721) standard = "ERC721";
    else if (supports1155) standard = "ERC1155";
    else if (name !== void 0 || symbol !== void 0 || decimals !== void 0) standard = "ERC20";
    trace({
      stage: "T2 identity",
      agent: "scout",
      message: standard === "UNKNOWN" ? "Standard unrecognized: no ERC-721 / ERC-1155 interface and no identity views." : `Standard ${standard}` + (name ? `, name "${name}"` : "") + (symbol ? ` (${symbol})` : "")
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
      decimals: Number.isFinite(decimals) ? decimals : void 0
    };
  }
  async function walletBalance(client, address, wallet) {
    const data = BALANCE_OF_SELECTOR + wallet.toLowerCase().replace(/^0x/, "").padStart(64, "0");
    const res = await client.ethCall(address, data);
    if (!res.ok) return null;
    return decodeU256(res.data ?? "0x");
  }

  // packages/verifier/src/simulate.ts
  var PROBE_SENDER = "0x000000000000000000000000000000000000dEaD";
  function mintCalldata(sig, selector, args, wallet, qty = 1) {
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
  async function runMintSims(client, address, wallet, trace, code) {
    const haystack = code?.toLowerCase();
    const candidates = haystack ? MINT_CANDIDATES.filter((c) => haystack.includes(c.selector.slice(2).toLowerCase())) : MINT_CANDIDATES;
    if (haystack && candidates.length === 0) {
      trace({
        stage: "T5 mint sim",
        agent: "verifier",
        message: "No known mint selector appears in the contract bytecode \u2014 skipping simulations."
      });
      return [];
    }
    const sims = await Promise.all(
      candidates.map(async (c) => {
        const data = mintCalldata(c.sig, c.selector, c.args, wallet, 1);
        const res = await client.ethCall(address, data, wallet);
        return {
          sig: c.sig,
          selector: c.selector,
          ok: res.ok,
          revertReason: res.ok ? void 0 : res.reason,
          revertSelector: res.ok ? void 0 : res.selector
        };
      })
    );
    const passed = sims.filter((s) => s.ok);
    trace({
      stage: "T5 mint sim",
      agent: "verifier",
      message: passed.length > 0 ? `${passed.length} mint path(s) simulated OK with value 0: ${passed.map((s) => s.sig).join(", ")}.` : "No mint path simulated OK with value 0; revert reasons recorded as evidence."
    });
    return sims;
  }

  // packages/verifier/src/verdict.ts
  var SOLD_OUT_RE = /sold\s*out|minted\s*out|cap\s*reached|supply\s*(exceeded|reached)|max\s*supply/i;
  var NOT_ACTIVE_RE = /not\s*(active|started|live|open)|sale\s*(not|isn'?t)\s*(active|live|open)|paused|mint(ing)?\s*(not|isn'?t)\s*(active|live|open)|presale/i;
  var SIGNATURE_RE = /signature|merkle|allowlist|whitelist|proof/i;
  var PRICE_RE = /value|price|payment|pay(ment)?|exact|insufficient\s*(funds|value|bnb|eth)|wrong\s*value/i;
  function formatBnb(wei) {
    const whole = wei / 10n ** 18n;
    const frac = wei % 10n ** 18n;
    if (frac === 0n) return `${whole} BNB`;
    const fracStr = frac.toString().padStart(18, "0").replace(/0+$/, "").slice(0, 6);
    return `${whole}.${fracStr} BNB`;
  }
  function decideVerdict(f) {
    const reasons = [];
    if (!f.hasCode) {
      return { verdict: "AVOID", reasons: ["No contract code at this address \u2014 nothing to mint from."] };
    }
    if (f.isProxy && f.implementationHasCode === false) {
      return {
        verdict: "AVOID",
        reasons: ["Proxy points to an implementation address with no code \u2014 the mint logic is missing."]
      };
    }
    if (f.maxSupply !== void 0 && f.maxSupply > 0n && f.totalSupply !== void 0 && f.totalSupply >= f.maxSupply) {
      return {
        verdict: "AVOID",
        reasons: [`Sold out: totalSupply ${f.totalSupply} has reached maxSupply ${f.maxSupply}.`]
      };
    }
    if (f.paused === true) {
      return { verdict: "AVOID", reasons: ["Contract is paused \u2014 minting is disabled on-chain."] };
    }
    if (f.freeSupply !== void 0 && f.freeSupply > 0n && f.freeClaimed !== void 0 && f.freeClaimed >= f.freeSupply && !f.primaryMint) {
      return {
        verdict: "AVOID",
        reasons: [`Free pool exhausted: ${f.freeClaimed} of ${f.freeSupply} free mints already claimed.`]
      };
    }
    if (f.standard === "ERC20") {
      return {
        verdict: "NEEDS_REVIEW",
        reasons: ["This is an ERC-20 token contract, not an NFT mint \u2014 no NFT mint function was found."]
      };
    }
    if (f.standard === "UNKNOWN" && !f.identitySeen && !f.primaryMint) {
      return {
        verdict: "NEEDS_REVIEW",
        reasons: [
          "Unrecognized contract shape: no standard interface and no identity views answered.",
          "Read the verified source (BscScan / Sourcify) before minting \u2014 do not guess the mint function."
        ]
      };
    }
    const succeeded = f.sims.filter((s) => s.ok);
    if (succeeded.length > 0 && f.primaryMint) {
      reasons.push(`Mint path ${f.primaryMint} simulates OK with value 0 (read-only eth_call).`);
      if (f.priceWei !== void 0 && f.priceWei > 0n) {
        reasons.push(`Paid mint: price is ${formatBnb(f.priceWei)} (${f.priceWei} wei) \u2014 do not expect it free.`);
      } else {
        reasons.push("Price reads as 0 \u2014 the mint looks free on-chain.");
      }
      if (f.totalSupply !== void 0 && f.maxSupply !== void 0) {
        reasons.push(`Supply ${f.totalSupply} / ${f.maxSupply} \u2014 ${(f.maxSupply - f.totalSupply).toString()} left.`);
      }
      if (f.isProxy) {
        reasons.push("Note: this is a proxy \u2014 the mint logic lives in the implementation contract.");
        return { verdict: "CAUTION", reasons };
      }
      if (f.freeSupply !== void 0 && f.freeSupply > 0n && f.freeClaimed !== void 0 && f.freeClaimed >= f.freeSupply) {
        reasons.push("Free pool is exhausted, but a paid mint path still simulates OK.");
        return { verdict: "CAUTION", reasons };
      }
      return { verdict: "SAFE", reasons };
    }
    const withReason = f.sims.filter((s) => !s.ok && (s.revertReason || s.revertSelector));
    const joined = withReason.map((s) => `${s.sig}: ${s.revertReason ?? s.revertSelector ?? ""}`).join(" | ");
    if (withReason.some((s) => SOLD_OUT_RE.test(s.revertReason ?? ""))) {
      return { verdict: "AVOID", reasons: [`Mint reverts as sold out \u2014 ${joined}`] };
    }
    if (withReason.some((s) => NOT_ACTIVE_RE.test(s.revertReason ?? ""))) {
      return { verdict: "AVOID", reasons: [`Mint reverts as not active \u2014 ${joined}`] };
    }
    if (withReason.some((s) => SIGNATURE_RE.test(s.revertReason ?? ""))) {
      return {
        verdict: "CAUTION",
        reasons: [
          "Mint looks signature / allowlist gated \u2014 a plain public mint is not possible.",
          `Reverts observed: ${joined}`
        ]
      };
    }
    if (withReason.some((s) => PRICE_RE.test(s.revertReason ?? ""))) {
      return {
        verdict: "CAUTION",
        reasons: [
          "Mint reverts on value \u2014 the price is non-zero and the probe used value 0.",
          f.priceWei !== void 0 ? `On-chain price reads ${formatBnb(f.priceWei)}.` : "No price view answered; read the price from the project docs before paying.",
          `Reverts observed: ${joined}`
        ]
      };
    }
    if (withReason.length > 0) {
      return {
        verdict: "CAUTION",
        reasons: [`No mint path simulated OK. Reverts observed: ${joined}`]
      };
    }
    return {
      verdict: "NEEDS_REVIEW",
      reasons: [
        "No mint function answered at all \u2014 the contract may use a custom mint, a gate, or no public mint.",
        "Read the verified source before minting; do not guess the mint function."
      ]
    };
  }
  function buildChecks(f) {
    const checks = [];
    const ms = (k) => f.ms[k] ?? 0;
    checks.push({
      id: "code",
      label: "Contract code",
      status: f.hasCode ? "pass" : "fail",
      evidence: f.hasCode ? "Bytecode present at the address." : "No bytecode at the address.",
      ms: ms("T1")
    });
    if (f.isProxy) {
      checks.push({
        id: "proxy",
        label: "Proxy implementation",
        status: f.implementationHasCode ? "warn" : "fail",
        evidence: f.implementationHasCode ? "Proxy implementation has code (logic lives there)." : "Proxy implementation has NO code.",
        ms: ms("T1")
      });
    }
    checks.push({
      id: "standard",
      label: "Token standard",
      status: f.standard === "UNKNOWN" ? "warn" : "pass",
      evidence: `Detected ${f.standard}${f.identitySeen ? " (identity views answered)" : ""}.`,
      ms: ms("T2")
    });
    if (f.totalSupply !== void 0 && f.maxSupply !== void 0) {
      const soldOut = f.maxSupply > 0n && f.totalSupply >= f.maxSupply;
      checks.push({
        id: "supply",
        label: "Supply vs cap",
        status: soldOut ? "fail" : "pass",
        evidence: `totalSupply ${f.totalSupply} / maxSupply ${f.maxSupply}.`,
        ms: ms("T3")
      });
    }
    if (f.priceWei !== void 0) {
      checks.push({
        id: "price",
        label: "Mint price",
        status: "pass",
        evidence: `${formatBnb(f.priceWei)} (${f.priceWei} wei).`,
        ms: ms("T4")
      });
    }
    if (f.paused !== void 0) {
      checks.push({
        id: "paused",
        label: "Paused",
        status: f.paused ? "fail" : "pass",
        evidence: f.paused ? "paused() is true." : "paused() is false.",
        ms: ms("T4")
      });
    }
    if (f.sims.length === 0) {
      checks.push({
        id: "mint-sim",
        label: "Mint simulation (value 0)",
        status: "skip",
        evidence: "No known mint selector present in the contract bytecode.",
        ms: ms("T5")
      });
      return checks;
    }
    checks.push({
      id: "mint-sim",
      label: "Mint simulation (value 0)",
      status: f.primaryMint ? "pass" : f.sims.some((s) => s.ok) ? "pass" : "warn",
      evidence: f.primaryMint ? `${f.primaryMint} simulates OK.` : "No mint path simulated OK; see revert reasons.",
      ms: ms("T5")
    });
    return checks;
  }

  // packages/verifier/src/agent.ts
  var ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;
  function isAddress(v) {
    return ADDRESS_RE.test(v);
  }
  async function verifyMint(rawAddress, opts = {}) {
    const started = Date.now();
    const address = rawAddress.trim();
    if (!isAddress(address)) {
      throw new Error(`Invalid BSC address: ${rawAddress}`);
    }
    const wallet = opts.wallet && isAddress(opts.wallet) ? opts.wallet : PROBE_SENDER;
    const client = new RpcClient(opts.timeoutMs ?? 12e3);
    const events = [];
    const trace = (e) => {
      const ev = { ...e, at: Date.now() - started };
      events.push(ev);
      opts.onTrace?.(ev);
    };
    trace({ stage: "start", agent: "scout", message: `Verifying ${address} on BSC (chain 56), read-only.` });
    const ms = {};
    const timed = async (key, fn) => {
      const t0 = Date.now();
      try {
        return await fn();
      } finally {
        ms[key] = Date.now() - t0;
      }
    };
    const info = await timed("T1", () => introspect(client, address, trace));
    ms.T2 = ms.T1;
    const supply = await timed("T3", async () => {
      const out = {};
      await Promise.all(
        ["totalSupply", ...CAP_VIEWS, "freeSupply", "freeClaimed", "totalMinted"].map(async (label) => {
          const res = await client.ethCall(address, VIEW_U256[label]);
          if (res.ok) {
            const v = decodeU256(res.data ?? "0x");
            if (v !== null) out[label] = v;
          }
        })
      );
      return out;
    });
    const sale = await timed("T4", async () => {
      const out = {};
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
          if (out.paused === void 0) {
            const alt = await client.ethCall(address, VIEW_BOOL.isPaused);
            if (alt.ok) {
              const v = decodeBool(alt.data ?? "0x");
              if (v !== null) out.paused = v;
            }
          }
        })(),
        (async () => {
          for (const label of ["saleActive", "publicSaleActive", "mintActive"]) {
            const res = await client.ethCall(address, VIEW_BOOL[label]);
            if (res.ok) {
              const v = decodeBool(res.data ?? "0x");
              if (v !== null) {
                out.saleActive = v;
                return;
              }
            }
          }
        })()
      ]);
      trace({
        stage: "T4 sale state",
        agent: "verifier",
        message: `price ${out.priceWei !== void 0 ? `${out.priceWei} wei` : "unreadable"}, paused ${out.paused === void 0 ? "unknown" : String(out.paused)}, sale active ${out.saleActive === void 0 ? "unknown" : String(out.saleActive)}.`
      });
      return out;
    });
    const codeForSelectors = info.implementationCode ?? info.code;
    const sims = await timed("T5", () => runMintSims(client, address, wallet, trace, codeForSelectors));
    const primaryMint = sims.find((s) => s.ok)?.sig;
    let walletHeld = null;
    if (opts.wallet && isAddress(opts.wallet)) {
      walletHeld = await timed("T6", () => walletBalance(client, address, opts.wallet));
      trace({
        stage: "T6 wallet",
        agent: "verifier",
        message: walletHeld === null ? `Wallet ${opts.wallet}: balance unreadable (no balanceOf or call reverted).` : `Wallet ${opts.wallet} already holds ${walletHeld} token(s) of this contract.`
      });
    } else {
      ms.T6 = 0;
    }
    const maxSupply = supply.maxSupply ?? supply.MAX_SUPPLY;
    const facts = {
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
      identitySeen: info.name !== void 0 || info.symbol !== void 0 || info.decimals !== void 0
    };
    const { verdict, reasons } = decideVerdict(facts);
    const checks = buildChecks({ ...facts, ms });
    if (walletHeld !== null) {
      checks.push({
        id: "wallet",
        label: "Wallet balance",
        status: "pass",
        evidence: `Wallet holds ${walletHeld} token(s).`,
        ms: ms.T6 ?? 0
      });
    }
    trace({
      stage: "verdict",
      agent: "analyst",
      message: `Verdict: ${verdict}. ${reasons[0] ?? ""}`
    });
    const priceWei = sale.priceWei;
    const report = {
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
      priceBnb: priceWei !== void 0 ? (Number(priceWei) / 1e18).toFixed(6).replace(/\.?0+$/, "") || "0" : void 0,
      paused: sale.paused,
      saleActive: sale.saleActive,
      mintFunctions: sims,
      primaryMint,
      checks,
      verdict,
      reasons,
      durationMs: Date.now() - started
    };
    return report;
  }
  return __toCommonJS(index_exports);
})();
