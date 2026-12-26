/* mum.js: balmumu gövde, fitil ve yandan akan damlalar. */
(function () {
  'use strict';
  const MUM = window.MUM, { Geo, OLCU, GLSL, rastgele, lerp, clamp, smooth, kabart } = MUM;
  const { kare, sabit, gurultu, isik, cikis } = GLSL, PI = Math.PI;
  const DAMLA = 7;

  const acf = (a, b) => { let d = (a - b) % (2 * PI); if (d > PI) d -= 2 * PI; if (d < -PI) d += 2 * PI; return d; };
  const dal = (a, l) => l.reduce((s, [k, g, f]) => s + g * Math.cos(k * a + f), 0);
  const gau = (x, s) => Math.exp(-(x * x) / (s * s));
  const AGIZ1 = 2.02, AGIZ2 = 0.52;             // mumun taştığı iki alçak yer (öne bakıyor)

  const agizY = (a) => Math.max(0.011, 0.050 + dal(a, [[2, 0.010, 1.1], [3, 0.009, 4.2], [5, 0.006, 2.0], [9, 0.003, 0.7]]) - 0.050 * gau(acf(a, AGIZ1), 0.22) - 0.038 * gau(acf(a, AGIZ2), 0.17));
  const icR = (a) => 0.445 + dal(a, [[2, 0.006, 0.3], [3, 0.007, 2.2], [7, 0.003, 1.0]]) + 0.026 * gau(acf(a, AGIZ1), 0.20) + 0.018 * gau(acf(a, AGIZ2), 0.15);
  const disR = (a, y) => 0.5 + dal(a, [[2, 0.005, 2.0], [3, 0.004, 0.4], [5, 0.0025, 1.4]]) + 0.004 * Math.sin(y * 5.1 + 1.0) * Math.sin(a * 2 + y * 2.0) + 0.010 * smooth(-0.35, -1.5, y);

  // balmumu görünümü: hem gövde hem havuzun kıyısı kullanır
  const balmumu = `
vec3 balmumuBoya(vec3 P, vec3 N, vec3 V, float kalin, float oyuk, float puruz) {
  vec3 alb = vec3(.92, .83, .66);
  float I = L0.w;
  vec3 d, s; alevIsigi(P, N, V, vec3(.045), puruz, d, s);
  float dT = max(0., .030 - P.y);
  // ışık mumun ağzından girer, gövdede yayılırken önce maviyi, sonra yeşili yitirir
  vec3 ic = .34 * exp(-dT * vec3(7., 11., 19.)) + .20 * exp(-dT * vec3(1.9, 3.7, 8.6)) + vec3(.021, .0056, .0013) * exp(-dT * .8);
  vec2 eg = mix(L0.xz, L1.xz, .7);
  ic *= 1. + 2.4 * dot(normalize(P.xz + 1e-4), eg) * exp(-dT * 2.2);
  ic *= exp(-kalin * vec3(4., 8., 15.));
  float n = gur(P * vec3(1.5, .8, 1.5) + 7.).a; ic *= .80 + .4 * n;
  float nv = sat(dot(N, V)); ic *= mix(1.30, 1., nv);
  vec3 c = alb * d * .30 / (1. + max(d.r, d.g) * .10) + ic * LC.rgb * vec3(1.05, 1.02, .95) * I;
  c += alb * ortam(N, 1.) * (1. - .75 * oyuk) * .16;
  c *= 1. - .45 * oyuk;
  return c + s * 1.2 + ortamYansi(N, V, vec3(.045), puruz) * (1. - oyuk);
}
`;
  GLSL.balmumu = balmumu;

  const damlaGL = `
uniform vec4 uDamla[${DAMLA}];   // açı, baş y, yarı en, kalınlık
uniform vec4 uDamla2[${DAMLA}];  // üst y, iz kalınlığı, tohum, tazelik
float gTaze;                    // son çağrıda bulunan tazelik: 1 erimiş ve berrak, 0 donmuş
float damlaH(float a, float y) {
  float h = 0.; gTaze = 0.;
  for (int i = 0; i < ${DAMLA}; i++) {
    vec4 d = uDamla[i]; if (d.w <= 0.) continue; vec4 e = uDamla2[i];
    float da = a - d.x - .030 * sin(y * 7. + e.z) - .018 * sin(y * 17. + e.z * 2.3);
    da = mod(da + PI, 2. * PI) - PI;
    float x = da * MUM_R, dy = y - d.y;
    // iz: yukarı doğru incelen ince akıntı
    float w = d.z * (.62 + .16 * sin(y * 23. + e.z)), q = x / w;
    float iz = e.y * exp(-q * q * 1.4) * smoothstep(-.02, .05, dy) * smoothstep(e.x + .03, e.x - .05, y);
    // baş: yer çekimiyle dolgunlaşan damla
    vec2 b = vec2(x / d.z, dy / (dy > 0. ? d.z * 2.7 : d.z * 1.25));
    float bs = d.w * sqrt(max(0., 1. - dot(b, b)));
    float k = .006, m = max(k - abs(iz - bs), 0.) / k;
    h += max(iz, bs) + m * m * k * .25; gTaze = max(gTaze, smoothstep(.0015, .009, max(iz, bs)) * e.w * exp(-max(dy, 0.) * 2.6));
  }
  return h;
}
`;

  MUM.Mum = class {
    constructor(M) {
      this.M = M;
      const bas = kare + sabit + gurultu + isik + cikis + balmumu;
      this.PG = M.program('govde', kare + sabit + damlaGL + `
layout(location = 0) in vec3 aPos; in vec3 aNor; in vec4 aUV;
out vec3 vP, vN; out vec4 vU;
void main() {
  float h = aUV.y < .9 ? damlaH(aUV.x, aPos.y) * smoothstep(.9, .84, aUV.y) : 0.;
  vP = aPos + vec3(cos(aUV.x), 0., sin(aUV.x)) * h; vN = aNor; vU = vec4(aUV.xyz + vec3(0., 0., h), aUV.w);
  gl_Position = VP * vec4(vP, 1.);
}`, bas + damlaGL + `
in vec3 vP, vN; in vec4 vU;
void main() {
  vec3 V = normalize(Kam.xyz - vP), N = normalize(vN);
  float a = atan(vP.z, vP.x), taze = 0., eri = 0., h = 0.;
  float kat = smoothstep(.90, .84, vU.y) * smoothstep(.15, .60, dot(N, vec3(cos(a), 0., sin(a))));   // ağzın üstünde damla yok
  if (kat > .01 && vP.y < .06) {
    float e = .005; h = damlaH(a, vP.y); eri = gTaze * kat;
    float hx = damlaH(a + e / MUM_R, vP.y), hy = damlaH(a, vP.y + e);
    vec3 T = vec3(-sin(a), 0., cos(a)), R = vec3(cos(a), 0., sin(a));
    N = normalize(N - (T * (hx - h) + vec3(0., 1., 0.) * (hy - h)) / e * dot(N, R) * kat);
    taze = smoothstep(.001, .010, h) * kat;
  }
  vec3 g = gur(vP * vec3(2.1, 1.4, 2.1)).rgb - .5, i = gur(vP * 8.).rgb - .5;
  N = normalize(N + g * .10 * (1. - taze) + i * .045 * (1. - taze));
  float puruz = mix(mix(.46, .30, smoothstep(.0, .03, vU.z)), .13, taze);
  puruz = mix(puruz, .16, smoothstep(-.02, .02, vP.y));     // ağız hâlâ ıslak
  vec3 c = balmumuBoya(vP, N, V, vU.z, vU.w, puruz);
  if (eri > .01) { // erimiş mum berraktır: altındaki balmumunu bala boyar, alt ucunda ışığı toplar, ıslak parlar
    vec3 R = reflect(-V, N), A = LC.rgb * L0.w; float in_ = max(.03 - vP.y, 0.);
    vec3 m = c * exp(-h * vec3(2., 12., 42.)) * 1.2 + A * vec3(1., .47, .10) * .26 * pow(sat(.50 - N.y * .95), 2.2) * exp(-in_ * vec3(.9, 1.5, 3.));
    m += A * vec3(1., .90, .74) * (1.5 * pow(sat(dot(R, vec3(-.448, .339, .827))), 170.) + .075 * pow(sat(dot(R, vec3(.600, .350, .719))), 14.));
    c = mix(c, m, eri);
  }
  yaz(c, vP);
}`);

      this.PF = M.program('fitil', kare + `
layout(location = 0) in vec3 aPos; in vec3 aNor; in vec4 aUV; out vec3 vP, vN; out vec4 vU;
void main() { vP = aPos; vN = aNor; vU = aUV; gl_Position = VP * vec4(aPos, 1.); }`, bas + `
in vec3 vP, vN; in vec4 vU;
void main() {
  vec3 V = normalize(Kam.xyz - vP), N = normalize(vN);
  float n = gur(vec3(vU.x * 1.0, vU.y * 1.4, .2)).a, orgu = sin(vU.x * 18.85 + vU.y * 60.);
  N = normalize(N + (gur(vP * 11.).rgb - .5) * .7);
  vec3 a = mix(vec3(.55, .42, .28), vec3(.018, .014, .012), smoothstep(.10, .42, vU.y + (n - .5) * .3));
  vec3 L = L1.xyz - vP; float E = L0.w / (dot(L, L) + .25);
  vec3 c = a * LC.rgb * E * (.16 + .12 * orgu) + a * ortam(N, 1.);
  c += LC.rgb * L0.w * .10 * smoothstep(.45, .1, vU.y);                  // dipteki yağ ışığı taşır
  float k = smoothstep(.80, 1.02, vU.y + (n - .5) * .22);
  float nefes = .75 + .25 * sin(ZAMAN * 5. + n * 20.);
  c += mix(vec3(1.4, .07, .002), vec3(9., 2.6, .42), k * k) * k * L1.w * nefes * (.35 + 1.3 * n);
  yaz(c, vP);
}`);
      this.damlalar = []; this.u1 = new Float32Array(DAMLA * 4); this.u2 = new Float32Array(DAMLA * 4);
      this.rnd = rastgele(91); this._bek = 2.4;
    }

    kur() {
      const rnd = rastgele(29), Y0 = OLCU.MUM_ALT;
      /* donmuş akıntılar: ağızdan aşağı, kimi yolda kalmış, kimi tabağa ulaşmış */
      const D = [];
      const ekle = (a, uz, en, kal) => D.push({ a, uz, en, kal, f: rnd() * 6, g: 0.012 + rnd() * 0.03, r: agizY(a) });
      for (const [m, l] of [[AGIZ1, [[0, 1.55, 0.062, 0.042], [-0.17, 0.95, 0.046, 0.034], [0.16, 1.22, 0.050, 0.036], [0.31, 0.52, 0.036, 0.028], [-0.31, 0.38, 0.034, 0.024]]], [AGIZ2, [[0, 1.12, 0.056, 0.040], [-0.15, 0.60, 0.040, 0.030], [0.15, 1.55, 0.044, 0.032]]]])
        for (const [da, uz, en, kal] of l) ekle(m + da, uz, en, kal);
      for (let i = 0; i < 15; i++) {
        const a = (i + 0.5 + (rnd() - 0.5) * 0.8) / 15 * 2 * PI;
        if (Math.abs(acf(a, AGIZ1)) < 0.36 || Math.abs(acf(a, AGIZ2)) < 0.24) continue;
        ekle(a, 0.16 + Math.pow(rnd(), 1.6) * 1.05, 0.026 + rnd() * 0.024, 0.018 + rnd() * 0.016);
      }
      const smax = (a, b, k) => { const m = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + m * m * k * 0.25; };
      const yuk = (a, y) => {
        let h = 0;
        for (const d of D) {
          const yb = d.r - d.uz, r = d.en * 1.35;
          if (y < yb - r * 0.4) continue;
          const x = acf(a, d.a + d.g * Math.sin(y * 6 + d.f) + d.g * 0.5 * Math.sin(y * 14 + d.f * 2)) * 0.5;
          if (Math.abs(x) > 0.12) continue;
          const u = clamp((d.r - y) / d.uz, 0, 1);
          const bas = gau(y - (yb + r * 0.9), r * 1.5);                         // uçtaki dolgun damla
          const w = d.en * (0.72 + 0.14 * Math.sin(y * 19 + d.f) + 0.42 * bas - 0.10 * u);
          const q = x / w, p = Math.max(0, 1 - q * q);
          const alt = clamp((y - (yb - r * 0.35)) / (r * 0.9), 0, 1);
          h = smax(h, d.kal * (0.62 + 0.55 * bas) * Math.pow(p, 0.62) * Math.sqrt(1 - (1 - alt) * (1 - alt)), 0.008);
        }
        return h;
      };

      const nu = MUM.telefon ? 240 : 360, nv = MUM.telefon ? 172 : 260, W = nu + 1, Hs = new Float32Array(W * (nv + 1));
      const sT = 0.80, sA = 0.93;
      const yOf = (s) => lerp(Y0, -0.035, Math.pow(s / sT, 0.92));
      for (let j = 0; j <= nv; j++) { const s = j / nv; for (let i = 0; i <= nu; i++) { const a = i / nu * 2 * PI, y = s < sT ? yOf(s) : -0.035 + 0.05 * clamp((s - sT) / (sA - sT) * 2, 0, 1); Hs[j * W + i] = s < sA ? yuk(a, y) * (1 - smooth(sT + 0.035, sT + 0.075, s)) : 0; } }
      const B = kabart.bulanik(Hs, W, nv + 1, MUM.telefon ? 3 : 5, false);

      const G = new Geo();
      G.izgara(nu, nv, (u, v, i, j) => {
        const a = u * 2 * PI, s = j / nv, h = Hs[j * W + i], c = Math.cos(a), z = Math.sin(a);
        let r, y;
        if (s <= sT) {
          y = yOf(s);
          const t = y - Y0;
          let et = (0.045 + 0.018 * Math.sin(a * 3 + 1) + 0.012 * Math.sin(a * 7)) * Math.exp(-t / 0.035);
          for (const d of D) if (d.uz > 1.4) et += 0.055 * gau(acf(a, d.a), 0.17) * Math.exp(-t / 0.028);
          r = disR(a, y) + h + et;
        } else if (s <= sA) {
          const f = (s - sT) / (sA - sT) * PI, R1 = disR(a, -0.035), R0 = icR(a), yA = agizY(a);
          r = (R1 + R0) / 2 + (R1 - R0) / 2 * Math.cos(f) + h;
          y = lerp(-0.035, -0.004, f / PI) + (yA + 0.012) * Math.pow(Math.sin(f), 0.85);
        } else { const t = (s - sA) / (1 - sA); r = icR(a) - 0.12 * t * t - 0.004 * t; y = -0.004 - 0.15 * t; }
        const oy = s < sA ? clamp((B[j * W + i] - h) * 52, 0, 1) * (1 - smooth(sT - 0.03, sT + 0.03, s)) : 0;
        return [c * r, y, z * r, a, s, h, Math.max(oy, 0.7 * Math.exp(-(y - Y0) / 0.03))];
      }, { kapali: true, ters: true });
      // aynı köşelerden ikinci, seyrek bir ağ: uzaktan bakarken o çizilir
      for (let j = 0; j < nv; j += 2) for (let i = 0; i < nu; i += 2) { const a = j * W + i, b = a + 2, c = a + 2 * W, d = c + 2; G.I.push(a, d, b, a, c, d); }
      this.ag = { nu, nv, sT, tam: nu * nv * 6 };
      this.mG = G.mesh(this.M);

      // kıyı bilgisi: havuzun gölgelendiricisi mumun ağzını buradan bilir
      const n = 256, k = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * 2 * PI; k[i * 4] = agizY(a); k[i * 4 + 1] = icR(a); k[i * 4 + 2] = disR(a, 0); k[i * 4 + 3] = gau(acf(a, AGIZ1), 0.2) + gau(acf(a, AGIZ2), 0.16); }
      this.tKiyi = this.M.tex({ w: n, h: 1, f: 'RGBA16F', tur: this.M.gl.FLOAT, veri: k, sarX: 'tekrar' });

      const F = new Geo();
      F.boru((t) => [0.030 * t * t * t + 0.004 * Math.sin(t * 5), lerp(-0.07, 0.192, t), 0.012 * t * t], 40, 12, (t, f) => (0.0145 - 0.0035 * t) * (1 + 0.10 * Math.cos(3 * (f - t * 9))) * (t > 0.97 ? 0.6 : 1), { ust: [0, 0, 1], u: (v, f) => [f / (2 * PI), v, 0, 0] });
      this.mF = F.mesh(this.M);
    }

    // rüzgâr mumu bir yana yatırınca o yandan taşar
    tasir(aci, guc) {
      const d = this.damlalar;
      if (d.length >= DAMLA) return;
      const a = Math.abs(acf(aci, AGIZ1)) < 0.9 ? AGIZ1 + (this.rnd() - 0.5) * 0.4 : Math.abs(acf(aci, AGIZ2)) < 0.8 ? AGIZ2 + (this.rnd() - 0.5) * 0.3 : aci + (this.rnd() - 0.5) * 0.5;
      const r = 0.55 + 0.45 * this.rnd();
      d.push({ a, ust: agizY(a) - 0.006, y: agizY(a) - 0.004, v: 0, en: 0.033 + 0.020 * r * guc, kal: 0.027 + 0.019 * r * guc, iz: 0.011 + 0.007 * r, son: -0.25 - 1.2 * this.rnd() * (0.4 + 0.6 * guc), yas: 0, f: this.rnd() * 6, can: 1 });
    }
    adim(dt, ruz) {
      const sert = Math.hypot(ruz[0], ruz[2]);
      this._bek -= dt * (1 + 1.6 * smooth(1.5, 5, sert));
      if (this._bek < 0) { this._bek = 3.4 + this.rnd() * 4.6; this.tasir(sert > 1.2 ? Math.atan2(ruz[2], ruz[0]) : (this.rnd() < 0.6 ? AGIZ1 : AGIZ2), clamp(0.5 + sert * 0.12, 0.5, 1)); }
      for (const d of this.damlalar) {
        d.yas += dt;
        const inen = d.ust - d.y, kalan = d.y - Math.max(d.son, OLCU.MUM_ALT + 0.05);
        // önce ağızda birikir, sonra koyverir, soğudukça ağırlaşır
        const hiz = 0.34 * smooth(0.25, 1.3, d.yas) * clamp(kalan * 5, 0, 1) * (0.45 + 0.55 * Math.sin(d.y * 26 + d.f) ** 2) / (1 + inen * 1.1);
        d.v += (hiz - d.v) * (1 - Math.exp(-dt * 6)); d.y -= d.v * dt;
        if (kalan < 0.03 || d.v < 0.0006 && d.yas > 3) d.can -= dt / 14;                 // donar ve gövdeye karışır
      }
      this.damlalar = this.damlalar.filter((d) => d.can > 0);
      this.u1.fill(0); this.u2.fill(0);
      this.damlalar.forEach((d, i) => {
        const k = smooth(0, 0.8, d.yas) * smooth(0, 1, d.can);
        this.u1.set([d.a, d.y, d.en * (0.6 + 0.4 * k), d.kal * k], i * 4); this.u2.set([d.ust, d.iz * k, d.f, smooth(0.55, 0.98, d.can)], i * 4);
      });
    }
    // uzak: seyrek ağ; alt: ekranda görünen en alçak nokta (altındaki sıralar hiç çizilmez)
    ciz(ortak, uzak, alt, govde) {
      const { nu, nv, sT, tam } = this.ag, Y0 = OLCU.MUM_ALT, s = sT * Math.pow(clamp((alt - Y0) / (-0.035 - Y0), 0, 1), 1 / 0.92), j = Math.max(0, Math.floor(s * nv) - 2);
      if (govde) this.M.ciz(this.PG, this.mG, Object.assign({ uDamla: this.u1, uDamla2: this.u2 }, ortak), uzak ? { bas: tam, n: tam / 4 } : { bas: j * nu * 6, n: (nv - j) * nu * 6 });
      this.M.ciz(this.PF, this.mF, ortak);
    }
  };
})();
