/* ses.js: rüzgâr, alev, erimiş mum ve dipteki uğultu. Hiç ses dosyası yok, hepsi burada üretilir.
   İki yol vardır: 'ust' mumun dışı, 'ic' mumun içi. İçeri girince üst yol boğuklaşıp çekilir. */
(function () {
  'use strict';
  const MUM = window.MUM, { clamp, lerp, smooth } = MUM;
  const DO = [587.33, 659.26, 739.99, 880, 987.77, 1174.66, 1318.51];       // yıldızların notaları: re majör beşli

  // pembe ya da kahverengi gürültü; başı sonuna yedirilir, döngüde tık sesi çıkmaz
  function gurultu(o, hz, kahve) {
    const n = o.length, k = Math.floor(0.25 * hz), h = new Float32Array(n + k); let a = 0, b = 0, d = 0, enb = 0;
    for (let i = 0; i < n + k; i++) {
      const w = Math.random() * 2 - 1;
      if (kahve) { a = a * 0.996 + w * 0.09; h[i] = a; } else { a = 0.99765 * a + w * 0.099046; b = 0.963 * b + w * 0.2965164; d = 0.57 * d + w * 1.0526913; h[i] = a + b + d + w * 0.1848; }
      const m = h[i] < 0 ? -h[i] : h[i]; if (m > enb) enb = m;
    }
    for (let i = 0; i < n; i++) o[i] = h[i] / enb;
    for (let i = 0; i < k; i++) o[i] = (h[i] * Math.sqrt(i / k) + h[n + i] * Math.sqrt(1 - i / k)) / enb;
  }
  // odanın yankısı: giderek koyulaşan, sönen gürültü
  function yanki(o, hz) {
    const sn = o.length / hz; let a = 0;
    for (let i = 0; i < o.length; i += 64) {
      const t = i / hz, k = lerp(0.55, 0.06, Math.min(t / sn * 1.5, 1)), g = Math.exp(-t * 6.2 / sn) * Math.min(1, t / 0.02);
      for (let j = i; j < i + 64 && j < o.length; j++) { a += (Math.random() * 2 - 1 - a) * k; o[j] = a * g; }
    }
  }
  // kısa ses: f(t, gürültü) -> örnek
  function vurus(c, sn, f) {
    const n = Math.floor(sn * c.sampleRate), B = c.createBuffer(1, n, c.sampleRate), o = B.getChannelData(0); let enb = 1e-4;
    for (let i = 0; i < n; i++) { o[i] = f(i / c.sampleRate, Math.random() * 2 - 1); enb = Math.max(enb, Math.abs(o[i])); }
    for (let i = 0; i < n; i++) o[i] = o[i] / enb * Math.min(1, (n - i) / (0.01 * c.sampleRate));
    return B;
  }

  MUM.Ses = class {
    constructor() { this.acik = false; this.c = null; this.kuruldu = false; }

    // tamponlar parça parça üretilir, sahne takılmaz
    hazirla(c) {
      const T = this.T = {}, is = [], hz = c.sampleRate;
      const iki = (ad, sn, f) => { T[ad] = c.createBuffer(2, Math.floor(sn * hz), hz); for (const k of [0, 1]) is.push(() => f(T[ad].getChannelData(k), hz)); };
      iki('pembe', 5, (o) => gurultu(o, hz, false)); iki('kahve', 6, (o) => gurultu(o, hz, true)); iki('yanki', 3.4, yanki);
      is.push(() => { // çıtırtılar
        T.cit = [1900, 2700, 3900].map((f) => { let y1 = 0, y2 = 0; const w = 2 * Math.PI * f / hz, r = 0.93; return vurus(c, 0.05, (t, g) => { const x = g * Math.exp(-t * 420) * (Math.random() < 0.5 ? 1 : 0.2), y = x + 2 * r * Math.cos(w) * y1 - r * r * y2; y2 = y1; y1 = y; return y * Math.exp(-t * 90); }); });
      }, () => { // sönme: tek nefes
        let a = 0; T.puf = vurus(c, 0.5, (t, g) => { a += (g - a) * lerp(0.30, 0.02, Math.min(t / 0.28, 1)); return a * Math.min(t / 0.012, 1) * Math.exp(-t * 9); });
      }, () => { // yanma: kibrit
        let b = 0, d = 0; T.kib = vurus(c, 1.1, (t, g) => { b += (g - b) * 0.55; d += (g - d) * 0.05; return ((g - b) * Math.exp(-t * 7) * (0.6 + 0.4 * Math.sin(t * 190)) + d * 2.2 * Math.exp(-Math.pow((t - 0.22) / 0.16, 2))) * Math.min(t / 0.006, 1); });
      });
      return is;
    }

    kur(c) {
      this.c = c; const T = this.T, G = (v, h) => { const g = c.createGain(); g.gain.value = v; if (h) g.connect(h); return g; };
      const F = (tur, f, q, h) => { const x = c.createBiquadFilter(); x.type = tur; x.frequency.value = f; x.Q.value = q; if (h) x.connect(h); return x; };
      const S = (b, hiz, h) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = hiz; s.connect(h); s.start(c.currentTime, Math.random() * 2); return s; };
      const O = (tur, f, h) => { const o = c.createOscillator(); o.type = tur; o.frequency.value = f; o.connect(h); o.start(); return o; };

      const sik = c.createDynamicsCompressor(); sik.threshold.value = -14; sik.ratio.value = 4; sik.attack.value = 0.004; sik.release.value = 0.22;
      this.ana = G(0, sik); sik.connect(c.destination);
      const ust = this.ust = F('lowpass', 19000, 0.4, G(1, this.ana)), ic = this.ic = G(0, this.ana);

      // rüzgâr: gövdesi ve ıslığı
      this.gRuz = G(0, ust); this.fRuz = F('bandpass', 320, 0.7, this.gRuz); S(T.pembe, 1, this.fRuz);
      this.gIslik = G(0, ust); this.fIslik = F('bandpass', 900, 7, this.gIslik); S(T.pembe, 0.83, this.fIslik);
      // alevin pır pır çırpınması ve durgunken incecik tıslaması
      this.gCirp = G(0, ust); const cirp = G(0.5, this.gCirp); S(T.kahve, 1, F('bandpass', 240, 0.6, cirp)); this.lCirp = O('triangle', 12, G(0.5, cirp.gain));
      this.gTis = G(0, ust); S(T.pembe, 1.4, F('highpass', 3200, 0.5, this.gTis));
      S(T.kahve, 0.6, F('lowpass', 130, 0.5, G(0.035, ust)));                  // oda sessizliği
      // erimiş mumu karıştırmak
      this.gKar = G(0, ust); this.fKar = F('bandpass', 330, 1.6, this.gKar); S(T.pembe, 0.55, this.fKar);

      // mumun içi: açık bir akor, yavaş yavaş nefes alır; üçlüsü ancak son cümlede gelir
      const yk = this.yk = c.createConvolver(); yk.buffer = T.yanki; yk.connect(G(0.85, ic));
      this.fPed = F('lowpass', 420, 0.5, ic); this.fPed.connect(G(0.7, yk)); this.uclu = G(0, this.fPed);
      [[73.42, 0.105], [110, 0.10], [146.83, 0.115], [164.81, 0.070], [220, 0.092], [293.66, 0.060], [440, 0.022]].forEach(([f, s], i) => {
        const v = G(s, this.fPed); O('sawtooth', f * 1.0018, G(0.5, v)); O('triangle', f * 0.9985, v); O('sine', 0.045 + i * 0.013, G(s * 0.55, v.gain));
      });
      [[185, 0.085], [369.99, 0.050]].forEach(([f, s]) => { const v = G(s, this.uclu); O('triangle', f * 1.001, v); O('sawtooth', f * 0.999, G(0.35, v)); });
      this.gUgu = G(0.08, ic); S(T.kahve, 0.45, F('lowpass', 95, 0.7, this.gUgu));
      this.sonraCit = c.currentTime + 0.6; this.sonraYil = c.currentTime + 0.5; this.sonraDam = 0; this.kuruldu = true;
      return this;
    }

    cal(b, ses, hiz, yer, ne) { const c = this.c, s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.value = hiz; g.gain.value = ses; let u = g; if (c.createStereoPanner) { u = c.createStereoPanner(); u.pan.value = yer; g.connect(u); } s.connect(g); u.connect(ne); s.start(); }
    can(f, ses, yer) { // çan gibi tek yıldız
      const c = this.c, t = c.currentTime, g = c.createGain(), p = c.createStereoPanner ? c.createStereoPanner() : c.createGain(); if (p.pan) p.pan.value = yer;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(ses, t + 0.012); g.gain.exponentialRampToValueAtTime(ses * 0.002, t + 2.6); g.connect(p); p.connect(this.yk); p.connect(this.ic);
      [[1, 1], [2.756, 0.16]].forEach(([k, s]) => { const o = c.createOscillator(), m = c.createGain(); o.frequency.value = f * k; m.gain.value = s; o.connect(m); m.connect(g); o.start(t); o.stop(t + 2.7); });
    }
    damla(ses) { // mumun içinden tek kabarcık
      const c = this.c, t = c.currentTime, o = c.createOscillator(), g = c.createGain(), f = 210 + Math.random() * 190; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.9, t + 0.07);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(ses, t + 0.008); g.gain.exponentialRampToValueAtTime(ses * 0.01, t + 0.10); o.connect(g); g.connect(this.ust); o.start(t); o.stop(t + 0.12);
    }

    // d: { sert: rüzgâr, can: alev, karis: mumun karışması, ic: 0..1 içeride mi, q: içerideki yol, metin: cümle kuruldu mu }
    adim(d) {
      if (!this.kuruldu) return;
      const c = this.c, t = c.currentTime, git = (p, v, s) => p.setTargetAtTime(v, t, s || 0.06);
      const s = clamp(d.sert / 7, 0, 1.25), r = Math.random;
      git(this.gRuz.gain, 1.05 * Math.pow(s, 1.5)); git(this.fRuz.frequency, 260 + 640 * s, 0.1);
      git(this.gIslik.gain, 0.80 * Math.pow(s, 2.2)); git(this.fIslik.frequency, 640 + 900 * s, 0.14);
      git(this.gCirp.gain, 1.25 * d.can * smooth(0.12, 0.75, s)); git(this.lCirp.frequency, 9 + 9 * s, 0.2);
      git(this.gTis.gain, 0.020 * d.can); git(this.gKar.gain, 0.55 * d.karis, 0.09); git(this.fKar.frequency, 260 + 260 * d.karis, 0.12);
      git(this.ust.frequency, lerp(19000, 260, Math.pow(d.ic, 0.35)), 0.12); git(this.ic.gain, 0.46 * d.ic, 0.5);
      git(this.fPed.frequency, 620 + 620 * d.q + 700 * d.metin, 0.5); git(this.uclu.gain, d.metin, 0.9);

      if (t > this.sonraCit) { this.sonraCit = t + 0.12 - Math.log(1 - r()) * (r() < 0.3 ? 0.18 : 1.5); if (d.can > 0.4 && d.ic < 0.5) this.cal(this.T.cit[Math.floor(r() * 3)], (0.05 + 0.20 * r() * r()) * d.can, 0.7 + r() * 0.9, r() * 0.5 - 0.1, this.ust); }
      if (t > this.sonraDam && d.karis > 0.18) { this.sonraDam = t + 0.10 + r() * 0.55; this.damla(0.05 + 0.10 * d.karis * r()); }
      if (t > this.sonraYil) { const yazi = d.metin > 0.03 && d.metin < 0.97; this.sonraYil = t + (yazi ? 0.10 + r() * 0.22 : 1.2 + r() * 3.4); if (d.ic > 0.5) this.can(DO[Math.floor(r() * DO.length)] * (yazi && r() < 0.5 ? 2 : 1), (yazi ? 0.030 : 0.050) * (0.5 + r()), r() * 1.4 - 0.7); }
    }
    olay(ad) { if (!this.acik || !this.kuruldu) return; if (ad === 'sondu') this.cal(this.T.puf, 0.60, 1, 0.1, this.ust); else this.cal(this.T.kib, 0.42, 1, 0.1, this.ust); }

    async ac() {
      this.acik = true; clearTimeout(this.bek);
      if (!this.c) {
        const c = this.c = new (window.AudioContext || window.webkitAudioContext)(); c.resume();
        for (const a of this.hazirla(c)) { await new Promise((r) => setTimeout(r, 12)); a(); }
        this.kur(c);
      }
      if (!this.kuruldu || !this.acik) return;
      this.c.resume(); this.ana.gain.cancelScheduledValues(0); this.ana.gain.setTargetAtTime(0.62, this.c.currentTime, 0.35);
    }
    kapat() {
      this.acik = false; if (!this.kuruldu) return;
      this.ana.gain.cancelScheduledValues(0); this.ana.gain.setTargetAtTime(0, this.c.currentTime, 0.08); clearTimeout(this.bek); this.bek = setTimeout(() => { if (!this.acik) this.c.suspend(); }, 600);
    }
    sus(evet) { if (!this.kuruldu || !this.acik) return; if (evet) this.c.suspend(); else this.c.resume(); }
  };
})();
