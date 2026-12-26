/* glsl.js: bütün malzemelerin ortak gölgelendirici parçaları.
   Dünya ölçüsü: erimiş mumun yüzeyi y = 0, mumun ekseni x = z = 0. */
(function () {
  'use strict';
  const MUM = window.MUM;

  const OLCU = MUM.OLCU = {
    HAVUZ_R: 0.445,     // erimiş mumun yarıçapı
    MUM_R: 0.5,         // mumun dış yarıçapı
    MUM_ALT: -1.5,      // mumun oturduğu yer
    CER_Z: -1.0,        // çerçevenin ön düzlemi
    CER_Y: 0.42,        // çerçevenin merkezi (alevin yüksekliği)
    DUVAR_Z: -1.18,
    ALEV_Y: 0.085,      // alevin başladığı yükseklik
    OLCEK: 40,          // mumun içindeki evrenin ölçeği
  };
  const f = (x) => { const s = String(x); return /[.e]/.test(s) ? s : s + '.'; };

  const kare = `
layout(std140) uniform Kare {
  mat4 VP; mat4 Gor;
  vec4 Kam;     // xyz konum, w zaman
  vec4 KamX;    // sağ * tan
  vec4 KamY;    // yukarı * tan
  vec4 KamZ;    // ileri; w: mercek kaydırma x
  vec4 Boy;     // en, boy, 1/en, 1/boy
  vec4 L0;      // alevin alt ışık noktası, w: şiddet
  vec4 L1;      // alevin üst ışık noktası, w: kor
  vec4 LC;      // ışık rengi, w: alevin canı 0..1
  vec4 Ruz;     // rüzgâr, w: sertlik
  vec4 Ilr;     // x: ilerleme, y: dalış, z: odak, w: diyafram
  vec4 Fare;    // xy konum (ndc), zw hız
};
#define PI 3.14159265359
#define sat(x) clamp(x, 0., 1.)
#define ZAMAN Kam.w
`;

  const sabit = Object.keys(OLCU).map((k) => `#define ${k} ${f(OLCU[k])}`).join('\n') + '\n';

  const gurultu = `
uniform sampler3D uGurultu;   // r,g,b: 4, 8, 16 frekans; a: toplamları
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float h11(float p) { p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 h13(float p) { vec3 q = fract(vec3(p) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
vec4 gur(vec3 p) { return textureLod(uGurultu, p, 0.); }
float fbm(vec3 p) { return textureLod(uGurultu, p, 0.).a * .8 + textureLod(uGurultu, p * 4.07 + .31, 0.).a * .2; }
`;

  // Alevin biçimi: hem alevin kendisi hem de sıvı mumdaki yansıması aynı işlevi kullanır.
  const alev = `
uniform sampler2D uOmurga;    // alevin omurgası: xz kayma, genişlik, ısı
uniform vec4 uAlev;           // xyz taban, w boy
uniform vec4 uAlev2;          // x: yarıçap, y: çalkantı, z: zaman, w: can
float alevKesit(float h) { return 2.55 * pow(max(h + .03, 0.), .62) * pow(max(1. - h, 0.), .92); }
vec3 alevIsi(vec3 p) {
  float h = (p.y - uAlev.y) / uAlev.w;
  if (h < -.05 || h > 1.) return vec3(0.);
  vec4 s = textureLod(uOmurga, vec2(h * .96875 + .015625, .5), 0.);
  vec2 q = p.xz - uAlev.xz - s.xy;
  vec4 n = textureLod(uGurultu, vec3(p.x * 1.3, p.y * .55 - uAlev2.z * .9, p.z * 1.3), 0.) - .5;
  q += n.xy * uAlev2.y * h * uAlev.w * .55;
  float R = uAlev2.x * alevKesit(h) * s.z;
  float d = length(q) / max(R, 1e-4);
  float govde = 1. - smoothstep(.46, 1.02, d);
  // parlak bölge kenarlarda daha aşağıdan başlar: fitilin çevresinde koyu bir koni kalır
  float yuk = smoothstep(.06, .46, h + .20 * d * d) * (1. - .45 * smoothstep(.72, 1., h));
  float koyu = (1. - smoothstep(.0, .85, d)) * (1. - smoothstep(.12, .52, h));
  float e = govde * yuk * (1. - .93 * koyu);
  float isi = sat(govde * 1.25) * (.55 + .45 * smoothstep(.12, .55, h)) * (1. - .35 * smoothstep(.7, 1., h));
  vec3 c = mix(vec3(1., .15, .010) * .20, vec3(1., .38, .055) * .80, smoothstep(.10, .55, isi));
  c = mix(c, vec3(1., .67, .26) * 2.2, smoothstep(.45, 1., isi) * smoothstep(.12, .48, h));
  c *= e;
  // tabandaki mavi yanma bölgesi
  float mavi = smoothstep(.45, .92, d) * (1. - smoothstep(.95, 1.25, d)) * (1. - smoothstep(.05, .34, h)) * smoothstep(-.05, .05, h);
  c += vec3(.012, .15, .62) * mavi * .060;
  // dibi saran ince turuncu kabuk: alevin dış çizgisi fitile kadar okunur
  c += vec3(1., .30, .05) * smoothstep(.50, .86, d) * (1. - smoothstep(.90, 1.12, d)) * smoothstep(-.02, .10, h) * (1. - smoothstep(.16, .40, h)) * .20;
  c += vec3(.9, .20, .03) * koyu * govde * .045;
  return c * uAlev2.w;
}
// ışın boyunca topla
vec3 alevIz(vec3 ro, vec3 rd, int adim, float kay) {
  // alevi saran eğik silindir: ekseni tabandan uca gider
  vec2 o = textureLod(uOmurga, vec2(.5, .5), 0.).xy, u = textureLod(uOmurga, vec2(.985, .5), 0.).xy;
  vec3 oc = ro - uAlev.xyz; float R = uAlev2.x * 1.30 + length(o - u * .5) * 1.15 + uAlev2.y * uAlev.w * .20;
  vec2 q = oc.xz - u * (oc.y / uAlev.w), r = rd.xz - u * (rd.y / uAlev.w);
  float A = max(dot(r, r), 1e-5), B = dot(q, r), D = B * B - A * (dot(q, q) - R * R);
  if (D <= 0.) return vec3(0.);
  D = sqrt(D); float ry = abs(rd.y) < 1e-4 ? 1e-4 : rd.y, y0 = (-.05 * uAlev.w - oc.y) / ry, y1 = (uAlev.w - oc.y) / ry;
  float a = max(max((-B - D) / A, min(y0, y1)), 0.), b = min((-B + D) / A, max(y0, y1));
  if (b <= a) return vec3(0.);
  float ds = (b - a) / float(adim);
  vec3 c = vec3(0.);
  for (int i = 0; i < adim; i++) c += alevIsi(ro + rd * (a + (float(i) + kay) * ds));
  return c * ds / max(uAlev2.x, 1e-3) * 2.1;
}
`;

  // Işık: alev çizgisel bir ışık kaynağı, oda önceden süzülmüş bir yansıma küpü.
  const isik = `
uniform samplerCube uOrtam;
float D_GGX(float a2, float nh) { float d = (nh * a2 - nh) * nh + 1.; return a2 / (PI * d * d); }
float V_GGX(float a2, float nv, float nl) {
  float v = nl * sqrt(nv * nv * (1. - a2) + a2), l = nv * sqrt(nl * nl * (1. - a2) + a2);
  return .5 / max(v + l, 1e-4);
}
vec3 F_S(vec3 f0, float u) { float x = 1. - u, x2 = x * x; return f0 + (1. - f0) * x2 * x2 * x; }

// "Mum dibine ışık vermez": alevden çıkan ışın mumun ağzına takılıyorsa orası karanlıkta kalır.
float mumGolge(vec3 P) {
  float g = 0.;
  for (int i = 0; i < 3; i++) {
    vec3 L = mix(L0.xyz, L1.xyz, float(i) * .5);
    float t = (L.y - .02) / max(L.y - P.y, 1e-3);
    float r = length(L.xz + (P.xz - L.xz) * t);
    g += (P.y > .02 || t > 1.) ? 1. : smoothstep(MUM_R - .035, MUM_R + .05, r);
  }
  return mix(.05, 1., g / 3.);
}

void alevIsigi(vec3 P, vec3 N, vec3 V, vec3 f0, float puruz, out vec3 yay, out vec3 par) {
  vec3 a = L0.xyz - P, b = L1.xyz - P, m = (a + b) * .5;
  float d2 = dot(m, m), d = sqrt(d2);
  vec3 L = m / d;
  vec3 E = LC.rgb * (L0.w / (d2 + .02));
  yay = E * sat(dot(N, L));
  // yansıma: ışık çizgisi üzerinde yansıyan ışına en yakın nokta
  vec3 R = reflect(-V, N), ab = b - a;
  float ra = dot(R, a), rb = dot(R, ab);
  float t = sat((ra * rb - dot(a, ab)) / max(dot(ab, ab) - rb * rb, 1e-4));
  vec3 c = a + ab * t;
  vec3 k = dot(c, R) * R - c;
  c += k * sat(.07 / max(length(k), 1e-4));
  float cd = length(c); vec3 Lp = c / cd;
  float al = puruz * puruz, al2 = sat(al + .07 / (2. * cd) + .12 / (3. * cd) * .5);
  vec3 H = normalize(Lp + V);
  float nl = sat(dot(N, Lp)), nv = max(dot(N, V), .02), nh = sat(dot(N, H)), vh = sat(dot(V, H));
  float a2 = al * al, norm = al / al2;
  par = E * nl * D_GGX(a2, nh) * norm * V_GGX(a2, nv, nl) * F_S(f0, vh);
}
vec3 ortam(vec3 d, float puruz) { return textureLod(uOrtam, d, puruz * 6.).rgb; }
vec3 ortamYansi(vec3 N, vec3 V, vec3 f0, float puruz) {
  float nv = max(dot(N, V), .0);
  // Karis'in çevresel BRDF yaklaşımı
  vec4 r = puruz * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04);
  float a004 = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y;
  vec2 ab = vec2(-1.04, 1.04) * a004 + r.zw;
  return ortam(reflect(-V, N), puruz) * (f0 * ab.x + ab.y);
}
`;

  const cikis = `
layout(location = 0) out vec4 cikti;
void yaz(vec3 c, vec3 P) { cikti = vec4(min(c, vec3(48.)), dot(P - Kam.xyz, KamZ.xyz)); }
`;

  const tamEkranVS = `
out vec2 uv;
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); uv = p; gl_Position = vec4(p * 2. - 1., 0., 1.); }
`;

  MUM.GLSL = { kare, sabit, gurultu, alev, isik, cikis, tamEkranVS };

  /* ---------- ortak dokular ---------- */

  // Döşenebilir 3B gürültü (64^3). GPU'da dilim dilim üretilir.
  MUM.gurultuYap = function (M) {
    const gl = M.gl, N = 64;
    const P = M.program('gurultu', tamEkranVS, `
in vec2 uv; out vec4 o; uniform float uZ;
// tam sayı karması (PCG3D): eksenlere bağlı çizgilenme olmaz
vec3 hs(vec3 p, float per, float s) { uvec3 v = uvec3(mod(p, per) + s) * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return vec3(v >> 8u) / 8388607.5 - 1.; }
float gn(vec3 p, float per, float s) {
  p *= per; vec3 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6. - 15.) + 10.);
  #define K(a) dot(hs(i + a, per, s), f - a)
  return mix(mix(mix(K(vec3(0,0,0)), K(vec3(1,0,0)), u.x), mix(K(vec3(0,1,0)), K(vec3(1,1,0)), u.x), u.y),
             mix(mix(K(vec3(0,0,1)), K(vec3(1,0,1)), u.x), mix(K(vec3(0,1,1)), K(vec3(1,1,1)), u.x), u.y), u.z);
}
void main() {
  vec3 p = vec3(uv, uZ);
  float a = gn(p, 4., 0.), b = gn(p, 8., 17.), c = gn(p, 16., 43.);
  o = vec4(a * .72 + .5, b * .72 + .5, c * .72 + .5, (a * .56 + b * .29 + c * .15) * 1.0 + .5);
}`);
    return {
      P,
      uret() {
        const t = M.tex({ w: N, h: N, d: N, f: 'RGBA8', sar: 'tekrar', mip: true });
        const fb = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb); M.hedef = fb;
        gl.viewport(0, 0, N, N);
        for (let z = 0; z < N; z++) {
          gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t.id, 0, z);
          M.ciz(P, null, { uZ: (z + 0.5) / N }, { test: false, yazD: false, yuz: 'hic' });
        }
        gl.deleteFramebuffer(fb); M.hedef = undefined;
        M.mipla(t);
        return t;
      },
    };
  };

  // Odanın yansıması: uzakta başka mumlar, soğuk ay ışığı alan uzun pencereler.
  // Her mip, o pürüzlülükte görülecek bulanık oda.
  MUM.ortamYap = function (M) {
    const gl = M.gl, N = 64;
    const P = M.program('ortam', tamEkranVS, `
in vec2 uv; out vec4 o; uniform float uYuz, uPuruz;
#define PI 3.14159265359
vec3 yon(float f, vec2 p) {
  p = p * 2. - 1.;
  if (f < .5) return vec3(1., -p.y, -p.x); if (f < 1.5) return vec3(-1., -p.y, p.x);
  if (f < 2.5) return vec3(p.x, 1., p.y); if (f < 3.5) return vec3(p.x, -1., -p.y);
  if (f < 4.5) return vec3(p.x, -p.y, 1.); return vec3(-p.x, -p.y, -1.);
}
vec3 isikci(vec3 d, vec3 L, float kesk, vec3 c, float s2) {
  float k = kesk / (1. + kesk * s2);            // pürüz arttıkça ışık yayılır, enerji korunur
  return c * (k / kesk) * exp(k * (dot(d, normalize(L)) - 1.));
}
void main() {
  vec3 d = normalize(yon(uYuz, uv));
  float s = uPuruz * uPuruz, s2 = s * s * .9 + .0004;
  vec3 c = mix(vec3(.0060, .0040, .0026), vec3(.0030, .0038, .0075), smoothstep(-.6, .7, d.y)); // karanlık oda
  c += vec3(.030, .014, .005) * exp(-2.6 * (d.y + 1.));              // yerden seken sıcaklık
  // uzaktaki mumlar: kameranın arkasında bir avize ve iki yanda şamdanlar
  for (int i = 0; i < 14; i++) {
    float a = float(i) / 14. * 6.2831 + .2, r = .34 + .1 * sin(float(i) * 2.4);
    c += isikci(d, vec3(cos(a) * r, .86 + .1 * sin(a * 3.), .62 + sin(a) * r * .6), 900., vec3(1., .56, .22) * 15., s2);
  }
  for (int i = 0; i < 6; i++) {
    float y = float(i) * .17 - .2;
    c += isikci(d, vec3(-1.25, y, .75 + .2 * float(i & 1)), 700., vec3(1., .5, .18) * 8., s2);
    c += isikci(d, vec3(1.35, y + .08, .55 + .2 * float(i & 1)), 700., vec3(1., .5, .18) * 7., s2);
  }
  c += isikci(d, vec3(0., .75, .75), 5., vec3(.075, .036, .013), s2);
  c += isikci(d, vec3(.1, .05, 1.), 2.4, vec3(.150, .082, .032), s2);   // kameranın ardındaki loş, sıcak oda
  // sol üstte ay ışığı alan üç uzun pencere
  for (int j = 0; j < 3; j++) for (int i = 0; i < 6; i++) {
    vec3 L = vec3(-1.0 + float(j) * .19, .28 + float(i) * .105, .42 + float(j) * .28);
    c += isikci(d, L, 420., vec3(.20, .36, .80) * 1.5, s2);
  }
  c += isikci(d, vec3(.95, -.1, -.5), 9., vec3(.012, .022, .055), s2);
  o = vec4(c, 1.);
}`);
    return {
      P,
      uret() {
        const t = M.tex({ w: N, h: N, kup: true, f: 'R11F_G11F_B10F', mip: true });
        const fb = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb); M.hedef = fb;
        for (let m = 0; m < 7; m++) {
          const w = Math.max(1, N >> m); gl.viewport(0, 0, w, w);
          for (let y = 0; y < 6; y++) {
            gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + y, t.id, m);
            M.ciz(P, null, { uYuz: y, uPuruz: m / 6 }, { test: false, yazD: false, yuz: 'hic' });
          }
        }
        gl.deleteFramebuffer(fb); M.hedef = undefined;
        return t;
      },
    };
  };
})();
