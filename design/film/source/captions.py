#!/usr/bin/env python3
"""Writes the WebVTT captions of both variants and both cuts from the film's own on-screen text
(build/film-<variant>-<cut>.json), so captions always match the screen word for word. One cue per card."""
import json, os

def ts(t):
    return f"{int(t // 3600):02d}:{int(t % 3600 // 60):02d}:{t % 60:06.3f}"

for variant, name in (('launch', 'launch'), ('pre', 'prelaunch')):
    os.makedirs(name, exist_ok=True)
    for cut, out in (('main', f'{name}/captions-{name}.vtt'), ('short', f'{name}/captions-{name}-60s.vtt')):
        f = json.load(open(f'build/film-{variant}-{cut}.json'))
        o = ['WEBVTT', '', 'NOTE aipolicy introduction film. Captions repeat the on-screen text exactly.', '']
        for i, b in enumerate(f['texts'], 1):
            lines = [t for c, t in b['lines'] if c in ('h', 's', 'tag', 'sub', 'url', 'logo')]
            o += [str(i), f"{ts(b['start'] + 0.2)} --> {ts(b['end'] - 0.1)}", *lines, '']
        open(out, 'w').write('\n'.join(o))
        print(out, len(f['texts']), 'cues')
