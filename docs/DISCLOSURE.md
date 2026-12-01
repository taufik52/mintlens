# Disclosure — prior art

MintLens was built during the Zyrelyx Global AI Hackathon sprint
(Dec 1–7, 2026). All code in this repository was written during the sprint.

The **design** is informed by the author's earlier, personal BSC mint
preflight tooling (a Python read-only checker used privately since October
2026): its check taxonomy (code → proxy → identity → supply → price →
sale state → mint simulation → wallet), its three verdicts, and its rules —
simulations use value 0, a revert reason is evidence, a free-mint claim is
never trusted without an on-chain read, and a price is never raised
silently.

No code was copied from that tooling into this repository. The verifier
core here is a fresh TypeScript implementation with its own architecture
(three-agent pipeline, bytecode-filtered simulation, browser + CLI from one
core). The earlier tool is not part of this repo and is not distributed
with it.

Test fixtures use public on-chain addresses (e.g. USDT and WBNB on BSC)
and the project's own historical observations (e.g. a mint that sold out
at 10,000 / 10,000). No private data, keys, or credentials are included.
