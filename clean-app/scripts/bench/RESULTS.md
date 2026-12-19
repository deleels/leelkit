# Compress benchmark results

Corpus: deleels/pdf-compress-bench, 24 files. Scored with scripts/bench/score.py: first, middle and last page rendered at 100 DPI with poppler, lowest PSNR in dB, page count and the text of every page compared. iLovePDF sizes are the reference sizes from the task brief. Reproduce with:

```bash
npx vite-node scripts/bench/run.ts <corpus> <out>
```

| File | Original KB | Lossless KB (saved) | Recommended KB / dB | iLovePDF Rec. KB | Strong KB / dB | iLovePDF Extreme KB | Text | Pages |
|---|---|---|---|---|---|---|---|---|
| 01_photos_300dpi_q95 | 13641.9 | 13637.6 (0%), 99 dB | 353.9 / 37.19 | 365 | 116.1 / 32.6 | 154 | same | ok |
| 02_photos_200dpi_q85 | 2469.1 | 2464.8 (0%), 99 dB | 256.4 / 36.44 | 420 | 104.8 / 32.48 | 160 | same | ok |
| 03_photos_150dpi_q70_preoptimized | 833.8 | 829.5 (1%), 99 dB | 219.2 / 36.78 | 504 | 104.2 / 32.49 | 173 | same | ok |
| 04_photos_600dpi_q92 | 23533.6 | 23530.8 (0%), 99 dB | 225.7 / 36.15 | 227 | 75.2 / 32.53 | 95 | same | ok |
| 05_photos_png_lossless | 44839.5 | 29021.0 (35%), 99 dB | 232.9 / 36.52 | 291 | 100.8 / 32.23 | 116 | same | ok |
| 06_photos_grayscale | 9895.0 | 9893.1 (0%), 99 dB | 273.4 / 42.14 | 310 | 56.6 / 34.72 | 135 | same | ok |
| 07_photos_cmyk | 21906.6 | 21900.9 (0%), 99 dB | 851.8 / 43.15 | 1052 | 240.3 / 33.89 | 244 | same | ok |
| 08_scan_gray_png_300dpi | 33426.1 | 30572.2 (9%), 99 dB | 997.9 / 35.32 | 1286 | 358.6 / 27.2 | 391 | same | ok |
| 09_scan_color_jpeg_300dpi | 13076.8 | 13074.9 (0%), 99 dB | 1079.7 / 34.41 | 1224 | 383.8 / 27.18 | 411 | same | ok |
| 10_scan_bw_1bit_10pages | 995.6 | 90.8 (91%), 99 dB | 90.8 / 99 | 334 | 90.8 / 99 | 93 | same | ok |
| 11_scan_gray_jpeg_600dpi | 31657.7 | 31656.8 (0%), 99 dB | 503.4 / 35.68 | 598 | 181.5 / 27.13 | 198 | same | ok |
| 12_text_short_2pages | 1.9 | 0.9 (52%), 99 dB | 0.9 / 99 | 1.6 | 0.9 / 99 | 1.6 | same | ok |
| 13_text_long_200pages | 202.8 | 83.7 (59%), 99 dB | 83.9 / 99 | 119 | 83.7 / 99 | 119 | same | ok |
| 14_text_full_embedded_fonts | 976.4 | 42.8 (96%), 99 dB | 42.8 / 99 | 89 | 42.8 / 99 | 89 | same | ok |
| 15_text_uncompressed_streams | 27.5 | 1.1 (96%), 99 dB | 1.1 / 99 | 17 | 1.1 / 99 | 17 | same | ok |
| 16_vector_charts | 843.8 | 722.4 (14%), 99 dB | 730.1 / 99 | 739 | 722.4 / 99 | 739 | same | ok |
| 17_screenshots_png | 239.5 | 149.4 (38%), 99 dB | 78.0 / 84.01 | 136 | 52.4 / 30.51 | 104 | same | ok |
| 18_slides_16x9 | 7672.4 | 7663.3 (0%), 99 dB | 619.9 / 37.71 | 969 | 267.3 / 33.2 | 365 | same | ok |
| 19_transparent_png | 25276.6 | 17275.1 (32%), 99 dB | 266.9 / 39.86 | 331 | 125.6 / 33.74 | 129 | same | ok |
| 20_repeated_image_20pages | 672.3 | 656.2 (2%), 99 dB | 41.8 / 39.22 | 60 | 17.8 / 34.26 | 32 | same | ok |
| 21_many_small_icons | 1872.9 | 1114.4 (41%), 99 dB | 121.7 / 37.17 | 123 | 84.2 / 31.27 | 85 | same | ok |
| 22_photobook_30pages | 11236.9 | 11226.9 (0%), 99 dB | 1219.6 / 35.16 | 3121 | 566.5 / 31.27 | 1004 | same | ok |
| 23_mixed_report | 1479.1 | 1386.8 (6%), 99 dB | 121.4 / 39.71 | 210 | 56.1 / 35.31 | 99 | same | ok |
| 24_tiny_1page | 1.2 | 0.8 (29%), 99 dB | 0.8 / 99 | 1.1 | 0.8 / 99 | 1.1 | same | ok |

Note: these sizes were measured while the writer still used Zopfli for streams up to 1 to 2 MB. Zopfli is removed because @gfx/zopfli never finishes in a browser worker. Deflate level 9 makes text and vector streams about 5% larger. On a 12-page test file with images, Recommended grew from 847.8 KB to 850.8 KB.

## Kernel build against commit 26aa3d6, in Chrome

Both builds ran in turns on the same laptop, on battery power, in December 2026. Each cell has the old value, then the new one. Recommended and Strong times are the best of 2 runs, Lossless the best of 3.

| Level | Old total | New total | Speedup | Speedup per file |
|---|---|---|---|---|
| Recommended | 54.7 s | 10.7 s | 5.1x | 1.7x to 25x |
| Strong | 40.7 s | 6.9 s | 5.9x | 1.8x to 31x |
| Lossless | 25.6 s | 10.7 s | 2.4x | 1.5x to 21x |

The highest speedups are on one page text files that took under 0.1 s before. An earlier run of the same comparison gave 4.1x for Recommended and 4.6x for Strong, because the laptop's clock speed changes.

Page text and page counts match the original on every file. Image quality is within 0.01 dB of the old build, except file 17 at Strong, which is 0.03 dB better. Three Lossless files are larger than before: 08 by 9.6 KB (0.03%), 23 by 0.3 KB and 05 by 0.2 KB. Every other file is equal or smaller.

Reproduce with an old build in `<old dist>`:

```bash
node scripts/bench/browser/run.mjs <corpus> out.json --against=<old dist> --levels=recommended --repeat=2
```

| File | Recommended ms | Recommended KB | Strong ms | Strong KB | Lossless ms | Lossless KB |
|---|---|---|---|---|---|---|
| 01_photos_300dpi_q95 | 1426 / 472 | 354.0 / 353.3 | 786 / 240 | 116.2 / 115.4 | 56 / 13 | 13637.8 / 13637.7 |
| 02_photos_200dpi_q85 | 996 / 320 | 255.1 / 254.3 | 682 / 208 | 102.7 / 101.9 | 51 / 6 | 2465.0 / 2464.9 |
| 03_photos_150dpi_q70_preoptimized | 966 / 305 | 213.6 / 212.9 | 639 / 221 | 103.3 / 102.5 | 50 / 5 | 829.6 / 829.6 |
| 04_photos_600dpi_q92 | 7417 / 576 | 225.8 / 225.3 | 4668 / 392 | 75.9 / 75.4 | 57 / 16 | 23530.9 / 23530.9 |
| 05_photos_png_lossless | 1350 / 332 | 227.4 / 226.9 | 1511 / 304 | 100.8 / 100.3 | 4250 / 2161 | 29021.5 / 29021.7 |
| 06_photos_grayscale | 1118 / 258 | 273.6 / 273.2 | 574 / 129 | 56.7 / 56.3 | 58 / 9 | 9893.3 / 9893.2 |
| 07_photos_cmyk | 5334 / 704 | 856.3 / 851.8 | 6498 / 235 | 244.9 / 240.4 | 92 / 35 | 21905.5 / 21901.7 |
| 08_scan_gray_png_300dpi | 2942 / 482 | 998.0 / 997.3 | 1847 / 247 | 358.7 / 358.3 | 7875 / 2173 | 30571.3 / 30580.8 |
| 09_scan_color_jpeg_300dpi | 3080 / 626 | 1079.8 / 1079.1 | 1342 / 275 | 383.9 / 383.1 | 55 / 11 | 13075.1 / 13075.1 |
| 10_scan_bw_1bit_10pages | 3609 / 998 | 95.4 / 95.4 | 3632 / 943 | 95.4 / 95.4 | 2110 / 647 | 95.4 / 95.4 |
| 11_scan_gray_jpeg_600dpi | 6054 / 650 | 503.5 / 503.3 | 3434 / 373 | 181.7 / 181.5 | 66 / 26 | 31656.9 / 31656.9 |
| 12_text_short_2pages | 72 / 5 | 0.9 / 0.9 | 79 / 5 | 0.9 / 0.9 | 42 / 3 | 0.9 / 0.9 |
| 13_text_long_200pages | 637 / 120 | 89.4 / 86.9 | 628 / 117 | 89.4 / 86.9 | 477 / 105 | 89.4 / 86.9 |
| 14_text_full_embedded_fonts | 245 / 141 | 45.8 / 43.9 | 249 / 137 | 45.8 / 43.9 | 193 / 116 | 45.8 / 43.9 |
| 15_text_uncompressed_streams | 97 / 6 | 1.2 / 1.2 | 100 / 5 | 1.2 / 1.2 | 77 / 4 | 1.2 / 1.2 |
| 16_vector_charts | 1221 / 167 | 843.8 / 725.3 | 1224 / 167 | 843.8 / 725.3 | 791 / 144 | 843.8 / 725.3 |
| 17_screenshots_png | 5068 / 1293 | 83.0 / 75.3 | 2621 / 678 | 57.9 / 55.7 | 3328 / 2176 | 153.3 / 149.3 |
| 18_slides_16x9 | 2437 / 728 | 605.8 / 603.8 | 1109 / 350 | 265.2 / 263.2 | 86 / 13 | 7663.6 / 7663.5 |
| 19_transparent_png | 3747 / 510 | 224.7 / 224.0 | 3742 / 361 | 76.6 / 75.9 | 4774 / 2743 | 17271.8 / 17270.0 |
| 20_repeated_image_20pages | 780 / 261 | 40.6 / 40.5 | 501 / 174 | 17.8 / 17.7 | 66 / 11 | 656.4 / 656.4 |
| 21_many_small_icons | 444 / 106 | 121.9 / 120.9 | 463 / 98 | 84.4 / 79.3 | 514 / 67 | 1116.0 / 1115.1 |
| 22_photobook_30pages | 4169 / 1364 | 1194.7 / 1190.9 | 3475 / 1061 | 564.1 / 560.3 | 69 / 16 | 11227.2 / 11227.1 |
| 23_mixed_report | 1419 / 292 | 119.5 / 119.3 | 818 / 138 | 56.2 / 56.0 | 394 / 189 | 1387.1 / 1387.4 |
| 24_tiny_1page | 51 / 2 | 0.9 / 0.9 | 63 / 2 | 0.9 / 0.9 | 43 / 2 | 0.9 / 0.9 |
