#pragma once
#include <math.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <wasm_simd128.h>

#define EXPORT(name) __attribute__((export_name(#name)))

uint8_t *k_zlib_pack(const uint8_t *in, size_t n, int level, size_t *len);
