/* isleme.js: görüntü işleme.
   Sahne düşük çözünürlükte, her karede piksel altı kaydırılarak çizilir; kareler zamanla
   birleşip tam çözünürlüğe yükselir (TAAU). Ardından odak, parlama, sıcak hava, renk ve gren. */
(function () {
  'use strict';
  const MUM = window.MUM, { GLSL } = MUM, { kare, gurultu, tamEkranVS } = GLSL;
  const KAT = 6;
  // geçmiş kare 10 bitte saklanır: önce sıkıştırılmış, sonra karekökü alınmış ışık
  const GECMIS = `vec3 gecmis(vec3 v) { v *= v; return v / max(1. - max(v.r, max(v.g, v.b)), .012); }\n`;

  // bir piksel bozuk çıkarsa (tanımsız işlem) siyah sayılır: parlamayla bütün ekrana yayılmasın
  const TEMIZ = `vec3 temiz(vec3 c) { return c.r + c.g + c.b < 1e5 ? c : vec3(0.); }\n`;

  MUM.Isleme = class {
    constructor(M) {
      this.M = M;
      this.Pzaman = M.program('zaman', tamEkranVS, kare + gurultu + GECMIS + TEMIZ + `
in vec2 uv; out vec4 o;
uniform sampler2D uT, uG;      // bu kare, birikmiş geçmiş
uniform mat4 uVPo;             // önceki karenin izdüşümü
uniform vec4 uJ;               // xy: piksel altı kayma, z: geçmiş geçersiz, w: kare sayısı
uniform vec2 uB;               // bu karenin boyutu
vec3 Yc(vec3 c) { return vec3(dot(c, vec3(.25, .5, .25)), .5 * (c.r - c.b), dot(c, vec3(-.25, .5, -.25))); }
vec3 Rg(vec3 c) { return max(vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z), 0.); }
void main() {
  vec2 q = uv * uB; ivec2 i = ivec2(floor(q + uJ.xy)), son = ivec2(uB) - 1;
  vec3 c = vec3(0.), m1 = vec3(0.), m2 = vec3(0.); float w = 0., wm = 0., dy = 1e9;
  for (int k = 0; k < 5; k++) {
    ivec2 y = k == 0 ? ivec2(0) : k == 1 ? ivec2(1, 0) : k == 2 ? ivec2(-1, 0) : k == 3 ? ivec2(0, 1) : ivec2(0, -1);
    vec4 s = texelFetch(uT, clamp(i + y, ivec2(0), son), 0); s.rgb = temiz(s.rgb);
    vec3 t = Yc(s.rgb / (1. + max(s.r, max(s.g, s.b)))); vec2 d = vec2(i + y) + .5 - uJ.xy - q; float g = exp(-dot(d, d) * 2.9);
    c += t * g; w += g; m1 += t; m2 += t * t; dy = min(dy, s.a); if (k == 0) wm = g;
  }
  c /= w; m1 *= .2; m2 = sqrt(max(m2 * .2 - m1 * m1, 0.));
  vec2 n = uv * 2. - 1.;
  vec3 P = Kam.xyz + (KamZ.xyz + KamX.xyz * (n.x - KamX.w) + KamY.xyz * (n.y - KamY.w)) * dy;
  vec4 e = uVPo * vec4(P, 1.); vec2 g = e.xy / e.w * .5 + .5, B = vec2(textureSize(uG, 0));
  float yeni = uJ.z, hiz = length((g - uv) * B);
  if (e.w <= 0. || g.x < 0. || g.y < 0. || g.x > 1. || g.y > 1.) yeni = 1.;
  vec3 h;
  if (hiz < .02) h = texelFetch(uG, ivec2(gl_FragCoord.xy), 0).rgb;
  else { // geçmişi keskin (Catmull-Rom) oku
    vec2 p = g * B, ic = floor(p - .5) + .5, f = p - ic;
    vec2 w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f), w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f), w12 = w1 + w2;
    vec2 a0 = (ic - 1.) / B, a3 = (ic + 2.) / B, a12 = (ic + w2 / w12) / B;
    h = textureLod(uG, a12, 0.).rgb * w12.x * w12.y; float hw = w12.x * w12.y;
    h += textureLod(uG, vec2(a12.x, a0.y), 0.).rgb * w12.x * w0.y + textureLod(uG, vec2(a0.x, a12.y), 0.).rgb * w0.x * w12.y + textureLod(uG, vec2(a3.x, a12.y), 0.).rgb * w3.x * w12.y + textureLod(uG, vec2(a12.x, a3.y), 0.).rgb * w12.x * w3.y;
    hw += w12.x * (w0.y + w3.y) + w12.y * (w0.x + w3.x); h = clamp(h / hw, 0., 1.);
  }
  vec3 k = Yc(h * h);
  // geçmiş, komşuluğun renk kutusundan taşarsa kırpılır: hayalet iz kalmaz
  vec3 kut = m2 * mix(1.7, 1.05, clamp(hiz * .5, 0., 1.)) + .002, dk = k - m1, ad = abs(dk) / kut;
  float mx = max(ad.x, max(ad.y, ad.z)); if (mx > 1.) k = m1 + dk / mx;
  float al = mix(.030, .115, wm * wm) + clamp(hiz * .012, 0., .10); al = mix(al, 1., yeni);
  o = vec4(sqrt(Rg(mix(k, c, al))) + (ign(gl_FragCoord.xy + uJ.w * 5.588) - .5) / 1023., 1.);
}`);

      // yarı çözünürlük; alfa kanalına odak bulanıklığı yazılır
      this.Pyari = M.program('yari', tamEkranVS, kare + GECMIS + `
in vec2 uv; out vec4 o; uniform sampler2D uT, uAna;
void main() {
  // odaktaki nesnenin kenarı bir piksel genişletilir: bulanık arka plan kenarı basamaklandırmasın
  vec2 e = .32 / vec2(textureSize(uAna, 0)); float z = min(min(textureLod(uAna, uv + e, 0.).a, textureLod(uAna, uv - e, 0.).a), min(textureLod(uAna, uv + vec2(e.x, -e.y), 0.).a, textureLod(uAna, uv + vec2(-e.x, e.y), 0.).a));
  o = vec4(gecmis(textureLod(uT, uv, 0.).rgb), clamp((z - Ilr.z) / max(z, .05) * Ilr.w, -1., 1.));
}`);
      this.Pasagi = M.program('asagi', tamEkranVS, TEMIZ + `
in vec2 uv; out vec4 o; uniform sampler2D uT, uEk; uniform vec2 uE; uniform float uEkG;
void main() {
  vec3 c = textureLod(uT, uv, 0.).rgb * .125;
  for (int i = 0; i < 4; i++) {
    vec2 k = vec2(i & 1, i >> 1) * 2. - 1.;
    c += textureLod(uT, uv + k * uE, 0.).rgb * .125 + textureLod(uT, uv + k * uE * 2., 0.).rgb * .03125;
    c += textureLod(uT, uv + (i < 2 ? vec2(k.x, 0.) : vec2(0., k.x)) * uE * 2., 0.).rgb * .0625;
  }
  if (uEkG > 0.) { vec3 e = vec3(0.); for (int i = 0; i < 4; i++) e += temiz(textureLod(uEk, uv + (vec2(i & 1, i >> 1) * 2. - 1.) * uE, 0.).rgb); c += min(e * .25, vec3(24.)) * uEkG; }
  o = vec4(c, 1.);
}`);
      this.Pyukari = M.program('yukari', tamEkranVS, `
in vec2 uv; out vec4 o; uniform sampler2D uT; uniform vec2 uE; uniform vec3 uAg;
void main() {
  vec3 c = textureLod(uT, uv, 0.).rgb * .25;
  for (int i = 0; i < 4; i++) {
    vec2 k = vec2(i & 1, i >> 1) * 2. - 1.;
    c += textureLod(uT, uv + k * uE, 0.).rgb * .0625 + textureLod(uT, uv + (i < 2 ? vec2(k.x, 0.) : vec2(0., k.x)) * uE, 0.).rgb * .125;
  }
  o = vec4(c * uAg, 1.);
}`);
      // altın açıyla dağılan örneklerle mercek bulanıklığı
      this.Pbok = M.program('bokeh', tamEkranVS, `
in vec2 uv; out vec4 o; uniform sampler2D uT; uniform vec2 uE; uniform float uR; uniform int uN;
void main() {
  vec4 m = textureLod(uT, uv, 0.); float mc = abs(m.a), enb = mc, w = 1.; vec3 c = m.rgb;
  for (int i = 1; i <= uN; i++) {
    float r = sqrt(float(i) / float(uN)), a = float(i) * 2.39996;
    vec4 s = textureLod(uT, uv + vec2(cos(a), sin(a)) * r * uR * uE, 0.);
    float sc = abs(s.a), g = smoothstep(r - .20, r + .04, s.a > m.a + .06 ? min(sc, mc * 1.3) : sc);   // arkadaki keskin nesne öndekine bulaşmasın
    c += s.rgb * g; w += g; enb = max(enb, sc * g);
  }
  o = vec4(c / w, enb);
}`);
      // örnekler arasındaki boşlukları dolduran ikinci, küçük tur
      this.Pdolgu = M.program('dolgu', tamEkranVS, `
in vec2 uv; out vec4 o; uniform sampler2D uT; uniform vec2 uE; uniform float uR;
void main() {
  vec4 m = textureLod(uT, uv, 0.), s = m; float w = 1., r = uR * clamp(m.a * 1.15, 0., 1.);
  for (int i = 0; i < 10; i++) {
    float a = float(i) * 2.39996 + .5, q = sqrt((float(i) + .7) / 10.);
    vec4 k = textureLod(uT, uv + vec2(cos(a), sin(a)) * q * r * uE, 0.); float g = step(m.a * .5, k.a + .02); s += k * g; w += g;
  }
  o = vec4(s.rgb / w, m.a);
}`);
      this.Pson = M.program('son', tamEkranVS, kare + gurultu + GECMIS + TEMIZ + `
in vec2 uv; out vec4 o;
uniform sampler2D uT, uBul, uPar, uUst; uniform vec2 uE;
uniform vec4 uIsi;      // alev ucunun ekrandaki yeri, boyu, güç
uniform vec4 uFilm;     // x: mum perdesi, y: renk kayması, z: perde (0 kapalı), w: poz
uniform vec4 uTon;      // xyz: gölge rengi, w: köşe karartma
uniform vec3 uPg;       // x: parlama payı, y: üst katmanın örtücülüğü, z: odak var mı
vec3 film(vec3 c) { // ACES (Hill)
  c = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777) * c;
  c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .4329510) + .238081);
  return clamp(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * c, 0., 1.);
}
void main() {
  vec2 p = uv; float en = Boy.x / Boy.y;
  // alevin üstünde titreyen sıcak hava
  if (uIsi.w > .001) {
    vec2 d = (uv - uIsi.xy) * vec2(en, 1.) / max(uIsi.z, .001);
    float m = exp(-d.x * d.x * 3.2 / (1. + max(d.y, 0.) * .5)) * smoothstep(-.35, .35, d.y) * exp(-max(d.y, 0.) * .55);
    if (m > .004) { vec2 n = gur(vec3(d * vec2(.35, .20) - vec2(0., ZAMAN * .34), ZAMAN * .06)).rg - .5; p += n * m * uIsi.w * uIsi.z * .085; }
  }
  // mumun yüzeyinden geçerken merceğe sıvanan ince tabaka
  if (uFilm.x > .001) {
    vec2 q = uv * vec2(en, 1.);
    vec2 n = gur(vec3(q * .55 + vec2(0., ZAMAN * .035), Ilr.x * 1.6)).rg - .5, n2 = gur(vec3(q * 1.7 + n * .4 + vec2(0., ZAMAN * .06), Ilr.x * 2.)).gb - .5;
    p += (n * .34 + n2 * .10) * uFilm.x * smoothstep(0., .25, uFilm.x);
  }
  vec3 c = textureLod(uT, p, 0.).rgb;
  vec3 k1 = textureLod(uT, p + vec2(uE.x, 0.), 0.).rgb, k2 = textureLod(uT, p - vec2(uE.x, 0.), 0.).rgb, k3 = textureLod(uT, p + vec2(0., uE.y), 0.).rgb, k4 = textureLod(uT, p - vec2(0., uE.y), 0.).rgb;
  vec3 enaz = min(c, min(min(k1, k2), min(k3, k4))), encok = max(c, max(max(k1, k2), max(k3, k4)));
  c = gecmis(clamp(c + (c - (k1 + k2 + k3 + k4) * .25) * .55, enaz, encok));
  if (uPg.z > 0.) {
    vec4 b = textureLod(uBul, p, 0.);
    c = mix(c, b.rgb, smoothstep(.05, .30, b.a));
  }
  vec3 u = temiz(textureLod(uUst, p, 0.).rgb);
  c = c * exp(-dot(u, vec3(.3, .5, .2)) * uPg.y) + u;
  vec3 par;
  if (uFilm.y > .0005) { vec2 k = (p - .5) * uFilm.y; par = vec3(textureLod(uPar, p + k, 0.).r, textureLod(uPar, p, 0.).g, textureLod(uPar, p - k, 0.).b); } else par = textureLod(uPar, p, 0.).rgb;
  c = c * (1. - uPg.x) + par * uPg.x;
  c *= uFilm.w; c *= mix(vec3(1.), vec3(1.08, .84, .36), min(uFilm.x * .75, .62));                  // tabakanın içinden bakınca her şey bala çalar
  c += uFilm.x * vec3(.62, .25, .030) * (.10 + .015 * dot(par, vec3(.33)));
  vec2 v = (uv - .5) * vec2(mix(1., en, .45), 1.); c *= 1. - uTon.w * smoothstep(.18, 1.05, dot(v, v) * 2.1);
  c = film(c);
  // gölgeler laciverte, ışıklar bala döner
  float l = dot(c, vec3(.2126, .7152, .0722));
  c += uTon.xyz * (1. - smoothstep(0., .35, l)) * .5;
  c = mix(vec3(l), c, 1.06);
  c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c));
  // gren, bantlaşmayı da kırar
  float g = h21(gl_FragCoord.xy + fract(ZAMAN) * vec2(113.1, 71.7)) + h21(gl_FragCoord.yx + fract(ZAMAN * 1.3) * vec2(37.3, 91.1)) - 1.;
  c += g * (.008 + .010 * (1. - l));
  o = vec4(c * uFilm.z, 1.);
}`);
      this.gec = 0; this.sifirla = true; this.az = false;      // az: zayıf ekran kartı
    }

    // W,H: ekrana giden boy; w,h: sahnenin çizildiği boy
    boyutla(W, H, w, h) {
      const M = this.M;
      if (W !== this.W || H !== this.H) {
        [...(this.gecmis || []), this.yari, this.bok, this.bok2, this.ustY, this.ustT, ...(this.kat || [])].forEach((t) => M.rtSil(t));
        this.W = W; this.H = H;
        this.gecmis = [0, 1].map(() => M.rt({ w: W, h: H, f: 'RGB10_A2' }));
        const y = [Math.ceil(W / 2), Math.ceil(H / 2)];
        this.yari = M.rt({ w: y[0], h: y[1], f: 'RGBA16F' }); this.bok = M.rt({ w: y[0], h: y[1], f: 'RGBA16F' }); this.bok2 = M.rt({ w: y[0], h: y[1], f: 'RGBA16F' });
        this.ustY = M.rt({ w: y[0], h: y[1], f: 'R11F_G11F_B10F' }); this.ustT = null;
        this.kat = [];
        let a = y[0], b = y[1];
        for (let i = 0; i < KAT; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.kat.push(M.rt({ w: a, h: b, f: 'R11F_G11F_B10F' })); }
        this.sifirla = true;
      }
      if (w !== this.w || h !== this.h) { M.rtSil(this.ana); this.w = w; this.h = h; this.ana = M.rt({ w, h, f: 'RGBA16F', derinlik: true }); }
    }
    // yıldızlar tam çözünürlükte çizilir; bu tampon ancak evrene girince açılır
    tamUst() { return this.ustT || (this.ustT = this.M.rt({ w: this.W, h: this.H, f: 'R11F_G11F_B10F' })); }

    zaman(vpOnce, jx, jy) {
      const M = this.M, a = this.gecmis[this.gec], b = this.gecmis[this.gec ^ 1];
      M.olc('zaman');
      M.gecis(this.Pzaman, b, { uT: this.ana.t, uG: a.t, uVPo: vpOnce, uJ: [jx, jy, this.sifirla ? 1 : 0, this.sayi = (this.sayi + 1 | 0) % 64], uB: [this.w, this.h], uGurultu: this.tGur });
      this.gec ^= 1; this.sifirla = false; this.net = b;
      return b;
    }

    bitir(o) { // {ust, ustG, ustO, isi, film, ton, bokeh, parlama, pg}
      const M = this.M, g = { uGurultu: this.tGur };
      M.olc('yari'); M.gecis(this.Pyari, this.yari, { uT: this.net.t, uAna: this.ana.t });
      let bul = this.yari;
      if (o.bokeh > 0.004) { M.olc('bokeh'); M.gecis(this.Pbok, this.bok, { uT: this.yari.t, uE: [1 / this.yari.w, 1 / this.yari.h], uR: this.yari.h * 0.026, uN: this.az ? 21 : 31 }); M.gecis(this.Pdolgu, this.bok2, { uT: this.bok.t, uE: [1 / this.yari.w, 1 / this.yari.h], uR: this.yari.h * 0.0085 }); bul = this.bok2; }
      M.olc('parlama');
      let k = this.yari;
      this.kat.forEach((t, i) => { M.gecis(this.Pasagi, t, { uT: k.t, uE: [1 / k.w, 1 / k.h], uEk: o.ust.t, uEkG: i === 0 ? o.ustG : 0 }); k = t; });
      for (let i = KAT - 1; i > 0; i--) { const s = this.kat[i]; M.gecis(this.Pyukari, this.kat[i - 1], { uT: s.t, uE: [1 / s.w, 1 / s.h], uAg: o.parlama[i] }, { kar: 'tum' }); }
      M.olc('son');
      M.gecis(this.Pson, null, Object.assign({ uT: this.net.t, uBul: bul.t, uPar: this.kat[0].t, uUst: o.ust.t, uE: [1 / this.W, 1 / this.H], uIsi: o.isi, uFilm: o.film, uTon: o.ton, uPg: [o.pg, o.ustO, o.bokeh > 0.004 ? 1 : 0] }, g));
      M.olc(null);
    }
  };
})();
