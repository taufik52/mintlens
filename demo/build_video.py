"""Build the MintLens walkthrough video (1920x1080, ~60s) — per-frame PIL animation.
Frames recreate the real live demo (same colors/copy as apps/web/public) and
carry real, verified on-chain results (Bound Agents AVOID 10000/10000, USDT
NEEDS_REVIEW). Narration (Cipoz's cloned voice, F5-TTS) is read from
demo/audio/s01..s10.wav; a missing clip falls back to an estimated duration
and silence, so the video can still be built with on-screen captions.

Run: python3 demo/build_video.py   (from the repo root)
Output: demo/mintlens-walkthrough.mp4
"""
import math
import os
import subprocess
import wave
from functools import lru_cache

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEMO = os.path.join(ROOT, "demo")
AUDIO = os.path.join(DEMO, "audio")
SEGDIR = os.path.join(DEMO, "seg")
OUT = os.path.join(DEMO, "mintlens-walkthrough.mp4")
W, H = 1920, 1080
FPS = 30

# ---------- verified facts (6 Dec 2026, read live via CLI = same code as bundle) ----------
BOUND = "0xa75526d63bd5E3b3e8A65a5f2efEF45072904d04"
USDT = "0x55d398326f99059ff775485246999027b3197955"
WBNB = "0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c"
LIVE = "mintlens-zyrelyx.netlify.app"
REPO = "github.com/taufik52/mintlens"

# ---------- style (matches apps/web/public/styles.css) ----------
BG = (15, 18, 32)
PANEL = (24, 28, 48)
PANEL_LINE = (42, 48, 80)
TEXT = (232, 234, 242)
MUTED = (154, 163, 192)
ACCENT = (79, 124, 255)
GREEN = (123, 226, 160)
RED = (255, 141, 141)
AMBER = (255, 212, 121)
BLUE = (156, 194, 255)

F_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
F_REG = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
F_MONO = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"
F_MONO_B = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf"


@lru_cache(maxsize=None)
def font(path, size):
    return ImageFont.truetype(path, size)


def wrap(draw, text, fnt, max_w):
    words = text.split()
    lines, cur = [], ""
    for w in words:
        t = (cur + " " + w).strip()
        if draw.textlength(t, font=fnt) <= max_w:
            cur = t
        else:
            if cur:
                lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def center_text(draw, y, text, fnt, fill=TEXT):
    w = draw.textlength(text, font=fnt)
    draw.text(((W - w) / 2, y), text, font=fnt, fill=fill)
    return y + fnt.size * 1.25


def kicker(draw, text):
    f = font(F_BOLD, 30)
    draw.text((90, 56), text, font=f, fill=ACCENT)


def fade_in(p, start=0.0, span=0.12):
    if p <= start:
        return 0.0
    return min(1.0, (p - start) / span)


def ease(x):
    x = max(0.0, min(1.0, x))
    return x * x * (3 - 2 * x)


# ---------- narration ----------
CLIPS = [
    "Before you mint, know what you are buying.",
    "MintLens reads the contract on chain, and tells you if it is safe or a trap, before you spend a single BNB.",
    "Three agents work together.",
    "Scout identifies the contract.",
    "Verifier checks supply, price, and simulates the mint.",
    "Analyst turns the evidence into a verdict.",
    "Here is a sold-out collection. MintLens calls it avoid, because nothing is left to mint.",
    "And this token is not an NFT mint at all. MintLens flags it for review.",
    "No wallet. No signature. No key.",
    "Just paste an address and read the evidence.",
]
PAD = 0.35
# clip groups per visual segment: [s01], [s02], [s03..s06], [s07], [s08], [s09], [s10]
SEG_GROUPS = [[0], [1], [2, 3, 4, 5], [6], [7], [8], [9]]
SEG_NAMES = ["title", "demo", "agents", "avoid", "usdt", "readonly", "close"]


def wav_duration(path):
    with wave.open(path, "rb") as w:
        return w.getnframes() / w.getframerate()


def clip_durations():
    durs = []
    for i in range(len(CLIPS)):
        p = os.path.join(AUDIO, f"s{i + 1:02d}.wav")
        if os.path.exists(p):
            d = wav_duration(p)
        else:
            d = max(2.0, len(CLIPS[i].split()) * 0.6)
            print(f"note: {p} missing, using estimated {d:.1f}s", flush=True)
        durs.append(d)
    return durs


def seg_durations(clip_durs):
    return [sum(clip_durs[i] + 2 * PAD for i in g) for g in SEG_GROUPS]


def caption_for(seg_idx, t, seg_dur, clip_durs):
    """Current narration sentence inside this segment, for the bottom caption."""
    group = SEG_GROUPS[seg_idx]
    acc = 0.0
    for i in group:
        d = clip_durs[i] + 2 * PAD
        if t < acc + d:
            return CLIPS[i]
        acc += d
    return CLIPS[group[-1]]


def base_canvas():
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, W, 6], fill=ACCENT)
    return img, d


def subtitle(draw, text, y=972):
    f = font(F_REG, 34)
    lines = wrap(draw, text, f, W - 240)
    total = len(lines) * 44
    yy = y - total + 44
    for ln in lines:
        center_text(draw, yy, ln, f, fill=MUTED)
        yy += 44


def panel_box(d, x, y, w, h):
    d.rounded_rectangle([x, y, x + w, y + h], radius=16, fill=PANEL,
                        outline=PANEL_LINE, width=2)


# ---------- segments ----------
def seg_title(p, t, dur, cd):
    img, d = base_canvas()
    kicker(d, "ZYRELYX GLOBAL AI HACKATHON  ·  DEC 1–7, 2026")
    a = ease(fade_in(p, 0.0, 0.15))
    y0 = 380 - int(30 * (1 - a))
    f = font(F_BOLD, 180)
    d.text((90, y0), "MintLens", font=f, fill=TEXT if a > 0 else BG)
    wline = int(620 * ease(fade_in(p, 0.15, 0.2)))
    d.rectangle([92, 600, 92 + wline, 612], fill=ACCENT)
    a2 = ease(fade_in(p, 0.35, 0.15))
    if a2 > 0:
        f2 = font(F_REG, 54)
        d.text((92, 650), "Know before you mint.", font=f2, fill=TEXT)
        d.text((92, 720), "An on-chain verification agent for BSC mints.",
               font=f2, fill=MUTED)
    a3 = ease(fade_in(p, 0.6, 0.15))
    if a3 > 0:
        f3 = font(F_MONO, 36)
        d.text((92, 850), LIVE, font=f3, fill=ACCENT)
    subtitle(d, caption_for(0, t, dur, cd))
    return img


def seg_demo(p, t, dur, cd):
    img, d = base_canvas()
    kicker(d, "LIVE DEMO  ·  " + LIVE)
    # mock browser window
    panel_box(d, 90, 130, 1740, 700)
    d.rounded_rectangle([110, 150, 1810, 200], radius=10, fill=BG)
    d.text((130, 160), "https://" + LIVE, font=font(F_MONO, 28), fill=MUTED)
    a = ease(fade_in(p, 0.05, 0.1))
    if a > 0:
        d.text((130, 240), "MintLens", font=font(F_BOLD, 64), fill=TEXT)
        d.text((130, 320), "Know before you mint. An on-chain verification agent for BSC mints.",
               font=font(F_REG, 30), fill=MUTED)
        # address input
        d.rounded_rectangle([130, 400, 1790, 470], radius=10, fill=BG,
                            outline=PANEL_LINE, width=2)
        d.text((150, 418), BOUND, font=font(F_MONO, 30), fill=TEXT)
        # verify button
        d.rounded_rectangle([130, 500, 380, 570], radius=10, fill=ACCENT)
        d.text((165, 518), "Verify mint", font=font(F_BOLD, 32), fill=(255, 255, 255))
    # trace lines appear
    lines = [
        "scout · start — Verifying on BSC (chain 56), read-only.",
        "scout · T1 code+proxy — ERC721, identity views answered.",
        "verifier · T3 supply — totalSupply 10000 / maxSupply 10000.",
        "verifier · T5 mint sim — no mint path simulated OK.",
        "analyst · verdict — Verdict: AVOID. Sold out.",
    ]
    y = 620
    for i, ln in enumerate(lines):
        if p > 0.25 + i * 0.12:
            d.text((130, y), ln, font=font(F_MONO, 26), fill=(185, 192, 218))
            y += 40
    subtitle(d, caption_for(1, t, dur, cd))
    return img


def seg_agents(p, t, dur, cd):
    img, d = base_canvas()
    kicker(d, "THREE AGENTS, ONE VERDICT")
    cards = [
        ("SCOUT", "What is this contract?", "Bytecode, proxy, standard,\nname and symbol.", ACCENT),
        ("VERIFIER", "What does the chain say?", "Supply, price, sale state,\nsimulated mint (read-only).", GREEN),
        ("ANALYST", "What does it mean?", "SAFE / CAUTION / AVOID /\nNEEDS_REVIEW, with reasons.", AMBER),
    ]
    x = 90
    for i, (name, q, body, col) in enumerate(cards):
        if p <= 0.08 + i * 0.25:
            continue
        w = 540
        panel_box(d, x, 220, w, 480)
        d.text((x + 40, 260), name, font=font(F_BOLD, 44), fill=col)
        d.text((x + 40, 330), q, font=font(F_BOLD, 34), fill=TEXT)
        yy = 420
        for ln in body.split("\n"):
            d.text((x + 40, yy), ln, font=font(F_REG, 30), fill=MUTED)
            yy += 44
        x += w + 30
    subtitle(d, caption_for(2, t, dur, cd))
    return img


def seg_avoid(p, t, dur, cd):
    img, d = base_canvas()
    kicker(d, "EXAMPLE 1  ·  BOUND AGENTS")
    a = ease(fade_in(p, 0.0, 0.12))
    if a > 0:
        f = font(F_BOLD, 110)
        d.rounded_rectangle([90, 200, 560, 330], radius=999, fill=(61, 20, 20))
        d.text((140, 225), "AVOID ✕", font=f, fill=RED)
        d.text((90, 380), "Sold out: totalSupply 10000 has reached", font=font(F_REG, 44), fill=TEXT)
        d.text((90, 440), "maxSupply 10000.", font=font(F_REG, 44), fill=TEXT)
        # supply bar, full
        d.rounded_rectangle([90, 560, 1830, 620], radius=12, fill=PANEL, outline=PANEL_LINE, width=2)
        d.rounded_rectangle([90, 560, 1830, 620], radius=12, fill=RED)
        d.text((90, 650), "Supply  10000 / 10000", font=font(F_MONO, 36), fill=MUTED)
        d.text((90, 720), "Contract  " + BOUND, font=font(F_MONO, 30), fill=MUTED)
    subtitle(d, caption_for(3, t, dur, cd))
    return img


def seg_usdt(p, t, dur, cd):
    img, d = base_canvas()
    kicker(d, "EXAMPLE 2  ·  USDT")
    a = ease(fade_in(p, 0.0, 0.12))
    if a > 0:
        f = font(F_BOLD, 72)
        d.rounded_rectangle([90, 200, 900, 300], radius=999, fill=(29, 42, 68))
        d.text((140, 222), "NEEDS_REVIEW ?", font=f, fill=BLUE)
        d.text((90, 380), "This is an ERC-20 token contract,", font=font(F_REG, 44), fill=TEXT)
        d.text((90, 440), "not an NFT mint — no NFT mint", font=font(F_REG, 44), fill=TEXT)
        d.text((90, 500), "function was found.", font=font(F_REG, 44), fill=TEXT)
        d.text((90, 620), "Contract  " + USDT, font=font(F_MONO, 30), fill=MUTED)
        d.text((90, 680), "Same result for WBNB — plain tokens are not mints.",
               font=font(F_REG, 34), fill=MUTED)
    subtitle(d, caption_for(4, t, dur, cd))
    return img


def seg_readonly(p, t, dur, cd):
    img, d = base_canvas()
    kicker(d, "READ-ONLY, ALWAYS")
    chips = ["No wallet", "No signature", "No key"]
    x = 90
    for i, lab in enumerate(chips):
        if p <= 0.1 + i * 0.25:
            continue
        w = int(d.textlength(lab, font=font(F_BOLD, 54))) + 130
        y = 380
        d.rounded_rectangle([x, y, x + w, y + 120], radius=18, fill=PANEL,
                            outline=PANEL_LINE, width=3)
        d.text((x + 35, y + 30), "✓  " + lab, font=font(F_BOLD, 54), fill=GREEN)
        x += w + 40
    a2 = ease(fade_in(p, 0.7, 0.15))
    if a2 > 0:
        d.text((90, 580), "Only public BSC RPCs: eth_call, eth_getCode.",
               font=font(F_REG, 40), fill=TEXT)
        d.text((90, 640), "Nothing is ever signed. Nothing is ever sent.",
               font=font(F_REG, 40), fill=MUTED)
    subtitle(d, caption_for(5, t, dur, cd))
    return img


def seg_close(p, t, dur, cd):
    img, d = base_canvas()
    kicker(d, "TRY IT LIVE")
    a = ease(fade_in(p, 0.0, 0.15))
    if a > 0:
        f = font(F_BOLD, 72)
        d.text((90, 300), LIVE, font=f, fill=ACCENT)
        d.text((90, 420), REPO, font=font(F_MONO, 40), fill=TEXT)
        d.text((90, 500), "MintLens — Know before you mint.",
               font=font(F_REG, 40), fill=MUTED)
    subtitle(d, caption_for(6, t, dur, cd))
    return img


SEGMENTS = [seg_title, seg_demo, seg_agents, seg_avoid, seg_usdt, seg_readonly, seg_close]


def render_segment(idx, fn, dur, out_path, cd):
    n = max(1, int(round(dur * FPS)))
    cmd = ["ffmpeg", "-y", "-v", "error",
           "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
           "-i", "-",
           "-c:v", "libx264", "-preset", "medium", "-crf", "18",
           "-pix_fmt", "yuv420p", "-r", str(FPS), out_path]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    try:
        for f in range(n):
            p = f / max(1, n - 1)
            t = f / FPS
            img = fn(p, t, dur, cd)
            proc.stdin.write(img.tobytes())
    finally:
        proc.stdin.close()
    proc.wait()
    if proc.returncode != 0:
        raise RuntimeError(f"ffmpeg failed for segment {idx}")
    return n / FPS


def build_narration_track(clip_durs):
    """Concatenate clip wavs with PAD silence; missing clips -> silence."""
    sr_out = 24000
    chunks = []
    total_frames = 0
    for i, d in enumerate(clip_durs):
        pad_frames = int(PAD * sr_out)
        chunks.append(b"\x00\x00" * pad_frames)
        total_frames += pad_frames
        p = os.path.join(AUDIO, f"s{i + 1:02d}.wav")
        if os.path.exists(p):
            with wave.open(p, "rb") as w:
                sr = w.getframerate()
                n = w.getnframes()
                raw = w.readframes(n)
                if sr != sr_out:
                    raise RuntimeError(f"{p}: unexpected sample rate {sr}")
                chunks.append(raw)
                total_frames += n
        else:
            sil = int(d * sr_out)
            chunks.append(b"\x00\x00" * sil)
            total_frames += sil
        chunks.append(b"\x00\x00" * pad_frames)
        total_frames += pad_frames
    out = os.path.join(AUDIO, "narration.wav")
    with wave.open(out, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr_out)
        for c in chunks:
            w.writeframes(c)
    return out, total_frames / sr_out


def main():
    os.makedirs(SEGDIR, exist_ok=True)
    cd = clip_durations()
    durs = seg_durations(cd)
    seg_files = []
    total = 0.0
    for i, (fn, dur) in enumerate(zip(SEGMENTS, durs)):
        out = os.path.join(SEGDIR, f"seg_{i:02d}_{SEG_NAMES[i]}.mp4")
        got = render_segment(i, fn, dur, out, cd)
        seg_files.append(out)
        total += got
        print(f"segment {i} {SEG_NAMES[i]}: {got:.2f}s -> {out}", flush=True)
    narr, narr_dur = build_narration_track(cd)
    print(f"narration: {narr_dur:.2f}s (video {total:.2f}s)", flush=True)
    with open(os.path.join(SEGDIR, "list.txt"), "w") as f:
        for s in seg_files:
            f.write(f"file '{s}'\n")
    fc = (f"[0:v]fade=t=in:st=0:d=0.5,fade=t=out:st={total - 0.7:.2f}:d=0.7[vout]")
    cmd = ["ffmpeg", "-y", "-v", "error",
           "-f", "concat", "-safe", "0", "-i", os.path.join(SEGDIR, "list.txt"),
           "-i", narr,
           "-filter_complex", fc,
           "-map", "[vout]", "-map", "1:a",
           "-c:v", "libx264", "-preset", "medium", "-crf", "20",
           "-c:a", "aac", "-b:a", "128k",
           "-shortest", "-movflags", "+faststart", OUT]
    subprocess.run(cmd, check=True)
    print(f"DONE {OUT}  total={total:.2f}s", flush=True)


if __name__ == "__main__":
    main()
