#!/usr/bin/env python3
"""
Generate a clean, royalty-free, seamlessly looping 32-second dark-tech synth bed
(templates/music/bed.mp3) using pure Python stdlib math + FFmpeg.
Zero copyright risk, zero external samples, lightweight (~400-550 KB).
"""
import math
import subprocess
import wave
from pathlib import Path

SR = 44100
DURATION = 32.0  # 16 bars at 120 BPM (exact loop seam)
BPM = 120.0
BEAT = 60.0 / BPM


def env_smooth(x: float, attack: float = 0.01, decay: float = 0.45) -> float:
    if x < 0:
        return 0.0
    if x < attack:
        return x / attack
    return math.exp(-(x - attack) / decay)


def generate(out_mp3: Path):
    out_mp3.parent.mkdir(parents=True, exist_ok=True)
    tmp_wav = out_mp3.with_suffix(".tmp.wav")

    # Dark tech progression: Am -> F -> C -> G (4 bars each = 16 bars = 32s)
    roots = [55.0, 43.65, 65.41, 49.0]  # A1, F1, C2, G1
    arp_sets = [
        [220.0, 261.63, 329.63, 392.0],   # Am7
        [174.61, 220.0, 261.63, 329.63],  # Fmaj7
        [261.63, 329.63, 392.0, 493.88],  # Cmaj7
        [196.0, 246.94, 293.66, 392.0],   # G6
    ]

    total_samples = int(SR * DURATION)
    frames = bytearray()

    for n in range(total_samples):
        t = n / SR
        bar_idx = int(t / (BEAT * 4)) % 16
        chord_idx = (bar_idx // 4) % 4
        root = roots[chord_idx]
        arp = arp_sets[chord_idx]

        # 1. Warm sub-bass pulse (eighth-note gentle movement)
        beat_phase = (t % BEAT)
        kick_env = math.exp(-beat_phase * 7.5) * 0.20
        sub_kick = math.sin(2.0 * math.pi * (48.0 + 38.0 * math.exp(-beat_phase * 28.0)) * beat_phase) * kick_env

        bass_phase = t % (BEAT * 2.0)
        bass_env = 0.28 + 0.14 * math.sin(2.0 * math.pi * (t / (BEAT * 2.0)) - math.pi / 2)
        bass = (math.sin(2.0 * math.pi * root * t) * 0.72 + math.sin(2.0 * math.pi * root * 2.0 * t) * 0.18) * bass_env * 0.42

        # 2. Lush warm stereo pad (detuned fifths, slow breathing)
        pad_l = (
            math.sin(2.0 * math.pi * (root * 2.0 - 0.35) * t) * 0.25
            + math.sin(2.0 * math.pi * (root * 3.0 + 0.25) * t) * 0.16
            + math.sin(2.0 * math.pi * (arp[2] * 0.5) * t) * 0.12
        )
        pad_r = (
            math.sin(2.0 * math.pi * (root * 2.0 + 0.35) * t) * 0.25
            + math.sin(2.0 * math.pi * (root * 3.0 - 0.25) * t) * 0.16
            + math.sin(2.0 * math.pi * (arp[1] * 0.5) * t) * 0.12
        )
        breath = 0.52 + 0.20 * math.sin(2.0 * math.pi * (t / 8.0))
        pad_l *= breath * 0.32
        pad_r *= breath * 0.32

        # 3. Subtle cinematic 16th-note pulse arpeggio (low-key so it sits under speech)
        step_dur = BEAT * 0.5
        step_idx = int(t / step_dur)
        step_t = t - step_idx * step_dur
        note_freq = arp[(step_idx + (step_idx // 4)) % len(arp)]
        arp_amp = env_smooth(step_t, 0.008, 0.16) * (0.075 if step_idx % 2 == 0 else 0.048)
        pan = 0.5 + 0.35 * math.sin(step_idx * 1.1)
        arp_sig = math.sin(2.0 * math.pi * note_freq * t) * arp_amp

        # 4. Crisp subtle shaker/hat tick on off-beats
        off_phase = (t + BEAT * 0.5) % BEAT
        hat_env = math.exp(-off_phase * 58.0) * 0.022
        # Deterministic high-frequency metallic shimmer (no PRNG needed)
        hat = (
            math.sin(2.0 * math.pi * 6120.0 * t)
            + math.sin(2.0 * math.pi * 8340.0 * t)
            + math.sin(2.0 * math.pi * 10720.0 * t)
        ) * 0.33 * hat_env

        left = sub_kick + bass + pad_l + arp_sig * (1.0 - pan * 0.65) + hat * 0.9
        right = sub_kick + bass + pad_r + arp_sig * (0.35 + pan * 0.65) + hat * 1.0

        # Loop seam micro-crossfade guard (first/last 40ms)
        edge = 0.04
        fade = 1.0
        if t < edge:
            fade = t / edge
        elif t > DURATION - edge:
            fade = (DURATION - t) / edge

        left = max(-0.92, min(0.92, left * fade))
        right = max(-0.92, min(0.92, right * fade))

        sl = int(left * 32767)
        sr = int(right * 32767)
        frames.extend(sl.to_bytes(2, "little", signed=True))
        frames.extend(sr.to_bytes(2, "little", signed=True))

    with wave.open(str(tmp_wav), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(bytes(frames))

    # Gentle low-pass + warm mastering EQ so narrator speech pops clearly in the 1-4kHz pocket
    subprocess.run(
        [
            "ffmpeg", "-y", "-i", str(tmp_wav),
            "-af",
            "lowpass=f=3200,equalizer=f=1800:width_type=o:width=1.5:g=-4,"
            "loudnorm=I=-18:TP=-2.0:LRA=8",
            "-codec:a", "libmp3lame", "-b:a", "96k",
            str(out_mp3),
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
    )
    tmp_wav.unlink(missing_ok=True)
    print(f"[music] Generated royalty-free bed: {out_mp3} ({out_mp3.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    generate(Path("templates/music/bed.mp3"))
