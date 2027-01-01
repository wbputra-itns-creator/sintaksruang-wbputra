#!/bin/sh
# Kompilasi kernel WebAssembly SIMD untuk ukuran VGA (clang ≥ 16 + wasm-ld).
# Hasil: dev/wasm/vgakernel.wasm (memori sendiri) dan vgakernel_shared.wasm (memori bersama antar-worker).
# Lalu jalankan node dev/build.js; base64 kedua file disematkan ke worker.js saat build.
set -e
cd "$(dirname "$0")"
F="--target=wasm32 -O3 -msimd128 -nostdlib -fno-builtin -Wl,--no-entry -Wl,--export=vk_bfs -Wl,--export=vk_local -Wl,--export=vk_local_batch -Wl,--export=vk_bfs_batch -Wl,--import-memory -Wl,--strip-all"
clang $F -Wl,--initial-memory=131072 -Wl,-z,stack-size=65536 -Wl,--max-memory=4294967296 -o vgakernel.wasm vgakernel.c
clang $F -matomics -mbulk-memory -Wl,--shared-memory -Wl,--initial-memory=131072 -Wl,-z,stack-size=65536 -Wl,--max-memory=4294967296 -o vgakernel_shared.wasm vgakernel.c
ls -l vgakernel.wasm vgakernel_shared.wasm
