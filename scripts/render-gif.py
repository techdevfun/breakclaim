#!/usr/bin/env python3
"""Render demo/transcript.txt as a terminal-typing GIF.

The transcript is generated from real CLI runs (scripts/capture-demo.sh);
this script only renders it, never edits the content.

Frames are written as PNGs to a temp dir and encoded with ffmpeg
(streaming, low memory) instead of holding every frame in RAM.
"""
from PIL import Image, ImageDraw, ImageFont
import os
import shutil
import subprocess
import sys
import textwrap

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
FRAMES_DIR = "/tmp/breakclaim-gif-frames"

W = 1240
BG = (18, 18, 24)
FG = (220, 220, 220)
DIM = (150, 150, 160)
GREEN = (120, 220, 130)
YELLOW = (235, 200, 100)
RED = (240, 110, 110)
CYAN = (120, 200, 230)

font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf", 12)
bold = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf", 12)
LINE_H = 16

lines = open(os.path.join(ROOT, "demo", "transcript.txt")).read().splitlines()
# Wrap over-long lines at word boundaries for display only: the
# transcript itself is unchanged, but a long line would otherwise
# run off the right edge of the 1240px canvas. Wrap width 112 chars
# at font 12. The reason lines wrap at 112, so no verdict row is lost.
display_lines: list[str] = []
for _raw in lines:
    if len(_raw) <= 112:
        display_lines.append(_raw)
    else:
        display_lines.extend(
            textwrap.wrap(_raw, width=112, subsequent_indent="  ", break_on_hyphens=False)
        )
lines = display_lines
# Fixed-height scrolling terminal viewport: the transcript is long,
# so a full-height canvas OOMs the encoder. Show the last VIEW_LINES
# lines like a real terminal scrolling; content is unchanged.
VIEW_LINES = 38
H = 14 + VIEW_LINES * LINE_H + 44


def color_for(line: str):
    if line.startswith("$"):
        return GREEN
    if line.startswith("#"):
        return DIM
    if "HNDL-EXPOSED" in line.split():
        return RED
    if "AT-RISK" in line.split():
        return YELLOW
    if "NOT-REACHED" in line.split():
        return CYAN
    if "MONITOR" in line.split():
        return YELLOW
    if line.startswith("Overall:"):
        return FG
    if line.startswith("exit:"):
        return RED
    return FG


def render(canvas_tmp):
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    y = 14
    for text, color in canvas_tmp[-VIEW_LINES:]:
        f = bold if text.startswith("$") else font
        d.text((14, y), text, font=f, fill=color)
        y += LINE_H
        if y > H - 30:
            break
    d.rectangle([14, H - 24, 22, H - 12], fill=GREEN)
    return img


shutil.rmtree(FRAMES_DIR, ignore_errors=True)
os.makedirs(FRAMES_DIR)

n = 0


def save(img):
    global n
    n += 1
    img.save(os.path.join(FRAMES_DIR, f"frame{n:04d}.png"))


# Title card (3s at 20 fps).
title = Image.new("RGB", (W, H), BG)
d = ImageDraw.Draw(title)
d.text((14, 120), "breakclaim - does this crypto-break claim reach your parameters?", font=bold, fill=GREEN)
d.text((14, 170), "1. init - scaffold breakclaim.json + the Anthropic claim", font=font, fill=FG)
d.text((14, 200), "2. evaluate - headline says lattice is broken; the tool says MONITOR", font=font, fill=FG)
d.text((14, 230), "3. check - one-line CI gate, exit 1 (one asset HNDL-EXPOSED)", font=font, fill=FG)
d.text((14, 260), "4. diff - baseline saved, no regression on the same claim", font=font, fill=FG)
d.text((14, 290), "5. explain mosca - X + Y > Z, per asset", font=font, fill=FG)
d.text((14, 320), "6. rank-2 claim - ML-KEM-512 AT-RISK, ML-KEM-768 NOT-REACHED", font=font, fill=FG)
d.text((14, 350), "zero-dep CLI - deterministic verdicts, no network, no LLM judge", font=font, fill=DIM)
for _ in range(40):
    save(title.copy())


# Caption card before the rank-2 evaluate (0.4s at 20 fps).
CAPTION_FRAMES = 8


def caption_card():
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    d.text((14, 120), "Same claim, two parameter sets", font=bold, fill=GREEN)
    d.text((14, 170), "A synthetic rank-2 claim reaches ML-KEM-512 (rank 2) but stays", font=font, fill=FG)
    d.text((14, 200), "below ML-KEM-768 (rank 3) on both axes: AT-RISK vs NOT-REACHED.", font=font, fill=FG)
    d.text((14, 230), "The margin is printed, not asserted.", font=font, fill=FG)
    return img


# Extra hold frames so a first-time viewer can actually read the
# summary and the gate result. Total target is ~25-30 s at 20 fps.
def extra_holds(line: str) -> int:
    if line.startswith("Overall:"):
        return 10
    if line.startswith("exit:"):
        return 6
    return 0


canvas: list[tuple[str, tuple]] = []
command_count = 0
for line in lines:
    color = color_for(line)
    # Caption card before the rank-2 evaluate, after the screen clears.
    if line.startswith("$ breakclaim evaluate claims/synthetic-mlkem512-rank2"):
        cap = caption_card()
        for _ in range(CAPTION_FRAMES):
            save(cap.copy())
    # Clear the screen at each new command (like a real `clear` between
    # demo steps). Without this the 38-line viewport scrolls on nearly
    # every frame and the GIF balloons.
    if line.startswith("$") and command_count >= 1:
        canvas = []
    if line.startswith("$"):
        command_count += 1
    # Four frames per line at 20 fps (0.2 s/line): a readable typing
    # pace that lands the ~150 display-line transcript near 30 s with
    # the holds below.
    save(render(canvas + [(line, color)]))
    save(render(canvas + [(line, color)]))
    save(render(canvas + [(line, color)]))
    save(render(canvas + [(line, color)]))
    canvas.append((line, color))
    for _ in range(extra_holds(line)):
        save(render(canvas))

out = os.path.join(ROOT, "demo", "breakclaim-demo.gif")
# Hold the final frame so the closing verdict lines stay readable.
for _ in range(40):
    save(render(canvas))
cmd = [
    "ffmpeg", "-y", "-v", "error",
    "-framerate", "20", "-i", os.path.join(FRAMES_DIR, "frame%04d.png"),
    "-vf", "split[s0][s1];[s0]palettegen=max_colors=256[p];[s1][p]paletteuse",
    out,
]
res = subprocess.run(cmd)
if res.returncode != 0:
    print("ffmpeg failed", file=sys.stderr)
    sys.exit(1)
shutil.rmtree(FRAMES_DIR, ignore_errors=True)
size = os.path.getsize(out)
print(f"GIF written: {out} ({n} frames, {n * 50 / 1000:.1f}s, {size} bytes)")
