/* cerceve.js: şemse çerçeve, yıldız haritalı kadran, şamdan ve arkadaki duvar. */
(function () {
  'use strict';
  const MUM = window.MUM, { Geo, OLCU, GLSL, rastgele, v3, lerp, smooth } = MUM;
  const { kare, sabit, gurultu, isik, cikis, tamEkranVS } = GLSL, PI = Math.PI;

  /* ---------- malzemeler ---------- */
  const malzeme = `
// eskitilmiş altın: çukurlar kararmış, sırtlar parlatılmış
vec3 altinBoya(vec3 P, vec3 N, vec3 V, float oyuk, float puruz, float golge) {
  vec4 n = gur(P * 1.35);
  float leke = smoothstep(.40, .66, n.a);
  vec3 f0 = mix(vec3(1., .73, .33), vec3(.86, .50, .19), leke * .55);
  f0 *= mix(1., .14, oyuk);
  float pr = clamp(puruz + (n.g - .5) * .16 + leke * .06 + oyuk * .22, .12, .8);
  vec3 d, s; alevIsigi(P, N, V, f0, pr, d, s);
  vec3 c = s * golge + ortamYansi(N, V, f0, pr) * (1. - .85 * oyuk);
  c += d * golge * f0 * .30 * (1. - .6 * oyuk);
  // mumun kendi içinden yayılan ışığın altına vurması
  vec3 L = vec3(0., -.12, 0.) - P; float d2 = dot(L, L); L /= sqrt(d2);
  vec3 H = normalize(L + V); float a2 = pow(pr + .22, 4.);
  c += LC.rgb * vec3(1., .72, .5) * L0.w * .085 / (d2 + .2) * sat(dot(N, L) * .8 + .2) * (D_GGX(a2, sat(dot(N, H))) * .5 + .12) * f0;
  return c;
}
// lacivert taşı: bulutlu mavi, ince damarlar, içinde altın zerreler, üstünde cam gibi cila
vec3 laciBoya(vec3 P, vec3 N, vec3 V, float golge, float koyu) {
  float b = fbm(P * .62 + 3.1), dmr = 1. - abs(gur(P * .9 + b * .35).a * 2. - 1.);
  vec3 a = mix(vec3(.0035, .010, .085), vec3(.010, .042, .36), smoothstep(.36, .70, b));
  a = mix(a, vec3(.07, .12, .34), smoothstep(.92, 1., dmr) * .22);
  vec2 hc = P.xy * 27., hi = floor(hc); vec3 z = h13(hi.x * 17.13 + hi.y * 251.7); vec2 hf = hc - hi - .2 - .6 * z.xy; float zer = step(.80, z.z) * smoothstep(.20, .05, length(hf) + .10 * z.x) * smoothstep(.35, .6, b + .06);
  vec3 d, s; alevIsigi(P, normalize(N + (gur(P * .5).rgb - .5) * .05), V, vec3(.05), .20, d, s);
  vec3 c = a * (d * golge * 1.35 + ortam(N, 1.) * .8) * koyu;
  c += s * golge * .9 + ortamYansi(N, V, vec3(.04), .17) * .8 * koyu;
  if (zer > .01) { vec3 dz, sz; alevIsigi(P, normalize(N + (z - .5) * 1.3), V, vec3(1., .72, .3), .35, dz, sz); c += (sz * 1.4 + dz * vec3(1., .7, .3) * .25) * golge * zer * koyu; }
  return c;
}
`;

  MUM.Cerceve = class {
    constructor(M) {
      this.M = M;
      const bas = kare + sabit + gurultu + isik + cikis;
      this.bas = bas; this.malzeme = malzeme;

      const vs = kare + `
layout(location = 0) in vec3 aPos; in vec3 aNor; in vec4 aUV;
out vec3 vP, vN; out vec4 vU;
void main() { vP = aPos; vN = aNor; vU = aUV; gl_Position = VP * vec4(aPos, 1.); }`;
      this.vs = vs;

      // düz altın parçalar ve taşlar. vU: x oyuk, z malzeme (0 altın, 1 mercan mine, 2 firuze, 3 mercan taş)
      this.PA = M.program('altin', vs, bas + malzeme + `
in vec3 vP, vN; in vec4 vU;
void main() {
  vec3 V = normalize(Kam.xyz - vP), N = normalize(vN);
  float g = mumGolge(vP);
  if (vU.z < .5) {
    // yüksek ayrıntıda parıltı titremesin: eğrilik arttıkça pürüz artar
    vec3 dx = dFdx(N), dy = dFdy(N); float egri = min((dot(dx, dx) + dot(dy, dy)) * .6, .22);
    N = normalize(N + (gur(vP * 7.3).rgb - .5) * .045);
    yaz(altinBoya(vP, N, V, vU.x, .24 + egri, g), vP);
  } else if (vU.z < 1.5) {
    vec3 d, s; alevIsigi(vP, N, V, vec3(.05), .24, d, s);
    yaz((vec3(.42, .028, .014) * (d * g + ortam(N, 1.)) + s * g) * (1. - vU.x) + ortamYansi(N, V, vec3(.04), .25) * .5 * (1. - vU.x), vP);
  } else {
    vec3 r = vU.z < 2.5 ? vec3(.010, .36, .36) : vec3(.62, .030, .016);
    vec3 d, s; alevIsigi(vP, N, V, vec3(.07), .10, d, s);
    vec3 Lm = normalize(mix(L0.xyz, L1.xyz, .5) - vP), T = refract(-V, N, .64);
    float E = L0.w / (dot(L0.xyz - vP, L0.xyz - vP) + .02);
    float ic = pow(sat(dot(T, Lm) * .5 + .62), 3.);
    vec3 c = r * LC.rgb * E * (ic * 1.5 + .25 * sat(dot(N, Lm))) * g + r * r * LC.rgb * E * pow(sat(dot(T, Lm) * .5 + .5), 9.) * 9. * g;
    yaz(c + s * g * 1.3 + ortamYansi(N, V, vec3(.07), .06) + r * ortam(T, .7) * 2., vP);
  }
}`);

      // kabartma kuşaklar. uTur: 0 rumi (mine + altın), 1 yazı, 2 tepelik (delikli)
      this.PK = M.program('kusak', vs, bas + malzeme + `
in vec3 vP, vN; in vec4 vU;
uniform sampler2D uKab; uniform int uTur;
void main() {
  vec4 k = texture(uKab, vU.xy);
  float ortu = 1.;
  if (uTur == 2) { ortu = sat((k.a - .5) / max(fwidth(k.a), 1e-4) + .5); if (ortu < .02) discard; }
  vec3 V = normalize(Kam.xyz - vP), Z = normalize(vN);
  float c = cos(vU.z), s = sin(vU.z); vec3 R = vec3(c, s, 0.), T = vec3(-s, c, 0.);
  vec3 t = vec3(k.rg * 2. - 1., 0.); t.z = sqrt(max(0., 1. - dot(t.xy, t.xy)));
  if (uTur == 1 || mod(floor(vU.x), 2.) > .5) t.x = -t.x;
  vec3 N = normalize(T * t.x - R * t.y + Z * t.z);
  vec3 dx = dFdx(N), dy = dFdy(N); float egri = min((dot(dx, dx) + dot(dy, dy)) * .45, .24);
  float g = mumGolge(vP);
  N = normalize(N + (gur(vP * 7.3).rgb - .5) * .04);
  vec3 renk;
  if (uTur == 1) { // siyaha çalan mine üstünde kabarık altın harfler
    float m = smoothstep(.30, .70, k.a); renk = m > .99 ? vec3(0.) : laciBoya(vP, Z, V, g, .55);
    if (m > .01) renk = mix(renk, altinBoya(vP, N, V, 0., .24 + egri, g) * 1.35, m);
  } else {
    renk = altinBoya(vP, N, V, k.b, .23 + egri, g);
    if (uTur == 0) {
      // altın kabartmanın mineye düşen gölgesi: ışık yönünde birkaç adım geriye bak
      vec3 L = normalize(mix(L0.xyz, L1.xyz, .5) - vP);
      vec2 yon = vec2(dot(L, T), -dot(L, R)) / max(dot(L, Z), .25) * vec2(12., 2.5) * vec2(1. / 6.2832, 1.) * .0165;
      if (mod(floor(vU.x), 2.) > .5) yon.x = yon.x;
      float gl = 0.; for (int i = 1; i <= 3; i++) gl = max(gl, textureLod(uKab, vU.xy + yon * float(i) * .4, 1.).a * (1.15 - .15 * float(i)));
      vec3 m = laciBoya(vP, Z, V, g * (1. - .82 * gl), 1. - .55 * max(k.b, gl * .6));
      renk = mix(m, renk, smoothstep(.25, .75, k.a));
    }
  }
  if (uTur == 2) cikti = vec4(min(renk, vec3(48.)) * ortu, ortu); else yaz(renk, vP);
}`);

      // kadran: lacivert taşı üstüne altın kakma yıldız haritası
      this.PG = M.program('kadran', vs, bas + malzeme + `
in vec3 vP, vN; in vec4 vU; uniform sampler2D uHar;
void main() {
  vec4 k = texture(uHar, vU.xy);
  vec3 V = normalize(Kam.xyz - vP), Z = normalize(vN);
  vec3 t = vec3((k.rg * 2. - 1.) * .9, 1.);
  vec3 N = normalize(vec3(t.x, -t.y, 0.) + Z * t.z);
  float g = mumGolge(vP), asin = smoothstep(.30, .46, gur(vP * 3.1).a + .10);
  float m = smoothstep(.18, .62, k.a) * mix(.84, 1., asin);
  vec3 c = m < .996 ? laciBoya(vP, Z, V, g, 1.) : vec3(0.);
  if (m > .004) {
    vec3 d, s; alevIsigi(vP, Z, V, vec3(1.), .5, d, s);
    c = mix(c, altinBoya(vP, N, V, 0., .30, g) + d * g * vec3(1., .68, .28) * .42, m);
  }
  yaz(c, vP);
}`);

      // duvar: sıva, üstünde çerçevenin dantel gölgesi ve oyulmuş başlık
      this.PW = M.program('duvar', vs, bas + malzeme + `
in vec3 vP, vN; in vec4 vU;
uniform sampler2D uMaske, uYazi; uniform vec4 uYer; uniform float uAz, uYaziG;
float cerGolge(vec3 P) {
  float g = 0.;
  for (int i = 0; i < 6; i++) {
    vec3 L = mix(L0.xyz, L1.xyz, .10 + float(i) * .12);
    float t = (CER_Z - .02 - L.z) / (P.z - L.z);
    vec2 q = (L + (P - L) * t).xy - vec2(0., CER_Y);
    g += textureLod(uMaske, q / 8.4 + .5, 1.3).r;
  }
  return 1. - g / 6.;
}
void main() {
  vec3 V = normalize(Kam.xyz - vP), P = vP;
  // mala izi: iki ölçekte kabartı
  vec3 q = vec3(P.xy * vec2(.60, .66), .3); q.xy += (gur(vec3(P.xy * .11, .7)).rg - .5) * .16;
  float e = .012; vec3 ex = vec3(e, 0., 0.), ey = vec3(0., e, 0.);
  float h0 = fbm(q) + .22 * gur(q * 5.).a, hx = fbm(q + ex) + .22 * gur((q + ex) * 5.).a, hy = fbm(q + ey) + .22 * gur((q + ey) * 5.).a;
  vec3 N = normalize(vec3(-(hx - h0) / e * .026, -(hy - h0) / e * .026, 1.));
  float uz = length(P.xy - vec2(0., CER_Y));
  float g = cerGolge(P) * mix(.12, 1., mumGolge(P));
  vec3 d, s; alevIsigi(P, N, V, vec3(.03), .62, d, s);
  vec3 a = mix(vec3(.190, .172, .176), vec3(.270, .240, .232), smoothstep(.3, .75, h0 * .82));
  vec3 c = a * (d * g * 5.0 + ortam(N, 1.) * .10) + s * g;
  // başlık: oyulmuş, varak kaplı
  vec2 y = (P.xy - uYer.xy) / uYer.zw; y.y = -y.y; vec2 yx = dFdx(y), yy = dFdy(y);
  if (y.x > 0. && y.x < 1. && y.y > 0. && y.y < 1.) {
    vec4 k = textureGrad(uYazi, y, yx, yy);
    vec3 t = vec3(k.rg * 2. - 1., 0.); vec3 Ny = normalize(vec3(t.x * .45, -t.y * .45, 1.));
    float m = smoothstep(.3, .7, k.a), as = smoothstep(.30, .42, gur(P * 1.7).a + .06 * gur(P * 9.).r);
    vec3 dy, sy; alevIsigi(P, Ny, V, vec3(1., .74, .38), .42, dy, sy);
    float gy = mix(uAz, 1., g);
    vec3 v = vec3(1., .76, .44) * dy * gy * 8.2 * uYaziG + sy * gy * 1.2 + ortamYansi(Ny, V, vec3(1., .74, .38), .42) * .8 + vec3(1., .72, .42) * LC.a * .06;
    c = mix(c, v * mix(.62, 1., as), m);
  }
  yaz(c, P);
}`);

      this.PM = M.program('maske', `layout(location = 0) in vec3 aPos; in vec4 aUV; out vec4 vU;
void main() { vU = aUV; gl_Position = vec4((aPos.xy - vec2(0., ${OLCU.CER_Y})) / 4.2, 0., 1.); }`, `
in vec4 vU; out vec4 o; uniform sampler2D uKab; uniform int uTur;
void main() { if (uTur == 2 && texture(uKab, vU.xy).a < .5) discard; o = vec4(1.); }`);

      // tuvaldeki altın çizgilerden normal + maske
      this.PH = M.program('harita', tamEkranVS, `
in vec2 uv; out vec4 o; uniform sampler2D uT; uniform float uB;
float h(vec2 p) { float s = 0.; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) s += texture(uT, p + vec2(i, j) * uB).a; return s / 9.; }
void main() {
  vec2 e = vec2(uB, 0.); float c = texture(uT, uv).a;
  vec2 g = vec2(h(uv - e.xy) - h(uv + e.xy), h(uv - e.yx) - h(uv + e.yx)) * 1.5;
  o = vec4(g / sqrt(1. + dot(g, g)) * .5 + .5, 0., c);
}`);
    }

    /* ---------- geometri ---------- */
    kur() {
      const M = this.M, Z = OLCU.CER_Z, CY = OLCU.CER_Y, rnd = rastgele(11);
      const tasi = (g, bas) => g.donustur((p) => [p[0], p[1] + CY, p[2] + Z], bas);
      const yay = (r0, r1, z0, h, n, oy) => { const o = []; for (let i = 0; i <= n; i++) { const t = i / n, s = Math.sin(t * PI); o.push([lerp(r0, r1, (1 - Math.cos(t * PI)) / 2), z0 + h * s, oy ? oy * (1 - s) : 0]); } return o; };

      const A = new Geo();
      /* silmeler (iç dudaktan dışa) */
      const P1 = [].concat([[1.535, -0.13, 0.9], [1.548, -0.05, 0.5]], yay(1.55, 1.575, -0.02, 0.022, 6, 0.4), [[1.578, -0.045, 0.9]], yay(1.578, 1.624, -0.045, -0.018, 6), [[1.625, -0.045, 0.9]],
        yay(1.628, 1.700, -0.015, 0.060, 10, 0.6), [[1.703, -0.020, 1], [1.708, -0.036, 1]]);
      A.torna(P1, 384);
      A.torna([[1.708, -0.036, 0.45, 1], [1.74, -0.036, 0, 1], [1.82, -0.036, 0, 1], [1.852, -0.036, 0.45, 1]], 256);
      A.torna([].concat([[1.852, -0.036, 1]], yay(1.856, 1.912, -0.012, 0.050, 10, 0.6), [[1.916, -0.02, 1]]), 384);
      A.torna([].concat([[2.322, -0.02, 1]], yay(2.325, 2.340, -0.004, 0.012, 4, 0.5), yay(2.340, 2.372, 0.002, 0.040, 8, 0.6), [[2.374, 0.0, 0.9]]), 384);
      A.torna([].concat([[2.489, -0.008, 0.9]], yay(2.490, 2.503, -0.006, 0.014, 4, 0.5), [[2.505, -0.03, 1], [2.56, -0.03, 1], [2.565, -0.05, 1], [2.565, -0.12, 1]]), 384);
      // tepeliğin arkasındaki ince halka
      /* zencerek: iki telin alttan üstten geçmesi */
      const nz = 44;
      for (const s of [-1, 1]) A.boru((t) => { const a = t * 2 * PI, f = a * nz, r = 1.780 + s * 0.043 * Math.sin(f); return [Math.cos(a) * r, Math.sin(a) * r, -0.012 + s * 0.013 * Math.cos(f)]; }, nz * 12, 7, 0.0155, { kapali: true });
      /* burma halat */
      const nb = 150;
      A.boru((t) => { const a = t * 2 * PI; return [Math.cos(a) * 2.533, Math.sin(a) * 2.533, 0.004]; }, nb * 7, 10, (v, f) => 0.034 * (1 + 0.17 * Math.cos(2 * (f - v * nb * PI))),
        { kapali: true, u: (v, f) => [0.75 * Math.pow(0.5 - 0.5 * Math.cos(2 * (f - v * nb * PI)), 3), 0, 0, 0] });
      this.sayA = A.n;

      /* boncuklar */
      const B = new Geo();
      const boncuk = (r, n, z, br, kay) => { for (let i = 0; i < n; i++) { const a = (i + (kay || 0)) * 2 * PI / n; B.kure([Math.cos(a) * r, Math.sin(a) * r, z], br, 8, 4, { yarim: true, oyukF: (v) => Math.pow(v, 4) * 0.8 }); } };
      boncuk(1.601, 176, -0.050, 0.0235);
      for (const s of [0, 1]) { const n = nz; for (let i = 0; i < n * 2; i++) { if ((i & 1) !== s) continue; const a = (i + 0.5) * PI / n; B.kure([Math.cos(a) * 1.78, Math.sin(a) * 1.78, -0.030], 0.017, 7, 3, { yarim: true, oyukF: (v) => v * v * 0.7 }); } }
      boncuk(1.722, 132, -0.036, 0.0085, 0.5); boncuk(1.838, 140, -0.036, 0.0085, 0.5);

      /* taşlar: 12 hatayi çiçeğinin göbeğinde, firuze ve mercan */
      for (let i = 0; i < 12; i++) {
        const a = (i + 0.5) * PI / 6, r = 2.12, c = [Math.cos(a) * r, Math.sin(a) * r, 0.020];
        B.kure(c, [0.050, 0.050, 0.040], 20, 8, { yarim: true, mal: i & 1 ? 3 : 2 });
        const dik = (R, t) => [c[0] + Math.cos(t) * R, c[1] + Math.sin(t) * R];
        B.boru((t) => [...dik(0.053, t * 2 * PI), 0.024], 28, 6, 0.0085, { kapali: true });
        for (let k = 0; k < 14; k++) { const p = dik(0.071, k * PI / 7); B.kure([p[0], p[1], 0.018], 0.0095, 6, 3, { yarim: true, oyukF: (v) => v * 0.6 }); }
      }

      /* tığlar: dışa uzanan iğneler; tepeliğin 28 diliminin uçlarından ve aralarından */
      const yuz = (a, b, c, o) => { const n = v3.norm(v3.cross(v3.sub(b, a), v3.sub(c, a))), k = B.n; for (const p of [a, b, c]) { B.P.push(...p); B.N.push(...n); B.U.push(o || 0, 0, 0, 0); } B.I.push(k, k + 1, k + 2); };
      const igne = (a, r0, r1, en, kal, z) => {
        const d = [Math.cos(a), Math.sin(a)], t = [-d[1], d[0]], p = (r, e, h) => [d[0] * r + t[0] * e, d[1] * r + t[1] * e, z + h];
        const orta = r0 + (r1 - r0) * 0.16;
        for (const s of [-1, 1]) {
          const A1 = p(r0, 0, kal * 0.4), B1 = p(orta, s * en, 0), C1 = p(orta, 0, kal), U = p(r1, 0, 0);
          if (s > 0) { yuz(A1, C1, B1); yuz(C1, U, B1); } else { yuz(A1, B1, C1); yuz(C1, B1, U); }
        }
      };
      const dalga = (a, r0, r1, en, z, gen, tur) => {   // alev gibi kıvrılan ince tığ
        const n = 22, d = [Math.cos(a), Math.sin(a)], t = [-d[1], d[0]];
        B.boru((u) => { const r = lerp(r0, r1, u), e = gen * Math.sin(u * tur * 2 * PI) * (0.4 + 0.6 * u); return [d[0] * r + t[0] * e, d[1] * r + t[1] * e, z]; }, n, 5, (u) => en * Math.pow(1 - u, 0.75) + 0.0012, { basik: 0.8 });
      };
      const nt = 28;
      for (let i = 0; i < nt; i++) {
        const a = (i + 0.5) * 2 * PI / nt, buyuk = i % 7 === 3, c = Math.cos(a), s = Math.sin(a), z = -0.045;
        const r1 = buyuk ? 3.86 : i & 1 ? 3.50 : 3.62;
        igne(a, 2.99, r1, buyuk ? 0.034 : 0.025, 0.022, z);
        B.kure([c * 2.99, s * 2.99, z], 0.026, 9, 4, { yarim: true });
        B.kure([c * r1, s * r1, z], buyuk ? 0.030 : 0.019, 9, 4, { yarim: true });
        if (buyuk) { // ana yönlerde küçük lale
          for (const k of [-1, 0, 1]) { const y = 3.86, t = [-s, c]; igne2(a, y, k); }
        } else B.kure([c * (r1 - 0.075), s * (r1 - 0.075), z], 0.012, 7, 3, { yarim: true });
        // ara tığlar
        const b = i * 2 * PI / nt;
        dalga(b, 2.86, 3.36, 0.0135, z - 0.004, 0.018, 1.5);
        B.kure([Math.cos(b) * 3.375, Math.sin(b) * 3.375, z - 0.004], 0.0135, 7, 3, { yarim: true });
        for (const k of [-1, 1]) { const q = a + k * 0.052; igne(q, 2.93, 3.23, 0.010, 0.010, z - 0.006); }
      }
      function igne2(a, y, k) { const q = a + k * 0.017; igne(q, y + 0.01, y + (k ? 0.10 : 0.15), 0.013, 0.012, -0.045); }
      tasi(A); tasi(B);
      this.mA = A.mesh(M); this.mB = B.mesh(M);

      /* kabartma kuşaklar: uv.x ayna tekrarlı yarım dilim, uv.y dıştan içe */
      const kusak = (r0, r1, tekrar, bombe, z0, z1, seg) => { // tekrar < 0: yazı saat yönünde akar
        const g = new Geo(), n = 6;
        g.izgara(seg, n, (u, v) => { const a = u * 2 * PI, r = lerp(r0, r1, v); return [Math.cos(a) * r, Math.sin(a) * r, lerp(z0, z1, v) + bombe * Math.sin(v * PI), u * tekrar, 1 - v, a, 0]; }, { kapali: true, ters: true });
        return tasi(g).mesh(M);
      };
      this.mRumi = kusak(1.914, 2.326, 24, 0.016, -0.016, -0.016, 384);
      this.mYazi = kusak(2.372, 2.491, -6, 0.006, 0.004, -0.006, 384);
      this.mTepe = kusak(2.548, 3.010, 56, 0.012, -0.022, -0.062, 448);

      // kadran: hafif çukur
      const D = new Geo();
      D.izgara(160, 10, (u, v) => { const a = u * 2 * PI, r = 1.542 * Math.max(v, 1e-4), z = -0.125 + 0.018 * v * v; return [Math.cos(a) * r, Math.sin(a) * r, z, Math.cos(a) * v * 0.5 + 0.5, 0.5 - Math.sin(a) * v * 0.5, 0, 0]; }, { kapali: true, ters: true, kutup: () => [0, 0, 1] });
      this.mKad = tasi(D).mesh(M);

      // duvar
      const W = new Geo();
      W.izgara(1, 1, (u, v) => [(u - 0.5) * 60, (v - 0.5) * 44, OLCU.DUVAR_Z, 0, 0, 0, 0]);
      this.mDuvar = W.mesh(M);
      this._samdan();

      /* --- dokular --- */
      const kd = (m, sx, an) => M.tex({ w: m.w, h: m.h, veri: m.px, mip: true, sarX: sx, sarY: 'kenar', aniso: an || 8 });
      const O = MUM.motif;
      this.islemci = [        // ekran kartı programlarını beklemeden yapılabilenler
        () => { this.tRumi = kd(O.rumiKusak(), 'ayna'); },
        () => { this.tTepe = kd(O.tepelik(), 'ayna'); },
        () => { this.tYazi = kd(O.yaziKusak('MUM DİBİNE IŞIK VERMEZ'), 'tekrar'); },
      ];
      this.adimlar = [
        () => {
          const b = MUM.telefon ? 1280 : 2048, ham = M.tex({ w: b, h: b, veri: O.gokHarita(b) }), T = M.rt({ w: b, h: b, f: 'RGBA8', mip: true });
          M.gecis(this.PH, T, { uT: ham, uB: 1.5 / b });
          M.texSil(ham); M.mipla(T.t); this.tHar = T.t;
          const gl = M.gl; gl.bindTexture(T.t.target, T.t.id); if (M.aniso) gl.texParameterf(T.t.target, M.aniso.id, Math.min(8, M.aniso.max));
          M.gl.deleteFramebuffer(T.fbo); M.hedef = undefined;
        },
        () => {
          const T = M.rt({ w: 1024, h: 1024, f: 'R8', mip: true });
          M.bagla(T); M.temizle(0, 0, 0, 1);
          const o = { test: false, yazD: false, yuz: 'hic' };
          for (const [m, t, x] of [[this.mA, 0], [this.mB, 0], [this.mRumi, 0], [this.mYazi, 0], [this.mTepe, 2, this.tTepe], [this.mKad, 0]]) M.ciz(this.PM, m, { uKab: x || this.tTepe, uTur: t }, o);
          M.mipla(T.t); this.tMaske = T.t; M.gl.deleteFramebuffer(T.fbo); M.hedef = undefined;
        },
      ];
    }

    /* şamdan: dilimli tabak, düğüm, damla ve iki yanda sarmal kollar */
    _samdan() {
      const G = new Geo(), Y = OLCU.MUM_ALT;
      const ince = (pr, k) => { const o = []; for (let i = 0; i < pr.length - 1; i++) for (let j = 0; j < k; j++) { // Catmull-Rom
        const p = [pr[Math.max(0, i - 1)], pr[i], pr[i + 1], pr[Math.min(pr.length - 1, i + 2)]], t = j / k;
        o.push([0, 1, 2].map((c) => { const a = p.map((q) => q[c] || 0); return 0.5 * (2 * a[1] + (a[2] - a[0]) * t + (2 * a[0] - 5 * a[1] + 4 * a[2] - a[3]) * t * t + (3 * a[1] - a[0] - 3 * a[2] + a[3]) * t * t * t); }));
      } o.push(pr[pr.length - 1]); return o; };
      // [yarıçap, y, oyuk]
      const pr = ince([[0.30, -0.006, 0.6], [0.52, -0.004, 0.75], [0.62, 0.004, 0.2], [0.705, 0.042, 0], [0.748, 0.074, 0], [0.772, 0.070, 0], [0.765, 0.044, 0.1], [0.728, 0.012, 0.25], [0.690, -0.022, 0.35], [0.655, -0.046, 0.8],
        [0.660, -0.060, 0.15], [0.560, -0.122, 0], [0.360, -0.182, 0.05], [0.190, -0.222, 0.4], [0.120, -0.252, 0.95], [0.150, -0.268, 0.1], [0.205, -0.310, 0], [0.200, -0.350, 0], [0.120, -0.392, 0.6], [0.072, -0.420, 0.95], [0.104, -0.440, 0.1], [0.112, -0.470, 0], [0.070, -0.520, 0.3], [0.045, -0.550, 0.7],
        [0.070, -0.585, 0], [0.064, -0.630, 0], [0.026, -0.690, 0], [0.001, -0.740, 0]], 5);
      G.izgara(192, pr.length - 1, (u, v, i, j) => {
        const a = u * 2 * PI, q = pr[j]; let r = q[0], oy = Math.max(0, q[2]);
        if (q[1] > 0.01 && r > 0.66) r *= 1 + 0.018 * Math.cos(24 * a) * smooth(0.66, 0.75, r);           // dilimli ağız
        if (q[1] < -0.05 && q[1] > -0.215) { const k = smooth(-0.05, -0.085, q[1]) * smooth(-0.215, -0.17, q[1]), s = Math.abs(Math.sin(12 * a)); r *= 1 - 0.075 * k * (1 - Math.pow(s, 0.55)); oy = Math.max(oy, k * Math.pow(1 - s, 5) * 0.9); }
        if (q[1] < -0.27 && q[1] > -0.39) { const s = Math.abs(Math.sin(7 * a + q[1] * 30)); r *= 1 - 0.10 * (1 - Math.pow(s, 0.6)) * smooth(-0.27, -0.29, q[1]) * smooth(-0.39, -0.37, q[1]); }
        return [Math.cos(a) * r, Y + q[1], Math.sin(a) * r, oy, 0, 0, 0];
      }, { kapali: true });
      for (let i = 0; i < 48; i++) { const a = i * PI / 24; G.kure([Math.cos(a) * 0.688, Y - 0.052, Math.sin(a) * 0.688], 0.0165, 7, 6); }
      // çerçeveye bağlanan kol
      const bz = (a, b, c, d) => (t) => { const u = 1 - t; return [0, 1, 2].map((i) => u * u * u * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t * t * t * d[i]); };
      G.boru(bz([0, Y - 0.33, -0.1], [0, Y - 0.40, -0.5], [0, Y - 0.05, -0.75], [0, Y - 0.12, -1.02]), 30, 12, (t) => 0.055 - 0.015 * Math.sin(t * PI));
      // yanlarda C kıvrımlı kollar
      for (const s of [-1, 1]) {
        const kol = (t) => {
          if (t < 0.42) { const q = bz([s * 0.15, Y - 0.33, 0], [s * 0.36, Y - 0.50, 0.02], [s * 0.62, Y - 0.50, 0.02], [s * 0.70, Y - 0.30, 0])(t / 0.42); return q; }
          const k = (t - 0.42) / 0.58, r = 0.125 * Math.pow(0.16, k), a = k * 2 * PI * 1.55; return [s * (0.575 + Math.cos(a) * r), Y - 0.30 + Math.sin(a) * r, 0.0];
        };
        G.boru(kol, 110, 9, (t) => 0.030 * (1 - 0.55 * t) + 0.004 * Math.sin(t * 60), { ust: [0, 0, 1] });
        const uc = kol(1); G.kure([uc[0], uc[1], 0.006], 0.030, 12, 8);
        // kolun altından sarkan küçük sarmal ve damla
        const kol2 = (t) => { const r = 0.085 * Math.pow(0.18, t), a = -0.4 - t * 2 * PI * 1.35; return [s * (0.355 + Math.cos(a) * r), Y - 0.545 + Math.sin(a) * r, 0.01]; };
        G.boru(kol2, 70, 8, (t) => 0.020 * (1 - 0.5 * t)); const u2 = kol2(1); G.kure([u2[0], u2[1], 0.012], 0.020, 10, 7);
        G.kure([s * 0.70, Y - 0.235, 0], [0.022, 0.034, 0.022], 10, 8);
      }
      this.mSam = G.mesh(this.M);
    }

    // başlığı duvara yerleştir (ekran oranına göre satırlar ve yer değişir)
    baslik(satirlar, yer, punto, aralik, az, guc = 1) {
      const w = MUM.telefon ? 768 : 1024, h = Math.round(w * yer[3] / yer[2]);
      this.M.texSil(this.tBaslik);
      const m = MUM.motif.duvarYazi(satirlar, w, h, punto * w / yer[2], aralik);
      this.tBaslik = this.M.tex({ w, h, veri: m.px, mip: true, aniso: 8 });
      this.yer = yer; this.az = az; this.guc = guc;  // az: gölgede kalsa da okunacak en az ışık, guc: aleve uzak kalan yazının payı
    }

    ciz(ortak, uzak) { // uzak: çerçeve ve duvar görünüyor mu
      const M = this.M, k = Object.assign({}, ortak);
      M.ciz(this.PA, this.mSam, k);
      if (!uzak) return;
      M.ciz(this.PA, this.mB, k); M.ciz(this.PA, this.mA, k);
      M.ciz(this.PK, this.mRumi, Object.assign({ uKab: this.tRumi, uTur: 0 }, k));
      M.ciz(this.PK, this.mYazi, Object.assign({ uKab: this.tYazi, uTur: 1 }, k));
      M.ciz(this.PG, this.mKad, Object.assign({ uHar: this.tHar }, k));
      M.ciz(this.PW, this.mDuvar, Object.assign({ uMaske: this.tMaske, uYazi: this.tBaslik, uYer: this.yer, uAz: this.az, uYaziG: this.guc }, k), { yuz: 'hic' });
      M.ciz(this.PK, this.mTepe, Object.assign({ uKab: this.tTepe, uTur: 2 }, k), { kar: 'on', yuz: 'hic' });
    }
  };
})();
