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
