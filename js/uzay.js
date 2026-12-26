/* uzay.js: erimiş mumun içindeki evren.
   Bulutsu, gökada ve gezegen yüzeyleri açılışta bir kez pişirilir; yıldızlar bir sıvıda yüzer gibi
   sürüklenir, imleç onları iter. Ölçü: mumun 1 birimi burada 40 birimdir, yüzey y = 0. */
(function () {
  'use strict';
  const MUM = window.MUM, { GLSL, clamp, lerp, smooth, rastgele, v3, OLCU } = MUM;
  const { kare, gurultu, cikis, tamEkranVS } = GLSL, PI = Math.PI, S = 64, GEZ_N = 5;

  const GOKADA = [0, -66, -22], GOKADA_R = 58, GOKADA_N = v3.norm([0.06, 1, 0.20]);
  // son karedeki yerler: ekranda x, y (-1..1) ve uzaklık
  const SON = {
    genis: { gokada: [0.02, -0.66, 104, 0.60], gez: [[-0.82, 0.44, 35], [0.90, -0.10, 62], [0.47, 0.84, 31], [-0.90, -0.36, 84], [-0.57, -0.13, 34]] },
    dik: { gokada: [0.0, -0.52, 104, 0.70], gez: [[-0.62, 0.80, 48], [0.90, -0.15, 92], [0.66, 0.62, 40], [-0.84, -0.10, 104], [0.10, 0.84, 44]] },
  };

  // [q, konum, bakış, tan]
  const IC = [
    [0.00, 0.0, 0.0, 11.6, 0.0, -36.0, -4.8, 0.425],
    [0.14, 0.5, -8.0, 13.5, -3.0, -30.0, -8.0, 0.420],
    [0.36, 1.0, -19.0, 11.0, -7.5, -26.5, -14.0, 0.400],
    [0.60, 3.0, -26.0, 13.0, 11.0, -34.5, -30.0, 0.390],
    [0.82, 1.0, -30.0, 24.0, 2.0, -43.0, -26.0, 0.400],
    [1.00, 0.0, -31.0, 30.0, 0.0, -40.5, -24.0, 0.400],
  ];

  const yonGL = `
vec3 yon(float f, vec2 p) {
  p = p * 2. - 1.;
  if (f < .5) return vec3(1., -p.y, -p.x); if (f < 1.5) return vec3(-1., -p.y, p.x);
  if (f < 2.5) return vec3(p.x, 1., p.y); if (f < 3.5) return vec3(p.x, -1., -p.y);
  if (f < 4.5) return vec3(p.x, -p.y, 1.); return vec3(-p.x, -p.y, -1.);
}
`;
  const cevreGL = `
uniform samplerCube uBulut;
vec3 gokBulanik(vec3 d) { return textureLod(uBulut, d, 6.).rgb; }
// yukarıdaki alev ve dipteki gökada: iki ışık
uniform vec3 uGK;
#define GK uGK
const vec3 AL = vec3(5., 7., 15.);
float alevGuc() { return .35 + .65 * L0.w / 3.3; }
`;

  class Uzay {
    constructor(M) {
      this.M = M;
      /* ---------- pişirilenler ---------- */
      // bulutsu: tepeden mumun altın ışığı, dipten gökadanın firuze ışığı vurur
      this.Pbulut = M.program('bulutsu', tamEkranVS, `in vec2 uv; out vec4 o; uniform float uYuz;\n` + gurultu + yonGL + `
float yog(vec3 p, float esik) {
  p += (gur(p * .045 + 1.7).rgb - .5) * 7.;
  float a = gur(p * .070).a * .70 + gur(p * .19 + 4.).a * .30;
  return smoothstep(esik, esik + .26, a);
}
float yogK(vec3 p, float esik) { return smoothstep(esik, esik + .26, gur((p + (gur(p * .045 + 1.7).rgb - .5) * 7.) * .070).a); }
void main() {
  vec3 d = normalize(yon(uYuz, uv)); float ust = d.y;
  vec3 c = mix(vec3(.0009, .0022, .0105), vec3(.0016, .0062, .0215), smoothstep(-1., .2, ust));
  float yan = d.x / max(length(d.xz), .15);                                                    // sol firuze, sağ kehribar
  float serit = exp(-karesi((ust + .13 - d.x * .36 + (gur(d * .33 + .2).g - .5) * .70) / .40));   // göğü çaprazlayan kuşak
  float esik = mix(.63, .465, serit);
  vec3 t = vec3(0.); float T = 1., ds = .24, kay = ign(gl_FragCoord.xy) * .7;
  for (int i = 0; i < 54; i++) {
    float s = 1.5 + (float(i) + kay) * ds; vec3 p = d * s * 1.55 + vec3(3.1, 0., 7.7);
    float r = yog(p, esik); if (r < .004) continue;
    float yu = exp(-(yogK(p + vec3(.2, 1.5, .3), esik) + yogK(p + vec3(.3, 3.6, .5), esik)) * 1.7);
    float al = exp(-(yogK(p - vec3(.1, 1.5, .6), esik) + yogK(p - vec3(.2, 3.6, 1.2), esik)) * 1.7);
    float k = smoothstep(-.10, .62, yan + (gur(p * .026 + 9.).g - .5) * 2.4), k2 = smoothstep(.40, .64, gur(p * .045).b);
    float tel = pow(1. - abs(gur(p * .16 + .4).g * 2. - 1.), 9.);                                // ince ışık telleri
    vec3 e = mix(mix(vec3(.003, .017, .110), vec3(.003, .090, .118), k2), vec3(.30, .078, .010), k * .92);
    vec3 isik = vec3(1., .50, .15) * yu * .40 * smoothstep(-.8, .35, ust + .25) + vec3(.04, .40, .47) * al * .30 * (1. - .6 * k) + .05;
    vec3 em = e * (.22 + 2.4 * isik + tel * 1.5) + isik * vec3(.034, .032, .031) * (.6 + 2. * tel);
    t += T * em * r * ds * .95; T *= exp(-r * ds * .92);
  }
  c = c * T + t;
  c += vec3(1., .46, .13) * .11 * pow(sat(ust * .80 + .06), 2.4);                               // yukarıda bal rengi ışık
  o = vec4(c, 1.);
}
`.replace('void main', '#define sat(x) clamp(x, 0., 1.)\nvoid main'));

      // sarmal gökada: rgb ışıma, a toz
      this.Pgokada = M.program('gokadaPis', tamEkranVS, `in vec2 uv; out vec4 o;\n#define PI 3.14159265\n` + gurultu + `
float hh(vec2 p) { return h21(p + 11.3); }
// sarmal boyunca dizilmiş düğümler: x kola dik (2pi'de döner), y kol boyunca
float uKare;                    // bu yarıçapta 1 radyan kaç doku karesi
float dugum(vec2 q, float kx, float sec, float ince) {
  vec2 i = floor(q), f = q - i; float m = 0., hc = uKare * 6.2831853 / kx, en = .30 * hc * hc;   // en: bir kareden ince düğüm olmaz, yoksa yakından ızgara görünür
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = i + vec2(x, y); g.x = mod(g.x, kx); vec2 h = vec2(hh(g), hh(g + 37.1)); float z = hh(g + 71.7); vec2 d = vec2(x, y) + .15 + .7 * h - f; float s0 = ince * (1. + 5. * fract(z * 17.3)), s1 = min(s0, en); m += step(sec, z) * exp(-dot(d, d) * s1) * sqrt(s1 / s0) * (.3 + fract(z * 53.7)); }
  return m;
}
void main() {
  vec2 p = uv * 2. - 1.; float r0 = length(p);
  p += ((gur(vec3(p * .42, .3)).xy - .5) * .11 + (gur(vec3(p * 1.7, .7)).xy - .5) * .030) * smoothstep(.02, .4, r0);
  float r = length(p), lr = log(r + .018), te = atan(p.y, p.x), f = te + 3.05 * lr;             // sarmal evre
  uKare = r * .5 / fwidth(uv.x);
  vec2 cf = vec2(cos(f), sin(f));
  float b1 = gur(vec3(cf * .55, lr * .34)).a, b2 = gur(vec3(cf * 1.5, lr * .95 + .3)).a, b3 = gur(vec3(p * 2.6, .15)).a, b4 = gur(vec3(p * 7.5, .45)).a, b5 = gur(vec3(mat2(.8, .6, -.6, .8) * p * 11.5, .8)).a;
  float bulut = b3 * .42 + b4 * .36 + b5 * .22;
  float ev = f + (b1 - .5) * 1.5 + (b2 - .5) * .7, d = abs(mod(ev + 1.5708, 3.14159) - 1.5708); // kolun ortasına uzaklık
  float kol = exp(-d * d / .105), genis = exp(-d * d / .50), ince = exp(-karesi((mod(ev * 2. + .9 + (b2 - .5) * 2., 3.14159) - 1.5708) / .42));
  float dis = exp(-r * 2.05) * smoothstep(1., .62, r0 + (b2 - .5) * .2), ic = smoothstep(.05, .20, r);
  float yog = (genis * .34 + kol * 1.05 + ince * .16) * (.25 + 1.75 * smoothstep(.36, .66, bulut)) * (.7 + .6 * b2);
  vec3 renk = mix(vec3(1., .64, .27), vec3(.20, .50, .86), smoothstep(.12, .52, r + (b1 - .5) * .22)); renk = mix(renk, vec3(.10, .62, .62), smoothstep(.5, .75, b2) * .45 * ic);
  vec3 c = renk * yog * dis * ic * 1.30;
  float tl = gur(vec3(cf * 1.7, lr * 1.15 + .6)).a * .7 + gur(vec3(cf * 3.1, lr * 2.0 + .2)).a * .3, tel = smoothstep(.42, .60, tl) * smoothstep(.78, .60, tl);           // çekirdeğe akan ince teller
  c += (vec3(1., .40, .085) * exp(-r * 8.6) * .62 + vec3(.55, .13, .040) * exp(-r * 4.4) * .15) * (.26 + .60 * b2 + .95 * tel) * (.35 + 1.2 * bulut);   // yaşlı yıldızların kor rengi pusu
  float gb = length(p * mat2(.94, .34, -.34, .94) * vec2(1., 1.7));
  c += vec3(1., .70, .36) * exp(-gb * 13.) * 3.2 + vec3(1., .86, .64) * exp(-r * r * 1300.) * 24.;
  // kolların iç kenarındaki toz şeritleri
  float t1 = mod(ev - .52 + 1.5708, 3.14159) - 1.5708, toz = exp(-t1 * t1 / .030) * smoothstep(.34, .60, b4 * .5 + b2 * .5) + smoothstep(.47, .40, tl) * smoothstep(.40, .10, r) * .55 + exp(-karesi((t1 - .5) / .30)) * smoothstep(.50, .70, b5 * .45 + b4 * .55) * .8;
  toz = clamp(toz, 0., 1.) * smoothstep(.035, .12, r) * smoothstep(.92, .45, r0);
  c *= mix(vec3(1.), vec3(.20, .13, .09), toz);
  // doğum bölgeleri mercan, genç kümeler buz mavisi
  vec2 q = vec2(te, lr) / 6.2831853;                                     // yönlere eşit log-kutup: düğümler yuvarlak kalır
  c += vec3(1., .20, .075) * dugum(q * 46., 46., .50, 9.) * kol * dis * ic * 1.9;
  c += vec3(.62, .84, 1.) * (dugum(q * 110., 110., .45, 14.) * (kol + .12) * 1.7 + dugum(q * 230., 230., .5, 12.) * (genis + .15) * .9) * dis * ic;
  o = vec4(c, clamp(toz * .70 + dis * genis * .05, 0., 1.));
}`);
      // gezegen yüzeyleri: rgb renk, a yükseklik (kor için ışıma)
      this.Pyuzey = M.program('yuzey', tamEkranVS, `in vec2 uv; out vec4 o; uniform float uYuz; uniform int uTur;\n#define sat(x) clamp(x, 0., 1.)\n` + gurultu + yonGL + `
vec3 burk(vec3 p, vec3 m, float ac, float en) { m = normalize(m); float k = ac * exp(-karesi(length(p - m) / en) * 1.6), c = cos(k), s = sin(k); return p * c + cross(m, p) * s + m * dot(m, p) * (1. - c); }
vec2 voro(vec3 p) { // en yakın iki hücre
  vec3 i = floor(p), f = p - i; float a = 9., b = 9.;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec3 g = vec3(x, y, z), h = h13(dot(i + g, vec3(1., 57.3, 113.7)) + 3.1); float d = length(g + h - f); if (d < a) { b = a; a = d; } else b = min(b, d); }
  return vec2(a, b);
}
float cizgi(float x, float en) { float f = abs(fract(x) - .5) * 2.; return smoothstep(1. - en, 1. - en * .35, f); }
void main() {
  vec3 p = normalize(yon(uYuz, uv)), c; float h = .5;
  if (uTur == 0) {        // çini: kobalt ve beyaz, ebru gibi akıtılmış
    vec3 q = burk(p, vec3(.7, -.25, .6), 4.2, .62); q = burk(q, vec3(-.6, .35, .65), -3.6, .50); q = burk(q, vec3(.1, .55, -.8), 3.8, .55); q = burk(q, vec3(-.8, -.45, -.3), -3.4, .46);
    vec3 w = gur(q * vec3(.45, .9, .45) + .2).rgb - .5; q += w * vec3(.34, .20, .34);
    vec3 w2 = gur(q * vec3(1.4, 2.8, 1.4) + .7).rgb - .5; q += w2 * vec3(.10, .055, .10);
    float s = q.y * 3.1 + (gur(q * vec3(.7, 1.6, .7)).a - .5) * 2.3;
    float b = .5 + .5 * sin(s * 6.2832), ince = gur(q * vec3(2.4, 9., 2.4)).a;
    vec3 kob = mix(vec3(.004, .018, .155), vec3(.012, .070, .43), smoothstep(.25, .75, ince)), bey = mix(vec3(.62, .66, .66), vec3(.90, .89, .84), smoothstep(.3, .65, ince));
    c = mix(kob, bey, smoothstep(.40, .60, b));
    float fz = smoothstep(.50, .66, gur(q * .8 + 5.).g); c = mix(c, mix(vec3(.0, .20, .24), vec3(.05, .50, .50), ince), fz * smoothstep(.30, .42, b) * (1. - smoothstep(.58, .70, b)));
    c = mix(c, vec3(.010, .035, .24), cizgi(s * 5. + ince * .4, .16) * smoothstep(.58, .75, b) * .8);      // tahrir: ince kontur
    c = mix(c, vec3(.42, .56, .70), cizgi(s * 6. + ince * .5, .12) * (1. - smoothstep(.22, .42, b)) * .55);
    float mr = smoothstep(.70, .80, gur(q * 2.1 + 3.3).b) * smoothstep(.62, .8, b); c = mix(c, vec3(.55, .055, .022), mr * .85);
    h = b * .45 + ince * .45 + mr * .2;
  } else if (uTur == 1) { // kehribar: bal katmanları, içinde fırtınalar
    vec3 q = burk(p, vec3(.75, -.32, .55), 5.2, .34); q = burk(q, vec3(-.5, .28, .8), -4.4, .26); q = burk(q, vec3(.2, -.5, -.85), 4.6, .30); q = burk(q, vec3(-.9, .1, -.4), -4., .22);
    float tr = gur(q * vec3(1.6, 3.2, 1.6)).a - .5; vec3 w = gur(q * vec3(1.1, 5., 1.1) + .4).rgb - .5; q += w * vec3(.10, .030, .10);
    float y = q.y + tr * .055, s = gur(vec3(.13, y * 1.15, .4)).a * .6 + gur(vec3(.6, y * 3.1, .2)).a * .4, ince = gur(q * vec3(1.6, 15., 1.6)).a;
    float k = sat((s - .30) * 2.5 + (ince - .5) * .55);
    c = mix(vec3(.10, .022, .004), vec3(.46, .150, .022), smoothstep(.05, .35, k)); c = mix(c, vec3(.82, .42, .100), smoothstep(.32, .62, k)); c = mix(c, vec3(.95, .76, .44), smoothstep(.62, .92, k));
    c *= .72 + .56 * smoothstep(.25, .75, gur(q * vec3(4., 22., 4.)).a); h = k * .6 + ince * .3;
  } else if (uTur == 2) { // kor: kararmış kabuk, çatlaklarından ateş sızar
    vec3 w = gur(p * .8).rgb - .5; vec3 q = p + w * .30; vec2 v = voro(q * 3.1 + 5.), v2 = voro(q * 8.3 + 1.);
    float ct = v.y - v.x, ct2 = v2.y - v2.x, n = gur(p * 3.3).a;
    float at = exp(-ct * 13.) + .45 * exp(-ct2 * 16.) * smoothstep(.40, .62, gur(p * .9 + 2.).a); at *= .45 + 1.1 * smoothstep(.35, .7, gur(p * 1.3 + 7.).a);
    c = mix(vec3(.022, .015, .013), vec3(.085, .050, .036), n) * (1. - .5 * sat(at)); h = sat(at);
  } else if (uTur == 3) { // firuze: çatlak sırlı seramik
    vec3 w = gur(p * .7 + 3.).rgb - .5; vec3 q = p + w * .35; float n = gur(q * vec3(1.1, 1.9, 1.1)).a, n2 = gur(q * 4.).a;
    c = mix(vec3(.000, .150, .270), vec3(.020, .46, .62), smoothstep(.30, .64, n)); c = mix(c, vec3(.38, .80, .86), smoothstep(.52, .74, n * .6 + n2 * .45) * .80);
    vec2 v = voro(p * 4.3 + w * .8), v2 = voro(p * 11. + w * .6); float ca = 1. - smoothstep(.0, .045, v.y - v.x), cb = (1. - smoothstep(.0, .050, v2.y - v2.x)) * .55;
    c = mix(c, vec3(.030, .035, .028), max(ca, cb) * .85); h = .8 - max(ca, cb * .7) * .7 + (n2 - .5) * .15;
  } else {                // balmumu ay: tepesinden erimiş, akıp donmuş
    float a = atan(p.z, p.x), uz = 0.; vec3 w = gur(p * .9).rgb - .5;
    float kol = a / 6.2831853 * 15. + w.x * .9, ki = floor(kol), kf = fract(kol) - .5; vec3 z = h13(mod(ki, 15.) + 4.);
    float son = mix(.55, -.55, z.x), en = .30 + .14 * z.y, k = sqrt(max(0., 1. - karesi(kf / en))), y = p.y + w.y * .10;
    float ak = smoothstep(son - .10 * k, son + .10, y) * k; ak = max(ak, smoothstep(.55, .75, y));
    float uc = exp(-karesi((y - son - .05) / .09)) * k; h = .25 + .45 * ak + .30 * uc;
    vec2 v = voro(p * 2.6 + 8.); float kr = smoothstep(.30, .22, v.x) * (1. - ak); h -= kr * .22; h += exp(-karesi((v.x - .31) / .035)) * .10 * (1. - ak);
    c = mix(vec3(.30, .20, .11), vec3(.66, .56, .41), sat(h * 1.25)) * (.80 + .40 * gur(p * 2.7).a);
  }
  o = vec4(c, sat(h));
}`);

      /* ---------- çizilenler ---------- */
      const zar = tamEkranVS.replace('gl_Position = vec4(p * 2. - 1., 0., 1.);', 'gl_Position = vec4(p * 2. - 1., 0., 1.); vD = KamZ.xyz + KamX.xyz * (p.x * 2. - 1. - KamX.w) + KamY.xyz * (p.y * 2. - 1. - KamY.w);').replace('out vec2 uv;', kare + 'out vec2 uv; out vec3 vD;');
      this.Pzemin = M.program('zemin', zar, kare + gurultu + cevreGL + cikis + `
in vec2 uv; in vec3 vD; uniform float uIcte;
void main() {
  vec3 d = normalize(vD), w = gur(d * .8 + vec3(0., -ZAMAN * .0035, ZAMAN * .0025)).rgb - .5;
  vec3 c = textureLod(uBulut, d + w * .07, 1.).rgb;                            // bir alt kat: pişirirken serpilen gren süzülür
  float ay = gur(d * 2.7 + w * .8).a * .55 + gur(d * 7.1 + w * 1.4).a * .45;
  c *= mix(.55, 1.50, smoothstep(.30, .72, ay));
  c = pow(c, vec3(1.20)) * 1.32;                                               // karanlıklar iyice dibe insin
  float der = max(-Kam.y, 0.), pus = exp(-der * .24) * uIcte;
  // yüzeyden inen ışık huzmeleri: dik inen paralel ışınlar aşağıda tek noktaya koşar
  vec2 a = d.xz / max(length(d.xz), .02);
  float hz = gur(vec3(a * 1.15, ZAMAN * .012)).b * .55 + gur(vec3(a * .55 + .4, ZAMAN * .009 + .5)).g * .45;
  hz = pow(smoothstep(.40, .74, hz), 1.6) * smoothstep(-1.02 + der * .062, -.30 + der * .062, d.y) * exp(-der * .085) * uIcte * alevGuc();   // derinleştikçe yukarı çekilir
  c = c * (1. - pus * .55) + vec3(1., .52, .16) * hz * .50 + mix(vec3(.80, .315, .034), vec3(1., .57, .12), smoothstep(-1., .35, d.y)) * pus * .48;   // yüzeye yakınken her yer bal
  cikti = vec4(c, 800.);
}`);

      this.Pdisk = M.program('gokada', kare + `
uniform vec4 uGk; uniform vec3 uGx, uGz; out vec3 vP; out vec2 vU;
void main() { vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; vU = k; vP = uGk.xyz + (uGx * k.x + uGz * k.y) * uGk.w; gl_Position = VP * vec4(vP, 1.); }`, kare + gurultu + cevreGL + cikis + `
in vec3 vP; in vec2 vU; uniform sampler2D uDisk; uniform vec3 uGx, uGz; uniform vec4 uGk; uniform float uDon, uGuc;
vec2 cev(vec2 p) { float c = cos(uDon), s = sin(uDon); return mat2(c, s, -s, c) * p * .5 + .5; }
// yakından bakınca dokunun kareleri belli olmasın: kübik örnekleme, L arttıkça kümeler ışığa karışır
vec4 kubik(vec2 u, float L) {
  vec2 s = vec2(textureSize(uDisk, 0)) * exp2(-L), p = u * s - .5, f = fract(p), i = p - f, k = 1. - f, w0 = k * k * k / 6., w1 = (4. - 6. * f * f + 3. * f * f * f) / 6., w3 = f * f * f / 6., g0 = w0 + w1, g1 = 1. - g0;
  vec2 a = (i - .5 + w1 / g0) / s, b = (i + 1.5 + w3 / g1) / s;
  return g0.y * (g0.x * textureLod(uDisk, a, L) + g1.x * textureLod(uDisk, vec2(b.x, a.y), L)) + g1.y * (g0.x * textureLod(uDisk, vec2(a.x, b.y), L) + g1.x * textureLod(uDisk, b, L));
}
void main() {
  float r = length(vU); vec3 rd = normalize(vP - Kam.xyz), n = normalize(cross(uGz, uGx)); float dn = max(abs(dot(rd, n)), .42);
  vec2 kay = vec2(dot(rd, uGx), dot(rd, uGz)) / dn / uGk.w;              // iki katman: tozlar yıldızların önünde
  vec2 ua = cev(vU), ub = cev(vU + kay * 1.6 * (1. - r)), ax = dFdx(ua), ay = dFdy(ua), bx = dFdx(ub), by = dFdy(ub), kb = (abs(bx) + abs(by)) * vec2(textureSize(uDisk, 0));      // eğimler dallanmadan önce alınır
  if (r > 1.) discard;
  float ya = 1. - smoothstep(.45, 1.3, max(kb.x, kb.y));                // ne kadar yakın: 1 iken doku kareleri büyür
  float L = ya * 1.7; vec4 a = ya > 0. ? kubik(ua, L) : textureGrad(uDisk, ua, ax, ay), b = ya > 0. ? kubik(ub, L) : textureGrad(uDisk, ub, bx, by);
  vec3 c = (a.rgb * .55 + b.rgb * .55) * (.86 + .28 * gur(vec3(vU * 2.2, ZAMAN * .02)).a);
  if (ya > 0.) { vec2 k = mat2(.8, .6, -.6, .8) * vU; c *= 1. + ya * ((gur(vec3(k * 8.5, .3)).a - .5) * 1.7 + (gur(vec3(k * 25., .6)).a - .5) * 1.2); }   // dokunun yetmediği yerde ince ayrıntı
  float toz = a.a * smoothstep(1., .6, r), uz = dot(vP - Kam.xyz, KamZ.xyz);
  c *= uGuc * exp(-uz * .0035); toz *= .85;
  cikti = vec4(min(c, vec3(40.)), toz);
}`);

      const kutuVS = kare + `
uniform vec4 uG; uniform float uGen; out vec3 vP;
void main() {
  vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; vec3 z = normalize(uG.xyz - Kam.xyz), x = normalize(cross(z, abs(z.y) > .98 ? vec3(0., 0., 1.) : vec3(0., 1., 0.))), y = cross(x, z);
  float d = length(uG.xyz - Kam.xyz), R = uG.w * uGen, s = R * d / sqrt(max(d * d - R * R, R * R * .05));
  vP = uG.xyz + (x * k.x + y * k.y) * s; gl_Position = VP * vec4(vP, 1.);
}`;
      const isikGL = `
uniform sampler2D uHalka; uniform vec4 uHal;   // halka düzleminin normali, w: var mı
float halkaP(float ro) { return (ro - 1.28) / 1.20; }
`;
      this.Pgez = M.program('gezegen', kutuVS, kare + gurultu + cevreGL + isikGL + cikis + `
in vec3 vP; uniform vec4 uG; uniform mat3 uDon; uniform int uTur; uniform samplerCube uYuzey; uniform vec3 uAtm; uniform float uDip;
void main() {
  vec3 rd = normalize(vP - Kam.xyz), oc = Kam.xyz - uG.xyz; float b = dot(oc, rd), h = b * b - dot(oc, oc) + uG.w * uG.w, t = -b - sqrt(max(h, 0.));
  vec3 P = Kam.xyz + rd * t, N0 = (P - uG.xyz) / uG.w, y = uDon * N0, V = -rd;
  vec4 s = texture(uYuzey, y);
  // kabartma: yüzey yüksekliğinin eğimi
  vec3 T = normalize(cross(vec3(0., 1., .01), y)), B = cross(y, T); float e = .010;
  float hx = texture(uYuzey, y + T * e).a - s.a, hy = texture(uYuzey, y + B * e).a - s.a, kb = uTur == 2 ? -.030 : uTur == 4 ? .085 : uTur == 3 ? .016 : .010;
  if (h < 0. || t < 0.) discard;                                               // dokular okunduktan sonra: kenarda eğim bozulmaz
  vec3 N = normalize(N0 - ((T * hx + B * hy) * uDon) / e * kb);
  vec3 L1 = AL - P; float d1 = length(L1); L1 /= d1; vec3 L2 = GK - P; float d2 = length(L2); L2 /= d2;
  float sar = uTur == 4 ? .40 : uTur == 1 ? .20 : .05;
  float n1 = sat((dot(N, L1) + sar) / (1. + sar)), n2 = sat((dot(N, L2) + .30) / 1.30), nv = sat(dot(N0, V));
  vec3 i1 = vec3(1., .74, .46) * 3.6 * alevGuc() / (1. + d1 * d1 * .00036), i2 = vec3(1., .78, .52) * uDip * .55;
  float gl = 1.;
  if (uHal.w > .5) { // halkanın gezegene düşen gölgesi
    float k = dot(uG.xyz - P, uHal.xyz) / dot(L1, uHal.xyz); if (k > 0.) { float ro = length(P + L1 * k - uG.xyz) / uG.w; float x = halkaP(ro); if (x > 0. && x < 1.) gl = 1. - .80 * textureLod(uHalka, vec2(x, .5), 2.).a; }
  }
  vec3 alb = s.rgb, c = alb * (i1 * n1 * gl + i2 * n2 + gokBulanik(N) * 2.0);
  // ışığın kenarda içeri sızması
  if (uTur == 1) c += vec3(.95, .30, .035) * i1 * pow(sat(1. - abs(dot(N0, L1))), 5.) * .10 * gl + alb * vec3(1., .42, .08) * .10;
  if (uTur == 4) c += alb * vec3(1., .40, .12) * i1 * (1. - n1) * .16;
  if (uTur == 2) { float at = s.a, nb = .72 + .28 * sin(ZAMAN * 1.3 + gur(y * .8).a * 14.); c += (vec3(1., .12, .012) * at * 1.5 + vec3(1., .46, .10) * pow(at, 4.) * 3.6) * nb; }
  // cila
  float pr = uTur == 3 ? .16 : uTur == 0 ? .24 : uTur == 4 ? .34 : .6, gc = uTur == 3 ? 1. : uTur == 0 ? .75 : uTur == 4 ? .5 : .12;
  float a2 = pow(pr, 4.); vec3 H = normalize(L1 + V); float nh = sat(dot(N, H)), D = a2 / (3.1416 * karesi(nh * nh * (a2 - 1.) + 1.));
  c += i1 * gl * gc * min(D, 60.) * .045 * n1 + gc * textureLod(uBulut, reflect(rd, N), 2.5).rgb * (.05 + .95 * pow(1. - nv, 5.)) * 1.6;
  // atmosfer
  float kn = pow(1. - nv, 3.2), gun = sat(dot(N0, L1) * .65 + .42);
  c = c * (1. - kn * .45) + uAtm * kn * (gun * 1.25 * alevGuc() + sat(dot(N0, L2)) * uDip * .55 + .04);
  float uz = t * dot(rd, KamZ.xyz); vec3 sis = textureLod(uBulut, rd, 4.).rgb * 1.2;
  c = mix(sis, c, exp(-max(t - 12., 0.) * .0060));
  cikti = vec4(min(c, vec3(40.)), uz);
}`);
      // gezegenin çevresindeki ışıklı hava
      this.Phale = M.program('hale', kutuVS, kare + cevreGL + cikis + `
in vec3 vP; uniform vec4 uG; uniform vec3 uAtm; uniform float uDip;
void main() {
  vec3 rd = normalize(vP - Kam.xyz), oc = uG.xyz - Kam.xyz; float t = dot(oc, rd); vec3 q = Kam.xyz + rd * t - uG.xyz; float d = length(q) / uG.w; if (t < 0.) discard;
  vec3 y = q / max(length(q), 1e-4); float x = max(d - 1., 0.);
  float g = (exp(-x * 17.) * .55 + exp(-x * 5.) * .11) * smoothstep(.93, 1., d) * smoothstep(1.55, 1.15, d);
  float gun = sat(dot(y, normalize(AL - uG.xyz)) * .7 + .36) * alevGuc() + sat(dot(y, normalize(GK - uG.xyz))) * uDip * .5;
  cikti = vec4(uAtm * g * gun * 1.1, 0.);
}`);
      // kehribarın halkası: altın tel gibi ince ince
      this.Phalka = M.program('halka', kare + `
uniform vec4 uG; uniform vec3 uHx, uHz; out vec3 vP; out vec2 vK;
void main() { vec2 k = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.) * 2.5; vK = k; vP = uG.xyz + (uHx * k.x + uHz * k.y) * uG.w; gl_Position = VP * vec4(vP, 1.); }`, kare + gurultu + cevreGL + isikGL + cikis + `
in vec3 vP; in vec2 vK; uniform vec4 uG; uniform float uDip; uniform sampler2D uTel; uniform vec3 uHx, uHz;
void main() {
  float ro = length(vK), x = halkaP(ro), an = atan(vK.y, vK.x), fa = min(fwidth(an), fwidth(atan(-vK.y, -vK.x))) / 6.2831853 * 18. * 512., fx = fwidth(x) / .40 * 384.;
  vec4 k = texture(uHalka, vec2(x, .5)); if (x < 0. || x > 1.) discard;
  vec3 rd = vP - Kam.xyz; float t = length(rd); rd /= t; vec3 oc = Kam.xyz - uG.xyz; float b = dot(oc, rd), h = b * b - dot(oc, oc) + uG.w * uG.w;
  if (h > 0. && -b - sqrt(h) < t && -b > 0.) discard;                        // gezegenin arkasında kalan yarı
  float tn = gur(vec3(cos(an) * 5., sin(an) * 5., x * 3.)).b; k.a *= .82 + .36 * tn;
  vec3 L = AL - vP; float dl = length(L); L /= dl; vec3 oL = vP - uG.xyz; float bl = dot(oL, L), hl = bl * bl - dot(oL, oL) + uG.w * uG.w;
  float gl = hl > 0. && bl < 0. ? 1. - smoothstep(0., .10, hl / (uG.w * uG.w)) * .95 : 1.;
  float ileri = pow(sat(dot(rd, L) * .5 + .5), 6.);                            // arkadan gelen ışıkta parlar
  vec3 c = k.rgb * (vec3(1., .74, .46) * alevGuc() * gl * (.50 + 1.9 * ileri) + vec3(1., .78, .52) * uDip * .22 + .02);
  // orta kuşak: çerçevedeki rumi dalları, bu kez boşlukta duran altın tel
  float bx = (x - .335) / .40, bant = smoothstep(0., .02, bx) * smoothstep(1., .98, bx), al = k.a * mix(1., .16, bant); c *= k.a;
  if (bant > 0.) {
    float lo = log2(max(max(fa, fx) * .55, 1.)), uzak = smoothstep(.3, 1.9, lo);          // uzakta dallar tek bir altın kuşağa karışır
    vec4 f = textureLod(uTel, vec2(an / 6.2831853 * 18., 1. - bx), lo);
    vec3 n = normalize(cross(uHz, uHx)), rr = normalize(uHx * vK.x + uHz * vK.y), tt = cross(n, rr), q = vec3(f.rg * 2. - 1., 0.); if (mod(floor(an / 6.2831853 * 18.), 2.) > .5) q.x = -q.x; q.z = sqrt(max(0., 1. - dot(q.xy, q.xy)));
    if (dot(n, rd) > 0.) n = -n; vec3 N = normalize(tt * q.x - rr * q.y + n * q.z), H = normalize(L - rd);
    float m = mix(smoothstep(.30, .62, f.a), f.a * 1.15, uzak) * bant, pl = pow(sat(dot(N, H)), 26.);
    vec3 at = vec3(1., .60, .20) * (.10 + .62 * abs(dot(N, L)) + 2.6 * pl) * vec3(1., .78, .52) * alevGuc() * gl + vec3(1., .60, .20) * (gokBulanik(reflect(rd, N)) * 2.2 + uDip * .05);
    at *= 1. - .7 * f.b; c = mix(c * mix(1., .16, bant), at, m); al = mix(al, .96, m);
  }
  cikti = vec4(c * exp(-max(t - 12., 0.) * .0060), al * .90);
}`);
      this.PhalkaPis = M.program('halkaPis', tamEkranVS, `in vec2 uv; out vec4 o;\n` + gurultu + `
void main() {
  float x = uv.x, a = .5 + .5 * sin(x * 31. + sin(x * 9.) * 2.), n = gur(vec3(x * 2.3, .2, .4)).a, n2 = gur(vec3(x * 9., .6, .1)).a, n3 = gur(vec3(x * 31., .1, .7)).a;
  float y = smoothstep(.30, .62, n * .5 + n2 * .3 + n3 * .2 + a * .12) * (.45 + .55 * n3);
  y *= smoothstep(0., .04, x) * smoothstep(1., .93, x) * (1. - smoothstep(.018, .008, abs(x - .56)) ) * (1. - .75 * smoothstep(.030, .018, abs(x - .20)));
  o = vec4(mix(vec3(.62, .30, .085), vec3(1., .78, .45), smoothstep(.3, .7, n2 * .6 + a * .4)), y);
}`);

      /* ---------- yıldızlar ---------- */
      const ortakGL = `
uniform highp sampler2D uEv, uHed; uniform float uMetin;
// yıldızın yeri: evi ya da son cümledeki harfi
vec3 yer(vec3 e, vec4 h, vec3 z, out float s) {
  s = smoothstep(0., 1., clamp(uMetin * 1.75 - z.x * .75, 0., 1.)) * h.w;
  float k = sin(s * 3.14159); return mix(e, h.xyz, s) + vec3(sin(z.y * 40. + s * 5.), cos(z.z * 40. + s * 4.), sin(z.x * 50. + s * 5.)) * k * 2.6;
}
`;
      this.Pyil = M.program('yildizAdim', tamEkranVS, kare + gurultu + ortakGL + `
layout(location = 0) out vec4 oD; layout(location = 1) out vec4 oV;
uniform sampler2D uD, uV; uniform float uDt; uniform vec3 uF0, uFd, uFv;
void main() {
  ivec2 i = ivec2(gl_FragCoord.xy); vec3 z = h13(float(i.x + i.y * ${S}) * 1.37 + .5);
  vec4 e = texelFetch(uEv, i, 0), h = texelFetch(uHed, i, 0); vec3 d = texelFetch(uD, i, 0).xyz, v = texelFetch(uV, i, 0).xyz; float s;
  vec3 p = yer(e.xyz, h, z, s) + d;
  vec3 ak = (gur(p * .016 + vec3(0., ZAMAN * .006, ZAMAN * .004)).rgb - .5) * 3.4 * (1. - .985 * s);
  // imleç bir ışın boyunca sıvıyı sürükler, çevresinde girdap bırakır
  vec3 f = p - uF0; float u = max(dot(f, uFd), .5); vec3 r = f - uFd * u; float R = .13 * u + .7, g = exp(-dot(r, r) / (R * R)) * (1. - smoothstep(60., 110., u));
  vec3 it = uFv * u * g; it += cross(uFd, r) / R * length(uFv) * u * g * .35 * sign(dot(cross(uFd, r), uFv) + 1e-4);
  v += (ak - v) * uDt * mix(.9, 2.6, s) + it * uDt * 5.2 - d * uDt * mix(.35, 7.5, s);
  float hz = length(v); v *= min(1., 26. / max(hz, 1e-3)); d += v * uDt;
  oD = vec4(d, 1.); oV = vec4(v, 1.);
}`);
      // uTip 0: sıvıda yüzen, 1: uzak, 2: gökadanınki, 3: hava kabarcığı
      this.Pcizyil = M.program('yildiz', kare + gurultu + ortakGL + `
uniform highp sampler2D uD; uniform int uTip; uniform vec4 uGez[${GEZ_N}]; uniform vec4 uGk; uniform vec3 uGx, uGz; uniform float uDon, uOlcek;
out vec2 vK; out vec3 vC; out vec2 vS; out float vB;
void main() {
  vK = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; float n = float(gl_InstanceID); vec3 z = h13(n * 1.37 + .5), z2 = h13(n * 2.11 + 77.3), P; float s = 0., b, boy, enaz = 1.05;
  vec3 altin = vec3(1., .70, .33), ak = vec3(1., .94, .86), mavi = vec3(.55, .80, 1.);
  vec3 renk = z2.x < .45 ? mix(altin, ak, z2.y) : z2.x < .93 ? mix(ak, mavi, z2.y) : vec3(1., .36, .16);
  vS = vec2(0.);
  if (uTip == 0) {
    ivec2 i = ivec2(gl_InstanceID % ${S}, gl_InstanceID / ${S}); vec4 e = texelFetch(uEv, i, 0);
    P = yer(e.xyz, texelFetch(uHed, i, 0), z, s) + texelFetch(uD, i, 0).xyz;
    b = (.35 + 2.6 * pow(z2.z, 5.)) * mix(1., .0, step(1.5, e.w)) + step(1.5, e.w) * 3.2; boy = .050 + .085 * z2.z * z2.z;
    if (e.w > 1.5) { vS.x = 1.; boy = .85 + .75 * z2.z; }
    renk = mix(renk, mix(altin, ak, .15 + .75 * z2.y), s); b = mix(b, .85 + 2.1 * z2.z * z2.z, s); boy = mix(boy, .028 + .014 * z2.z, s); vS.x *= 1. - s;
    b *= 1. - .35 * (.5 + .5 * sin(ZAMAN * (1. + 2.5 * z.y) + z.z * 30.));
  } else if (uTip == 1) {
    float y = z.x * 2. - 1., a = z.y * 6.2832, q = sqrt(1. - y * y); P = Kam.xyz + vec3(cos(a) * q, y, sin(a) * q) * 420.;
    b = .10 + 1.7 * pow(z2.z, 9.); boy = .3; b *= .8 + .2 * sin(ZAMAN * (1. + 3. * z.z) + z.y * 40.);
  } else if (uTip == 2) {
    float r = pow(z.x, .72), a = floor(z.y * 2.) * 3.14159 + (z.z + z2.y - 1.) * (.9 - .35 * r) - 3.05 * log(r + .018) + uDon;
    float ka = (fract(z2.z * 7.3) + fract(z2.z * 31.7) - 1.) * (.050 - .034 * r);
    P = uGk.xyz + ((uGx * cos(a) + uGz * sin(a)) * r + normalize(cross(uGz, uGx)) * ka) * uGk.w;
    renk = mix(mix(altin, ak, z2.y * .7), mix(mavi, ak, z2.y * .5), smoothstep(.12, .45, r)); if (z2.x > .95) renk = vec3(1., .30, .14);
    b = (.16 + 1.5 * pow(z2.z, 7.)) * smoothstep(1., .75, r); boy = .16;
  } else {
    float hiz = .5 + .9 * z.z, yk = mod(z.x * 24. + ZAMAN * hiz, 24.); P = vec3((z.y * 2. - 1.) * 11. + sin(ZAMAN * .7 + z.x * 40.) * .25, yk - 24.5, 2. + (z2.y * 2. - 1.) * 9. + cos(ZAMAN * .6 + z.y * 40.) * .25);
    b = .75 * smoothstep(0., 7., yk) * smoothstep(24.5, 20., yk); boy = .035 + .16 * z2.z * z2.z; renk = vec3(1., .66, .28); vS.y = 1.;
  }
  // gezegenlerin arkasında kalanlar söner
  vec3 f = P - Kam.xyz; float uz = length(f); vec3 rd = f / uz;
  for (int k = 0; k < ${GEZ_N}; k++) { vec3 o = uGez[k].xyz - Kam.xyz; float t = dot(o, rd); if (t > 0. && t < uz) b *= smoothstep(.985, 1.03, length(o - rd * t) / uGez[k].w); }
  b *= uTip == 1 ? 1. : exp(-uz * .0055) * smoothstep(1.6, uTip == 0 ? 8. : 4., uz);
  vec4 c = VP * vec4(P, 1.); float px = boy * uOlcek / max(dot(f, KamZ.xyz), .1);          // yarıçap, piksel
  float en = uTip == 3 ? max(px, 1.2) : max(px * 1.6, enaz * Boy.y / 1080. * 1.5); if (uTip != 3 && vS.x < .5) b *= min(1., pow(px * 1.6 / en, 1.2) + .35);
  if (vS.x > .5) { en = clamp(px, 14. * Boy.y / 1080., 150. * Boy.y / 1080.); b *= .55 + .45 * smoothstep(3., 30., px); }
  vB = smoothstep(3., 9., en);
  vC = renk * b; if (b < .004 || c.w < .05) { gl_Position = vec4(2., 2., 2., 1.); return; }
  gl_Position = vec4(c.xy + vK * en * 2. * Boy.zw * c.w, c.z * .0, c.w);
}`, `
in vec2 vK; in vec3 vC; in vec2 vS; in float vB; out vec4 o;
void main() {
  float r = length(vK); if (r > 1.) discard; float g, k = 1. - r; vec3 c = vC;
  if (vS.y > .5) { g = (smoothstep(.62, .92, r) * smoothstep(1., .93, r) * .8 + exp(-dot(vK - vec2(-.35, .42), vK - vec2(-.35, .42)) * 26.) * 1.6 + .05) * .55; }
  else if (vS.x > .5) { // sekiz ışınlı iri yıldız
    vec2 a = abs(vK), b = abs(vec2(vK.x + vK.y, vK.x - vK.y)) * .7071;
    float u1 = exp(-min(a.x, a.y) * 95.) * exp(-max(a.x, a.y) * 4.6), u2 = exp(-min(b.x, b.y) * 120.) * exp(-max(b.x, b.y) * 9.5);
    g = exp(-r * r * 620.) * 9. + exp(-r * 26.) * 1.5 + exp(-r * 7.) * .060 + (u1 * .85 + u2 * .55); g *= k * k; c = mix(c, vec3(dot(c, vec3(.33))) * 1.25, exp(-r * r * 420.) * .8);
  } else g = mix(exp(-r * r * 3.6) * k * 1.7, (exp(-r * r * 46.) * 2.2 + exp(-r * 6.5) * .30) * k, vB);     // iri olanlar top değil, parıltı
  o = vec4(c * g, 1.);
}`);
    }

    /* ---------- hazırlık ---------- */
    kur(tGur) {
      const M = this.M, gl = M.gl, rnd = rastgele(2027), is = [];
      this.tGur = tGur;
      const ufak = MUM.telefon || Math.max(window.innerWidth, window.innerHeight) * Math.min(window.devicePixelRatio || 1, 2) < 1300;
      // çizim hedefleri en başta açılır: pişirme sürerken açmak ekran kartının bitmesini bekletir
      const dn = ufak ? 1280 : 1792, dk = 4, D = M.rt({ w: dn, h: dn, f: 'RGBA16F', mip: true }), H = M.rt({ w: 1024, h: 2, f: 'RGBA8', mip: true });
      this.par = M.cift({ w: S, h: S, fs: ['RGBA16F', 'RGBA16F'], filtre: 'nokta' });
      // küp dokusunu yüz yüz, parça parça pişir: uzun bir iş ekranı dondurmasın
      const kup = (ad, n, f, P, U, parca, sonra) => {
        const t = M.tex({ w: n, h: n, kup: true, f, mip: true, aniso: 4 }); this[ad] = t;
        for (let y = 0; y < 6; y++) for (let k = 0; k < parca; k++) is.push(() => {
          const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); M.hedef = fb; gl.viewport(0, 0, n, n);
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + y, t.id, 0);
          gl.enable(gl.SCISSOR_TEST); gl.scissor(0, Math.floor(n * k / parca), n, Math.ceil(n / parca) + 1);
          M.ciz(P, null, Object.assign({ uGurultu: tGur, uYuz: y }, U), { test: false, yazD: false, yuz: 'hic' });
          gl.disable(gl.SCISSOR_TEST); gl.deleteFramebuffer(fb); M.hedef = undefined; gl.flush();
          if (y === 5 && k === parca - 1) { M.mipla(t); if (sonra) sonra(); }
        });
      };
      kup('tBulut', ufak ? 768 : 1024, 'R11F_G11F_B10F', this.Pbulut, {}, 3);
      [512, 512, 256, 256, 256].forEach((n, i) => kup('tY' + i, n, 'RGBA8', this.Pyuzey, { uTur: i }, 1));
      for (let k = 0; k < dk; k++) is.push(() => {
        gl.enable(gl.SCISSOR_TEST); gl.scissor(0, Math.floor(dn * k / dk), dn, Math.ceil(dn / dk) + 1); M.gecis(this.Pgokada, D, { uGurultu: tGur }); gl.disable(gl.SCISSOR_TEST); gl.flush();
      });
      is.push(() => {
        M.mipla(D.t); this.tDisk = D.t;
        if (M.aniso) { gl.bindTexture(D.t.target, D.t.id); gl.texParameterf(D.t.target, M.aniso.id, Math.min(8, M.aniso.max)); } gl.deleteFramebuffer(D.fbo); M.hedef = undefined;
        M.gecis(this.PhalkaPis, H, { uGurultu: tGur }); M.mipla(H.t); this.tHalka = H.t; gl.deleteFramebuffer(H.fbo); M.hedef = undefined;
      });
      is.push(() => {
        // yıldızların evleri: yolun çevresinde, kameranın gittiği yöne doğru yoğun
        const n = S * S, e = new Float32Array(n * 4);
        for (let i = 0; i < n; i++) {
          const iri = i < 26, u = rnd(), a = rnd() * 2 * PI, r = (iri ? 6 : 2) + Math.pow(rnd(), 0.62) * (iri ? 30 : 46), y = lerp(-4, -58, Math.pow(u, 0.85));
          e[i * 4] = Math.cos(a) * r; e[i * 4 + 1] = y; e[i * 4 + 2] = -10 + Math.sin(a) * r * 1.05; e[i * 4 + 3] = iri ? 2 : 1;
        }
        this.tEv = M.tex({ w: S, h: S, f: 'RGBA32F', veri: e, filtre: 'nokta' });
        this.tHed = M.tex({ w: S, h: S, f: 'RGBA32F', veri: new Float32Array(n * 4), filtre: 'nokta' });
        for (const T of this.par.hepsi()) { M.bagla(T); M.temizle(0, 0, 0, 0); }
        this.serit = M.mesh({ aPos: { v: new Float32Array(12), n: 3 }, kip: gl.TRIANGLE_STRIP });
      });

      // [tür, merkez, yarıçap, dönme hızı, eksen eğimi, hava rengi]
      const g = (tur, c, r, hiz, egim, atm, ek) => Object.assign({ tur, c, r, hiz, egim, atm, ko: [0, 0, 0], kh: [0, 0, 0], p: c.slice(), f: rnd() * 6, G: new Float32Array([...c, r]) }, ek);
      this.gez = [
        g(0, [-9.5, -25.5, -10], 5.4, 0.035, [0.35, 0.20], [0.10, 0.34, 1.0]),
        g(1, [19, -36, -34], 8.4, 0.045, [0.30, -0.34], [1.0, 0.46, 0.12], { halka: true }),
        g(2, [8.2, -23, -4.5], 1.7, 0.06, [0.1, 0.4], [1.0, 0.16, 0.03]),
        g(3, [-25, -31, -42], 5.0, 0.05, [0.5, -0.2], [0.08, 0.80, 0.78]),
        g(4, [0, 0, 0], 1.25, 0.10, [0.2, 0.1], [0.55, 0.36, 0.16], { uydu: 0 }),
      ];
      this.gezU = new Float32Array(GEZ_N * 4); this.artik = 0; this.rt = this.rt || null;
      return is;
    }

    boyutla(w, h) { if (this.rt && this.rt.w === w && this.rt.h === h) return; this.M.rtSil(this.rt); this.rt = this.M.rt({ w, h, f: 'RGBA16F' }); }

    /* ---------- kamera ---------- */
    kamera(q, kam, icte, bakis, portre) {
      if (!icte) { const k = Object.assign({}, kam, { p: v3.mul(kam.p, OLCU.OLCEK) }); k.odak = 10; k.diy = 0; return k; }
      const y = MUM.yol(IC, q), s = lerp(2.2, 5.0, smooth(0, 0.35, q)), tan = y[6] * (portre ? 1.18 + 0.30 * smooth(0, 0.3, q) : 1);
      const k = MUM.kamera([y[0] + bakis[0] * s, y[1] - bakis[1] * s * 0.6, y[2]], [y[3], y[4], y[5]], tan, 0, 0); k.odak = 10; k.diy = 0; return k;
    }

    /* ---------- son cümle: harfleri yıldızlar yazar ---------- */
    metin(oran, portre) {
      const satir = portre ? ['Meğer', 'bütün ışık', 'dipteymiş.'] : ['Meğer bütün ışık', 'dipteymiş.'], pt = 200, x = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      x.canvas.width = 1700; x.canvas.height = Math.round(pt * 1.02 * satir.length + 60); x.font = `${pt}px 'Bona Nova', serif`; x.textAlign = 'center'; x.fillStyle = '#fff';
      satir.forEach((s, i) => x.fillText(s, 850, pt * 0.86 + i * pt * 1.0));
      const W = x.canvas.width, H = x.canvas.height, d = x.getImageData(0, 0, W, H).data, nokta = [];
      let enx = W, eny = H, bx = 0, by = 0;
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (d[(j * W + i) * 4 + 3] > 120) { nokta.push(i, j); if (i < enx) enx = i; if (i > bx) bx = i; if (j < eny) eny = j; if (j > by) by = j; }
      // birbirine çok sokulmayan noktalar seç
      const rnd = rastgele(5), adet = Math.floor(S * S * 0.86), m = nokta.length / 2, aralik = Math.sqrt(m / adet) * 0.88, G = aralik / 1.4142, gw = Math.ceil(W / G), dolu = new Int32Array(gw * Math.ceil(H / G) + gw).fill(-1), sec = [];
      for (let k = 0; k < m * 1.2 && sec.length / 2 < adet; k++) {
        const i = Math.floor(rnd() * m), a = nokta[i * 2] + rnd() - 0.5, b = nokta[i * 2 + 1] + rnd() - 0.5, gx = Math.floor(a / G), gy = Math.floor(b / G); let uy = true;
        for (let v = Math.max(0, gy - 2); v <= gy + 2 && uy; v++) for (let u = Math.max(0, gx - 2); u <= gx + 2; u++) { const o = dolu[v * gw + u]; if (o >= 0) { const e = sec[o * 2] - a, f = sec[o * 2 + 1] - b; if (e * e + f * f < aralik * aralik) { uy = false; break; } } }
        if (uy) { dolu[gy * gw + gx] = sec.length / 2; sec.push(a, b); }
      }
      const k = this.kamera(1, null, true, [0, 0], portre), uz = 24, yy = k.tan * uz, yx = yy * oran, gen = Math.min(yx * (portre ? 1.62 : 1.12), yy * (portre ? 0.80 : 2.3)), o = gen / (bx - enx), my = yy * (portre ? 0.30 : 0.30);
      const v = new Float32Array(S * S * 4), n = sec.length / 2, sira = Array.from({ length: S * S - 26 }, (_, i) => i + 26);
      for (let i = sira.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [sira[i], sira[j]] = [sira[j], sira[i]]; }
      for (let i = 0; i < n && i < sira.length; i++) {
        const a = (sec[i * 2] - (enx + bx) / 2) * o, b = -(sec[i * 2 + 1] - (eny + by) / 2) * o + my, c = (rnd() - 0.5) * 0.10, t = sira[i] * 4;
        for (let e = 0; e < 3; e++) v[t + e] = k.p[e] + k.z[e] * (uz + c) + k.x[e] * a + k.y[e] * b; v[t + 3] = 1;
      }
      this.M.guncelle(this.tHed, v, this.M.gl.FLOAT);
      // gezegenler ve gökada son karede cümlenin çevresine açılır
      const sn = portre ? SON.dik : SON.genis, y3 = (a, b, u) => [0, 1, 2].map((e) => k.p[e] + (k.z[e] + k.x[e] * a * k.tan * oran + k.y[e] * b * k.tan) * u);
      const yer = sn.gez.map((s) => s.slice()); if (!portre) { yer[0][0] = Math.min(yer[0][0], -0.61 - 0.386 / oran); yer[1][0] = Math.max(yer[1][0], 0.42 + 0.857 / oran); }   // dar pencerede yazıya değmesinler
      yer.forEach((s, i) => { this.gez[i].son = y3(...s); });
      const eg = sn.gokada[3]; this.gkSon = { p: y3(...sn.gokada), n: v3.norm([0, 1, 2].map((e) => k.y[e] * Math.cos(eg) - k.z[e] * Math.sin(eg) + k.x[e] * 0.10)) };
    }

    /* ---------- hareket ---------- */
    adim(dt, t, q, fare, ki, icte, ruz, oran) {
      const M = this.M, im = oran.toFixed(2);
      if (this._oran !== im) { this._oran = im; this.metin(oran, oran < MUM.DIKEY); }
      this.metinG = icte ? smooth(0.80, 0.985, q) : 0;
      this.dip = lerp(0.35, 1, smooth(0.15, 0.85, q)); this.don = t * 0.010;
      const sg = smooth(0.12, 0.80, q), sp = smooth(0.62, 0.96, q), gn = v3.norm(v3.lerp(GOKADA_N, this.gkSon.n, sg)), gx = v3.norm(v3.cross([0, 0, 1], gn));
      this.gk = { p: v3.lerp(GOKADA, this.gkSon.p, sg), x: gx, z: v3.cross(gx, gn) };
      // imlecin ışını ve hızı (1 birim uzaklıkta)
      const nx = (fare.x * 2 - 1 - ki.sx) * ki.tan * oran, ny = (1 - fare.y * 2 - ki.sy) * ki.tan, fd = v3.norm([0, 1, 2].map((i) => ki.z[i] + ki.x[i] * nx + ki.y[i] * ny));
      const guc = icte ? 1 : 0.25, fv = [0, 1, 2].map((i) => (ki.x[i] * fare.vx - ki.y[i] * fare.vy) * 2 * ki.tan * guc);

      const D = (v, a, b) => { const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b); return v3.norm([v[0] * cb - v[1] * sb, v[0] * sb * ca + v[1] * cb * ca - v[2] * sa, v[0] * sb * sa + v[1] * cb * sa + v[2] * ca]); };
      this.gez.forEach((g, i) => {
        const w = g.uydu !== undefined ? this.gez[g.uydu] : null, a = t * 0.11 + 2.2;
        let ev = w ? [w.p[0] + Math.cos(a) * 9.2, w.p[1] + Math.sin(a) * 2.6 + 1.2, w.p[2] + Math.sin(a) * 8.6] : g.c; if (sp > 0) ev = v3.lerp(ev, g.son, sp);
        // imleç yakınından geçince hafifçe itilir
        const f = v3.sub(g.p, ki.p), u = Math.max(v3.dot(f, fd), 0), r = v3.sub(f, v3.mul(fd, u)), R = g.r * 1.3 + 0.05 * u, e = Math.exp(-v3.dot(r, r) / (R * R)) * 2.2 / Math.sqrt(g.r) * (u > 0 ? 1 : 0);
        for (let k = 0; k < 3; k++) { g.kh[k] += (fv[k] * u * e - g.ko[k] * 0.55 - g.kh[k] * 0.85) * dt; g.ko[k] += g.kh[k] * dt; }
        const sal = [Math.sin(t * 0.23 + g.f) * 0.30, Math.sin(t * 0.31 + g.f * 2) * 0.42, Math.cos(t * 0.19 + g.f) * 0.25];
        g.p = [0, 1, 2].map((k) => ev[k] + g.ko[k] + sal[k] * Math.min(g.r, 4) * 0.35);
        // yüzeyin dönüşü: satırları eksenler
        const y = D([0, 1, 0], g.egim[0], g.egim[1]), x0 = v3.norm(v3.cross(y, [0, 0.01, 1])), z0 = v3.cross(x0, y), d = t * g.hiz + g.f, c = Math.cos(d), s = Math.sin(d);
        const x = v3.add(v3.mul(x0, c), v3.mul(z0, s)), z = v3.cross(x, y);
        g.M = [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]]; g.eks = y; g.hx = x0; g.hz = z0;
        g.G.set([...g.p, g.r]); this.gezU.set(g.G, i * 4);
      });

      const H = 1 / 60; this.artik = Math.min(this.artik + dt, H * 2.01);
      if (icte) { this._k = this._k || M.kare(); const v = this._k.veri; v[35] = t; this._k.gonder(); this._k.sec(); }
      while (this.artik >= H) {
        this.artik -= H; if (!icte) continue;
        M.gecis(this.Pyil, this.par.yaz, { uGurultu: this.tGur, uEv: this.tEv, uHed: this.tHed, uD: this.par.oku.tex[0], uV: this.par.oku.tex[1], uDt: H, uMetin: this.metinG, uF0: ki.p, uFd: fd, uFv: fv }); this.par.cevir();
      }
    }

    /* ---------- çizim ---------- */
    _katilar(ortak, ki, icte) {
      const M = this.M, T = { test: false, yazD: false, yuz: 'hic' }, U = Object.assign({ uBulut: this.tBulut, uGK: this.gk.p, uTel: this.tTel }, ortak), on = Object.assign({ kar: 'on' }, T), ek = Object.assign({ kar: 'ekle' }, T);
      M.ciz(this.Pzemin, null, Object.assign({ uIcte: icte ? 1 : 0 }, U), T);
      M.ciz(this.Pdisk, this.serit, Object.assign({ uGk: [...this.gk.p, GOKADA_R], uGx: this.gk.x, uGz: this.gk.z, uDisk: this.tDisk, uDon: -this.don, uGuc: 0.62 + 0.38 * this.dip }, U), on);
      const uz = (g) => v3.dot(v3.sub(g.p, ki.p), ki.z), sir = this.gez.slice().sort((a, b) => uz(b) - uz(a));
      for (const g of sir) {
        if (uz(g) < -g.r * 2.6) continue;
        const u = Object.assign({ uG: g.G, uDon: g.M, uTur: g.tur, uYuzey: this['tY' + g.tur], uAtm: g.atm, uDip: this.dip, uHalka: this.tHalka, uHal: g.halka ? [...g.eks, 1] : [0, 1, 0, 0], uHx: g.hx, uHz: g.hz }, U);
        M.ciz(this.Phale, this.serit, Object.assign({ uGen: 1.55 }, u), ek);
        M.ciz(this.Pgez, this.serit, Object.assign({ uGen: 1.0 }, u), T);
        if (g.halka) M.ciz(this.Phalka, this.serit, u, on);
      }
    }
    _yildizlar(ortak, h, tan, seyrek) {
      const M = this.M, o = { kar: 'tum', test: false, yazD: false, yuz: 'hic' };
      const U = Object.assign({ uEv: this.tEv, uHed: this.tHed, uD: this.par.oku.tex[0], uMetin: this.metinG, uGez: this.gezU, uGk: [...this.gk.p, GOKADA_R], uGx: this.gk.x, uGz: this.gk.z, uDon: this.don, uOlcek: h / 2 / tan }, ortak);
      const n = [S * S, 2600, 2400, 70];
      for (let i = 0; i < 4; i++) { if (i === 3 && seyrek) continue; M.ciz(this.Pcizyil, this.serit, Object.assign(U, { uTip: i }), Object.assign({ ornek: seyrek ? n[i] >> 1 : n[i] }, o)); }
    }
    // kutu: havuzun ekranda kapladığı yer (0..1); dışına hiç dokunulmaz
    pencere(ortak, ki, kutu) {
      const M = this.M, gl = M.gl, { w, h } = this.rt; M.bagla(this.rt);
      gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.floor(kutu[0] * w), Math.floor(kutu[1] * h), Math.ceil((kutu[2] - kutu[0]) * w) + 1, Math.ceil((kutu[3] - kutu[1]) * h) + 1);
      this._katilar(ortak, ki, false); this._yildizlar(ortak, h, ki.tan, true);
      gl.disable(gl.SCISSOR_TEST); return this.rt;
    }
    ciz(ortak, ki) { this._katilar(ortak, ki, true); }
    yildizCiz(ortak, ki, q, t, h) { this._yildizlar(ortak, h, ki.tan, false); }
  }
  MUM.Uzay = Uzay;
})();
