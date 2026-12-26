/* geometri.js: yüzey üreteçleri ve tuvalden kabartma (dövme altın) üretimi. */
(function () {
  'use strict';
  const MUM = window.MUM, { v3, clamp } = MUM;

  class Geo {
    constructor() { this.P = []; this.N = []; this.U = []; this.I = []; }
    get n() { return this.P.length / 3; }

    // f(u, v) -> [x, y, z, a, b, c, d]; normaller komşulardan hesaplanır
    izgara(nu, nv, f, o) {
      o = o || {};
      const bas = this.n, W = nu + 1, H = nv + 1, X = new Float32Array(W * H * 7);
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const r = f(i / nu, j / nv, i, j), k = (j * W + i) * 7;
        for (let c = 0; c < 7; c++) X[k + c] = r[c] || 0;
      }
      const al = (i, j, c) => X[(j * W + i) * 7 + c], s = o.ters ? -1 : 1;
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const i0 = i > 0 ? i - 1 : o.kapali ? nu - 1 : 0, i1 = i < nu ? i + 1 : o.kapali ? 1 : nu;
        const j0 = j > 0 ? j - 1 : o.kapaliV ? nv - 1 : 0, j1 = j < nv ? j + 1 : o.kapaliV ? 1 : nv;
        const a = [al(i1, j, 0) - al(i0, j, 0), al(i1, j, 1) - al(i0, j, 1), al(i1, j, 2) - al(i0, j, 2)];
        const b = [al(i, j1, 0) - al(i, j0, 0), al(i, j1, 1) - al(i, j0, 1), al(i, j1, 2) - al(i, j0, 2)];
        let n = v3.cross(a, b), l = v3.len(n);
        if (l < 1e-12) n = o.kutup ? o.kutup(i / nu, j / nv) : [0, 0, s]; else n = [n[0] / l * s, n[1] / l * s, n[2] / l * s];
        const k = (j * W + i) * 7;
        this.P.push(X[k], X[k + 1], X[k + 2]); this.N.push(n[0], n[1], n[2]);
        this.U.push(X[k + 3], X[k + 4], X[k + 5], X[k + 6]);
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const a = bas + j * W + i, b = a + 1, c = a + W, d = c + 1;
        if (o.ters) this.I.push(a, d, b, a, c, d); else this.I.push(a, b, d, a, d, c);
      }
      return this;
    }

    // z ekseni etrafında torna; profil: [r, z, oyuk, malzeme]
    torna(prof, seg, o) {
      o = o || {};
      return this.izgara(seg, prof.length - 1, (u, v, i, j) => {
        const a = u * Math.PI * 2, q = prof[j], r = q[0] + (o.dalga ? o.dalga(a, j / (prof.length - 1), q) : 0);
        return [Math.cos(a) * r, Math.sin(a) * r, q[1], q[2] || 0, 0, q[3] || 0, a];
      }, { kapali: true, ters: true });
    }

    // yol(t) boyunca boru; r(t, fi) yarıçap; ust: referans yön
    boru(yol, seg, kenar, r, o) {
      o = o || {};
      const ust = o.ust || [0, 0, 1], e = 1 / seg;
      const nok = [], yon = [];
      for (let j = 0; j <= seg; j++) nok.push(yol(j * e));
      for (let j = 0; j <= seg; j++) {
        const a = nok[j > 0 ? j - 1 : o.kapali ? seg - 1 : 0], b = nok[j < seg ? j + 1 : o.kapali ? 1 : seg];
        const T = v3.norm(v3.sub(b, a)), d = v3.dot(T, ust);
        const B = v3.norm(v3.sub(ust, v3.mul(T, d)));
        yon.push([v3.cross(B, T), B]);
      }
      return this.izgara(kenar, seg, (u, v, i, j) => {
        const f = u * Math.PI * 2, rr = typeof r === 'function' ? r(v, f) : r, [A, B] = yon[j], c = Math.cos(f) * rr, s = Math.sin(f) * rr * (o.basik || 1);
        const P = nok[j], ek = o.u ? o.u(v, f) : [o.oyuk || 0, 0, o.mal || 0, 0];
        return [P[0] + A[0] * c + B[0] * s, P[1] + A[1] * c + B[1] * s, P[2] + A[2] * c + B[2] * s, ek[0], ek[1], ek[2], ek[3]];
      }, { kapali: true, kapaliV: !!o.kapali });
    }

    // (yarım) küre ya da elipsoit; eksen z
    kure(c, r, en, boy, o) {
      o = o || {};
      const R = Array.isArray(r) ? r : [r, r, r], ust = o.yarim ? Math.PI / 2 : Math.PI, don = o.don || 0;
      const cd = Math.cos(don), sd = Math.sin(don);
      return this.izgara(en, boy, (u, v) => {
        const a = u * Math.PI * 2, f = v * ust, x = Math.sin(f) * Math.cos(a) * R[0], y = Math.sin(f) * Math.sin(a) * R[1], z = Math.cos(f) * R[2];
        return [c[0] + x * cd - y * sd, c[1] + x * sd + y * cd, c[2] + z, o.oyukF ? o.oyukF(v) : 0, 0, o.mal || 0, o.w || 0];
      }, { kapali: true, ters: true, kutup: (u, v) => [0, 0, v < 0.5 ? 1 : -1] });
    }

    donustur(f, bas) { // konum ve normal dönüşümü: f(p) -> p, normal için aynı f doğrusal kabul edilir
      const o = f([0, 0, 0]);
      for (let i = (bas || 0) * 3; i < this.P.length; i += 3) {
        const p = f([this.P[i], this.P[i + 1], this.P[i + 2]]), n = v3.norm(v3.sub(f([this.N[i], this.N[i + 1], this.N[i + 2]]), o));
        this.P[i] = p[0]; this.P[i + 1] = p[1]; this.P[i + 2] = p[2]; this.N[i] = n[0]; this.N[i + 1] = n[1]; this.N[i + 2] = n[2];
      }
      return this;
    }
    mesh(M) {
      const n = this.n;
      const g = {
        aPos: { v: new Float32Array(this.P), n: 3 }, aNor: { v: new Float32Array(this.N), n: 3 }, aUV: { v: new Float32Array(this.U), n: 4 },
        idx: n > 65535 ? new Uint32Array(this.I) : new Uint16Array(this.I),
      };
      this.P = this.N = this.U = this.I = [];
      return M.mesh(g);
    }
  }

  /* ---------- kabartma ---------- */
  // Kenarları yumuşak bir maskeden uzaklık alanı (Felzenszwalb, alt piksel düzeltmeli)
  function edt1(f, d, v, z, n) {
    v[0] = 0; z[0] = -1e20; z[1] = 1e20;
    for (let q = 1, k = 0, s = 0; q < n; q++) {
      do { const r = v[k]; s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1);
      k++; v[k] = q; z[k] = s; z[k + 1] = 1e20;
    }
    for (let q = 0, k = 0; q < n; q++) { while (z[k + 1] < q) k++; const r = v[k], qr = q - r; d[q] = f[r] + qr * qr; }
  }
  function edt(g, w, h) {
    const m = Math.max(w, h), f = new Float64Array(m), d = new Float64Array(m), v = new Uint16Array(m), z = new Float64Array(m + 1);
    for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = g[y * w + x]; edt1(f, d, v, z, h); for (let y = 0; y < h; y++) g[y * w + x] = d[y]; }
    for (let y = 0; y < h; y++) { const o = y * w; for (let x = 0; x < w; x++) f[x] = g[o + x]; edt1(f, d, v, z, w); for (let x = 0; x < w; x++) g[o + x] = Math.sqrt(d[x]); }
  }
  // tuval -> işaretli uzaklık (içeride +)
  function uzaklik(ctx, w, h) {
    const px = ctx.getImageData(0, 0, w, h).data, ic = new Float64Array(w * h), dis = new Float64Array(w * h), I = 1e20;
    for (let i = 0; i < w * h; i++) {
      const a = px[i * 4 + 3] / 255;
      if (a === 0) { dis[i] = I; ic[i] = 0; } else if (a === 1) { dis[i] = 0; ic[i] = I; }
      else { const d = 0.5 - a; dis[i] = d > 0 ? d * d : 0; ic[i] = d < 0 ? d * d : 0; }
    }
    edt(dis, w, h); edt(ic, w, h);
    const o = new Float32Array(w * h);
    for (let i = 0; i < o.length; i++) o[i] = ic[i] - dis[i];
    return o;
  }
  function bulanik(a, w, h, r, sarX) { // iki kez kutu bulanıklığı
    const t = new Float32Array(a.length), o = new Float32Array(a);
    const kx = (x) => (sarX ? (x + w * 4) % w : clamp(x, 0, w - 1));
    for (let tur = 0; tur < 2; tur++) {
      for (let y = 0; y < h; y++) {
        let s = 0; for (let k = -r; k <= r; k++) s += o[y * w + kx(k)];
        for (let x = 0; x < w; x++) { t[y * w + x] = s / (2 * r + 1); s += o[y * w + kx(x + r + 1)] - o[y * w + kx(x - r)]; }
      }
      for (let x = 0; x < w; x++) {
        let s = 0; for (let k = -r; k <= r; k++) s += t[clamp(k, 0, h - 1) * w + x];
        for (let y = 0; y < h; y++) { o[y * w + x] = s / (2 * r + 1); s += t[clamp(y + r + 1, 0, h - 1) * w + x] - t[clamp(y - r, 0, h - 1) * w + x]; }
      }
    }
    return o;
  }
  // yükseklikten normal (rg), oyuk (b) ve maske (a)
  function paketle(H, maske, w, h, o) {
    const px = new Uint8Array(w * h * 4), B = bulanik(H, w, h, o.oyukR || 7, o.sarX), g = o.guc || 1;
    const X = (x) => (o.sarX ? (x + w) % w : clamp(x, 0, w - 1));
    for (let y = 0; y < h; y++) {
      const y0 = Math.max(0, y - 1), y1 = Math.min(h - 1, y + 1);
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        let nx = (H[y * w + X(x - 1)] - H[y * w + X(x + 1)]) * 0.5 * g, ny = (H[y0 * w + x] - H[y1 * w + x]) * 0.5 * g;
        const l = 1 / Math.sqrt(nx * nx + ny * ny + 1);
        px[i * 4] = (nx * l * 0.5 + 0.5) * 255 + 0.5; px[i * 4 + 1] = (ny * l * 0.5 + 0.5) * 255 + 0.5;
        px[i * 4 + 2] = clamp((B[i] - H[i]) * (o.oyukG || 0.12), 0, 1) * 255;
        px[i * 4 + 3] = clamp(maske(i), 0, 1) * 255;
      }
    }
    return px;
  }
  function tuval(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = x.strokeStyle = '#fff'; x.lineCap = x.lineJoin = 'round'; return x; }

  Object.assign(MUM, { Geo, kabart: { uzaklik, bulanik, paketle, tuval } });
})();
