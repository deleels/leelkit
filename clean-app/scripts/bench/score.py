#!/usr/bin/env python3
"""Scores a compressed PDF against its original, using the benchmark method:
render first, middle and last page at 100 DPI, take the lowest PSNR and SSIM,
check the page count, and compare the extracted text of every page.
Needs poppler-utils (pdftoppm, pdftotext, pdfinfo), numpy and pillow. Dev tool only."""
import glob, json, os, subprocess, sys, tempfile
import numpy as np
from PIL import Image

def pages(p):
    out = subprocess.run(['pdfinfo', p], capture_output=True, text=True).stdout
    return int(out.split('Pages:')[1].split()[0])

def render(p, pg, d):
    pre = os.path.join(d, 'r')
    subprocess.run(['pdftoppm', '-r', '100', '-f', str(pg), '-l', str(pg), '-png', p, pre], check=True, capture_output=True)
    f = glob.glob(pre + '*.png')[0]
    a = np.asarray(Image.open(f).convert('RGB'), dtype=np.float64)
    os.remove(f)
    return a

def ssim(a, b):
    from numpy.lib.stride_tricks import sliding_window_view as sw
    x = a.mean(axis=2); y = b.mean(axis=2)
    k = 8
    if x.shape[0] < k or x.shape[1] < k: return 1.0
    X = sw(x, (k, k))[::4, ::4]; Y = sw(y, (k, k))[::4, ::4]
    mx = X.mean(axis=(2, 3)); my = Y.mean(axis=(2, 3))
    vx = X.var(axis=(2, 3)); vy = Y.var(axis=(2, 3))
    cxy = ((X - mx[..., None, None]) * (Y - my[..., None, None])).mean(axis=(2, 3))
    c1 = (0.01 * 255) ** 2; c2 = (0.03 * 255) ** 2
    s = ((2 * mx * my + c1) * (2 * cxy + c2)) / ((mx ** 2 + my ** 2 + c1) * (vx + vy + c2))
    return float(s.mean())

def text(p, n):
    return [subprocess.run(['pdftotext', '-f', str(i), '-l', str(i), '-layout', p, '-'], capture_output=True).stdout for i in range(1, n + 1)]

def score(orig, out):
    n = pages(orig); m = pages(out)
    res = {'file': os.path.basename(orig), 'orig': os.path.getsize(orig), 'out': os.path.getsize(out), 'pages_ok': n == m}
    psnr = 99.0; ss = 1.0
    with tempfile.TemporaryDirectory() as d:
        for pg in sorted({1, (n + 1) // 2, n}):
            A = render(orig, pg, d); B = render(out, pg, d)
            if A.shape != B.shape: psnr = 0; ss = 0; continue
            mse = ((A - B) ** 2).mean()
            psnr = min(psnr, 99.0 if mse == 0 else min(99.0, 10 * np.log10(255 ** 2 / mse)))
            ss = min(ss, ssim(A, B))
    res['psnr'] = round(psnr, 2); res['ssim'] = round(ss, 4)
    res['text_ok'] = n == m and text(orig, n) == text(out, n)
    return res

if __name__ == '__main__':
    print(json.dumps(score(sys.argv[1], sys.argv[2])))
