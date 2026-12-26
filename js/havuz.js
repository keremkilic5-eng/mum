/* havuz.js: erimiş mum. Akıntıyı 2B Navier-Stokes, yüzeyi dalga denklemi çözer;
   gölgelendirici alevi yansıtır, bal rengi derinliği ve dipteki evreni gösterir.
   Alan: uv = xz + 0.5 (1 birim dünya = 1 birim uv). */
(function () {
  'use strict';
  const MUM = window.MUM, { Geo, OLCU, GLSL, clamp } = MUM;
  const { kare, sabit, gurultu, alev, isik, cikis, tamEkranVS } = GLSL, PI = Math.PI;
  const HB = 112, KB = 224, DB = 176, EB = 256, TUR = 16;

  MUM.Havuz = class {
    constructor(M) {
      this.M = M;
      const ort = `in vec2 uv; uniform float uDt;\n` + gurultu + `
#define DUVAR(r) (smoothstep(.452, .420, r) * smoothstep(.014, .040, r))
`;
      // hız: kendini taşır, ısı akıntısı fitilden dışa ve çevresine döner, fare ve rüzgâr iter
      this.Phiz = M.program('hiz', tamEkranVS, ort + `
out vec2 o; uniform sampler2D uHiz; uniform vec4 uFare; uniform vec3 uRuz; uniform float uZ;
void main() {
  vec2 v0 = textureLod(uHiz, uv, 0.).xy, v = textureLod(uHiz, uv - v0 * uDt, 0.).xy;
  vec2 p = uv - .5; float r = length(p); vec2 n = p / max(r, .02), t = vec2(-n.y, n.x);
  float hal = smoothstep(.03, .14, r) * (1. - smoothstep(.22, .44, r));
  vec2 hedef = (t * .036 + n * .006) * hal;
  hedef += (gur(vec3(uv * .7, uZ * .021)).xy - .5) * .060 * hal;
  v += (hedef - v) * uDt * .55;
  v += uRuz.xy * uDt * (.35 + 1.3 * gur(vec3(uv * .8 + uZ * .07, uZ * .05)).a);
  vec2 d = uv - uFare.xy; float g = exp(-dot(d, d) / .0042);
  v += uFare.zw * g * uDt * 9.;
  float h = length(v); v *= min(1., .9 / max(h, 1e-4));
  o = v * DUVAR(r) * exp(-uDt * .25);
}`);
      this.Pdiv = M.program('div', tamEkranVS, ort + `
out float o; uniform sampler2D uHiz; uniform float uE;
void main() {
  o = .5 * (textureLod(uHiz, uv + vec2(uE, 0.), 0.).x - textureLod(uHiz, uv - vec2(uE, 0.), 0.).x + textureLod(uHiz, uv + vec2(0., uE), 0.).y - textureLod(uHiz, uv - vec2(0., uE), 0.).y);
}`);
      this.Pbas = M.program('basinc', tamEkranVS, ort + `
out float o; uniform sampler2D uBas, uDiv; uniform float uE;
void main() {
  float c = textureLod(uBas, uv, 0.).x;
  #define B(q) (length(q - .5) > .448 ? c : textureLod(uBas, q, 0.).x)
  o = (B(uv + vec2(uE, 0.)) + B(uv - vec2(uE, 0.)) + B(uv + vec2(0., uE)) + B(uv - vec2(0., uE)) - textureLod(uDiv, uv, 0.).x) * .25;
}`);
      this.Pgrad = M.program('gradyan', tamEkranVS, ort + `
out vec2 o; uniform sampler2D uBas, uHiz; uniform float uE;
void main() {
  vec2 g = .5 * vec2(textureLod(uBas, uv + vec2(uE, 0.), 0.).x - textureLod(uBas, uv - vec2(uE, 0.), 0.).x, textureLod(uBas, uv + vec2(0., uE), 0.).x - textureLod(uBas, uv - vec2(0., uE), 0.).x);
  o = (textureLod(uHiz, uv, 0.).xy - g) * DUVAR(length(uv - .5));
}`);
      // desenin yer değiştirmesi: iki katman nöbetleşe sıfırlanır, akıntı hiç bulanmaz
      this.Pkoor = M.program('koor', tamEkranVS, ort + `
out vec4 o; uniform sampler2D uHiz, uKoor; uniform vec2 uSifir; uniform vec3 uItme;   // itme: dokunulan yer ve güç
void main() {
  vec2 v = textureLod(uHiz, uv, 0.).xy * uDt;
  vec4 k = textureLod(uKoor, uv - v, 0.);
  vec2 d = uv - uItme.xy; v += d * uItme.z * exp(-dot(d, d) / .0045);               // parmak değince toz dışa açılır
  o = (k - v.xyxy) * vec4(uSifir.xx, uSifir.yy);
}`);
      // yüzey: sönümlü dalga
      this.Pdalga = M.program('dalga', tamEkranVS, ort + `
out vec2 o; uniform sampler2D uDal; uniform vec4 uFare; uniform vec3 uRuz; uniform float uE, uZ; uniform vec4 uDamlat;
void main() {
  vec2 c = textureLod(uDal, uv, 0.).xy; float r = length(uv - .5);
  #define Y(q) (length(q - .5) > .46 ? c : textureLod(uDal, q, 0.).xy)
  vec2 a = Y(uv + vec2(uE, 0.)), b = Y(uv - vec2(uE, 0.)), d = Y(uv + vec2(0., uE)), e = Y(uv - vec2(0., uE));
  vec2 lap = a + b + d + e - 4. * c;
  float v = c.y + lap.x * .30 + lap.y * .085;                 // gerilme + akmazlık
  vec2 q = uv - uFare.xy; float g = exp(-dot(q, q) / .0016);
  v += dot(q, uFare.zw) * g * uDt * 9.;                        // imleç önünde kabarır, ardında çukurlaşır
  v += (gur(vec3(uv * 1.7 - uRuz.xy * uZ * .16, uZ * .35)).g - .5) * uRuz.z * uDt * .075;
  v += dot(uv - .5, uRuz.xy) * uDt * .045;
  q = uv - uDamlat.xy; v -= uDamlat.z * exp(-dot(q, q) / uDamlat.w);
  v *= exp(-uDt * 1.9); float h = (c.x + v) * exp(-uDt * .55);
  o = vec2(h, v) * step(r, .475);
}`);
      this.Pegim = M.program('egim', tamEkranVS, `
in vec2 uv; out vec3 o; uniform sampler2D uDal; uniform float uE;
void main() { // kübik B-spline: yükseklik ızgarasından pürüzsüz eğim ve eğrilik
  vec2 p = uv / uE - .5, i = floor(p), f = p - i, g = 1. - f, a = f * f, b = a * f;
  vec4 wx = vec4(g.x * g.x * g.x, 4. - 6. * a.x + 3. * b.x, 1. + 3. * (f.x + a.x - b.x), b.x) / 6., wy = vec4(g.y * g.y * g.y, 4. - 6. * a.y + 3. * b.y, 1. + 3. * (f.y + a.y - b.y), b.y) / 6.;
  vec4 dx = .5 * vec4(-g.x * g.x, 3. * a.x - 4. * f.x, 1. + 2. * f.x - 3. * a.x, a.x), dy = .5 * vec4(-g.y * g.y, 3. * a.y - 4. * f.y, 1. + 2. * f.y - 3. * a.y, a.y);
  vec4 sx = vec4(g.x, 3. * f.x - 2., 1. - 3. * f.x, f.x), sy = vec4(g.y, 3. * f.y - 2., 1. - 3. * f.y, f.y), h, k, s;
  ivec2 c = ivec2(i);
  #define SATIR(j, E) { vec4 r = vec4(texelFetch(uDal, c + ivec2(-1, j), 0).x, texelFetch(uDal, c + ivec2(0, j), 0).x, texelFetch(uDal, c + ivec2(1, j), 0).x, texelFetch(uDal, c + ivec2(2, j), 0).x); h.E = dot(r, wx); k.E = dot(r, dx); s.E = dot(r, sx); }
  SATIR(-1, x) SATIR(0, y) SATIR(1, z) SATIR(2, w)
  o = vec3(dot(k, wy) / uE, dot(h, dy) / uE, (dot(s, wy) + dot(h, sy)) / (uE * uE));
}`);
      // sedefli altın akıntı deseni: sarmala sarılmış iplikler (dipteki gökadanın habercisi)
      this.Pdesen = M.program('desen', tamEkranVS, `
in vec2 uv; out vec4 o;\n` + gurultu + `
mat2 dn(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float sirt(float x) { return 1. - abs(x * 2. - 1.); }
void main() {
  vec2 p = uv - .5; float r = length(p);
  vec2 w = gur(vec3(p * .9, .2)).xy - .5, q = p + w * .12;
  float s = 2.5 * log(length(q) + .055);
  vec2 a = dn(s) * q, b = dn(s * 1.18 + .8) * q;
  float n1 = gur(vec3(a * 1.5, .13)).a, n2 = gur(vec3(b * 2.7, .61)).a, n3 = gur(vec3(dn(s * 1.05) * q * 6., .37)).a;
  float il = pow(sirt(n1), 7.) * .8 + pow(sirt(n2), 9.) * .55 + pow(sirt(n3 * .7 + n1 * .3), 12.) * .35;
  float bul = smoothstep(.38, .72, n1 * .6 + n2 * .4);
  float kol = .5 + .5 * cos(2. * (atan(p.y, p.x) + 2.5 * log(r + .055)) + w.x * 3.);
  il *= .35 + 1.0 * kol;
  o = vec4(clamp(il, 0., 1.), bul * (.4 + .6 * kol), kol, 1.);
}`);

      this.P = M.program('havuz', kare + sabit + `
layout(location = 0) in vec3 aPos; uniform sampler2D uDal, uKiyi; out vec3 vP;
void main() { // kıyının ötesindeki köşeler mumun içine gömülür, dalga kenardan taşmaz
  vP = aPos; float k = textureLod(uKiyi, vec2(atan(aPos.z, aPos.x) / 6.2831853 + 1., .5), 0.).g - length(aPos.xz);
  vP.y += clamp(textureLod(uDal, aPos.xz + .5, 0.).x, -.03, .03) * .55 * smoothstep(-.004, .040, k) - .10 * smoothstep(.004, .040, -k); gl_Position = VP * vec4(vP, 1.);
}`,
        kare + sabit + gurultu + alev + isik + cikis + GLSL.balmumu + `
in vec3 vP;
uniform sampler2D uEgim, uKoor, uDesen, uEvren, uKiyi;
uniform vec2 uFaz;       // katman ağırlıkları
uniform vec3 uAcik;      // x: evren penceresi, y: bal pusu, z: -
void main() {
  vec2 p = vP.xz, uv = p + .5; float r = length(p);
  vec2 rh = p / max(r, 1e-4);
  vec4 ky = textureLod(uKiyi, vec2(atan(p.y, p.x) / 6.2831853 + 1., .5), 0.);
  float kiyi = ky.g - r;
  vec3 eg = texture(uEgim, uv).xyz; vec2 e = eg.xy * .55;
  e += rh * exp(-max(kiyi, 0.) / .010) * .85;                  // kıyıda ve fitilde yüzey tırmanır
  e -= rh * exp(-max(r - .015, 0.) / .013) * .8;
  vec3 N = normalize(vec3(-e.x, 1., -e.y)), D = vP - Kam.xyz; float uz = length(D); vec3 V = -D / uz;
  float nv = clamp(dot(N, V), .02, 1.);
  float F = .034 + .966 * pow(1. - max(nv, .24), 5.);      // kıyı kıvrımı karanlık odayı yansıtıp çizgi olmasın
  float I = L0.w;

  // akıntıyla sürüklenen altın ince toz
  vec4 k = texture(uKoor, uv);
  vec3 d1 = texture(uDesen, uv + k.xy).rgb, d2 = texture(uDesen, uv + k.zw).rgb;
  vec3 ds = d1 * uFaz.x + d2 * uFaz.y;

  // yansıma: odanın ve alevin kendisi
  vec3 R = reflect(-V, N); R.y = max(R.y, .02); R = normalize(R);
  vec3 yan = ortam(R, .10); vec3 ay = uAlev.xyz + vec3(0., uAlev.w * .5, 0.) - vP; float ayu = max(dot(ay, R), 0.);
  if (length(ay - R * ayu) < uAlev.w * .62 + .12) yan += alevIz(vP + vec3(0., .001, 0.), R, 8, ign(gl_FragCoord.xy + ZAMAN * 37.)) * 1.7;

  // içeri kırılan ışın ve çanağın dibi
  vec3 T = refract(-V, N, 1. / 1.44);
  float cuk = smoothstep(0., .13, kiyi);
  float der = mix(.004, .20, cuk * cuk);
  vec3 dip = vP + T * (der / max(-T.y, .25));
  float iz = I * .9 / (dot(dip.xz, dip.xz) * 6. + .35);
  float kaus = clamp(1. - eg.z * .012, .35, 2.6);              // dalgalar ışığı dipte toplar
  vec3 yut = exp(-der / max(-T.y, .3) * vec3(1.6, 5.2, 15.));
  vec3 taban = vec3(.95, .80, .56) * LC.rgb * iz * .52 * mix(1., kaus, .7) * yut;
  taban *= (1. - .35 * ds.g) * mix(.25, 1., smoothstep(.0, .5, Kam.y));
  // sıvının kendi içinde saçılan bal rengi ışık
  vec3 sac = LC.rgb * vec3(1., .62, .22) * I * (.052 + .17 * exp(-r * 5.)) * (1. - exp(-der * 9.));
  float gz = dot(N, normalize(mix(L0.xyz, L1.xyz, .4) - vP));
  // altın toz: geniş, ipeksi parıltı
  vec3 H = normalize(normalize(L1.xyz - vP) + V); float ip = pow(sat(dot(normalize(N + vec3(e.x, 0., e.y) * .6), H)), 10.);
  vec3 toz = vec3(1., .66, .26) * LC.rgb * I / (dot(L1.xyz - vP, L1.xyz - vP) + .25) * (ds.r * (.10 + .75 * ip) + ds.g * .035) * smoothstep(.0, .42, Kam.y);

  vec2 ek = gl_FragCoord.xy * Boy.zw;
  vec2 kir = vec2(dot(N.xz, normalize(KamX.xyz).xz), dot(N.xz, normalize(KamY.xyz).xz)) * (-.10) / (1. + uz * .6);
  vec3 ev = textureLod(uEvren, clamp(ek + kir, .002, .998), 0.).rgb;
  float pen = uAcik.x * smoothstep(.03, .19, kiyi) * smoothstep(.012, .06, r);
  vec3 ici = mix(taban + sac, ev * mix(vec3(1.), vec3(1., .82, .55), uAcik.y) + sac * uAcik.y * .55 + taban * .10 * uAcik.y, pen);
  ici *= 1. + (kaus - 1.) * .60 * pen;                         // dalga sırtları ışığı toplar: halkalar pencerede de görünür
  ici += toz * mix(1., .55, pen);

  ici = ici * (1. - uAcik.z * .8) + vec3(1., .46, .075) * uAcik.z * 1.75;   // yüzeye değerken her yer bal
  // incecik kıyı filmi: altındaki katı mum görünür
  if (kiyi < .030) ici = mix(balmumuBoya(vP, normalize(N + vec3(0., .4, 0.)), V, .0, .0, .16), ici, smoothstep(-.002, .030, kiyi));
  yaz(ici * (1. - F) + yan * F, vP);
}`);
    }

    kur() { // tKiyi (mumun ağzının biçimi) sonradan verilir
      const M = this.M;
      this.hiz = M.cift({ w: HB, h: HB, f: 'RG16F' }); this.bas = M.cift({ w: HB, h: HB, f: 'R16F' }); this.div = M.rt({ w: HB, h: HB, f: 'R16F' });
      this.koor = M.cift({ w: KB, h: KB, f: 'RGBA16F' }); this.dal = M.cift({ w: DB, h: DB, f: 'RG16F' }); this.egim = M.rt({ w: EB, h: EB, f: 'RGBA16F' });
      for (const c of [this.hiz, this.bas, this.koor, this.dal]) for (const t of c.hepsi()) { M.bagla(t); M.temizle(0, 0, 0, 0); }
      const D = M.rt({ w: 1024, h: 1024, f: 'RGBA8', mip: true });
      this._desen = () => { M.gecis(this.Pdesen, D, { uGurultu: this.tGur }); M.mipla(D.t); const gl = M.gl; gl.bindTexture(D.t.target, D.t.id); if (M.aniso) gl.texParameterf(D.t.target, M.aniso.id, Math.min(8, M.aniso.max)); };
      this.tDesen = D.t;
      const G = new Geo(), nr = 72;
      G.izgara(144, nr, (u, v) => { const a = u * 2 * PI, r = 0.482 * Math.pow(Math.max(v, 1e-4), 0.8); return [Math.cos(a) * r, 0, Math.sin(a) * r]; }, { kapali: true });
      this.m = G.mesh(M);
      this.f0 = 0; this.t = 0; this.artik = 0; this.damlat = null; this.itme = [9, 9, 0];
    }

    dokun(x, z) { this.damlat = [x, z, 0.050, 0.0016]; this.itme = [x, z, 0.20]; }
    // fare: {x, z (uv), vx, vz (uv/sn)} ya da null; ruz: [x, z] dünya
    adim(dt, ruz, fare) {
      const M = this.M, g = { uGurultu: this.tGur }, H = 1 / 60;
      this.artik = Math.min(this.artik + dt, H * 2.01);
      while (this.artik >= H) {
        this.artik -= H; this.t += H;
        const sert = Math.hypot(ruz[0], ruz[1]), uRuz = [ruz[0] * 0.10, ruz[1] * 0.10, clamp(sert * 0.55 + 0.16, 0, 3)];
        const F = fare ? [fare.x, fare.z, clamp(fare.vx, -2, 2), clamp(fare.vz, -2, 2)] : [9, 9, 0, 0];
        // hız çözümü iki kareye bölünür: birinde taşınır, ötekinde sıkışmazlığı sağlanır. 'oku' hep çözülmüş hızdır
        const bas = () => { for (let i = 0; i < 4; i++) { M.gecis(this.Pbas, this.bas.yaz, { uBas: this.bas.oku.t, uDiv: this.div.t, uE: 1 / HB }); this.bas.cevir(); } };
        if ((this.tek = !this.tek)) {
          M.gecis(this.Phiz, this.hiz.yaz, Object.assign({ uHiz: this.hiz.oku.t, uDt: 2 * H, uFare: F, uRuz, uZ: this.t }, g));
          M.gecis(this.Pdiv, this.div, { uHiz: this.hiz.yaz.t, uE: 1 / HB }); bas();
        } else { bas(); M.gecis(this.Pgrad, this.hiz.oku, { uBas: this.bas.oku.t, uHiz: this.hiz.yaz.t, uE: 1 / HB }); }
        const a = Math.floor(this.t / TUR), b = Math.floor(this.t / TUR + 0.5);
        M.gecis(this.Pkoor, this.koor.yaz, { uHiz: this.hiz.oku.t, uKoor: this.koor.oku.t, uDt: H, uSifir: [a !== this._a ? 0 : 1, b !== this._b ? 0 : 1], uItme: this.itme }); this.koor.cevir(); this.itme[2] *= 0.88;
        this._a = a; this._b = b;
        const dm = this.damlat || [9, 9, 0, 1]; this.damlat = null;
        for (let i = 0; i < 2; i++) { M.gecis(this.Pdalga, this.dal.yaz, Object.assign({ uDal: this.dal.oku.t, uDt: H / 2, uFare: F, uRuz, uE: 1 / DB, uZ: this.t, uDamlat: i ? [9, 9, 0, 1] : dm }, g)); this.dal.cevir(); }
      }
      M.gecis(this.Pegim, this.egim, { uDal: this.dal.oku.t, uE: 1 / DB });
    }
    ciz(ortak, alevU, evren, acik) {
      const f = this.t / TUR, a = 1 - Math.abs(2 * (f - Math.floor(f)) - 1);
      this.M.ciz(this.P, this.m, Object.assign({ uDal: this.dal.oku.t, uEgim: this.egim.t, uKoor: this.koor.oku.t, uDesen: this.tDesen, uEvren: evren, uKiyi: this.tKiyi, uFaz: [a, 1 - a], uAcik: acik }, ortak, alevU), { yuz: 'hic' });
    }
  };
})();
