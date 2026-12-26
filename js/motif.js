/* motif.js: çerçevenin motifleri. Tezhip geleneğinden: rumi, helezon, hatayi, tepelik.
   Hepsi tuvale çizilir, uzaklık alanıyla kabartılıp altına dönüşür. */
(function () {
  'use strict';
  const MUM = window.MUM, { clamp, kabart } = MUM;
  const { uzaklik, bulanik, paketle, tuval } = kabart;
  const PI = Math.PI;

  /* --- temel motifler (bulundukları yönde, birim boyda çizilir) --- */
  function yerlestir(x, px, py, aci, sx, sy, f) { x.save(); x.translate(px, py); x.rotate(aci); x.scale(sx, sy); f(x); x.restore(); }

  // ayrık rumi yaprak: sapı (0,0), ucu (1,0) yönünde kıvrılır
  function rumi(x, px, py, aci, boy, yan) {
    yerlestir(x, px, py, aci, boy, boy * yan, () => {
      x.beginPath(); x.moveTo(0, 0);
      x.bezierCurveTo(0.03, -0.24, 0.32, -0.44, 0.63, -0.27);
      x.bezierCurveTo(0.80, -0.17, 0.86, 0.03, 1.06, -0.06);
      x.bezierCurveTo(1.03, 0.13, 0.80, 0.20, 0.64, 0.05);
      x.bezierCurveTo(0.61, 0.24, 0.40, 0.33, 0.24, 0.17);
      x.bezierCurveTo(0.15, 0.08, 0.07, 0.06, 0, 0);
      x.fill();
      x.globalCompositeOperation = 'destination-out';
      x.lineWidth = 0.05; x.beginPath(); x.moveTo(0.15, -0.05); x.bezierCurveTo(0.28, -0.22, 0.52, -0.22, 0.70, -0.06); x.stroke();
      x.lineWidth = 0.035; x.beginPath(); x.moveTo(0.22, 0.05); x.bezierCurveTo(0.32, 0.14, 0.44, 0.13, 0.52, 0.03); x.stroke();
      x.globalCompositeOperation = 'source-over';
    });
  }
  // sivri uçlu damla / soğan kubbe taç yaprak: kökü (0,0), ucu yukarı (0,-1)
  function damla(x, px, py, aci, boy, en, oyma) {
    yerlestir(x, px, py, aci, en, boy, () => {
      x.beginPath(); x.moveTo(0, 0);
      x.bezierCurveTo(-0.62, -0.18, -0.60, -0.62, -0.20, -0.80); x.quadraticCurveTo(-0.05, -0.88, 0, -1);
      x.quadraticCurveTo(0.05, -0.88, 0.20, -0.80); x.bezierCurveTo(0.60, -0.62, 0.62, -0.18, 0, 0); x.fill();
      if (oyma) {
        x.globalCompositeOperation = 'destination-out'; x.lineWidth = oyma;
        x.beginPath(); x.moveTo(0, -0.18); x.lineTo(0, -0.66); x.stroke();
        x.globalCompositeOperation = 'source-over';
      }
    });
  }
  // değişken kalınlıkta kıvrım
  function kivrim(x, f, k0, k1, n) {
    n = n || 60; const s = [], t = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n, a = f(Math.max(0, u - 0.004)), b = f(Math.min(1, u + 0.004)), p = f(u);
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, k = (k0 + (k1 - k0) * u) / 2;
      s.push([p[0] - dy / l * k, p[1] + dx / l * k]); t.push([p[0] + dy / l * k, p[1] - dx / l * k]);
    }
    x.beginPath(); s.concat(t.reverse()).forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.closePath(); x.fill();
    const a = f(0), b = f(1);
    x.beginPath(); x.arc(a[0], a[1], k0 / 2, 0, 7); x.fill(); x.beginPath(); x.arc(b[0], b[1], k1 / 2, 0, 7); x.fill();
  }
  const bez = (a, b, c, d) => (t) => { const u = 1 - t; return [0, 1].map((i) => u * u * u * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t * t * t * d[i]); };
  const sarmal = (cx, cy, r0, r1, a0, tur) => (t) => { const r = r0 * Math.pow(r1 / r0, t), a = a0 + tur * 2 * PI * t; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; };
  const teget = (f, t) => { const a = f(Math.max(0, t - 0.01)), b = f(Math.min(1, t + 0.01)); return Math.atan2(b[1] - a[1], b[0] - a[0]); };
  function yildiz(x, cx, cy, r, ic, n, a0) { x.beginPath(); for (let i = 0; i < n * 2; i++) { const a = (a0 || 0) + i * PI / n - PI / 2, q = i & 1 ? r * ic : r; x.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); } x.closePath(); x.fill(); }
  function top(x, a, b, r) { x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); }

  /* --- katmanlar: yarım motif çizilir, iki kenardan aynalanarak sürer --- */
  const PED = 40, OLC = MUM.telefon ? 0.5 : 1;      // çizimler hep aynı birimde, doku OLC kadar küçük
  function katman(w, h, ciz, duz) {
    const G = (w + 2 * PED) * OLC, Y = h * OLC, g = w * OLC, x = tuval(G, Y); x.scale(OLC, OLC);
    const yer = duz ? [[PED, 1], [PED - w, 1], [PED + w, 1]] : [[PED, 1], [PED, -1], [PED + 2 * w, -1]];
    for (const [k, s] of yer) { x.save(); x.translate(k, 0); x.scale(s, 1); ciz(x); x.restore(); }
    const d = uzaklik(x, G, Y), o = new Float32Array(g * Y);
    for (let y = 0; y < Y; y++) o.set(d.subarray(y * G + PED * OLC, y * G + PED * OLC + g), y * g);
    if (OLC !== 1) for (let i = 0; i < o.length; i++) o[i] /= OLC;
    return o;
  }
  // yükseklik alanını dokuya çevir
  function dokula(H, maske, w, h, o) {
    const g = w * OLC, y = h * OLC;
    return { w: g, h: y, px: paketle(bulanik(H, g, y, 1, o.sarX), maske, g, y, Object.assign({}, o, { guc: o.guc * OLC, oyukR: Math.max(2, o.oyukR * OLC) })) };
  }
  const yast = (d, g) => { if (d <= 0) return 0; const t = 1 - Math.min(d / g, 1); return Math.sqrt(1 - t * t); };
  // katmanları yüksekliğe göre üst üste bindir: [uzaklık, yastık genişliği, kabarma, taban]
  function bindir(n, K) {
    const H = new Float32Array(n), D = new Float32Array(n).fill(-1e3);
    for (const [d, g, y, t] of K) for (let i = 0; i < n; i++) { if (d[i] > 0) { const v = yast(d[i], g) * y + t; if (v > H[i]) H[i] = v; } if (d[i] > D[i]) D[i] = d[i]; }
    return { H, D };
  }
  const yapragi = (x) => (f, t, yan, boy, don) => { const p = f(t); rumi(x, p[0], p[1], teget(f, t) + (don || 0.6) * yan, boy, yan); };
  const cicegi = (x, p, r, en, n, a) => { for (let i = 0; i < n; i++) damla(x, p[0], p[1], (a || 0) + i * 2 * PI / n, r, en, 0); };

  /* --- 1. rumi kuşağı: lacivert mine üstüne altın helezon (yarım dilim, aynalı) --- */
  function rumiKusak() {
    const w = 512, h = 384, der = PI / 180, n = w * h * OLC * OLC;
    const S = sarmal(240, 198, 152, 30, 50 * der, 1.9), S2 = sarmal(88, 92, 54, 12, 20 * der, -1.35), S3 = sarmal(376, 88, 52, 12, 225 * der, 1.3), S4 = sarmal(438, 334, 35, 9, 0, 1.15);
    const bag = [
      [bez([462, 246], [428, 250], [386, 268], S(0)), 15, 19], [bez(S(0.055), [170, 366], [80, 382], [0, 356]), 17, 15],
      [bez(S(0.17), [122, 186], [128, 142], S2(0)), 14, 13], [bez(S(0.30), [262, 98], [306, 74], S3(0)), 13, 12], [bez([500, 286], [492, 308], [473, 314], S4(0)), 10, 10],
    ];
    const sap = katman(w, h, (x) => { kivrim(x, S, 19, 9, 150); kivrim(x, S2, 13, 7, 80); kivrim(x, S3, 12, 7, 80); kivrim(x, S4, 10, 6, 60); bag.forEach((b) => kivrim(x, b[0], b[1], b[2])); });
    const yaprak = katman(w, h, (x) => {
      const y = yapragi(x);
      y(S, 0.115, -1, 104, 0.55); y(S, 0.225, -1, 84, 0.45); y(S, 0.38, -1, 96, 0.35); y(S, 0.475, -1, 104, 0.6); y(S, 0.60, -1, 62, 0.7);
      y(S, 0.03, 1, 92, 0.75); y(S, 0.15, 1, 84, 0.8); y(S, 0.255, 1, 66, 0.8);
      y(S2, 0.16, 1, 58, 0.5); y(S2, 0.36, 1, 60, 0.4); y(S2, 0.62, -1, 34, 0.7);
      y(S3, 0.16, -1, 62, 0.45); y(S3, 0.34, -1, 60, 0.35); y(S3, 0.56, -1, 46, 0.4);
      y(S4, 0.30, -1, 44, 0.5); y(S4, 0.52, -1, 40, 0.4); y(bag[1][0], 0.5, -1, 56, 0.6); y(bag[0][0], 0.35, -1, 58, 0.8);
    });
    const c1 = katman(w, h, (x) => { cicegi(x, [512, 192], 122, 62, 5, 0); cicegi(x, S(1), 40, 30, 3, 0); damla(x, 0, 322, 1.12, 92, 44, 0); damla(x, 0, 334, 0, 214, 62, 0); });
    const c2 = katman(w, h, (x) => { cicegi(x, [512, 192], 122, 62, 5, PI / 5); cicegi(x, S(1), 40, 30, 3, PI / 3); damla(x, 0, 326, 0.58, 138, 48, 0); });
    const c3 = katman(w, h, (x) => {
      cicegi(x, [512, 192], 82, 40, 10, PI / 10); damla(x, 0, 330, 0, 130, 34, 0); top(x, 0, 342, 17); top(x, ...S(1), 12);
      top(x, ...S2(1), 11); top(x, ...S3(1), 11); top(x, ...S4(1), 9);
      for (const p of [[24, 60], [0, 30], [36, 214], [166, 40], [286, 24], [470, 34], [512, 24], [420, 178], [366, 352], [300, 358], [138, 296], [512, 358], [22, 372]]) top(x, p[0], p[1], 7.5);
    });
    const { H, D } = bindir(n, [[sap, 10, 9, 0], [yaprak, 15, 13, 2], [c1, 26, 16, 1], [c2, 26, 17, 5], [c3, 13, 11, 17]]);
    return dokula(H, (i) => D[i] * 0.5 + 0.5, w, h, { guc: 0.85, oyukR: 8, oyukG: 0.10 });
  }

  /* --- 2. tepelik: delikli, dışa sivrilen dış kuşak (alfa kanalı uzaklık alanı, yarım dilim) --- */
  function tepelik() {
    const w = 256, h = 384, n = w * h * OLC * OLC;
    const k1 = bez([12, 352], [-38, 236], [62, 200], [126, 152]), k2 = bez([126, 152], [190, 104], [238, 76], [256, 10]);
    const T1 = sarmal(118, 262, 40, 9, 150 * PI / 180, 1.25), T2 = sarmal(196, 176, 26, 7, 60 * PI / 180, -1.2);
    const govde = katman(w, h, (x) => {
      x.fillRect(-4, 342, w + 8, 46);
      kivrim(x, k1, 26, 24); kivrim(x, k2, 24, 13);
      kivrim(x, bez([256, 348], [206, 338], [120, 344], T1(0)), 13, 11); kivrim(x, T1, 11, 7);
      kivrim(x, bez([256, 286], [246, 246], [226, 222], T2(0)), 11, 9); kivrim(x, T2, 9, 6);
    });
    const yaprak = katman(w, h, (x) => {
      rumi(x, 124, 156, -2.62, 82, -1); rumi(x, 194, 106, -2.40, 66, -1); rumi(x, 36, 226, -2.25, 66, -1);
      rumi(x, 256, 262, PI + 0.66, 104, 1); rumi(x, 256, 336, PI + 0.34, 122, 1);
      yapragi(x)(T1, 0.22, 1, 40, 0.6); yapragi(x)(T1, 0.02, -1, 46, 0.7);
      damla(x, 0, 306, 0.98, 78, 34, 0);
    });
    const orta = katman(w, h, (x) => { damla(x, 256, 302, 0, 206, 66, 0); damla(x, 0, 304, 0, 152, 48, 0); kivrim(x, (t) => [0, 352 - t * 60], 15, 12); });
    const ust = katman(w, h, (x) => { damla(x, 256, 288, 0, 134, 34, 0); top(x, 256, 320, 16); damla(x, 0, 292, 0, 98, 25, 0); top(x, 0, 324, 13); top(x, ...T1(1), 11); top(x, ...T2(1), 9); for (let i = 0; i < 8; i++) top(x, 16 + i * 32, 365, 9.5); });
    const { H, D } = bindir(n, [[govde, 13, 12, 0], [yaprak, 16, 14, 2], [orta, 26, 17, 3], [ust, 13, 10, 17]]);
    return dokula(H, (i) => 0.5 + D[i] / 24, w, h, { guc: 0.85, oyukR: 8, oyukG: 0.10 });
  }
  /* --- 3. yazı kuşağı: kabarık harfler --- */
  function yaziKusak(metin) {
    const w = 1696, h = 80;
    const d = katman(w, h, (x) => {
      x.font = "57px 'Bona Nova', serif"; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
      try { x.letterSpacing = '19px'; } catch (e) { /* eski tarayıcı */ }
      const n = 1, ad = w;
      for (let i = 0; i < n; i++) {
        x.fillText(metin, ad * (i + 0.5) + 9, 60); x.lineWidth = 2.4; x.strokeText(metin, ad * (i + 0.5) + 9, 60);
        yildiz(x, ad * i, 40, 21, 0.42, 8); x.globalCompositeOperation = 'destination-out'; top(x, ad * i, 40, 4.5); x.globalCompositeOperation = 'source-over';
        for (const s of [-1, 1]) { yildiz(x, ad * i + s * 44, 40, 9, 0.4, 4); x.fillRect(ad * i + s * 90 - 26, 38.4, 52, 3); }
      }
      x.fillRect(-4, 5, w + 8, 2.6); x.fillRect(-4, h - 7.6, w + 8, 2.6);
    }, true);
    const H = new Float32Array(d.length); for (let i = 0; i < H.length; i++) H[i] = Math.min(Math.max(d[i], 0), 6) * 1.1;
    return dokula(H, (i) => clamp(d[i] * 0.4 + 0.3, 0, 1), w, h, { sarX: true, guc: 0.9, oyukR: 4, oyukG: 0 });
  }

  /* --- 4. kuzey göğü haritası (kutup yıldızı ortada, alev onun önünde yanıyor) ---
     [sağ açıklık (saat), yükselim (derece), kadir] */
  const Y = {
    pol: [2.53, 89.26, 2.0], koc: [14.85, 74.16, 2.1], phe: [15.35, 71.83, 3.0], umd: [17.54, 86.59, 4.3], ume: [16.77, 82.04, 4.2], umz: [15.73, 77.79, 4.3], umh: [16.29, 75.76, 4.9],
    dub: [11.06, 61.75, 1.8], mer: [11.03, 56.38, 2.4], fek: [11.90, 53.69, 2.4], meg: [12.26, 57.03, 3.3], ali: [12.90, 55.96, 1.8], miz: [13.40, 54.93, 2.2], alk: [13.79, 49.31, 1.9],
    caf: [0.15, 59.15, 2.3], sch: [0.68, 56.54, 2.2], nav: [0.95, 60.72, 2.5], ruc: [1.43, 60.24, 2.7], seg: [1.91, 63.67, 3.4],
    ald: [21.31, 62.59, 2.4], alf: [21.48, 70.56, 3.2], err: [23.66, 77.63, 3.2], icp: [22.83, 66.20, 3.5], zcp: [22.18, 58.20, 3.4],
    ed: [17.94, 51.49, 2.2], ras: [17.51, 52.30, 2.8], kum: [17.54, 55.18, 4.9], xdr: [17.89, 56.87, 3.7], ddr: [19.21, 67.66, 3.1], edr: [19.80, 70.27, 3.8], cdr: [18.35, 72.73, 3.6], zdr: [17.15, 65.71, 3.2], hdr: [16.40, 61.51, 2.7], tdr: [16.03, 58.57, 4.0], idr: [15.42, 58.97, 3.3], thu: [14.07, 64.38, 3.7], kdr: [12.56, 69.79, 3.9], ldr: [11.52, 69.33, 3.8],
    den: [20.69, 45.28, 1.3], sad: [20.37, 40.26, 2.2], gie: [20.77, 33.97, 2.5], dcy: [19.75, 45.13, 2.9], alb: [19.51, 27.96, 3.1],
    veg: [18.62, 38.78, 0.0], she: [18.83, 33.36, 3.5], sul: [18.98, 32.69, 3.2],
    mir: [3.41, 49.86, 1.8], alg: [3.14, 40.96, 2.1], gpe: [3.08, 53.51, 2.9], dpe: [3.72, 47.79, 3.0], epe: [3.96, 40.01, 2.9], zpe: [3.90, 31.88, 2.9],
    cap: [5.28, 46.00, 0.1], men: [5.99, 44.95, 1.9], tau: [6.00, 37.21, 2.6], iau: [4.95, 33.17, 2.7], eln: [5.44, 28.61, 1.7],
    alp: [0.14, 29.09, 2.1], mrc: [1.16, 35.62, 2.1], alm: [2.07, 42.33, 2.1], sct: [23.06, 28.08, 2.4], mrk: [23.08, 15.21, 2.5], agn: [0.22, 15.18, 2.8],
    arc: [14.26, 19.18, 0.0], izr: [14.75, 27.07, 2.4], sgn: [14.53, 38.31, 3.0], nek: [15.03, 40.39, 3.5], dbo: [15.26, 33.31, 3.5], rbo: [14.53, 30.37, 3.6],
    alc: [15.58, 26.71, 2.2], bcb: [15.46, 29.11, 3.7], tcb: [15.55, 31.36, 4.1], gcb: [15.71, 26.30, 3.8], ecb: [15.96, 26.88, 4.1],
    zhe: [16.69, 31.60, 2.8], hhe: [16.72, 38.92, 3.5], phe2: [17.25, 36.81, 3.2], ehe: [17.00, 30.93, 3.9], bhe: [16.50, 21.49, 2.8], dhe: [17.25, 24.84, 3.1],
    cas: [7.58, 31.89, 1.6], plx: [7.76, 28.03, 1.1], alh: [6.63, 16.40, 1.9], teg: [6.73, 25.13, 3.0], was: [7.34, 21.98, 3.5],
    reg: [10.14, 11.97, 1.4], alj: [10.33, 19.84, 2.0], adh: [10.28, 23.42, 3.4], ras2: [9.88, 26.01, 3.9], eps: [9.76, 23.77, 3.0], zos: [11.24, 20.52, 2.6], dnb: [11.82, 14.57, 2.1], che: [11.24, 15.43, 3.3],
    ham: [2.12, 23.46, 2.0], shr: [1.91, 20.81, 2.6], alt: [19.85, 8.87, 0.8], cor: [12.93, 38.32, 2.9], ple: [3.79, 24.11, 2.9], aldb: [4.60, 16.51, 0.9],
  };
  const CIZGI = [
    'pol umd ume umz koc phe umh umz', 'dub mer fek meg ali miz alk', 'meg dub', 'caf sch nav ruc seg', 'ald alf err icp zcp ald', 'icp alf',
    'ed ras kum xdr ed', 'xdr ddr edr cdr zdr hdr tdr idr thu kdr ldr', 'den sad alb', 'gie sad dcy', 'veg she sul veg', 'gpe mir dpe epe zpe', 'mir alg', 'cap men tau eln iau cap',
    'sct alp mrc alm', 'sct mrk agn alp', 'arc izr dbo nek sgn rbo arc', 'tcb bcb alc gcb ecb', 'zhe hhe phe2 ehe zhe bhe', 'ehe dhe', 'cas teg alh', 'cas plx was', 'reg alj adh ras2 eps', 'alj zos dnb che reg', 'ham shr',
  ];
  function gokHarita(boy) {
    const x = tuval(boy, boy), R = boy / 2, k = boy / 2048, sinir = 6, donus = -2.42;
    const yer = (sa, yuk) => { const r = (90 - yuk) / (90 - sinir) * R * 0.86, a = sa / 24 * 2 * PI + donus; return [R + Math.sin(a) * r, R - Math.cos(a) * r]; };
    const cember = (r, kal) => { x.lineWidth = kal * k; x.beginPath(); x.arc(R, R, r * R, 0, 7); x.stroke(); };
    // güneş: şemse adını güneşten alır
    for (let i = 0; i < 48; i++) {
      const uz = i % 4 === 0 ? 0.300 : i % 2 ? 0.205 : 0.245, ic = 0.085;
      yerlestir(x, R, R, i * PI / 24, 1, 1, () => {
        const a = ic * R, b = uz * R; x.beginPath();
        if (i % 4 === 0) { x.moveTo(-7 * k, -a); x.lineTo(0, -b); x.lineTo(7 * k, -a); x.fill(); }
        else { x.lineWidth = 3.2 * k; x.moveTo(0, -a); x.bezierCurveTo(11 * k, -a - (b - a) * 0.33, -11 * k, -a - (b - a) * 0.66, 0, -b); x.stroke(); }
      });
    }
    cember(0.078, 6);
    for (let i = 0; i < 12; i++) yerlestir(x, R, R, i * PI / 6, 1, 1, () => { x.beginPath(); x.ellipse(0, -0.046 * R, 0.0105 * R, 0.023 * R, 0, 0, 7); x.fill(); });
    top(x, R, R, 0.020 * R); for (let i = 0; i < 12; i++) { const a = (i + 0.5) * PI / 6; top(x, R + Math.sin(a) * 0.064 * R, R - Math.cos(a) * 0.064 * R, 0.0042 * R); }
    // yükselim çemberleri ve saat çizgileri
    [60, 30].forEach((y) => cember((90 - y) / (90 - sinir) * 0.86, 3));
    cember(0.86, 5); cember(0.895, 3); cember(0.965, 7);
    for (let i = 0; i < 24; i++) yerlestir(x, R, R, i * PI / 12 + donus, 1, 1, () => { x.globalAlpha = i % 6 ? 0.55 : 0.9; x.lineWidth = 2.2 * k; x.beginPath(); x.moveTo(0, -0.31 * R); x.lineTo(0, -0.86 * R); x.stroke(); x.globalAlpha = 1; });
    for (let i = 0; i < 360; i++) yerlestir(x, R, R, i * PI / 180, 1, 1, () => { const u = i % 15 === 0 ? 0.956 : i % 5 === 0 ? 0.935 : 0.915; x.lineWidth = (i % 5 ? 2.2 : 3.6) * k; x.beginPath(); x.moveTo(0, -0.897 * R); x.lineTo(0, -u * R); x.stroke(); });
    for (let i = 0; i < 24; i++) { const a = (i + 0.5) * PI / 12; yildiz(x, R + Math.sin(a) * 0.942 * R, R - Math.cos(a) * 0.942 * R, 11 * k, 0.4, 4, a); }
    // tutulum: Güneş'in yıl boyunca gezdiği yol
    x.lineWidth = 4 * k; x.setLineDash([16 * k, 9 * k]); x.beginPath();
    let acik = false;
    for (let i = 0; i <= 360; i++) {
      const l = i * PI / 180, e = 0.40909, yk = Math.asin(Math.sin(e) * Math.sin(l)) * 180 / PI, sa = ((Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)) * 12 / PI) + 24) % 24;
      if (yk > sinir) { const p = yer(sa, yk); acik ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]); acik = true; } else acik = false;
    }
    x.stroke(); x.setLineDash([]);
    // takımyıldızlar
    x.lineWidth = 3.4 * k;
    CIZGI.forEach((c) => { const n = c.split(' '); for (let i = 1; i < n.length; i++) {
      const a = yer(...Y[n[i - 1]]), b = yer(...Y[n[i]]), d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, p = Math.min(17 * k, d * 0.3), ux = (b[0] - a[0]) / d, uy = (b[1] - a[1]) / d;
      x.beginPath(); x.moveTo(a[0] + ux * p, a[1] + uy * p); x.lineTo(b[0] - ux * p, b[1] - uy * p); x.stroke();
    } });
    for (const ad in Y) if (ad !== 'pol') { const s = Y[ad], p = yer(s[0], s[1]), r = (20 - s[2] * 3.1) * k; yildiz(x, p[0], p[1], Math.max(r, 6 * k), 0.40, s[2] < 1.5 ? 8 : s[2] < 3 ? 6 : 4, s[0]); }
    return x.canvas;
  }

  /* --- 5. duvardaki başlık: oyulup varaklanmış harfler --- */
  function duvarYazi(satirlar, w, h, punto, aralik) {
    const x = tuval(w, h), yaz = () => { x.font = `${punto}px 'Bona Nova', serif`; try { x.letterSpacing = -punto * 0.012 + 'px'; } catch (e) { /* eski tarayıcı */ } };
    x.textBaseline = 'alphabetic'; yaz();
    const gen = Math.max(...satirlar.map((s) => x.measureText(s).width)) + punto * 0.12;
    if (gen > w) { punto *= w / gen; yaz(); }                                  // en uzun satır sığsın
    satirlar.forEach((s, i) => x.fillText(s, punto * 0.06, punto * 0.86 + i * punto * aralik));
    const d = uzaklik(x, w, h), H = new Float32Array(w * h);
    const s = w / 1024; for (let i = 0; i < H.length; i++) H[i] = -Math.min(Math.max(d[i] / s, 0), 9) * 0.8;
    return { w, h, px: paketle(bulanik(H, w, h, 1), (i) => clamp(d[i] * 0.5 + 0.5, 0, 1), w, h, { guc: 0.9 * s, oyukG: 0 }) };
  }

  MUM.motif = { rumiKusak, tepelik, yaziKusak, gokHarita, duvarYazi };
})();
