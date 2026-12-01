# Roadmap — Zyrelyx sprint, Dec 1–7, 2026

Submission closes **Dec 7, 2026, 12:00 WIB**. Winner announced Dec 13.
Solo build; free tier only; no submission to Devpost without an explicit
go-ahead from the author.

## M1 — Dec 1: design + scaffold (done)

- [x] Concept chosen: on-chain mint verification agent (MintLens).
- [x] Repo created: https://github.com/taufik52/mintlens (public, MIT).
- [x] Verifier core (TypeScript, zero runtime deps): scout / verifier /
      analyst pipeline, bytecode-filtered mint simulation, deterministic verdicts.
- [x] CLI (`mintlens verify …`) with `--json` / `--trace`.
- [x] Web demo scaffold (static page + bundled verifier).
- [x] Smoke tests vs live BSC: USDT, WBNB, Bound Agents (sold out), bad address — 4/4 pass.
- [x] Docs: README, ARCHITECTURE, DISCLOSURE, this roadmap.

## M2 — Dec 3–4: web demo live + hardening

- [ ] Deploy the static demo (GitHub Pages or Netlify free tier) and link it
      from the README.
- [ ] BscScan source-verification check (optional key via env; graceful
      without it).
- [ ] More fixtures: a live free mint that simulates SAFE, a paused mint,
      a signature-gated mint — each recorded as an example verdict.
- [ ] Web UI polish: copy-link for a verdict, shareable `?ca=` deep link.

## M3 — Dec 5: polish

- [ ] Plain-language explainer pass on verdict reasons.
- [ ] README demo screenshots / short GIF of a live verification.
- [ ] Error handling pass (RPC down, bad input, slow network).
- [ ] Optional LLM explainer adapter (OpenAI-compatible endpoint, key only
      if provided; never overrides on-chain facts).

## M4 — Dec 6: rehearsal

- [ ] Full demo run-through against 5+ live contracts, timings recorded.
- [ ] Docs freeze; Devpost draft prepared (no submit).

## M5 — Dec 7: video + submit

- [ ] Walkthrough video (≤3 min): paste address → trace → verdict, CLI cut.
- [ ] Submit on Devpost **only with the author's explicit go-ahead**, before
      12:00 WIB.
