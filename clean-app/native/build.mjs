// Builds src/engines/pdf-compress/native/kernel.wasm from kernel.c, mozjpeg and libdeflate.
// Only needed after a change here; the built file is in the repository.
// Usage: node native/build.mjs <path to zig 0.14.1> [work-dir]
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [zig, work = join(tmpdir(), 'leelkit-native')] = process.argv.slice(2);
const here = import.meta.dirname;
const out = join(here, '../src/engines/pdf-compress/native/kernel.wasm');
const SOURCES = [
  { dir: 'mozjpeg-4.1.5', url: 'https://github.com/mozilla/mozjpeg/archive/refs/tags/v4.1.5.tar.gz', sha256: '9fcbb7171f6ac383f5b391175d6fb3acde5e64c4c4727274eade84ed0998fcc1' },
  { dir: 'libdeflate-1.22', url: 'https://github.com/ebiggers/libdeflate/archive/refs/tags/v1.22.tar.gz', sha256: '7f343c7bf2ba46e774d8a632bf073235e1fd27723ef0a12a90f8947b7fe851d6' }
];

mkdirSync(work, { recursive: true });
for (const { dir, url, sha256 } of SOURCES) {
  if (existsSync(join(work, dir))) continue;
  const tgz = Buffer.from(await (await fetch(url)).arrayBuffer());
  const got = createHash('sha256').update(tgz).digest('hex');
  if (got !== sha256) throw new Error(`${url}: SHA-256 is ${got}, expected ${sha256}`);
  writeFileSync(join(work, `${dir}.tgz`), tgz);
  execFileSync('tar', ['xzf', `${dir}.tgz`], { cwd: work });
}

const moz = join(work, 'mozjpeg-4.1.5');
const deflate = join(work, 'libdeflate-1.22');
const config = join(work, 'config');
mkdirSync(config, { recursive: true });
writeFileSync(join(config, 'jconfig.h'), `#define JPEG_LIB_VERSION 62
#define LIBJPEG_TURBO_VERSION 4.1.5
#define LIBJPEG_TURBO_VERSION_NUMBER 4001005
#define MEM_SRCDST_SUPPORTED 1
#define WITH_SIMD 1
#define BITS_IN_JSAMPLE 8
#define NO_GETENV 1
`);
writeFileSync(join(config, 'jconfigint.h'), `#define BUILD "leelkit"
#undef inline
#define INLINE __inline__ __attribute__((always_inline))
#define THREAD_LOCAL
#define PACKAGE_NAME "mozjpeg"
#define VERSION "4.1.5"
#define SIZEOF_SIZE_T 4
#define HAVE_BUILTIN_CTZL 1
#define FALLTHROUGH
`);
writeFileSync(join(config, 'jversion.h'), '#define JVERSION "8d"\n#define JCOPYRIGHT "mozjpeg"\n#define JCOPYRIGHT_SHORT "mozjpeg"\n');

// native/trellis.c replaces this function, so mozjpeg's version gets another name.
const dctmgr = join(work, 'jcdctmgr.c');
writeFileSync(dctmgr, '#define quantize_trellis mozjpeg_quantize_trellis\n#include "mozjpeg-4.1.5/jcdctmgr.c"\n');

// A 64-bit bit buffer, which mozjpeg only picks by itself for 64-bit pointers.
const huff = ['jdhuff', 'jdphuff'].map((f) => {
  const path = join(work, `${f}.c`);
  writeFileSync(path, `#include <stdio.h>\n#include <stdlib.h>\n#include <string.h>\n#define __x86_64__ 1\n#define __ILP32__ 1\n#include "mozjpeg-4.1.5/${f}.c"\n`);
  return path;
});

const jpeg = ('jcapimin jcapistd jccoefct jccolor jcext jchuff jcinit jcmainct jcmarker jcmaster jcomapi jcparam jcphuff jcprepct ' +
  'jcsample jctrans jdapimin jdapistd jdatadst jdatasrc jdcoefct jdcolor jddctmgr jdinput jdmainct jdmarker jdmaster jdmerge ' +
  'jdpostct jdsample jdtrans jerror jfdctflt jfdctfst jfdctint jidctflt jidctfst jidctint jidctred jquant1 jquant2 jutils ' +
  'jmemmgr jmemnobs').split(' ').map((f) => join(moz, `${f}.c`));
const zlib = ['utils', 'adler32', 'deflate_compress', 'deflate_decompress', 'zlib_compress', 'zlib_decompress'].map((f) => join(deflate, 'lib', `${f}.c`));
const own = readdirSync(here).filter((f) => f.endsWith('.c')).map((f) => join(here, f));
mkdirSync(join(out, '..'), { recursive: true });
execFileSync(zig, [
  'cc', '-target', 'wasm32-wasi', '-mcpu=generic+simd128+bulk_memory+nontrapping_fptoint+sign_ext', '-O3', '-flto', '-DNDEBUG', '-fno-sanitize=all', '-w', '-mexec-model=reactor',
  `-I${config}`, `-I${moz}`, `-I${deflate}`, `-I${work}`, ...own, dctmgr, ...huff, ...jpeg, ...zlib,
  '-Wl,--gc-sections', '-Wl,--strip-all', '-Wl,-z,stack-size=1048576', '-o', out, ...process.argv.slice(4)
], { stdio: 'inherit' });
const bytes = readFileSync(out);
const mod = new WebAssembly.Module(bytes);
console.log(`${out}: ${bytes.length} bytes`);
console.log('exports', WebAssembly.Module.exports(mod).map((e) => e.name).join(' '));
console.log('imports', WebAssembly.Module.imports(mod).map((e) => `${e.module}.${e.name}`).join(' '));
