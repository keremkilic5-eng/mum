/* gl.js: kütüphanesiz, küçük bir WebGL2 motoru.
   Program, doku, çizim hedefi, geometri ve kare bilgisi (UBO) burada. */
(function () {
  'use strict';
  const MUM = (window.MUM = window.MUM || {});

  /* ---------- sayılar ---------- */
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  // Tohumlu rastgele: her açılışta aynı mum, aynı çerçeve
  function rastgele(tohum) {
    let a = tohum >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const v3 = {
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
    sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    len: (a) => Math.hypot(a[0], a[1], a[2]),
    norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
    lerp: (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)],
  };

  /* ---------- matrisler (sütun öncelikli) ---------- */
  function persp(tanV, aspect, near, far, sx, sy) {
    const m = new Float32Array(16);
    m[0] = 1 / (tanV * aspect); m[5] = 1 / tanV;
    m[8] = -sx; m[9] = -sy;               // mercek kaydırma: perspektif bozulmadan kadraj
    m[10] = (far + near) / (near - far); m[11] = -1;
    m[14] = (2 * far * near) / (near - far);
    return m;
  }
  function viewMat(e, x, y, z) {
    return new Float32Array([
      x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0,
      -v3.dot(x, e), -v3.dot(y, e), -v3.dot(z, e), 1]);
  }
  function mul4(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  }

  /* ---------- motor ---------- */
  const ATTR = { aPos: 0, aNor: 1, aUV: 2, aI0: 3, aI1: 4, aI2: 5, aI3: 6 };
  const HEAD = '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\nprecision highp sampler3D;\nprecision highp samplerCube;\n'
    // ters sınırlı (a > b) geçişi her ekran kartı aynı hesaplasın
    + 'float gecis(float a, float b, float x) { x = clamp((x - a) / (b - a), 0., 1.); return x * x * (3. - 2. * x); }\n#define smoothstep gecis\nfloat karesi(float x) { return x * x; }\n';

  class Motor {
    constructor(canvas) {
      const gl = canvas.getContext('webgl2', {
        antialias: false, alpha: false, depth: false, stencil: false,
        powerPreference: 'high-performance', desynchronized: false,
      });
      if (!gl) throw new Error('WebGL2 yok');
      this.gl = gl;
      const cbf = gl.getExtension('EXT_color_buffer_float');
      const cbh = cbf || gl.getExtension('EXT_color_buffer_half_float');
      if (!cbh) throw new Error('Kayan noktalı çizim hedefi yok');
      gl.getExtension('OES_texture_float_linear');
      gl.getExtension('EXT_float_blend');
      this.float32 = !!cbf;
      this.par = gl.getExtension('KHR_parallel_shader_compile');
      const an = gl.getExtension('EXT_texture_filter_anisotropic');
      this.aniso = an ? { id: an.TEXTURE_MAX_ANISOTROPY_EXT, max: gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT) } : null;
      this.tq = gl.getExtension('EXT_disjoint_timer_query_webgl2');
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      this.gpu = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
      this.programs = [];
      this.empty = gl.createVertexArray();
      this.st = {};
      this.hedef = undefined;
      this.sure = null;       // ölçüm açıksa {etiket: ms}
      this._q = [];
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.enable(gl.DEPTH_TEST); gl.disable(gl.DITHER);
    }

    /* --- programlar: önce hepsi paralel derlenir, sonra hazir() beklenir --- */
    program(ad, vs, fs) {
      const gl = this.gl, p = gl.createProgram();
      const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, HEAD + src); gl.compileShader(s); gl.attachShader(p, s); return s; };
      const P = { ad, p, v: sh(gl.VERTEX_SHADER, vs), f: sh(gl.FRAGMENT_SHADER, fs), src: [vs, fs], u: null };
      for (const k in ATTR) gl.bindAttribLocation(p, ATTR[k], k);
      gl.linkProgram(p);
      this.programs.push(P);
      return P;
    }
    async hazir(ilerleme) {
      const gl = this.gl, C = this.par ? this.par.COMPLETION_STATUS_KHR : 0;
      const bekleyen = this.programs.filter((P) => !P.u);
      const toplam = bekleyen.length;
      let kalan = bekleyen.slice();
      while (kalan.length) {
        kalan = kalan.filter((P) => {
          if (C && !gl.getProgramParameter(P.p, C)) return true;
          this._bitir(P);
          return false;
        });
        if (ilerleme) ilerleme(1 - kalan.length / toplam);
        await new Promise((r) => setTimeout(r, 16));
      }
    }
    _bitir(P) {
      const gl = this.gl;
      if (!gl.getProgramParameter(P.p, gl.LINK_STATUS)) {
        let m = '';
        [P.v, P.f].forEach((s, i) => {
          if (gl.getShaderParameter(s, gl.COMPILE_STATUS)) return;
          const log = gl.getShaderInfoLog(s) || '';
          const satir = (HEAD + P.src[i]).split('\n');
          m += '\n' + (i ? 'FRAGMENT' : 'VERTEX') + '\n' + log;
          for (const x of log.matchAll(/ERROR: \d+:(\d+)/g)) { const n = +x[1]; m += '\n' + n + ': ' + satir[n - 1]; }
        });
        throw new Error('Program "' + P.ad + '" bağlanamadı: ' + (gl.getProgramInfoLog(P.p) || '') + m);
      }
      P.u = {};
      gl.useProgram(P.p); this.st.prog = P.p;
      let birim = 0;
      const n = gl.getProgramParameter(P.p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) {
        const a = gl.getActiveUniform(P.p, i), loc = gl.getUniformLocation(P.p, a.name);
        if (!loc) continue;                 // UBO üyeleri
        const ad = a.name.replace(/\[0\]$/, '');
        const T = a.type;
        let tip;
        if (T === gl.SAMPLER_2D || T === gl.SAMPLER_3D || T === gl.SAMPLER_CUBE || T === gl.SAMPLER_2D_ARRAY) {
          tip = 't'; gl.uniform1i(loc, birim);
          P.u[ad] = { loc, tip, birim: birim++ };
          continue;
        }
        tip = T === gl.FLOAT ? (a.size > 1 ? '1fv' : '1f') : T === gl.FLOAT_VEC2 ? '2fv' : T === gl.FLOAT_VEC3 ? '3fv'
          : T === gl.FLOAT_VEC4 ? '4fv' : T === gl.INT || T === gl.BOOL ? '1i' : T === gl.FLOAT_MAT4 ? 'm4' : T === gl.FLOAT_MAT3 ? 'm3' : '?';
        P.u[ad] = { loc, tip };
      }
      const b = gl.getUniformBlockIndex(P.p, 'Kare');
      if (b !== gl.INVALID_INDEX) gl.uniformBlockBinding(P.p, b, 0);
      gl.deleteShader(P.v); gl.deleteShader(P.f); P.src = null;
    }
    kullan(P, U) {
      const gl = this.gl;
      if (this.st.prog !== P.p) { gl.useProgram(P.p); this.st.prog = P.p; }
      for (const k in U) {
        const u = P.u[k]; if (!u) continue;
        const v = U[k];
        switch (u.tip) {
          case 't': gl.activeTexture(gl.TEXTURE0 + u.birim); gl.bindTexture(v.target, v.id); break;
          case '1f': gl.uniform1f(u.loc, v); break;
          case '1fv': gl.uniform1fv(u.loc, v); break;
          case '2fv': gl.uniform2fv(u.loc, v); break;
          case '3fv': gl.uniform3fv(u.loc, v); break;
          case '4fv': gl.uniform4fv(u.loc, v); break;
          case '1i': gl.uniform1i(u.loc, v); break;
          case 'm4': gl.uniformMatrix4fv(u.loc, false, v); break;
          case 'm3': gl.uniformMatrix3fv(u.loc, false, v); break;
        }
      }
    }

    /* --- dokular --- */
    tex(o) {
      const gl = this.gl;
      const target = o.kup ? gl.TEXTURE_CUBE_MAP : o.d ? gl.TEXTURE_3D : gl.TEXTURE_2D;
      const id = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + 15); gl.bindTexture(target, id);
      const f = !this.float32 && !o.veri && /^(R11F_G11F_B10F|RG16F|R16F)$/.test(o.f) ? 'RGBA16F' : o.f || 'RGBA8';      // eski telefonlar küçük biçimlere çizemez
      const F = { // iç biçim: [biçim, tür]
        RGBA8: [gl.RGBA, gl.UNSIGNED_BYTE], SRGB8_ALPHA8: [gl.RGBA, gl.UNSIGNED_BYTE], R8: [gl.RED, gl.UNSIGNED_BYTE], RG8: [gl.RG, gl.UNSIGNED_BYTE],
        RGBA16F: [gl.RGBA, gl.HALF_FLOAT], RG16F: [gl.RG, gl.HALF_FLOAT], R16F: [gl.RED, gl.HALF_FLOAT], R11F_G11F_B10F: [gl.RGB, gl.HALF_FLOAT],
        RGB10_A2: [gl.RGBA, gl.UNSIGNED_INT_2_10_10_10_REV], RGBA32F: [gl.RGBA, gl.FLOAT], R32F: [gl.RED, gl.FLOAT], DEPTH_COMPONENT24: [gl.DEPTH_COMPONENT, gl.UNSIGNED_INT],
      }[f];
      const fmt = F[0], typ = o.tur || F[1], ic = gl[f];
      const mip = o.mip ? 1 + Math.floor(Math.log2(Math.max(o.w, o.h || o.w))) : 1;
      if (o.d) gl.texStorage3D(target, mip, ic, o.w, o.h, o.d); else gl.texStorage2D(target, mip, ic, o.w, o.h || o.w);
      if (o.veri) {
        if (o.d) gl.texSubImage3D(target, 0, 0, 0, 0, o.w, o.h, o.d, fmt, typ, o.veri);
        else if (o.veri instanceof HTMLCanvasElement) gl.texSubImage2D(target, 0, 0, 0, fmt, typ, o.veri);
        else gl.texSubImage2D(target, 0, 0, 0, o.w, o.h, fmt, typ, o.veri);
        if (o.mip) gl.generateMipmap(target);
      }
      const lin = o.filtre !== 'nokta';
      gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, lin ? gl.LINEAR : gl.NEAREST);
      gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, o.mip ? gl.LINEAR_MIPMAP_LINEAR : lin ? gl.LINEAR : gl.NEAREST);
      const W = { kenar: gl.CLAMP_TO_EDGE, tekrar: gl.REPEAT, ayna: gl.MIRRORED_REPEAT };
      const sx = W[o.sarX || o.sar || 'kenar'], sy = W[o.sarY || o.sar || 'kenar'];
      gl.texParameteri(target, gl.TEXTURE_WRAP_S, sx); gl.texParameteri(target, gl.TEXTURE_WRAP_T, sy);
      if (o.d) gl.texParameteri(target, gl.TEXTURE_WRAP_R, sx);
      if (o.aniso && this.aniso) gl.texParameterf(target, this.aniso.id, Math.min(o.aniso, this.aniso.max));
      return { id, target, w: o.w, h: o.h || o.w, d: o.d, mip, fmt, typ };
    }
    guncelle(t, veri, tur) { // 2B dokuyu baştan yaz
      const gl = this.gl;
      gl.activeTexture(gl.TEXTURE0 + 15); gl.bindTexture(t.target, t.id);
      if (veri instanceof HTMLCanvasElement) gl.texSubImage2D(t.target, 0, 0, 0, t.fmt, t.typ, veri);
      else gl.texSubImage2D(t.target, 0, 0, 0, t.w, t.h, t.fmt, tur || t.typ, veri);
      if (t.mip > 1) gl.generateMipmap(t.target);
    }
    mipla(t) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + 15); gl.bindTexture(t.target, t.id); gl.generateMipmap(t.target); }
    texSil(t) { if (t) this.gl.deleteTexture(t.id); }

    /* --- çizim hedefleri --- */
    rt(o) { // {w,h,f|fs,derinlik,ornek,...}
      const gl = this.gl;
      const fs = o.fs || [o.f || 'RGBA16F'];
      const T = { w: o.w, h: o.h, tex: fs.map((f) => this.tex({ w: o.w, h: o.h, f, sar: o.sar, filtre: o.filtre, mip: o.mip })) };
      T.fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, T.fbo);
      T.tex.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t.id, 0));
      if (fs.length > 1) gl.drawBuffers(fs.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
      if (o.derinlik && !o.ornek) {
        T.db = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, T.db);
        gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, o.w, o.h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, T.db);
      }
      const durum = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      if (durum !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Çizim hedefi eksik: ' + fs + ' ' + durum);
      if (o.ornek) {
        T.ms = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, T.ms);
        T.cb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, T.cb);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, o.ornek, gl[fs[0]], o.w, o.h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, T.cb);
        T.db = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, T.db);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, o.ornek, gl.DEPTH_COMPONENT24, o.w, o.h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, T.db);
      }
      T.t = T.tex[0];
      this.hedef = undefined;
      return T;
    }
    rtSil(T) {
      if (!T) return; const gl = this.gl;
      T.tex.forEach((t) => gl.deleteTexture(t.id));
      gl.deleteFramebuffer(T.fbo); if (T.ms) gl.deleteFramebuffer(T.ms);
      if (T.cb) gl.deleteRenderbuffer(T.cb); if (T.db) gl.deleteRenderbuffer(T.db);
      this.hedef = undefined;
    }
    cift(o) { let a = this.rt(o), b = this.rt(o); return { get oku() { return a; }, get yaz() { return b; }, cevir() { const c = a; a = b; b = c; }, w: o.w, h: o.h, hepsi: () => [a, b] }; }
    bagla(T, w, h) {
      const gl = this.gl;
      const f = T ? (T.ms || T.fbo) : null;
      if (this.hedef !== f) { gl.bindFramebuffer(gl.FRAMEBUFFER, f); this.hedef = f; }
      gl.viewport(0, 0, w || (T ? T.w : gl.drawingBufferWidth), h || (T ? T.h : gl.drawingBufferHeight));
    }
    coz(T) { // MSAA -> doku
      const gl = this.gl;
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.fbo);
      gl.blitFramebuffer(0, 0, T.w, T.h, 0, 0, T.w, T.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
      this.hedef = undefined;
    }
    temizle(r, g, b, a, derinlik) {
      const gl = this.gl;
      if (derinlik) { this.durum({ yazD: true }); }
      gl.clearColor(r, g, b, a);
      gl.clear(gl.COLOR_BUFFER_BIT | (derinlik ? gl.DEPTH_BUFFER_BIT : 0));
    }

    /* --- durum --- */
    durum(o) {
      const gl = this.gl, s = this.st;
      const test = o.test !== undefined ? o.test : true;
      const yazD = o.yazD !== undefined ? o.yazD : true;
      const kar = o.kar || 'yok', yuz = o.yuz || 'arka', a2c = !!o.a2c;
      if (s.test !== test) { test ? gl.enable(gl.DEPTH_TEST) : gl.disable(gl.DEPTH_TEST); s.test = test; }
      if (s.yazD !== yazD) { gl.depthMask(yazD); s.yazD = yazD; }
      if (s.a2c !== a2c) { a2c ? gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE) : gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); s.a2c = a2c; }
      if (s.yuz !== yuz) {
        if (yuz === 'hic') gl.disable(gl.CULL_FACE); else { gl.enable(gl.CULL_FACE); gl.cullFace(yuz === 'on' ? gl.FRONT : gl.BACK); }
        s.yuz = yuz;
      }
      if (s.kar !== kar) {
        if (kar === 'yok') gl.disable(gl.BLEND);
        else {
          gl.enable(gl.BLEND);
          // alfa kanalında uzaklık saklı: karıştırmalar ona dokunmaz ('ekleYakin' en yakını yazar)
          gl.blendEquationSeparate(gl.FUNC_ADD, kar === 'ekleYakin' ? gl.MIN : gl.FUNC_ADD);
          if (kar === 'ekle' || kar === 'ekleYakin') gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
          else if (kar === 'on') gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
          else if (kar === 'tum') gl.blendFunc(gl.ONE, gl.ONE);
        }
        s.kar = kar;
      }
    }

    /* --- geometri --- */
    mesh(g) { // {aPos:{v,n,b}, ..., idx, tel}
      const gl = this.gl, vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const M = { vao, bufs: {}, n: 0, kip: g.kip !== undefined ? g.kip : gl.TRIANGLES, idx: false, ornek: 0 };
      for (const k in ATTR) {
        const a = g[k]; if (!a) continue;
        const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.bufferData(gl.ARRAY_BUFFER, a.v, a.dinamik ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
        gl.enableVertexAttribArray(ATTR[k]);
        const typ = a.v instanceof Float32Array ? gl.FLOAT : a.v instanceof Int8Array ? gl.BYTE : a.v instanceof Uint8Array ? gl.UNSIGNED_BYTE : gl.SHORT;
        gl.vertexAttribPointer(ATTR[k], a.n, typ, typ !== gl.FLOAT, 0, 0);
        if (a.bol) gl.vertexAttribDivisor(ATTR[k], a.bol);
        M.bufs[k] = b;
        if (k === 'aPos') M.n = a.v.length / a.n;
        if (a.bol) M.ornek = a.v.length / a.n;
      }
      if (g.idx) {
        const b = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.idx, gl.STATIC_DRAW);
        M.idx = g.idx instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT; M.n = g.idx.length;
      }
      gl.bindVertexArray(null); this.st.vao = null;
      return M;
    }
    tampon(M, ad, veri) { const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, M.bufs[ad]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, veri); }
    ciz(P, M, U, o) {
      const gl = this.gl;
      this.kullan(P, U || {});
      this.durum(o || {});
      const vao = M ? M.vao : this.empty;
      if (this.st.vao !== vao) { gl.bindVertexArray(vao); this.st.vao = vao; }
      if (!M) { gl.drawArrays(gl.TRIANGLES, 0, 3); return; }
      const n = o && o.n !== undefined ? o.n : M.n, ins = o && o.ornek !== undefined ? o.ornek : M.ornek, bas = (o && o.bas || 0) * (M.idx === gl.UNSIGNED_INT ? 4 : 2);
      if (M.idx) ins ? gl.drawElementsInstanced(M.kip, n, M.idx, bas, ins) : gl.drawElements(M.kip, n, M.idx, bas);
      else ins ? gl.drawArraysInstanced(M.kip, 0, n, ins) : gl.drawArrays(M.kip, 0, n);
    }
    gecis(P, T, U, o) { // tam ekran geçiş
      this.bagla(T, o && o.w, o && o.h);
      this.ciz(P, null, U, Object.assign({ test: false, yazD: false, yuz: 'hic' }, o));
    }

    /* --- kare bilgisi --- */
    kare() {
      const gl = this.gl, veri = new Float32Array(100), b = gl.createBuffer();
      gl.bindBuffer(gl.UNIFORM_BUFFER, b); gl.bufferData(gl.UNIFORM_BUFFER, veri.byteLength, gl.DYNAMIC_DRAW);
      return {
        veri,
        gonder: () => { gl.bindBuffer(gl.UNIFORM_BUFFER, b); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, veri); },
        sec: () => gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, b),
      };
    }

    /* --- süre ölçümü (yalnızca hata ayıklama ve kalite ayarı) --- */
    olc(ad) {
      if (!this.sure || !this.tq) return;
      const gl = this.gl;
      if (this._acik) { gl.endQuery(this.tq.TIME_ELAPSED_EXT); this._acik = null; }
      if (ad) { const q = gl.createQuery(); gl.beginQuery(this.tq.TIME_ELAPSED_EXT, q); this._q.push([ad, q]); this._acik = q; }
    }
    olcTopla() {
      if (!this.sure || !this.tq) return;
      const gl = this.gl;
      while (this._q.length && gl.getQueryParameter(this._q[0][1], gl.QUERY_RESULT_AVAILABLE)) {
        const [ad, q] = this._q.shift();
        if (!gl.getParameter(this.tq.GPU_DISJOINT_EXT)) {
          const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
          this.sure[ad] = this.sure[ad] === undefined ? ms : lerp(this.sure[ad], ms, 0.1);
        }
        gl.deleteQuery(q);
      }
    }
  }

  // telefonda ince dokular yarı boyda üretilir: ekranda fark edilmez, açılış kısalır
  const telefon = window.matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820;

  Object.assign(MUM, { clamp, lerp, smooth, rastgele, v3, persp, viewMat, mul4, Motor, telefon });
})();
