/* ana.js: sahneyi kurar, kaydırmayı kameraya, fareyi rüzgâra çevirir. */
(function () {
  'use strict';
  const MUM = window.MUM, { clamp, lerp, smooth, v3, persp, viewMat, mul4, OLCU } = MUM;
  const $ = (s) => document.querySelector(s), kok = document.documentElement;
  const sakin = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- kamera yolu ---------- */
  MUM.DIKEY = 1.25;                 // en/boy bunun altındaysa başlık çerçevenin altına iner
  const GIRIS = MUM.GIRIS = 0.60;   // kaydırmanın bu anında mumun yüzeyinden geçilir
  // [an, konum x y z, bakış x y z, tan(görüş/2), odak noktası y z, diyafram]
  const DIS = [
    [0.00, 0.00, 0.62, 10.40, 0.00, 0.42, -1.00, 0.2493, 0.30, 0.0, 0.30],
    [0.20, -0.62, 0.74, 7.00, 0.00, 0.36, -0.60, 0.2500, 0.30, 0.0, 0.45],
    [0.44, -0.36, 0.86, 3.35, 0.02, 0.20, 0.00, 0.2650, 0.25, 0.0, 0.85],
    [0.64, 0.16, 1.02, 1.95, 0.01, 0.06, 0.04, 0.2950, 0.10, 0.1, 1.00],
    [0.80, 0.05, 0.86, 1.06, 0.00, -0.04, 0.10, 0.3300, 0.00, 0.1, 0.90],
    [0.92, 0.00, 0.37, 0.545, 0.00, -0.24, 0.11, 0.3800, 0.00, 0.2, 0.60],
    [1.00, 0.00, 0.00, 0.290, 0.00, -0.90, -0.12, 0.4250, 0.00, 0.2, 0.20],
  ];
  const yol = MUM.yol = function (K, t) { // düzensiz aralıklı Catmull-Rom
    let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++;
    const a = K[Math.max(0, i - 1)], b = K[i], c = K[i + 1], d = K[Math.min(K.length - 1, i + 2)], h = c[0] - b[0], u = clamp((t - b[0]) / h, 0, 1);
    const u2 = u * u, u3 = u2 * u, o = [];
    for (let k = 1; k < b.length; k++) {
      const m0 = i === 0 ? (c[k] - b[k]) / h * 0.4 : (c[k] - a[k]) / (c[0] - a[0]), m1 = i === K.length - 2 ? (c[k] - b[k]) / h : (d[k] - b[k]) / (d[0] - b[0]);
      o.push((2 * u3 - 3 * u2 + 1) * b[k] + (u3 - 2 * u2 + u) * h * m0 + (-2 * u3 + 3 * u2) * c[k] + (u3 - u2) * h * m1);
    }
    return o;
  };
  const kamera = MUM.kamera = function (p, bak, tan, sx, sy) {
    const z = v3.norm(v3.sub(p, bak)), x = v3.norm(v3.cross([0, 1, 0], z)), y = v3.cross(z, x);
    return { p, x, y, zg: z, z: v3.mul(z, -1), tan, sx: sx || 0, sy: sy || 0 };
  };
  // piksel altı kayma dizisi (Halton 2, 3)
  const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
  const KAYMA = Array.from({ length: 24 }, (_, i) => [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5]);

  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';   // hikâye hep baştan başlar

  async function basla() {
    const tuval = $('#sahne');
    let M;
    try { M = new MUM.Motor(tuval); } catch (e) { console.warn(e); kok.classList.add('duz'); return; }
    MUM.motor = M;
    const parametre = new URLSearchParams(location.search);
    const zayif = /(UHD|HD Graphics|Iris|Mali|Adreno|PowerVR|SwiftShader|Basic Render|llvmpipe)/i.test(M.gpu) && !/Arc/i.test(M.gpu);

    const gurY = MUM.gurultuYap(M), ortY = MUM.ortamYap(M);
    const alev = new MUM.Alev(M), cer = new MUM.Cerceve(M), mum = new MUM.Mum(M), havuz = new MUM.Havuz(M), isl = new MUM.Isleme(M);
    const uzay = MUM.Uzay ? new MUM.Uzay(M) : null, toz = MUM.Toz ? new MUM.Toz(M) : null;

    let yukP = 0; const yuk = (x) => { yukP = Math.max(yukP, x); kok.style.setProperty('--yuk', yukP.toFixed(3)); };
    // sırayı tarayıcıya bırak (setTimeout'un 4 ms alt sınırına takılmadan)
    const kanal = new MessageChannel(); let coz = null; kanal.port1.onmessage = () => coz();
    const nefes = () => new Promise((r) => { coz = r; kanal.port2.postMessage(0); });
    let tGur, tOrt;
    try {
      const derle = M.hazir((x) => yuk(x * 0.35)), yazi = document.fonts.load("40px 'Bona Nova'", 'MUM DİBİNE IŞIK VERMEZ ışğdbe');
      let derlendi = false; const tamam = () => { derlendi = true; }; derle.then(tamam, tamam);      // hatası aşağıdaki await'te ele alınır
      await yazi; await nefes();
      /* İki sıra: ekran kartının işleri programlar derlenir derlenmez verilir,
         o dokuları pişirirken işlemci geometriyi kurar. */
      const kart = [() => {
        tGur = havuz.tGur = isl.tGur = gurY.uret(); tOrt = ortY.uret();
        havuz.kur(); if (toz) toz.kur(tGur); if (uzay) kart.push(...uzay.kur(tGur)); havuz._desen();
      }], islemci = [() => mum.kur(), () => cer.kur(), ...[0, 1, 2].map((i) => () => cer.islemci[i]())];
      let yapilan = 0;
      while (kart.length || islemci.length) {
        if (derlendi && kart.length) { kart.shift()(); yuk(0.35 + 0.004 * ++yapilan); }
        else if (islemci.length) { islemci.shift()(); yuk(0.80 - 0.1 * islemci.length); }
        else { await derle; derlendi = true; continue; }
        await nefes();
      }
      await derle;
    } catch (e) { console.error(e); kok.classList.add('duz'); return; }
    havuz.tKiyi = mum.tKiyi; if (uzay) uzay.tTel = cer.tRumi;
    for (const a of cer.adimlar) { a(); await nefes(); }
    yuk(0.88);

    const siyah = M.tex({ w: 1, h: 1, veri: new Uint8Array([4, 6, 16, 255]) });
    const kare = M.kare(), kareIc = M.kare(), kareUst = M.kare();

    /* ---------- ekran ---------- */
    let en = 1, boy = 1, oran = 1, sig = '', yer = '', portre = false, kadraj = { sx: 0, sy: 0, tan: 0.2493 };
    const ilkSoz = $('p.soz'), bekle = $('#bekle');
    const EN_AZ = 0.42, EN_COK = 1;
    let kalite = parametre.has('olcek') ? +parametre.get('olcek') : null, olcek = kalite || (zayif ? 0.58 : 0.8), sinir = 1, agir = false;       // agir: havuzun üstündeyken sahne bir kademe düşük çizilir
    isl.az = zayif;
    function boyutla(zorla) {
      const W = Math.max(1, tuval.clientWidth), H = Math.max(1, tuval.clientHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt((zayif ? 2.1e6 : 4.2e6) / (W * H))) * sinir;
      const tw = Math.round(W * dpr), th = Math.round(H * dpr);
      const S = Math.min(H, bekle.clientHeight || H);      // telefonda adres çubuğu açıkken görünen boy; tuval ondan uzundur
      const ol = olcek * (agir && zayif && !kalite ? 0.88 : 1), s = [tw, th, W, H, S, ol.toFixed(3)].join(), y = [W, H, S].join();
      if (s === sig && !zorla) return;
      sig = s; en = W; boy = H; oran = W / H; portre = oran < MUM.DIKEY;
      if (tuval.width !== tw || tuval.height !== th) { tuval.width = tw; tuval.height = th; }
      const w = Math.max(2, Math.round(tw * ol)), h = Math.max(2, Math.round(th * ol));
      isl.boyutla(tw, th, w, h);
      if (uzay) { const k = zayif ? 0.36 : 0.6; uzay.boyutla(Math.max(2, Math.round(tw * k)), Math.max(2, Math.round(th * k))); }
      if (y !== yer || zorla) { yer = y; yerlestir(W, H, S); }
    }
    /* Kadraj ve duvar yazısı: genişte solda dört satır, dikeyde altta iki satır. Hesap görünen boya (S) göre
       piksel üstünden yapılır, sonra tuvale çevrilir: adres çubuğu açıkken de başlık alttaki söze değmez. */
    function yerlestir(W, H, S) {
      const os = W / S, d = 10.4 - OLCU.DUVAR_Z, st = getComputedStyle(ilkSoz), sol = parseFloat(st.left), sozUst = S - parseFloat(st.bottom) - ilkSoz.offsetHeight;
      let tan, sx = 0, sy = 0, m;      // m: duvarda bir pikselin boyu
      const X = (px) => (px - (1 + sx) * W / 2) * m, Y = (px) => 0.417 + ((1 - sy) * S / 2 - px) * m;
      if (portre) {
        const gp = smooth(0.55, 0.80, os), tan0 = Math.max(0.335, 2.95 / (os * 11.4)) * (1 + 0.14 * gp);
        let cap = 0.2654 * S / tan0, e = Math.min((W - 2 * sol) / 5.22, S * lerp(0.1, 0.0778, smooth(0.66, 0.77, os)));      // çerçevenin çapı, yazının puntosu
        const ara = 0.036 * S, sozAra = Math.max(16, 0.03 * S), fazla = cap + 2.01 * e + ara + sozAra + 0.02 * S - sozUst;
        if (fazla > 0) { const c = Math.min(fazla, 0.12 * cap); cap -= c; e -= (fazla - c) / 2.01; }      // sığmıyorsa önce çerçeve, sonra yazı küçülür
        const ust = Math.min(0.695 * S, sozUst - sozAra - 2.01 * e), orta = Math.min((0.74 - 0.05 * gp) / 2 * S, ust - ara - cap / 2);
        tan = 0.2654 * S / cap; sy = 1 - 2 * orta / S; m = 2 * tan * d / S;
        const uz = Y(ust + e) - 0.42;      // dar ekranda yazı alevden uzaklaşır, sönük kalmasın
        cer.baslik(['Mum dibine', 'ışık vermez.'], [X(sol - 0.08 * e), Y(ust - 0.05 * e), 5.42 * e * m, 2.15 * e * m], e * m, 0.96, 0.95, clamp(Math.pow((uz * uz + 1.39) / 16.6, 1.1), 1, 2.2));
      } else {
        const dar = smooth(1.78, 1.3, os), ust = 0.158 * S, e = Math.min(0.088 * W, 0.15 * S, (sozUst - Math.max(14, 0.03 * S) - ust) / 3.66);
        tan = 0.276 * (1 + 0.16 * dar); sx = 0.27 + 0.03 * dar; m = 2 * tan * d / S;
        const ux = X(sol + 1.5 * e);      // çok geniş ekranda (yatay telefon) yazı alevden yana uzaklaşır
        cer.baslik(['Mum', 'dibine', 'ışık', 'vermez.'], [X(sol - 0.08 * e), Y(ust), 3.4 * e * m, 4.1 * e * m], e * m, 0.93, 0.42, clamp(Math.pow((ux * ux + 1.39) / 27.4, 1.25), 1, 3.2));
      }
      kadraj = { tan: tan * H / S, sx, sy: 1 - (1 - sy) * S / H };
    }

    /* ---------- girdiler ---------- */
    const fare = { x: 0.5, y: 0.45, bx: 0, by: 0, vx: 0, vy: 0, px: null, py: null, dx: 0, dy: 0, son: -1e9, dok: false };
    // dikey: parmakla yukarı aşağı gitmek kaydırmaktır, rüzgâra çok az karışır
    function oynat(x, y, dikey = 1) {
      if (fare.px !== null) { fare.dx += (x - fare.px) / boy; fare.dy += (y - fare.py) / boy * dikey; }
      fare.px = x; fare.py = y; fare.x = x / en; fare.y = y / boy; fare.bx = fare.x - 0.5; fare.by = fare.y - 0.5; fare.son = performance.now();
    }
    window.addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') oynat(e.clientX, e.clientY); }, { passive: true });
    window.addEventListener('touchstart', (e) => { fare.px = null; oynat(e.touches[0].clientX, e.touches[0].clientY); fare.dok = true; }, { passive: true });
    window.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch') { fare.son = performance.now(); fare.dok = true; } }, { passive: true });
    window.addEventListener('touchmove', (e) => oynat(e.touches[0].clientX, e.touches[0].clientY, 0.15), { passive: true });
    for (const ad of ['touchend', 'touchcancel']) window.addEventListener(ad, () => { fare.bx = fare.by = 0; }, { passive: true });      // parmak kalkınca sahne ortaya döner
    document.addEventListener('pointerleave', () => { fare.px = null; });
    window.addEventListener('resize', () => { boyutla(); oku(); });      // oku: adres çubuğu gizlenince sayfanın sonu yer değiştirir

    let hedef = 0, p = 0;
    const oku = () => { const e = document.scrollingElement, m = e.scrollHeight - window.innerHeight; hedef = m > 0 ? clamp(e.scrollTop / m, 0, 1) : 0; };
    window.addEventListener('scroll', oku, { passive: true }); oku(); p = hedef;
    const kalan = $('#kalan'), geri = $('a.soz'); let sonP = -1;
    if (geri) geri.addEventListener('click', (e) => { e.preventDefault(); window.scrollTo(0, 0); geri.blur(); });

    const ses = MUM.Ses && (window.AudioContext || window.webkitAudioContext) ? new MUM.Ses() : null, dugme = $('#ses');
    if (dugme && !ses) dugme.remove();
    else if (dugme) dugme.addEventListener('click', () => { if (ses.acik) ses.kapat(); else ses.ac(); dugme.textContent = ses.acik ? 'Sesi kapat' : 'Sesi aç'; });
    document.addEventListener('visibilitychange', () => { if (ses) ses.sus(document.hidden); });

    const sozler = [...document.querySelectorAll('[data-a]')].map((e) => ({ e, a: +e.dataset.a, b: +e.dataset.b, c: +e.dataset.c, d: +e.dataset.d, o: -1 }));

    // yanma anı: fitilden kıvılcım sıçrar
    alev.olay = (o) => { if (o === 'yandi' && toz) toz.kivilcim(16, [0.034, 0.19, 0.012], 1.5); kok.classList.toggle('sonuk', o === 'sondu'); if (ses) ses.olay(o); };

    /* ---------- kare ---------- */
    const ruz = [0, 0, 0], bakis = [0, 0];
    let t = 0, onceki = performance.now(), ilk = true, yandi = false, sure = 0, kesim = 0, rahat = 0, enIyi = 1, faz = 0, vpOnce = null, icteydi = false;
    // UBO'yu doldurur, kaydırılmamış izdüşümü döndürür
    function kareYaz(K, k, near, far, w, h, jx, jy) {
      const v = K.veri, tx = k.tan * oran, G = viewMat(k.p, k.x, k.y, k.zg);
      const duz = mul4(persp(k.tan, oran, near, far, k.sx, k.sy), G);
      v.set(jx || jy ? mul4(persp(k.tan, oran, near, far, k.sx + 2 * jx / w, k.sy + 2 * jy / h), G) : duz, 0); v.set(G, 16);
      v.set([k.p[0], k.p[1], k.p[2], t], 32);
      v.set([k.x[0] * tx, k.x[1] * tx, k.x[2] * tx, k.sx], 36); v.set([k.y[0] * k.tan, k.y[1] * k.tan, k.y[2] * k.tan, k.sy], 40); v.set([k.z[0], k.z[1], k.z[2], 0], 44);
      v.set([w, h, 1 / w, 1 / h], 48);
      v.set([...alev.L0, alev.siddet], 52); v.set([...alev.L1, alev.kor], 56); v.set([1.0, 0.60, 0.27, alev.can], 60);
      v.set([ruz[0], ruz[1], ruz[2], alev.sert], 64);
      v.set([p, 0, k.odak || 10, k.diy || 0], 68); v.set([fare.x * 2 - 1, 1 - fare.y * 2, fare.vx, fare.vy], 72);
      K.gonder();
      return duz;
    }
    const izdusum = (k, q) => { const d = v3.sub(q, k.p), z = v3.dot(d, k.z); return [v3.dot(d, k.x) / (z * k.tan * oran) + k.sx, v3.dot(d, k.y) / (z * k.tan) + k.sy, z]; };

    // ekranın kenarından giden ışınlar nereye düşüyor: çerçeve ve gövde görünüyor mu, gövdenin ne kadarı görünüyor
    function gorunen(k) {
      const o = { cer: false, govde: false, alt: 0, kutu: [1, 1, 0, 0] };
      for (const ny of [-1, 1]) for (let i = 0; i <= 8; i++) {
        const a = (i / 4 - 1 - k.sx) * k.tan * oran, b = (ny - k.sy) * k.tan, d = [0, 1, 2].map((e) => k.z[e] + k.x[e] * a + k.y[e] * b);
        const s = d[1] < -1e-3 ? (0.05 - k.p[1]) / d[1] : 1e4, r = Math.hypot(k.p[0] + d[0] * s, k.p[2] + d[2] * s);
        if (r > 0.49) o.cer = true; if (r > 0.38) o.govde = true;
        if (r > 0.45) { const A = d[0] * d[0] + d[2] * d[2], B = k.p[0] * d[0] + k.p[2] * d[2], D = B * B - A * (k.p[0] ** 2 + k.p[2] ** 2 - 0.23); o.alt = Math.min(o.alt, k.p[1] + d[1] * (-B - Math.sqrt(Math.max(D, 0))) / A); }
      }
      o.alt -= 0.08;
      for (let i = 0; i < 20; i++) {
        const q = izdusum(k, [Math.cos(i * Math.PI / 10) * 0.49, 0, Math.sin(i * Math.PI / 10) * 0.49]);
        if (q[2] < 0.04) { o.kutu = [0, 0, 1, 1]; break; }
        o.kutu = [Math.min(o.kutu[0], q[0] * 0.5 + 0.5), Math.min(o.kutu[1], q[1] * 0.5 + 0.5), Math.max(o.kutu[2], q[0] * 0.5 + 0.5), Math.max(o.kutu[3], q[1] * 0.5 + 0.5)];
      }
      o.kutu = [clamp(o.kutu[0] - 0.03, 0, 1), clamp(o.kutu[1] - 0.04, 0, 1), clamp(o.kutu[2] + 0.03, 0, 1), clamp(o.kutu[3] + 0.04, 0, 1)];
      return o;
    }

    let karis = 0, ilkOlcum = 0, tavan = 0, olcum = 0;
    const nokta = new Uint8Array(4), bitsin = () => M.gl.readPixels(0, 0, 1, 1, M.gl.RGBA, M.gl.UNSIGNED_BYTE, nokta);      // ekran kartının bitirmesini bekle
    function ciz(simdi) {
      const isBasi = olcum === 1 ? performance.now() : 0;
      const ham = (simdi - onceki) / 1000; onceki = simdi;
      const dt = clamp(ham, 1 / 240, 1 / 20); t += dt;
      M.olcTopla();
      p += (hedef - p) * (1 - Math.exp(-dt * (sakin.matches ? 14 : 5.2)));
      if (Math.abs(hedef - p) < 1e-5) p = hedef;

      /* rüzgâr: imlecin hızı, alevin yakınından geçiyorsa daha sert */
      const hx = fare.dx / dt, hy = fare.dy / dt; fare.dx = fare.dy = 0;
      fare.vx = lerp(fare.vx, clamp(hx, -9, 9), 1 - Math.exp(-dt * 22)); fare.vy = lerp(fare.vy, clamp(hy, -9, 9), 1 - Math.exp(-dt * 22));

      const u = clamp(p / GIRIS, 0, 1), y = yol(DIS, u), baski = 1 - smooth(0.0, 0.34, u);
      bakis[0] = lerp(bakis[0], fare.bx, 1 - Math.exp(-dt * 2.2)); bakis[1] = lerp(bakis[1], fare.by, 1 - Math.exp(-dt * 2.2));
      const sal = (sakin.matches ? 0.25 : 1) * (0.55 * (1 - u) + 0.05);
      const kp = [y[0] + bakis[0] * sal * 1.1, y[1] - bakis[1] * sal * 0.55, y[2]];
      const kam = kamera(kp, [y[3], y[4], y[5]], lerp(y[6] * (portre ? 1.18 : 1), kadraj.tan, baski), kadraj.sx * baski, kadraj.sy * baski);
      kam.odak = Math.max(0.05, v3.dot(v3.sub([0, y[7], y[8]], kp), kam.z)); kam.diy = y[9];

      const uc = izdusum(kam, [0, 0.45, 0]);
      const yk = Math.hypot((fare.x * 2 - 1 - uc[0]) * oran, 1 - fare.y * 2 - uc[1]), yakin = 0.55 + 0.85 * Math.exp(-yk * yk * 1.6);
      const dar = clamp(Math.pow(1 / oran, 1.35), MUM.telefon ? 1.25 : 1, 2.5), hr = [fare.vx * 1.75 * yakin * dar, fare.vy * 1.45 * yakin];      // dar: telefonda parmağın gidecek yeri azdır
      const kaz = 1 - Math.exp(-dt * (Math.hypot(...hr) > Math.hypot(ruz[0], ruz[2]) ? 16 : 3.4));
      ruz[0] = lerp(ruz[0], hr[0], kaz); ruz[2] = lerp(ruz[2], hr[1], kaz);
      if (!yandi && t > 0.35) { yandi = true; alev.yak(); kok.classList.add('hazir'); }
      const esinti = u < 1 ? ruz : [0, 0, 0];      // mumun içindeyken yukarıdaki alev rahat bırakılır
      alev.adim(dt, esinti, t, sakin.matches);
      mum.adim(dt, esinti);

      // imlecin havuzdaki yeri
      let hf = null;
      if (u > 0.3 && u < 1 && simdi - fare.son < 250) {
        const nx = (fare.x * 2 - 1 - kam.sx) * kam.tan * oran, ny = (1 - fare.y * 2 - kam.sy) * kam.tan;
        const d = [0, 1, 2].map((i) => kam.z[i] + kam.x[i] * nx + kam.y[i] * ny), s = -kam.p[1] / d[1];
        if (s > 0) { const q = 2 * s * kam.tan; hf = { x: kam.p[0] + d[0] * s + 0.5, z: kam.p[2] + d[2] * s + 0.5, vx: fare.vx * q * 0.6, vz: fare.vy * q * 0.8 }; }
      }
      if (fare.dok) { fare.dok = false; if (hf && Math.hypot(hf.x - 0.5, hf.z - 0.5) < 0.43) havuz.dokun(hf.x, hf.z); }      // dokununca halka halka dalga
      karis = lerp(karis, hf && Math.hypot(hf.x - 0.5, hf.z - 0.5) < 0.45 ? clamp(Math.hypot(hf.vx, hf.vz) * 1.1, 0, 1) : 0, 1 - Math.exp(-dt * 9));
      if (u < 1) { M.olc('akinti'); havuz.adim(dt, [ruz[0], ruz[2]], hf); }

      if (ses && ses.acik) ses.adim({ sert: u < 1 ? alev.sert : 0, can: alev.can, karis, ic: smooth(GIRIS - 0.012, GIRIS + 0.02, p), q: clamp((p - GIRIS) / (1 - GIRIS), 0, 1), metin: uzay && uzay.metinG || 0 });

      const ortak = { uGurultu: tGur, uOrtam: tOrt }, aU = alev.uniform();
      agir = u > 0.60 && u < 1; boyutla();
      const [jx, jy] = KAYMA[faz = (faz + 1) % KAYMA.length];

      /* mumun içindeki evren: yüzeyden bakarken pencerede, içindeyken bütün ekranda */
      const icte = u >= 1, pencere = smooth(0.42, 0.72, u);
      if (icte !== icteydi) { isl.sifirla = true; vpOnce = null; icteydi = icte; }
      let evren = siyah, ki = null, vp; const gor = icte ? null : gorunen(kam);
      const q = clamp((p - GIRIS) / (1 - GIRIS), 0, 1);
      if (uzay && (icte || pencere > 0.001)) {
        ki = uzay.kamera(q, kam, icte, bakis, portre);
        uzay.adim(dt, t, q, fare, ki, icte, ruz, oran);
        if (!icte) {
          M.olc('evren'); kareYaz(kareIc, ki, 0.05, 900, uzay.rt.w, uzay.rt.h, 0, 0); kareIc.sec();
          evren = uzay.pencere(ortak, ki, gor.kutu).t;
        }
      }
      const K = icte && uzay ? ki : kam, near = icte ? 0.05 : clamp(kam.p[2] * 0.03, 0.003, 0.4), far = icte ? 900 : 60;
      vp = kareYaz(kare, K, near, far, isl.w, isl.h, jx, jy); kare.sec();
      M.olc(icte ? 'evren' : 'mum');
      M.bagla(isl.ana);
      if (icte) { M.temizle(0, 0, 0, 800, true); if (uzay) uzay.ciz(ortak, ki, q, t); }
      else {
        M.temizle(0.002, 0.002, 0.004, 40, true);
        mum.ciz(ortak, kam.p[2] > 5.4, gor.alt, gor.govde);
        M.olc('cerceve'); if (gor.cer) cer.ciz(ortak, kam.p[2] > 0.45);
        M.olc('havuz');
        if (kam.p[1] > 0) havuz.ciz(ortak, aU, evren, [pencere, 1 - smooth(0.62, 0.97, u), 0.42 * smooth(0.86, 1, u)]);
      }
      const ust = icte ? isl.tamUst() : isl.ustY;
      kareYaz(kareUst, K, near, far, ust.w, ust.h, 0, 0); kareUst.sec();
      isl.zaman(vpOnce || vp, jx, jy); vpOnce = vp;

      /* üst katman: ışık saçan her şey */
      M.olc('ust');
      M.bagla(ust); M.temizle(0, 0, 0, 0);
      if (icte) { if (uzay) uzay.yildizCiz(ortak, ki, q, t, ust.h); }
      else {
        if (toz) { toz.adim(dt, t, ruz, alev); toz.ciz(ortak, kam, t, dt, ruz, isl.ana.t); }
        alev.ciz(ortak, kam, t, isl.ana.t);
      }

      const isi = izdusum(kam, alev.uc), perde = smooth(0.1, 1.2, t);
      const dal = icte ? 1 - smooth(GIRIS, GIRIS + 0.07, p) : smooth(0.955, 1, u);
      isl.bitir({
        ust, ustG: icte ? 0.55 : 1, ustO: icte ? 0 : 1.6,
        bokeh: icte ? 0 : kam.diy,
        isi: icte || isi[2] < 0.1 ? [0, 0, 1, 0] : [isi[0] * 0.5 + 0.5, isi[1] * 0.5 + 0.5, alev.boy / (isi[2] * kam.tan) * 0.5, alev.can * (sakin.matches ? 0.3 : 1)],
        film: [dal, 0.0025 * dal + 0.0006, perde, icte ? 1 : lerp(1, 0.50, smooth(0.16, 0.72, u))],
        ton: icte ? [0.006, 0.012, 0.040, 0.42] : [0.004, 0.009, 0.034, 0.50],
        parlama: [[0, 0, 0], [0.42, 0.42, 0.42], [0.50, 0.48, 0.46], [0.62, 0.56, 0.50], [0.72, 0.60, 0.50], [0.80, 0.62, 0.48]], pg: icte ? 0.09 : 0.055,
      });

      for (const s of sozler) {
        const o = smooth(s.a, s.b, p) * (1 - smooth(s.c, s.d, p));
        if (Math.abs(o - s.o) > 0.002 || (o === 0 && s.o !== 0) || (o === 1 && s.o !== 1)) { s.o = o; s.e.style.opacity = o.toFixed(3); s.e.style.visibility = o < 0.004 ? 'hidden' : 'visible'; }
      }

      if (kalan && Math.abs(p - sonP) > 5e-4) { sonP = p; kalan.style.setProperty('--p', p.toFixed(4)); }

      /* kalite: kare süresi uzarsa çözünürlük düşer, rahatsa yükselir */
      const olcu = clamp(ham, 1 / 240, 0.1); sure = sure ? lerp(sure, Math.min(olcu, sure * 1.8), 0.06) : olcu;      // tek bir takılma kaliteyi düşürmesin
      if (olcum) { bitsin(); if (--olcum === 0) indir((performance.now() - isBasi) / 1000); }
      else if (kalite === null && !document.hidden && (kesim += dt) > 1.6 && t > 3) { kesim = 0; ayar(); }
    }

    /* Kare yavaşladıysa önce ekran kartının gerçekte ne kadar çalıştığı ölçülür. Pil tasarrufu ekranı 30 karede
       tutuyorsa kart boştadır: çözünürlüğü düşürmek görüntüyü boşuna bozar, o hız olağan sayılır. */
    function ayar() {
      enIyi = Math.min(enIyi, sure);                      // ekran 60 kareye çıkabiliyorsa tek tük atlamaya da izin yok
      if (sure < tavan * 0.8) tavan = 0;
      if (sure > Math.max(enIyi < 1 / 57 ? 1 / 52 : 1 / 48, tavan * 1.15)) { if (olcek > EN_AZ || sinir > 0.6) olcum = 2; }
      else if (sure < 1 / 58 && olcek < EN_COK) { if (++rahat > 3) { rahat = 0; if (sinir < 1 && olcek > 0.58) { sinir = Math.min(1, sinir / 0.85); olcek *= 0.85; } else olcek = Math.min(EN_COK, olcek * 1.06); } }
      else rahat = Math.min(rahat, 0);
    }
    function indir(is) { // is: karenin gerçek işi (sn)
      if (is < sure * 0.55) { tavan = sure; return; }
      const o = clamp(Math.sqrt(0.015 / is), 0.72, 0.93); rahat = -6;
      if (olcek > EN_AZ) olcek = Math.max(EN_AZ, olcek * o); else sinir = Math.max(0.6, sinir * Math.max(o, 0.85));      // en alt ölçekte de yavaşsa tuvalin kendisi küçülür
    }
    boyutla(true);
    // her sahne yükleme sırasında bir kez çizilir; sürücünün ilk çizim gecikmesi kaydırırken hissedilmesin
    for (const x of [0.02, 0.20, 0.40, 0.52, 0.595, 0.62, 0.80, 1]) { hedef = p = x; ciz(onceki + 16); M.gl.flush(); await nefes(); }
    // ilk ölçüm: beklemeden bu ekran kartına uygun çözünürlükle başla
    if (kalite === null) {
      hedef = p = 0.3; ciz(onceki + 16); ciz(onceki + 16); bitsin(); const a = performance.now();
      for (let i = 0; i < 3; i++) ciz(onceki + 16); bitsin(); ilkOlcum = (performance.now() - a) / 3;
      const o = 15 / ilkOlcum; if (o < 0.68) { olcek = Math.max(EN_AZ, olcek * Math.sqrt(Math.max(o, 0.3))); if (o < 0.5) sinir = clamp(Math.sqrt(o / 0.5), 0.6, 1); }
      else if (o > 1.75) olcek = Math.min(EN_COK, olcek * Math.sqrt(Math.min(o / 1.5, 2.2)));
    }
    oku(); p = hedef; t = 0; sure = 0; vpOnce = null; isl.sifirla = true;

    /* deneme penceresi: ölçüm ve sabit kare için */
    let dongu = true;
    Object.assign(MUM, { alev, mum, cer, havuz, isl, uzay, toz, ses, fare, ruz, durum: () => ({ p, t, olcek, sinir, sure, ilkOlcum, tavan, W: isl.W, H: isl.H, w: isl.w, h: isl.h, can: alev.can }), git: (x) => { hedef = p = x; }, olcekle: (x) => { kalite = x; if (x) olcek = x; }, adimla: (n, h) => { for (let i = 0; i < n; i++) ciz(onceki + (h || 1000 / 60)); }, durdur: () => { dongu = false; } });
    function tur(simdi) { if (!dongu) return; if (!document.hidden || ilk) { ilk = false; try { ciz(simdi); } catch (e) { console.error(e); dongu = false; kok.classList.add('duz'); return; } } requestAnimationFrame(tur); }
    yuk(1); onceki = performance.now(); requestAnimationFrame(tur);
    tuval.addEventListener('webglcontextrestored', () => location.reload());
    tuval.addEventListener('webglcontextlost', (e) => { e.preventDefault(); dongu = false; kok.classList.add('duz'); });
  }

  basla().catch((e) => { console.error(e); kok.classList.add('duz'); });
})();
