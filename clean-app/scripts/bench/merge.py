#!/usr/bin/env python3
"""Merges results.json files from several bench runs into one Markdown table.
Usage: merge.py OUT.md DIR [DIR...]"""
import json, os, sys

# iLovePDF reference sizes in KB: Recommended, Extreme, Less (from the task brief).
ILOVE = {'01': (365, 154), '02': (420, 160), '03': (504, 173), '04': (227, 95), '05': (291, 116), '06': (310, 135),
         '07': (1052, 244), '08': (1286, 391), '09': (1224, 411), '10': (334, 93), '11': (598, 198), '12': (1.6, 1.6),
         '13': (119, 119), '14': (89, 89), '15': (17, 17), '16': (739, 739), '17': (136, 104), '18': (969, 365),
         '19': (331, 129), '20': (60, 32), '21': (123, 85), '22': (3121, 1004), '23': (210, 99), '24': (1.1, 1.1)}

rows = []
for d in sys.argv[2:]:
    rows += json.load(open(os.path.join(d, 'results.json')))
rows.sort(key=lambda r: r['file'])
by = {}
for r in rows:
    by.setdefault(r['file'], {})[r['level']] = r

def kb(b): return round(b / 1024, 1)
out = ['| File | Original KB | Lossless KB (saved) | Recommended KB / dB | iLovePDF Rec. KB | Strong KB / dB | iLovePDF Extreme KB | Text | Pages |',
       '|---|---|---|---|---|---|---|---|---|']
for f, lv in by.items():
    i = f[:2]
    L, R, S = lv.get('lossless'), lv.get('recommended'), lv.get('strong')
    orig = L['orig']
    saved = round(100 * (1 - L['out'] / orig))
    ok = all(x.get('text_ok') for x in (L, R, S))
    pg = all(x.get('pages_ok') for x in (L, R, S))
    mark = lambda r, ref: ('' if kb(r['out']) <= ref else ' (over)')
    out.append(f"| {f[:-4]} | {kb(orig)} | {kb(L['out'])} ({saved}%), {L['psnr']} dB | {kb(R['out'])} / {R['psnr']}{mark(R, ILOVE[i][0])} | {ILOVE[i][0]} "
               f"| {kb(S['out'])} / {S['psnr']}{mark(S, ILOVE[i][1])} | {ILOVE[i][1]} | {'same' if ok else 'CHANGED'} | {'ok' if pg else 'WRONG'} |")
open(sys.argv[1], 'w').write('\n'.join(out) + '\n')
print('\n'.join(out))
