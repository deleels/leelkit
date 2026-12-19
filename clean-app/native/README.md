# Kernel

`kernel.wasm` does the pixel and byte work of the Compress PDF tool: JPEG decoding and encoding,
the JPEG quality search, scaling, palettes, PNG row filters and zlib.

- `kernel.c`: scaling, JPEG and zlib.
- `image.c`: sample unpacking, soft masks, palettes and PNG-filtered Flate data.
- `jsimd.c`: WebAssembly SIMD versions of mozjpeg's slowest loops. They give the same bytes as the C loops they replace.
- `trellis.c`: a faster version of mozjpeg's trellis quantization with the same result.
- `build.mjs`: downloads mozjpeg 4.1.5 and libdeflate 1.22, checks their SHA-256 and compiles everything.

The built file is in `src/engines/pdf-compress/native/`. Rebuild it after a change here, with Zig 0.14.1:

```bash
node native/build.mjs <path to zig>
```

`src/engines/pdf-compress/native/kernel.ts` is the only caller.

This software is based in part on the work of the Independent JPEG Group. The licenses of
mozjpeg and libdeflate are in `licenses/`.
