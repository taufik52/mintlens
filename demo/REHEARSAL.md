# M4 rehearsal log — MintLens (6 Dec 2026 ~22:30–22:45 WIB)

## M3 polish (commit 8ec0286, pushed, deployed)

- Inline form error replaces `alert()` for an invalid address (no modal blocking
  the demo recording).
- New "How it works — three agents, one verdict" section (Scout / Verifier /
  Analyst) so judges see the multi-agent structure on the page itself.
- Mobile CSS: smaller header/padding under 560px, facts grid stacks to one
  column, result table scrolls horizontally instead of overflowing.
- Deploy: Netlify deploy `6b157f14b9b49f795f48be70`, state `ready`.
  Verified live: home + app.js + styles.css + mintlens.bundle.js all HTTP 200;
  page contains "How it works", "form-error", "Scout", "Analyst".

## Sample buttons — verification (CLI = same code as browser bundle)

The 3 example buttons only fill the address field and submit the same
`verifyMint()` call the CLI uses. Fresh CLI runs 6 Dec ~22:35 WIB:

| Button | Address | Verdict | Time |
|---|---|---|---|
| Bound Agents (sold out) | 0xa75526d63bd5E3b3e8A65a5f2efEF45072904d04 | AVOID — "Sold out: totalSupply 10000 has reached maxSupply 10000." | 6.6 s |
| USDT (ERC-20) | 0x55d398326f99059ff775485246999027b3197955 | NEEDS_REVIEW — "ERC-20 token, not an NFT mint." | 6.6 s |
| WBNB | 0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c | NEEDS_REVIEW — "ERC-20 token, not an NFT mint." | 6.1 s |

Full JSON + trace saved in `demo/evidence/` (bound-agents.json, usdt.json,
wbnb.json). Smoke tests still 4/4 (unchanged from M2).

## NOT done by this worker — needs parent agent (live browser)

**Live click-test of the 3 sample buttons in a real browser was NOT performed.**
This subagent has no live browser (no Chromium/Firefox binary, no Playwright
cache in this VM). What was verified instead: the deployed HTML/JS loads, the
button handler code is a 4-line fill-and-submit, and the exact same
`verifyMint()` code returns the expected verdicts for all 3 addresses via CLI.

Before submitting to Devpost, the parent agent should click each sample button
once in the live browser on https://mintlens-zyrelyx.netlify.app and confirm
the verdict panels render (AVOID / NEEDS_REVIEW / NEEDS_REVIEW). ~5 minutes.

## Demo flow timings (for the video)

- Page load: instant (static). Each verification: ~6–7 s live (RPC failover).
- Video plan: 7 segments, ~60 s total (see NARRATION-SCRIPT.md shot list).

## Video status

- Script: 99 words, 10 clips (demo/NARRATION-SCRIPT.md). Voice: Cipoz clone.
- Narration render: running in background since ~22:27 WIB
  (`demo/narrate.py`, pid 12948, CPU 120%). F5-TTS CPU is slow (~7–13 min
  per clip); 10 clips ≈ 70–130 min. Check `demo/narrate.log` and
  `demo/audio/` for progress.
- Builder ready: `demo/build_video.py` (per-frame PIL, Reactive pattern).
  Run `python3 demo/build_video.py` once all s01..s10.wav exist; it falls
  back to captions + silence for any missing clip.
- Output: `demo/mintlens-walkthrough.mp4` (not built yet — audio pending).
