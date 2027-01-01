/* =====================================================================
 * SintaksRuang — kernel WebAssembly (SIMD 128-bit) untuk ukuran VGA.
 * Hanya operasi bilangan bulat pada matriks bit graf visibilitas:
 *   vk_bfs   : BFS dari satu sel → histogram kedalaman (jumlah sel per langkah)
 *   vk_local : jumlah hubungan antar-tetangga (untuk Clustering) dan
 *              jumlah sel dalam ≤ 2 langkah (untuk Controllability)
 * Semua rumus ukuran tetap dihitung di JavaScript (worker.js, VgaTask), jadi
 * hasilnya identik dengan jalur JavaScript murni (diuji bit demi bit di
 * dev/test/algo.test.js). Kompilasi ulang: sh dev/wasm/build.sh
 * Lisensi: GPL-3.0-or-later (sama dengan aplikasi).
 * ===================================================================== */
#include <wasm_simd128.h>
typedef unsigned int u32;
typedef unsigned long long u64;

static inline u32 pc32(u32 x) { return (u32)__builtin_popcount(x); }

/* jumlah bit 1 dalam v128 (4 kata) */
static inline v128_t pc_acc(v128_t acc, v128_t v) {
  v128_t b = wasm_i8x16_popcnt(v);
  v128_t s16 = wasm_u16x8_extadd_pairwise_u8x16(b);
  return wasm_i32x4_add(acc, wasm_u32x4_extadd_pairwise_u16x8(s16));
}
static inline u32 hsum(v128_t a) {
  return wasm_i32x4_extract_lane(a, 0) + wasm_i32x4_extract_lane(a, 1) + wasm_i32x4_extract_lane(a, 2) + wasm_i32x4_extract_lane(a, 3);
}

/* BFS satu sumber s pada matriks bit M (n simpul, W kata per baris).
   lo/hi: kata pertama/terakhir yang tidak nol per baris. vis/F/N: ruang kerja W kata.
   hist[d] = jumlah simpul pada kedalaman d (d ≥ 1). Mengembalikan kedalaman terdalam
   yang benar-benar tercapai (aturan sama dengan VgaTask.bfs). */
int vk_bfs(const u32 *M, int n, int W, const int *lo, const int *hi,
           u32 *vis, u32 *F, u32 *N, double *hist, int histLen,
           int s, int maxDepth, double avgSpan, u32 lastMask) {
  for (int x = 0; x < W; x++) { vis[x] = 0; F[x] = 0; }
  int sw = s >> 5; u32 sb = 1u << (s & 31);
  vis[sw] |= sb; F[sw] |= sb;
  int fCount = 1, fLo = sw, fHi = sw, unv = n - 1, depth = 0;
  while (fCount > 0 && depth < maxDepth && unv > 0) {
    depth++;
    for (int x = 0; x < W; x++) N[x] = 0;
    double top = (double)fCount * avgSpan;
    int fs = fHi - fLo + 1;
    double bottom = (double)unv * (fs < avgSpan ? (double)fs : avgSpan) * 0.3;
    if (top <= bottom) {
      for (int w = fLo; w <= fHi; w++) {
        u32 b = F[w];
        while (b) {
          u32 t = b & (0u - b); int u = (w << 5) + __builtin_ctz(b); b ^= t;
          const u32 *row = M + (u64)u * (u64)W;
          int l = lo[u], h = hi[u], x = l;
          for (; x + 4 <= h + 1; x += 4)
            wasm_v128_store(N + x, wasm_v128_or(wasm_v128_load(N + x), wasm_v128_load(row + x)));
          for (; x <= h; x++) N[x] |= row[x];
        }
      }
    } else {
      for (int w = 0; w < W; w++) {
        u32 b = ~vis[w]; if (w == W - 1) b &= lastMask;
        while (b) {
          u32 t = b & (0u - b); int v = (w << 5) + __builtin_ctz(b); b ^= t;
          int l = lo[v] > fLo ? lo[v] : fLo, h = hi[v] < fHi ? hi[v] : fHi;
          const u32 *row = M + (u64)v * (u64)W;
          int x = l, hit = 0;
          for (; x + 4 <= h + 1; x += 4)
            if (wasm_v128_any_true(wasm_v128_and(wasm_v128_load(row + x), wasm_v128_load(F + x)))) { hit = 1; break; }
          if (!hit) for (; x <= h; x++) if (row[x] & F[x]) { hit = 1; break; }
          if (hit) N[w] |= t;
        }
      }
    }
    int cnt = 0, nLo = W, nHi = -1;
    for (int w = 0; w < W; w++) {
      u32 nb = N[w] & ~vis[w];
      N[w] = nb;
      if (nb) { vis[w] |= nb; cnt += pc32(nb); if (nLo == W) nLo = w; nHi = w; }
    }
    if (depth < histLen) hist[depth] = cnt;
    unv -= cnt; fCount = cnt; fLo = nLo; fHi = nHi;
    u32 *tmp = F; F = N; N = tmp;
  }
  return fCount > 0 ? depth : depth - 1;
}

/* Ukuran lokal sel s: out[0] = Σ_{v∈N(s)} |N(s) ∩ N(v)| (hubungan antar-tetangga, berarah),
   out[1] = |N₂(s)| = jumlah sel yang terlihat oleh minimal satu tetangga (termasuk s).
   U: ruang kerja W kata. */
void vk_local(const u32 *M, int W, const int *lo, const int *hi, int s, u32 *U, double *out) {
  const u32 *rs = M + (u64)s * (u64)W;
  int l0 = lo[s], h0 = hi[s], uLo = W, uHi = -1;
  for (int x = 0; x < W; x++) U[x] = 0;
  u64 clus = 0;
  for (int w = l0; w <= h0; w++) {
    u32 b = rs[w];
    while (b) {
      u32 t = b & (0u - b); int v = (w << 5) + __builtin_ctz(b); b ^= t;
      const u32 *rv = M + (u64)v * (u64)W;
      int vl = lo[v], vh = hi[v];
      int l = vl > l0 ? vl : l0, h = vh < h0 ? vh : h0, x = l;
      v128_t acc = wasm_i32x4_splat(0);
      for (; x + 4 <= h + 1; x += 4) acc = pc_acc(acc, wasm_v128_and(wasm_v128_load(rs + x), wasm_v128_load(rv + x)));
      u32 cc = hsum(acc);
      for (; x <= h; x++) cc += pc32(rs[x] & rv[x]);
      clus += cc;
      x = vl;
      for (; x + 4 <= vh + 1; x += 4) wasm_v128_store(U + x, wasm_v128_or(wasm_v128_load(U + x), wasm_v128_load(rv + x)));
      for (; x <= vh; x++) U[x] |= rv[x];
      if (vl < uLo) uLo = vl; if (vh > uHi) uHi = vh;
    }
  }
  u32 tot = 0;
  if (uHi >= uLo) {
    int x = uLo; v128_t acc = wasm_i32x4_splat(0);
    for (; x + 4 <= uHi + 1; x += 4) acc = pc_acc(acc, wasm_v128_load(U + x));
    tot = hsum(acc);
    for (; x <= uHi; x++) tot += pc32(U[x]);
  }
  out[0] = (double)clus; out[1] = (double)tot;
}

/* ---------------------------------------------------------------------
 * Versi kelompok: kN sumber berurutan (s0 … s0+kN−1) diproses bersama.
 * Sel bernomor berurutan bertetangga di peta, jadi tetangga/frontier mereka
 * hampir sama; setiap baris matriks dibaca dari memori sekali untuk kN sumber.
 * Hasil per sumber sama persis dengan versi satu sumber.
 * --------------------------------------------------------------------- */
void vk_local_batch(const u32 *M, int W, const int *lo, const int *hi, int s0, int kN,
                    u32 *U, int *uLo, int *uHi, double *out) {
  int ulo = W, uhi = -1;
  for (int k = 0; k < kN; k++) {
    int s = s0 + k;
    if (lo[s] < ulo) ulo = lo[s]; if (hi[s] > uhi) uhi = hi[s];
    u32 *Uk = U + (u64)k * W;
    for (int x = 0; x < W; x++) Uk[x] = 0;
    uLo[k] = W; uHi[k] = -1; out[2 * k] = 0;
  }
  for (int w = ulo; w <= uhi; w++) {
    u32 b = 0;
    for (int k = 0; k < kN; k++) b |= M[(u64)(s0 + k) * W + w];
    while (b) {
      u32 t = b & (0u - b); int v = (w << 5) + __builtin_ctz(b); b ^= t;
      const u32 *rv = M + (u64)v * (u64)W;
      int vl = lo[v], vh = hi[v];
      for (int k = 0; k < kN; k++) {
        int s = s0 + k;
        const u32 *rs = M + (u64)s * (u64)W;
        if (!(rs[w] & t)) continue;
        int l0 = lo[s], h0 = hi[s];
        int l = vl > l0 ? vl : l0, h = vh < h0 ? vh : h0, x = l;
        v128_t acc = wasm_i32x4_splat(0);
        for (; x + 4 <= h + 1; x += 4) acc = pc_acc(acc, wasm_v128_and(wasm_v128_load(rs + x), wasm_v128_load(rv + x)));
        u32 cc = hsum(acc);
        for (; x <= h; x++) cc += pc32(rs[x] & rv[x]);
        out[2 * k] += (double)cc;   /* bilangan bulat < 2^53: tepat */
        u32 *Uk = U + (u64)k * W;
        x = vl;
        for (; x + 4 <= vh + 1; x += 4) wasm_v128_store(Uk + x, wasm_v128_or(wasm_v128_load(Uk + x), wasm_v128_load(rv + x)));
        for (; x <= vh; x++) Uk[x] |= rv[x];
        if (vl < uLo[k]) uLo[k] = vl; if (vh > uHi[k]) uHi[k] = vh;
      }
    }
  }
  for (int k = 0; k < kN; k++) {
    u32 *Uk = U + (u64)k * W;
    u32 tot = 0;
    if (uHi[k] >= uLo[k]) {
      int x = uLo[k]; v128_t acc = wasm_i32x4_splat(0);
      for (; x + 4 <= uHi[k] + 1; x += 4) acc = pc_acc(acc, wasm_v128_load(Uk + x));
      tot = hsum(acc);
      for (; x <= uHi[k]; x++) tot += pc32(Uk[x]);
    }
    out[2 * k + 1] = (double)tot;
  }
}

/* st: ruang kerja int 8×kN; maxD[k] = kedalaman terdalam (aturan VgaTask.bfs). */
void vk_bfs_batch(const u32 *M, int n, int W, const int *lo, const int *hi, int s0, int kN,
                  u32 *VIS, u32 *F, u32 *N, double *hist, int histLen,
                  int maxDepth, double avgSpan, u32 lastMask, int *st, int *maxD) {
  int *fCount = st, *fLo = st + kN, *fHi = st + 2 * kN, *unv = st + 3 * kN, *done = st + 4 * kN, *td = st + 5 * kN;
  for (int k = 0; k < kN; k++) {
    u32 *V = VIS + (u64)k * W, *Fk = F + (u64)k * W;
    for (int x = 0; x < W; x++) { V[x] = 0; Fk[x] = 0; }
    int s = s0 + k, sw = s >> 5; u32 sb = 1u << (s & 31);
    V[sw] |= sb; Fk[sw] |= sb;
    fCount[k] = 1; fLo[k] = sw; fHi[k] = sw; unv[k] = n - 1; done[k] = 0;
  }
  int depth = 0, active = kN;
  while (active > 0) {
    depth++;
    int ulo = W, uhi = -1, nTD = 0;
    for (int k = 0; k < kN; k++) {
      if (done[k]) continue;
      if (!(fCount[k] > 0 && depth <= maxDepth && unv[k] > 0)) { done[k] = 1; maxD[k] = fCount[k] > 0 ? depth - 1 : depth - 2; active--; continue; }
      u32 *Nk = N + (u64)k * W;
      for (int x = 0; x < W; x++) Nk[x] = 0;
      double top = (double)fCount[k] * avgSpan;
      int fs = fHi[k] - fLo[k] + 1;
      double bottom = (double)unv[k] * (fs < avgSpan ? (double)fs : avgSpan) * 0.3;
      td[k] = top <= bottom;
      if (td[k]) { nTD++; if (fLo[k] < ulo) ulo = fLo[k]; if (fHi[k] > uhi) uhi = fHi[k]; }
    }
    if (active == 0) break;
    if (nTD > 0) {
      for (int w = ulo; w <= uhi; w++) {
        u32 b = 0;
        for (int k = 0; k < kN; k++) if (!done[k] && td[k]) b |= F[(u64)k * W + w];
        while (b) {
          u32 t = b & (0u - b); int u = (w << 5) + __builtin_ctz(b); b ^= t;
          const u32 *row = M + (u64)u * (u64)W;
          int l = lo[u], h = hi[u];
          for (int k = 0; k < kN; k++) {
            if (done[k] || !td[k] || !(F[(u64)k * W + w] & t)) continue;
            u32 *Nk = N + (u64)k * W;
            int x = l;
            for (; x + 4 <= h + 1; x += 4)
              wasm_v128_store(Nk + x, wasm_v128_or(wasm_v128_load(Nk + x), wasm_v128_load(row + x)));
            for (; x <= h; x++) Nk[x] |= row[x];
          }
        }
      }
    }
    if (nTD < active) {   /* bottom-up gabungan: baris v dibaca sekali untuk semua sumber yang belum melihat v */
      for (int w = 0; w < W; w++) {
        u32 b = 0;
        for (int k = 0; k < kN; k++) if (!done[k] && !td[k]) b |= ~VIS[(u64)k * W + w];
        if (w == W - 1) b &= lastMask;
        while (b) {
          u32 t = b & (0u - b); int v = (w << 5) + __builtin_ctz(b); b ^= t;
          const u32 *row = M + (u64)v * (u64)W;
          for (int k = 0; k < kN; k++) {
            if (done[k] || td[k] || (VIS[(u64)k * W + w] & t)) continue;
            const u32 *Fk = F + (u64)k * W;
            int fl = fLo[k], fh = fHi[k];
            int l = lo[v] > fl ? lo[v] : fl, h = hi[v] < fh ? hi[v] : fh;
            int x = l, hit = 0;
            for (; x + 4 <= h + 1; x += 4)
              if (wasm_v128_any_true(wasm_v128_and(wasm_v128_load(row + x), wasm_v128_load(Fk + x)))) { hit = 1; break; }
            if (!hit) for (; x <= h; x++) if (row[x] & Fk[x]) { hit = 1; break; }
            if (hit) N[(u64)k * W + w] |= t;
          }
        }
      }
    }
    for (int k = 0; k < kN; k++) {
      if (done[k]) continue;
      u32 *V = VIS + (u64)k * W, *Fk = F + (u64)k * W, *Nk = N + (u64)k * W;
      int cnt = 0, nLo = W, nHi = -1;
      for (int w = 0; w < W; w++) {
        u32 nb = Nk[w] & ~V[w];
        if (nb) { V[w] |= nb; cnt += pc32(nb); if (nLo == W) nLo = w; nHi = w; }
        Nk[w] = Fk[w]; Fk[w] = nb;   /* tukar: frontier baru = nb */
      }
      if (depth < histLen) hist[(u64)k * histLen + depth] = cnt;
      unv[k] -= cnt; fCount[k] = cnt; fLo[k] = nLo; fHi[k] = nHi;
    }
  }
}
