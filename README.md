# MintLens — Know before you mint

**MintLens is an on-chain mint verification agent for BNB Smart Chain.**
Paste a contract address, get a receipt-grade verdict — **SAFE / CAUTION / AVOID / NEEDS_REVIEW** — with the on-chain evidence behind it, before you mint.

Built for the [Zyrelyx Global AI Hackathon](https://zyrelyx-global-ai-hackathon.devpost.com/) (Dec 1–7, 2026, $15,000, one winner).

## Why

Mint pages lie by omission: a "free mint" that costs 0.05 BNB, a "live sale" that is already sold out, a proxy whose implementation has no code, a mint function that only works for an allowlist. MintLens reads the chain itself — bytecode, proxy slots, supply, price, sale state — and *simulates* the mint with a read-only `eth_call` before you spend anything.

It is an agent, not a checklist: three small agents cooperate on every verification.

| Agent | Job |
|---|---|
| **Scout** | What is this contract? Bytecode, EIP-1967/EIP-1167 proxy resolution, ERC-165 standard (ERC-721 / ERC-1155 / ERC-20), name / symbol / decimals. |
| **Verifier** | What does the chain say? Supply vs cap, mint price, paused / sale-active flags, and a simulation of every standard mint entry point with value 0. A revert is evidence, not a failure — its reason (or 4-byte custom-error selector) is recorded. |
| **Analyst** | What does it mean? One verdict from deterministic rules, with human-readable reasons. No guessing: an unrecognized contract is `NEEDS_REVIEW`, never a fake `SAFE`. |

## Quickstart

**Web demo** (no install, no wallet, no key) — live at **https://mintlens-zyrelyx.netlify.app** (free Netlify static host). To run it locally:

```bash
npm install
npm run build
npx serve apps/web/public   # or any static server
```

**CLI:**

```bash
npm install
npm run build
node apps/cli/dist/cli.js verify 0x... [--wallet 0x...] [--json] [--trace]
```

Example — a sold-out mint, caught in under a second:

```
$ node apps/cli/dist/cli.js verify 0xa75526d63bd5E3b3e8A65a5f2efEF45072904d04
  AVOID ✕
  Supply: 10000 / 10000
  Reasons:
    - Sold out: totalSupply 10000 has reached maxSupply 10000.
```

## Verdicts

| Verdict | Meaning |
|---|---|
| `SAFE` | A mint path simulates OK with value 0, price reads 0, not paused, not sold out. |
| `CAUTION` | A mint path exists, but something deserves a second look: paid mint, proxy, signature/allowlist gate, free pool exhausted, or sims that all revert with reasons. |
| `AVOID` | Hard evidence: no code, sold out, paused, proxy implementation with no code, or mint reverting as sold out / not active. |
| `NEEDS_REVIEW` | Unrecognized shape — an ERC-20 token (not an NFT mint) or a custom ABI. Read the verified source before minting. |

## Design notes

- **Read-only, always.** Only `eth_call`, `eth_getCode`, `eth_getStorageAt` against public BSC RPCs. No transaction is ever built, no signature is ever requested, no key is ever needed. An optional wallet address only enables a `balanceOf` read.
- **No false mint positives.** Contracts with a permissive fallback (e.g. WETH-style) answer *any* selector with success, so a bare `eth_call` cannot prove a mint function exists. MintLens only simulates selectors that actually appear in the deployed bytecode (Solidity/Vyper dispatchers embed them as `PUSH4`).
- **Value is never raised silently.** Simulations use value 0. If a sim reverts because the price is non-zero, that tells us the price — it is not a reason to pay.
- **Free tier only.** Public dataseed RPCs + a BscScan proxy-API fallback (GET, no key). The web demo runs entirely in the browser; the same verifier core powers the CLI and the UI.
- **Timings are reported** per stage (T1 code+proxy … T6 wallet), baseline ~1–8s per contract depending on RPC latency.

## Architecture & roadmap

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — components, agent loop, RPC strategy, verdict rules, limitations.
- [docs/ROADMAP.md](docs/ROADMAP.md) — milestones Dec 1–7: scaffold → web deploy → polish → video + submit.
- [docs/DISCLOSURE.md](docs/DISCLOSURE.md) — prior-art disclosure: what is new in this repo vs the author's earlier tooling.

## Development

```bash
npm install          # workspaces: packages/verifier, apps/cli, apps/web
npm run build        # tsc (verifier + cli) + esbuild bundle for the web demo
npm test             # verifier smoke tests against live BSC (read-only)
```

Node ≥ 20. Zero runtime dependencies in the verifier core (global `fetch` only).

## License

MIT — see [LICENSE](LICENSE). A verdict is on-chain evidence, not financial advice.
