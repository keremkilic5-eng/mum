/* toz.js: alevin ışığında görünen toz zerreleri ve kıvılcımlar.
   Rüzgâr savurur, alevin sıcağı yukarı çeker; odak dışında kalan zerre mercekte
   ışıklı bir yuvarlağa açılır, aleve değen yanar. */
(function () {
  'use strict';
  const MUM = window.MUM, { GLSL, OLCU, clamp, smooth, rastgele } = MUM, { kare } = GLSL;
  const N = 170, PI = Math.PI;

  MUM.Toz = class {
    constructor(M) {
      this.M = M;
      this.P = M.program('toz', kare + `
in vec4 aI0; in vec4 aI1;   // yer, parlaklık | yarıçap, kor, dönüş evresi, dönüş hızı
uniform sampler2D uDer; out vec2 vK; out vec4 vC;
void main() {
  vK = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; vC = vec4(0.); gl_Position = vec4(2., 2., 2., 1.);
  vec3 f = aI0.xyz - Kam.xyz; float z = dot(f, KamZ.xyz); if (z < .10 || aI0.w <= 0.) return;
  float coc = min(abs(z - Ilr.z) / z * Ilr.w, 1.) * .026 * Boy.y, px = aI1.x * Boy.y * .5 / (z * length(KamY.xyz)), r = max(px, .75) + coc;
  vec4 c = VP * vec4(aI0.xyz, 1.); vec2 u = c.xy / c.w * .5 + .5;
  float gor = 0.; for (int i = 0; i < 4; i++) gor += step(z - .02, textureLod(uDer, u + (vec2(i & 1, i >> 1) - .5) * r * Boy.zw, 0.).a) * .25;   // önde bir şey varsa söner
  if (gor < .01) return;
  vec3 L = mix(L0.xyz, L1.xyz, .5) - aI0.xyz; float d2 = dot(L, L), acik = max(.5 + .5 * dot(L, f) / sqrt(max(d2 * dot(f, f), 1e-6)), 0.);
  float pul = .45 + .55 * pow(abs(sin(ZAMAN * aI1.w + aI1.z)), 3.);                     // yassı zerre döndükçe parlar
  vec3 b = vec3(1., .74, .46) * L0.w / (d2 + .06) * (.30 + 1.5 * pow(acik, 4.)) * pul * (2.2 + 1.8 * smoothstep(.4, 4., Ruz.w));
  b = mix(b, vec3(9., 2.9, .55), aI1.y);
  vC = vec4(b * aI0.w * gor * min(px * px, 40.) / (r * r) * smoothstep(.10, .45, z), smoothstep(1., 4., coc));
  gl_Position = vec4(c.xy + vK * (r + .5) * 2. * Boy.zw * c.w, 0., c.w);
}`, `
in vec2 vK; in vec4 vC; layout(location = 0) out vec4 cikti;
void main() {
  float r = length(vK); if (r > 1.) discard;
  float g = mix(exp(-r * r * 3.) * 1.9 * (1. - r), smoothstep(1., .82, r) * (.72 + .5 * r * r), vC.a);
  cikti = vec4(vC.rgb * g, 1.);
}`);
      this.rnd = rastgele(77);
      this.z = Array.from({ length: N }, () => this._dog({}, true));
      this.a0 = new Float32Array(N * 4); this.a1 = new Float32Array(N * 4); this.sira = 0;
    }
    kur() {
      this.m = this.M.mesh({ aPos: { v: new Float32Array(12), n: 3 }, aI0: { v: this.a0, n: 4, bol: 1, dinamik: true }, aI1: { v: this.a1, n: 4, bol: 1, dinamik: true }, kip: this.M.gl.TRIANGLE_STRIP });
    }
    _dog(q, ilk) {
      const r = this.rnd, a = r() * 2 * PI, u = 0.25 + 2.5 * Math.sqrt(r());
      q.p = [Math.cos(a) * u, -1.1 + 2.9 * r(), Math.max(-0.85, Math.sin(a) * u)]; q.v = [0, 0, 0];
      q.omur = 7 + 12 * r(); q.yas = ilk ? r() * q.omur : 0; q.kor = 0; q.boy = 0.0036 + 0.0070 * Math.pow(r(), 2.2); q.f = r() * 40; q.h = 0.5 + 2.4 * r(); q.hafif = 0.6 + 0.4 * r();
      return q;
    }
    // fitilden saçılan kıvılcımlar
    kivilcim(n, yer, hiz) {
      const r = this.rnd;
      for (let i = 0; i < n; i++) {
        const q = this._dog(this.z[this.sira = (this.sira + 1) % N]), a = r() * 2 * PI, g = hiz * (0.4 + 0.8 * r());
        q.p = [yer[0], yer[1], yer[2]]; q.v = [Math.cos(a) * g * 0.6, g * (0.5 + 0.8 * r()), Math.sin(a) * g * 0.6];
        q.kor = 1; q.kiv = true; q.omur = 0.35 + 0.75 * r(); q.boy = 0.0032 + 0.003 * r();
      }
    }
    adim(dt, t, ruz, alev) {
      for (const q of this.z) {
        q.yas += dt;
        const { p, v, f } = q, r2 = p[0] * p[0] + p[2] * p[2];
        if (q.kiv) { // kıvılcım: atılır, yavaşlar, düşerken söner
          v[1] -= 2.6 * dt; for (let e = 0; e < 3; e++) { v[e] += ((e === 1 ? 0.25 : ruz[e] * 0.6) - v[e]) * dt * 1.6; p[e] += v[e] * dt; }
          q.kor = Math.pow(1 - clamp(q.yas / q.omur, 0, 1), 0.7);
        } else {
          const sicak = alev.can * 0.55 * Math.exp(-r2 / 0.085) * smooth(-0.15, 0.35, p[1]), k = 1 - Math.exp(-dt * 2.6);
          const hx = 0.055 * Math.sin(p[1] * 1.9 + t * 0.33 + f) + 0.035 * Math.sin(p[2] * 3.1 + t * 0.51 + f * 2) + ruz[0] * 0.55 * q.hafif;
          const hy = 0.016 + 0.040 * Math.sin(p[0] * 2.3 + t * 0.29 + f * 3) + sicak - 0.05 * Math.exp(-(r2 - 1.2) * (r2 - 1.2));
          const hz = 0.055 * Math.cos(p[1] * 1.7 + t * 0.37 + f) + 0.035 * Math.cos(p[0] * 2.9 + t * 0.47 + f * 2) + ruz[2] * 0.55 * q.hafif;
          v[0] += (hx - v[0]) * k; v[1] += (hy - v[1]) * k; v[2] += (hz - v[2]) * k;
          for (let e = 0; e < 3; e++) p[e] += v[e] * dt;
          if (r2 < 0.29 && p[1] < 0.03 && p[1] > OLCU.MUM_ALT) { const s = 0.54 / Math.sqrt(r2 + 1e-6); p[0] *= s; p[2] *= s; }
          if (p[2] < -0.90) { p[2] = -0.90; v[2] = Math.abs(v[2]); }
          if (alev.can > 0.3 && !q.kor && p[1] > 0.14 && p[1] < 0.7 && Math.hypot(p[0] - alev.L0[0], p[2] - alev.L0[2]) < 0.05) { q.kor = 1; q.omur = Math.min(q.omur, q.yas + 1.1); }
          if (q.kor) q.kor *= Math.exp(-dt * 2.4);
        }
        if (q.yas > q.omur || r2 > 11 || p[1] > 2.6 || p[1] < -1.7) { q.kiv = false; this._dog(q); }
      }
    }
    ciz(ortak, kam, t, dt, ruz, derinlik) {
      const M = this.M, a = this.a0, b = this.a1;
      this.z.forEach((q, i) => {
        const g = q.kiv ? 1 : smooth(0, 1.4, q.yas) * smooth(q.omur, q.omur - 1.4, q.yas);
        a[i * 4] = q.p[0]; a[i * 4 + 1] = q.p[1]; a[i * 4 + 2] = q.p[2]; a[i * 4 + 3] = g;
        b[i * 4] = q.boy; b[i * 4 + 1] = q.kor; b[i * 4 + 2] = q.f; b[i * 4 + 3] = q.h;
      });
      M.tampon(this.m, 'aI0', a); M.tampon(this.m, 'aI1', b);
      M.ciz(this.P, this.m, Object.assign({ uDer: derinlik }, ortak), { kar: 'tum', test: false, yazD: false, yuz: 'hic' });
    }
  };
})();
