# MintLens walkthrough — narration script (cloned voice, F5-TTS)

Voice: Cipoz's cloned voice (F5-TTS v1 Base). Pacing ~0.6 s/word.
Total: **96 words** (~58 s at clone pacing). English, demo walkthrough.

| Clip | Text | Words |
|------|------|-------|
| s01 | Before you mint, know what you are buying. | 8 |
| s02 | MintLens reads the contract on chain, and tells you if it is safe or a trap, before you spend a single BNB. | 21 |
| s03 | Three agents work together. | 4 |
| s04 | Scout identifies the contract. | 4 |
| s05 | Verifier checks supply, price, and simulates the mint. | 9 |
| s06 | Analyst turns the evidence into a verdict. | 7 |
| s07 | Here is a sold-out collection. MintLens calls it avoid, because nothing is left to mint. | 15 |
| s08 | And this token is not an NFT mint at all. MintLens flags it for review. | 15 |
| s09 | No wallet. No signature. No key. | 7 |
| s10 | Just paste an address and read the evidence. | 9 |

Wait — s03–s06 split from one paragraph; render list below uses one clip per
sentence (s01..s10, 10 clips). Word count: 8+21+4+4+9+7+15+15+7+9 = **99 words**.

## Shot list (60 s video, 1920x1080, 30 fps)

| Time | Visual | Audio |
|------|--------|-------|
| 0:00–0:05 | Title card: MintLens logo + "Know before you mint" + live URL | s01 |
| 0:05–0:14 | Browser: demo homepage, paste Bound Agents address, click Verify | s02 |
| 0:14–0:27 | Agent trace panel scrolling (Scout → Verifier → Analyst) | s03–s06 |
| 0:27–0:38 | Verdict panel: AVOID, sold out 10000/10000 | s07 |
| 0:38–0:48 | Second example: USDT → NEEDS_REVIEW, ERC-20 not an NFT mint | s08 |
| 0:48–0:53 | Close-up: read-only note (no wallet, no signature, no key) | s09 |
| 0:53–0:60 | End card: live URL + GitHub repo | s10 |

Render: `~/workspace/.venv-f5tts/bin/python demo/narrate.py`
Video: `python3 demo/build_video.py` (per-frame PIL, Reactive pattern; falls back
to captions + silence for any missing audio clip).
