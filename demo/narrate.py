"""Generate MintLens demo narration with Cipoz's cloned voice (F5-TTS v1 Base, CPU).
One model load, ten clips -> demo/audio/s01.wav .. s10.wav.
Mirrors the proven driver in ~/workspace/reactive-omni-buildathon/demo/narrate.py.
Run: ~/workspace/.venv-f5tts/bin/python demo/narrate.py
NOTE: do NOT force HF_HUB_OFFLINE — the F5TTS model in the local cache may
need to resume from Hugging Face through the egress proxy. Run with
no_proxy/NO_PROXY unset (their bracketed IPv6 entries break httpx parsing).
CPU inference is slow (~7-13 min/clip); run in background.
"""
import os

import torch
import torchaudio
import soundfile as sf


def _load(path, **kw):
    data, sr = sf.read(path, dtype="float32", always_2d=True)
    return torch.from_numpy(data.T.copy()), sr


torchaudio.load = _load

from f5_tts.api import F5TTS

REF = "/home/hatch/workspace/f5-tts-cipoz/ref.wav"
REF_TEXT = "Tes satu dua tiga empat lima enam, tes tes."
OUT = "/home/hatch/workspace/zyrelyx/mintlens/demo/audio"
os.makedirs(OUT, exist_ok=True)

SENTENCES = {
    "s01": "Before you mint, know what you are buying.",
    "s02": "MintLens reads the contract on chain, and tells you if it is safe or a trap, before you spend a single BNB.",
    "s03": "Three agents work together.",
    "s04": "Scout identifies the contract.",
    "s05": "Verifier checks supply, price, and simulates the mint.",
    "s06": "Analyst turns the evidence into a verdict.",
    "s07": "Here is a sold-out collection. MintLens calls it avoid, because nothing is left to mint.",
    "s08": "And this token is not an NFT mint at all. MintLens flags it for review.",
    "s09": "No wallet. No signature. No key.",
    "s10": "Just paste an address and read the evidence.",
}

if __name__ == "__main__":
    tts = F5TTS(model="F5TTS_v1_Base", device="cpu")
    print("model loaded", flush=True)
    for key, text in SENTENCES.items():
        out = f"{OUT}/{key}.wav"
        if os.path.exists(out):
            print(f"skip {key} (exists)", flush=True)
            continue
        wav, sr, spec = tts.infer(
            ref_file=REF, ref_text=REF_TEXT, gen_text=text, file_wave=out
        )
        print(f"OK {key}: {tuple(wav.shape)} sr={sr} -> {out}", flush=True)
    print("DONE narration", flush=True)
