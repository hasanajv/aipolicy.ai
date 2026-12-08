#!/usr/bin/env python3
"""Original background track for the aipolicy introduction film, synthesised from scratch (no samples, no
third-party material). Timed to the edit: reads build/film-<cut>.json (scene starts) written by render.cjs.

  python3 music.py <launch|pre> <main|short>  -> build/music-<variant>-<cut>.wav   (48 kHz stereo, about -18 LUFS)

Arrangement: soft pad (one chord per scene, changing on the cut), a light plucked arpeggio on a steady pulse,
a quiet sub bass, one soft bell on every scene change, and a resolve to the home chord on the logo.
Everything is in D major; the arpeggio uses the D major pentatonic scale, so every note is consonant over every chord.
"""
import sys, json, subprocess, re
import numpy as np
from scipy.signal import butter, sosfiltfilt, fftconvolve

variant = sys.argv[1] if len(sys.argv) > 1 else 'pre'
cut = sys.argv[2] if len(sys.argv) > 2 else 'main'
film = json.load(open(f'build/film-{variant}-{cut}.json'))
cut = f'{variant}-{cut}'
SR = 48000
TOTAL = film['total']
N = int(round(TOTAL * SR))
t_all = np.arange(N) / SR
rng = np.random.default_rng(20261201)

def hz(m): return 440.0 * 2 ** ((m - 69) / 12)
# chords as MIDI notes (root in the bass, close voicing for the pad)
CH = {
    'Bm':  (35, [59, 62, 66, 69, 73]),   # B  D  F# A  C#  (Bm9, the "problem")
    'D':   (38, [57, 62, 66, 69, 76]),   # A  D  F# A  E   (Dadd9, home)
    'G':   (31, [59, 62, 66, 67, 74]),   # B  D  F# G  D   (Gmaj7)
    'A':   (33, [57, 61, 64, 69, 74]),   # A  C# E  A  D   (Asus/add4, wants to resolve)
    'Bm7': (35, [57, 59, 62, 66, 69]),
}
PLAN = {'p1': 'Bm', 'b1': 'D', 'h1': 'G', 'h2': 'Bm7', 'h3': 'G', 'h4': 'A', 'a0': 'D',
        'd1': 'D', 'd2': 'Bm7', 'dx': 'G', 'd3': 'A', 'o1': 'Bm7', 'o2': 'G', 'o3': 'Bm', 'r1': 'D', 'r2': 'Bm7', 'r3': 'G', 'r4': 'A', 'rb': 'Bm7', 'rl': 'G',
        'n1': 'G', 'n2': 'A', 'u1': 'D', 'w1': 'G', 'ol': 'Bm7', 'ap': 'G', 'f1': 'A', 'c1': 'D'}
# a beat added later in film-beats.json gets a neutral chord until it is given its own (v4, 8 Dec 2026)
from collections import defaultdict
PLAN = defaultdict(lambda: 'G', PLAN)
PENTA = [62, 64, 66, 69, 71, 74, 76, 78, 81]          # D major pentatonic, two octaves
scenes = [(b['id'], b['start'], b['end']) for b in film['timeline']]

L = np.zeros(N); R = np.zeros(N)
def add(buf_l, buf_r, start, sig, pan=0.0):
    i = int(round(start * SR))
    if i >= N: return
    sig = sig[:N - i]
    gl, gr = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    buf_l[i:i + len(sig)] += sig * gl; buf_r[i:i + len(sig)] += sig * gr

# ---------- pad: one chord per scene, slow attack, overlapping release ----------
padL = np.zeros(N); padR = np.zeros(N)
for sid, s, e in scenes:
    root, notes = CH[PLAN[sid]]
    dur = (e - s) + 1.6
    n = int(dur * SR); t = np.arange(n) / SR
    env = np.minimum(1, t / 1.1) * np.minimum(1, np.maximum(0, (dur - t) / 1.6))
    env = np.sin(env * np.pi / 2) ** 2
    for k, m in enumerate(notes):
        f = hz(m - 12)
        for det, pan in ((-0.0025, -0.5), (0.0025, 0.5)):
            ph = rng.uniform(0, 6.28)
            sig = (np.sin(2 * np.pi * f * (1 + det) * t + ph) + 0.22 * np.sin(2 * np.pi * 2 * f * (1 + det) * t + ph * 1.7)
                   + 0.08 * np.sin(2 * np.pi * 3 * f * (1 + det) * t))
            trem = 1 + 0.06 * np.sin(2 * np.pi * (0.13 + 0.03 * k) * t + ph)
            add(padL, padR, s - 0.35 if s > 0.4 else s, sig * env * trem * (0.034 if sid == 'p1' else 0.042), pan)
    # sub bass on the root, very soft
    f = hz(root + 12)
    sig = (np.sin(2 * np.pi * f * t) + 0.3 * np.sin(2 * np.pi * 2 * f * t)) * env * 0.12
    add(padL, padR, s - 0.2 if s > 0.4 else s, sig, 0.0)

# ---------- pluck voice ----------
def pluck(m, dur=1.4, bright=0.35):
    n = int(dur * SR); t = np.arange(n) / SR; f = hz(m)
    env = (1 - np.exp(-t / 0.004)) * np.exp(-t / (dur * 0.28))
    sig = np.sin(2 * np.pi * f * t) + bright * np.exp(-t / 0.12) * np.sin(2 * np.pi * 2 * f * t) + 0.12 * np.exp(-t / 0.06) * np.sin(2 * np.pi * 3 * f * t)
    return sig * env
def bell(m, dur=3.2):
    n = int(dur * SR); t = np.arange(n) / SR; f = hz(m)
    env = (1 - np.exp(-t / 0.006)) * np.exp(-t / (dur * 0.3))
    sig = np.sin(2 * np.pi * f * t) + 0.4 * np.exp(-t / 0.5) * np.sin(2 * np.pi * 2.0 * f * t) + 0.18 * np.exp(-t / 0.25) * np.sin(2 * np.pi * 3.0 * f * t)
    return sig * env

# ---------- arpeggio on a steady pulse (96 BPM, eighth notes), density follows the film ----------
arpL = np.zeros(N); arpR = np.zeros(N)
STEP = 60 / 96 / 2
t_b1 = next(s for i, s, e in scenes if i == 'b1')
t_arms = next((s for i, s, e in scenes if i == 'a0'), t_b1)
t_end = next(s for i, s, e in scenes if i == 'c1')
t_thin = next((s for i, s, e in scenes if i == 'f1'), t_end)
def chord_at(tt):
    for sid, s, e in scenes:
        if s <= tt < e: return sid
    return scenes[-1][0]
PAT = [0, 2, 4, 2, 5, 4, 2, 3]            # indices into the scale: a gentle rise-and-fall
k = 0; tt = t_b1 + STEP * 2
while tt < t_end - 0.3:
    sid = chord_at(tt)
    dense = t_arms <= tt < t_thin
    play = dense or (k % 2 == 0)             # quarter notes in "how it works", eighths from the four arms
    if play:
        off = {'Bm7': 0, 'D': 0, 'G': 1, 'A': 1, 'Bm': 0}[PLAN[sid]]
        m = PENTA[(PAT[k % 8] + off) % len(PENTA)]
        if PLAN[sid] == 'G' and m % 12 == 4 and k % 4 == 0: m += 2      # lean on F# rather than E over G on strong steps
        vel = 0.11 * (1.0 if k % 4 == 0 else 0.72) * (0.8 if not dense else 1.0)
        add(arpL, arpR, tt, pluck(m, 1.3) * vel, -0.45 if k % 2 == 0 else 0.45)
    k += 1; tt += STEP

# ---------- soft pulse (felt more than heard) from the four arms to the close ----------
pulse = np.zeros(N)
tt = t_arms; j = 0
while tt < t_thin - 0.2:
    n = int(0.22 * SR); t = np.arange(n) / SR
    sig = np.sin(2 * np.pi * (58 + 26 * np.exp(-t / 0.03)) * t) * np.exp(-t / 0.07) * (0.10 if j % 2 == 0 else 0.055)
    i = int(tt * SR); pulse[i:i + n] += sig[:max(0, N - i)]
    tt += STEP * 2; j += 1

# ---------- one bell on every scene change; resolve on the logo ----------
belL = np.zeros(N); belR = np.zeros(N)
for idx, (sid, s, e) in enumerate(scenes):
    if idx == 0: continue
    root, notes = CH[PLAN[sid]]
    top = notes[-1] + (12 if notes[-1] < 72 else 0)
    add(belL, belR, s + 0.04, bell(top) * (0.11 if sid in ('b1', 'c1') else 0.07), 0.25 if idx % 2 else -0.25)
    if sid in ('b1', 'c1'):
        add(belL, belR, s + 0.04, bell(62 + 12) * 0.08, 0.0)
# version 2: each floor of the building lands with a soft low note; the answer in the Ask scene gets a two-note reply
for sid, s0, e0 in scenes:
    if sid in ('h1', 'h2', 'h3', 'h4', 'a0'):
        n = int(0.5 * SR); t = np.arange(n) / SR
        add(belL, belR, s0 + 0.25, np.sin(2 * np.pi * (98 + 30 * np.exp(-t / 0.04)) * t) * np.exp(-t / 0.16) * 0.11, 0.0)
    if sid == 'r4':
        add(belL, belR, s0 + 0.35, bell(81) * 0.07, -0.2); add(belL, belR, s0 + 0.35 + STEP, bell(86) * 0.07, 0.2)
# closing figure: a rising broken chord that lands on D
for i, m in enumerate([62, 66, 69, 74, 76, 81, 86]):
    add(belL, belR, t_end + 0.25 + i * STEP, pluck(m, 2.6, 0.25) * (0.1 - i * 0.006), (-0.5 + i / 6))

# ---------- space: dotted-eighth echo on the plucks, a soft reverb on everything melodic ----------
def echo(x, delay, fb=0.33, taps=4):
    y = x.copy(); d = int(delay * SR)
    for i in range(1, taps + 1):
        y[d * i:] += x[:N - d * i] * (fb ** i)
    return y
arpL = echo(arpL, STEP * 1.5); arpR = echo(arpR, STEP * 1.5 + 0.004)
ir_n = int(2.6 * SR); ir_t = np.arange(ir_n) / SR
def ir():
    x = rng.standard_normal(ir_n) * np.exp(-ir_t / 0.55) * np.minimum(1, ir_t / 0.012)
    return sosfiltfilt(butter(2, [250, 4200], 'bandpass', fs=SR, output='sos'), x) * 0.02
wetL = fftconvolve(arpL + belL + padL * 0.35, ir())[:N]; wetR = fftconvolve(arpR + belR + padR * 0.35, ir())[:N]

L = padL + arpL + belL + pulse + wetL * 0.8
R = padR + arpR + belR + pulse + wetR * 0.8

# ---------- master: remove DC and rumble, soften the top, fades, safety limit ----------
hp = butter(2, 28, 'highpass', fs=SR, output='sos'); lp = butter(2, 8500, 'lowpass', fs=SR, output='sos')
mix = np.stack([L, R], 1)
mix = sosfiltfilt(hp, mix, axis=0); mix = sosfiltfilt(lp, mix, axis=0)
fade = np.minimum(1, t_all / 1.8) * np.minimum(1, np.maximum(0, (TOTAL - 0.15 - t_all) / 2.6))
fade = np.sin(fade * np.pi / 2) ** 2
mix *= fade[:, None]
mix = np.tanh(mix * 1.2) / 1.2                       # very gentle saturation; peaks stay far below full scale
mix -= mix.mean(axis=0)

def write(path, x):
    import wave
    pcm = np.clip(x, -1, 1); pcm = (pcm * 32767).astype('<i2')
    with wave.open(path, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
def lufs(path):
    out = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', path, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
    summ = out[out.rfind('Summary:'):]
    return float(re.search(r'I:\s+(-?[\d.]+) LUFS', summ).group(1)), float(re.search(r'Peak:\s+(-?[\d.]+) dBFS', summ).group(1)), float(re.search(r'LRA:\s+(-?[\d.]+) LU', summ).group(1))

tmp = f'build/music-{cut}-raw.wav'; out = f'build/music-{cut}.wav'
write(tmp, mix)
i0, p0, _ = lufs(tmp)
gain = 10 ** ((-18.0 - i0) / 20)                     # one static gain to the target: no pumping
if p0 + (-18.0 - i0) > -1.5: gain *= 10 ** ((-1.5 - (p0 + (-18.0 - i0))) / 20)
write(out, mix * gain)
i1, p1, lra = lufs(out)
final = mix * gain
spec = np.abs(np.fft.rfft(final[:, 0] * np.hanning(N))) ** 2; fr = np.fft.rfftfreq(N, 1 / SR)
tot = spec.sum()
report = {'cut': cut, 'duration_s': round(TOTAL, 2), 'integrated_lufs': i1, 'true_peak_dbfs': p1, 'loudness_range_lu': lra,
          'sample_peak': float(np.abs(final).max()), 'dc_offset': [float(final[:, 0].mean()), float(final[:, 1].mean())],
          'energy_share_above_6kHz': float(spec[fr > 6000].sum() / tot), 'energy_share_above_10kHz': float(spec[fr > 10000].sum() / tot),
          'energy_share_below_40Hz': float(spec[fr < 40].sum() / tot), 'clipped_samples': int((np.abs(final) >= 0.999).sum())}
json.dump(report, open(f'build/music-{cut}-report.json', 'w'), indent=1); print(json.dumps(report, indent=1))
