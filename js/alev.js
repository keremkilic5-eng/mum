/* alev.js: alevin fiziği, hacimsel çizimi ve sönünce çıkan duman. */
(function () {
  'use strict';
  const MUM = window.MUM, { clamp, lerp, smooth, OLCU, GLSL } = MUM;
  const N = 32, DUMAN_N = 96;

  // yumuşak, düzensiz salınım
  const oynak = (t, s) => Math.sin(t * 1.31 + s) * 0.5 + Math.sin(t * 2.17 + s * 2.3) * 0.3 + Math.sin(t * 4.73 + s * 5.1) * 0.2;

  class Alev {
    constructor(M) {
      this.M = M;
      this.ox = new Float32Array(N); this.oz = new Float32Array(N);
      this.vx = new Float32Array(N); this.vz = new Float32Array(N);
      this.t1 = new Float32Array(N); this.t2 = new Float32Array(N); this.t3 = new Float32Array(N); this.t4 = new Float32Array(N);
      this.veri = new Float32Array(N * 4);
      this.tex = M.tex({ w: N, h: 1, f: 'RGBA16F' });
      this.can = 0; this.durum = 'sonuk'; this.sayac = 0; this.kor = 0;
      this.pof = 0; this.pofV = 0; this.calk = 0.1; this.sert = 0;
      this.L = 0.66; this.boy = this.L; this.yar = 0.105;
      this.taban = [0.012, OLCU.ALEV_Y, 0.004];
      this.L0 = [0, 0.25, 0]; this.L1 = [0, 0.6, 0]; this.siddet = 0; this.uc = [0, 0.7, 0];
      this.dumanGuc = 0; this.duman = []; this._em = 0;
      this.olay = null;             // sönme ve yanma anlarını dinleyen
      const { kare, sabit, gurultu, alev, cikis } = GLSL;

      this.P = M.program('alev', kare + `
uniform vec4 uKutu; uniform float uKutuY;
out vec3 vP;
void main() {
  vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  float uz = length(uKutu.xyz - Kam.xyz);
  float s = 1. + .5 * uKutuY / max(uz, .3);
  vec3 p = uKutu.xyz + normalize(KamX.xyz) * k.x * uKutu.w * s + normalize(KamY.xyz) * k.y * uKutuY * s;
  p += (Kam.xyz - p) * .1 / max(uz, .2);
  vP = p; gl_Position = VP * vec4(p, 1.);
}`, kare + sabit + gurultu + alev + cikis + `
in vec3 vP; uniform float uUz; uniform sampler2D uDer;
void main() {
  float d = textureLod(uDer, gl_FragCoord.xy * Boy.zw, 0.).a - uUz;      // öndeki mum ağzı alevi örter
  float gor = smoothstep(-.10, -.03, d); if (gor < .01) discard;
  vec3 c = alevIz(Kam.xyz, normalize(vP - Kam.xyz), 15, ign(gl_FragCoord.xy));
  cikti = vec4(min(c, vec3(48.)) * gor, 1.);
}`);

      this.PD = M.program('duman', kare + `
layout(location = 0) in vec3 aPos; in vec4 aUV; out vec3 vP; out vec4 vU;
void main() { vP = aPos; vU = aUV; gl_Position = VP * vec4(aPos, 1.); }`, kare + gurultu + cikis + `
in vec3 vP; in vec4 vU; uniform sampler2D uDer;
void main() {
  if (textureLod(uDer, gl_FragCoord.xy * Boy.zw, 0.).a < dot(vP - Kam.xyz, KamZ.xyz) - .02) discard;
  float x = vU.x * 2. - 1.;
  float n = gur(vec3(vU.x * .35 + 3., vU.w * .55, ZAMAN * .05)).a;
  float lif = .55 + .9 * smoothstep(.35, .72, gur(vec3(vU.x * 1.1, vU.w * .42, .37)).r);
  float a = pow(max(1. - x * x, 0.), 1.7) * vU.y * lif * smoothstep(.25, .6, n + .16);
  vec3 L = mix(L0.xyz, L1.xyz, .5) - vP;
  vec3 c = vec3(.10, .125, .17) * .55 + LC.rgb * L0.w * .05 / (dot(L, L) + .12) + vec3(1., .3, .06) * vU.z;
  cikti = vec4(c * a * 1.6, 1.);
}`);
      const gl = M.gl;
      this.dv = new Float32Array(DUMAN_N * 2 * 3); this.du = new Float32Array(DUMAN_N * 2 * 4);
      this.dm = [0, 1].map(() => M.mesh({ aPos: { v: this.dv, n: 3, dinamik: true }, aUV: { v: this.du, n: 4, dinamik: true }, kip: gl.TRIANGLE_STRIP }));
      this.serit = [[], []];
    }

    yak() { if (this.durum !== 'yaniyor') { this.durum = 'yaniyor'; this.can = Math.max(this.can, 0.04); this.pofV += 2; if (this.olay) this.olay('yandi'); } }
    sondur() { if (this.durum === 'yaniyor') { this.durum = 'sonuk'; this.sayac = 0; this.kor = 1; if (this.olay) this.olay('sondu'); } }

    // rz: rüzgâr (dünya birimi / sn), t: zaman
    adim(dt, rz, t, sakin) {
      dt = Math.min(dt, 1 / 24);
      const hiz = Math.hypot(rz[0], rz[2]);
      this.sert = lerp(this.sert, hiz, 1 - Math.exp(-dt * 9));

      // can: sert rüzgâr alevi yer, sonra kendini toparlar
      if (this.durum === 'yaniyor') {
        // Telefonda parmak dar yerde gidip gelir: eşik düşüktür ama bir anlık çekişin payı sınırlıdır.
        // Kısa bir çekiş alevi yalnızca bastırır, bir saniye süren sallama söndürür.
        const tel = MUM.telefon, esik = tel ? 3.5 : 4.6, top = tel ? 2.6 : esik;
        const yedi = clamp(this.sert - esik, 0, tel ? 1.9 : 99);
        this.can += ((1 - this.can) * 2.4 * (1 - smooth(top, top + 2.4, this.sert)) - yedi * 0.74) * dt;
        this.can = clamp(this.can, 0, 1);
        this.kor = lerp(this.kor, 0.55, 1 - Math.exp(-dt * 4));
        if (this.can < 0.07 && yedi > 0) this.sondur();
      } else {
        this.can *= Math.exp(-dt * 11);
        this.sayac += dt;
        this.kor *= Math.exp(-dt * 0.55);
        if (this.sayac > 3.4 && this.otomatik !== false && this.sert < 2.5) this.yak();
      }

      // alevin nefesi: rüzgâr dürtünce boyu kısa süre salınır
      const w = 27;
      this.pofV += (-w * w * this.pof - 2 * 0.09 * w * this.pofV + (this.sert - (this._os || 0)) * 24) * dt;
      this._os = this.sert;
      this.pof = clamp(this.pof + this.pofV * dt, -0.32, 0.32);
      this.calk = lerp(this.calk, clamp((sakin ? 0.05 : 0.10) + this.sert * 0.11, 0, 0.75), 1 - Math.exp(-dt * 7));

      // Omurga: fitilden kopan her gaz parçası yükselirken rüzgârla savrulur (yarı Lagrange taşıma)
      const alt = 2, h = dt / alt;
      for (let a = 0; a < alt; a++) {
        const { ox, oz, vx, vz, t1, t2, t3, t4 } = this;
        for (let i = 1; i < N; i++) {
          const y = i / (N - 1);
          const yuks = 3.1 + 3.2 * y;                         // alev boyu / sn
          const g = clamp((y - yuks * h) * (N - 1), 0, N - 1), k = Math.floor(g), f = g - k, k1 = Math.min(k + 1, N - 1);
          const dal = this.sert * 0.32 + (sakin ? 0.05 : 0.10);
          const wx = rz[0] * (0.5 + 0.7 * y) + dal * oynak(t * 5.2 - y * 5.5, 1.7) * (0.3 + y);
          const wz = rz[2] * (0.5 + 0.7 * y) + dal * oynak(t * 4.7 - y * 5.1, 8.3) * (0.3 + y);
          const px = lerp(vx[k], vx[k1], f), pz = lerp(vz[k], vz[k1], f);
          const s = 1 - Math.exp(-h * 15);
          t3[i] = px + (wx - px) * s; t4[i] = pz + (wz - pz) * s;
          t1[i] = lerp(ox[k], ox[k1], f) + t3[i] * h; t2[i] = lerp(oz[k], oz[k1], f) + t4[i] * h;
        }
        t1[0] = t2[0] = t3[0] = t4[0] = 0;
        ox.set(t1); oz.set(t2); vx.set(t3); vz.set(t4);
      }
      // savrulan alev kısalır; toplam uzunluğu korunur
      const L = this.L * Math.pow(this.can, 0.6) * (1 + this.pof * 0.55 + (sakin ? 0.008 : 0.018) * oynak(t * 3.1, 4)) * (1 - 0.22 * smooth(1.5, 6, this.sert));
      const sx = this.ox[N - 1], sz = this.oz[N - 1], sav = Math.hypot(sx, sz), enCok = 0.92 * L;
      const kis = sav > enCok ? enCok / sav : 1;
      this.boy = Math.max(0.02, Math.sqrt(Math.max(L * L - Math.min(sav, enCok) ** 2 * 0.85, L * L * 0.12)));
      this.yar = 0.108 * Math.pow(Math.max(this.can, 0.02), 0.45) * (1 - 0.35 * this.pof) * (1 + 0.12 * smooth(1, 5, this.sert));

      const v = this.veri;
      let mx = 0;
      for (let i = 0; i < N; i++) {
        const y = i / (N - 1);
        v[i * 4] = this.ox[i] * kis; v[i * 4 + 1] = this.oz[i] * kis;
        v[i * 4 + 2] = 1 + 0.10 * this.calk * oynak(t * 11 - y * 9, 3) * y; v[i * 4 + 3] = 1;
        mx = Math.max(mx, Math.hypot(v[i * 4], v[i * 4 + 1]));
      }
      this.sav = mx;
      this.M.guncelle(this.tex, v, this.M.gl.FLOAT);

      const T = this.taban, nokta = (y) => { const i = y * (N - 1) | 0; return [T[0] + v[i * 4], T[1] + this.boy * y, T[2] + v[i * 4 + 1]]; };
      this.L0 = nokta(0.26); this.L1 = nokta(0.78); this.uc = nokta(1);
      this.siddet = 3.3 * Math.pow(this.can, 1.15) * (1 + 0.30 * this.pof + (sakin ? 0.012 : 0.035) * oynak(t * 7.3, 2)) * (1 - 0.16 * smooth(1.2, 6, this.sert));

      this._duman(dt, rz, t);
    }

    _duman(dt, rz, t) {
      let guc = 0;
      if (this.durum !== 'yaniyor') guc = smooth(0.02, 0.12, this.sayac) * (1 - smooth(1.4, 3.1, this.sayac));
      else guc = smooth(2.2, 5, this.sert) * 0.28 * this.can;     // rüzgârda is yapar
      this._em += dt;
      const bas = this.durum === 'yaniyor' ? this.uc : [this.taban[0] + 0.03, 0.185, this.taban[2]];
      if (this._em > 1 / 45) {
        this._em = 0;
        this.serit.forEach((s, j) => {
          s.unshift({ p: [bas[0] + (j ? 0.006 : -0.006), bas[1], bas[2]], v: [0, 0.55, 0], yas: 0, g: guc * (j ? 0.6 : 1), f: j * 2.1, s: (this._sn = (this._sn || 0) + 0.02) });
          if (s.length > DUMAN_N) s.pop();
        });
      }
      let var_ = 0;
      for (const s of this.serit) for (const q of s) {
        q.yas += dt; var_ = Math.max(var_, q.g * Math.exp(-q.yas * 0.8));
        const k = 1 - Math.exp(-dt * 3.2), y = q.p[1], gen = smooth(0.1, 1.1, q.yas);
        const wx = rz[0] * 0.55 + gen * 0.34 * (oynak(t * 1.9 + y * 4.6 + q.f, 1) + 0.5 * oynak(t * 3.1 + y * 11 + q.f, 6));
        const wz = rz[2] * 0.55 + gen * 0.30 * (oynak(t * 1.7 + y * 4.1 + q.f, 5) + 0.5 * oynak(t * 2.7 + y * 10 + q.f, 2));
        q.v[0] += (wx - q.v[0]) * k; q.v[2] += (wz - q.v[2]) * k; q.v[1] += ((0.82 - 0.16 * q.yas) - q.v[1]) * k;
        for (let i = 0; i < 3; i++) q.p[i] += q.v[i] * dt;
      }
      this.dumanGuc = var_;
    }

    uniform() {
      return { uOmurga: this.tex, uAlev: [this.taban[0], this.taban[1], this.taban[2], this.boy], uAlev2: [this.yar, this.calk, this._t || 0, this.durum === 'yaniyor' || this.can > 0.01 ? smooth(0.0, 0.25, this.can) : 0] };
    }

    ciz(ortak, kam, t, derinlik) {
      this._t = t;
      const M = this.M, gl = M.gl;
      ortak = Object.assign({ uDer: derinlik }, ortak);
      if (this.can > 0.012) {
        const o = N >> 1, c = [this.taban[0] + this.veri[o * 4], this.taban[1] + this.boy * 0.5, this.taban[2] + this.veri[o * 4 + 1]];
        const uz = MUM.v3.dot(MUM.v3.sub(c, kam.p), kam.z);
        this.dortgen = this.dortgen || M.mesh({ aPos: { v: new Float32Array(12), n: 3 }, kip: gl.TRIANGLE_STRIP });
        M.ciz(this.P, this.dortgen, Object.assign({ uKutu: [...c, this.yar * 2.4 + this.sav + 0.05], uKutuY: this.boy * 0.6 + this.yar + 0.04, uUz: uz }, ortak, this.uniform()),
          { kar: 'tum', test: false, yazD: false, yuz: 'hic' });
      }
      if (this.dumanGuc > 0.004) this.serit.forEach((s, j) => {
        if (s.length < 4) return;
        const { dv, du } = this, n = s.length - 1;
        // rüzgâr aniden dönünce oluşan köşeleri yumuşat
        let P = s.map((q) => q.p);
        for (let k = 0; k < 6; k++) P = P.map((p, i) => (i === 0 || i === n ? p : [0, 1, 2].map((e) => (P[i - 1][e] + 2 * p[e] + P[i + 1][e]) / 4)));
        for (let i = 0; i < DUMAN_N; i++) {
          const j0 = Math.min(i, n), q = s[j0], p = P[j0], d = MUM.v3.sub(P[Math.min(i + 1, n)], P[Math.max(0, j0 - 1)]), g = MUM.v3.sub(p, kam.p);
          const yan = MUM.v3.norm(MUM.v3.cross(d, g));
          const en = 0.008 + 0.085 * Math.pow(q.yas, 1.15);
          const al = i >= s.length ? 0 : q.g * smooth(0, 0.05, q.yas) * Math.exp(-q.yas * 1.05) * 0.85 / (1 + q.yas * 1.4);
          const sicak = this.durum === 'yaniyor' ? 0 : 0.5 * Math.exp(-q.yas * 16) * this.kor;
          for (let k = 0; k < 2; k++) {
            const o = (i * 2 + k), e = k ? 1 : -1;
            dv[o * 3] = p[0] + yan[0] * en * e; dv[o * 3 + 1] = p[1] + yan[1] * en * e; dv[o * 3 + 2] = p[2] + yan[2] * en * e;
            du[o * 4] = k; du[o * 4 + 1] = al; du[o * 4 + 2] = sicak; du[o * 4 + 3] = q.s;
          }
        }
        M.tampon(this.dm[j], 'aPos', dv); M.tampon(this.dm[j], 'aUV', du);
        M.ciz(this.PD, this.dm[j], ortak, { kar: 'tum', test: false, yazD: false, yuz: 'hic' });
      });
    }
  }
  MUM.Alev = Alev;
})();
