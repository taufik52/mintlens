# Architecture

## Components

```
apps/web/public/          Static demo UI (index.html + app.js)
  └── mintlens.bundle.js  esbuild bundle of @mintlens/verifier (browser)
apps/cli/                 Node CLI: `mintlens verify 0x...`
packages/verifier/src/
  ├── agent.ts            verifyMint(): the agent loop (scout → verifier → analyst)
  ├── introspect.ts       Scout: code, proxy (EIP-1967 + EIP-1167), ERC-165, identity
  ├── simulate.ts         Verifier: mint simulations (value 0, read-only)
  ├── verdict.ts          Analyst: deterministic verdict rules + check rows
  ├── rpc.ts              JSON-RPC client with endpoint failover + BscScan GET fallback
  ├── selectors.ts        4-byte selector tables (generated with `cast sig`)
  └── types.ts            Shared types (VerificationReport, TraceEvent, ...)
```

The verifier core has **zero runtime dependencies** (global `fetch` only) and
runs unchanged in Node and in the browser.

## Agent loop

One `verifyMint(address)` call runs six timed stages and streams a trace:

| Stage | Agent | What happens |
|---|---|---|
| T1 code+proxy | scout | `eth_getCode`; EIP-1967 implementation/beacon slots; EIP-1167 minimal-proxy detection; implementation bytecode read. |
| T2 identity | scout | ERC-165 `supportsInterface` for ERC-721 / ERC-1155; `name()` / `symbol()` / `decimals()` with ABI-string and bytes32 decoding. |
| T3 supply | verifier | `totalSupply`, `maxSupply`/`MAX_SUPPLY`, `freeSupply`, `freeClaimed`, `totalMinted` — in parallel. |
| T4 sale state | verifier | First answering price view (`cost` / `mintPrice` / `price` / `mintCost`); `paused` (+ `isPaused` fallback); sale-active flags. |
| T5 mint sim | verifier | For every mint selector **present in the deployed bytecode**, one `eth_call` with value 0. Reverts are recorded with reason or 4-byte selector. |
| T6 wallet | verifier | Only when a wallet was given: `balanceOf(wallet)` read. |

## RPC strategy

- Primary: public BSC dataseed endpoints, tried in order per call, 12s timeout.
- Fallback: BscScan proxy API over GET (no key). Its errors carry no revert
  reason, so it is only used when every POST endpoint fails.
- Independent views run in parallel (`Promise.all`); baseline ~1–8s per contract.

## Why the bytecode filter matters

A contract with a permissive fallback (WETH-style `receive()`/fallback)
answers **any** 4-byte selector with success. A naive "try every mint
selector" probe therefore reports phantom mint functions on plain tokens.
MintLens only simulates selectors that appear in the deployed bytecode —
Solidity/Vyper dispatchers embed them as `PUSH4 <selector>`. For proxies the
implementation bytecode is used. This is a heuristic, not a proof: diamond
proxies (EIP-2535) keep selectors in facets, so an exotic contract may yield
no candidates and a `NEEDS_REVIEW` verdict. That is the safe failure mode.

## Verdict rules

Deterministic, in order (see `verdict.ts`):

1. No code → `AVOID`. Proxy implementation with no code → `AVOID`.
2. Sold out (`totalSupply >= maxSupply > 0`) → `AVOID`. Paused → `AVOID`.
3. Free pool exhausted with no working mint path → `AVOID`.
4. ERC-20 standard → `NEEDS_REVIEW` (not an NFT mint).
5. Unknown standard, no identity, no mint path → `NEEDS_REVIEW`.
6. A mint path simulates OK → `SAFE`, downgraded to `CAUTION` when the
   contract is a proxy, the free pool is exhausted, or the mint is paid
   (price is reported, not hidden).
7. No path simulates OK → `AVOID` when a revert says sold out / not active;
   `CAUTION` when reverts say signature/allowlist-gated or price-related;
   otherwise `CAUTION` with the revert reasons, or `NEEDS_REVIEW` when
   nothing answered at all.

## Limitations (v0.1.0)

- BSC only. Other EVM chains are a config change, not a redesign.
- No source-code verification check (would need a BscScan API key); proxy
  safety is judged on bytecode presence only.
- No LLM explainer yet — reasons are template-based. An OpenAI-compatible
  adapter is planned as an optional layer that never overrides on-chain facts.
- Diamond proxies and fully custom mint flows resolve to `NEEDS_REVIEW`.
