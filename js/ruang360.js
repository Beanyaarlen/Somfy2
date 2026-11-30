/* Ruang 360° Somfy — ruangan 3D dengan cahaya hasil bake (terbuka / tertutup) yang dicampur
   sesuai posisi gorden & tirai. Tanpa lampu real-time sehingga ringan di HP.
   API: Ruang360.mount(el, opts) -> view; view.load(id); view.cmd(coverId, 'up'|'down'|'stop'); view.setPos(coverId, 0..1) */
(function () {
  const T = window.THREE;
  const ROOM_SRC = id => (window.SOMFY_ASSET_BASE || 'assets/ruang/') + 'ruang-' + id + '.js';

  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Gagal memuat ' + src));
      document.head.appendChild(s);
    });
  }
  function tex(url, srgb) {
    return new Promise(res => new T.TextureLoader().load(url, t => {
      t.flipY = false; t.encoding = srgb ? T.sRGBEncoding : T.LinearEncoding;
      t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.anisotropy = 4; res(t);
    }));
  }


  const AGX = `
    vec3 agxC(vec3 x){ vec3 x2=x*x; vec3 x4=x2*x2; return 15.5*x4*x2-40.14*x4*x+31.96*x4-6.868*x2*x+0.4298*x2+0.1191*x-0.00232; }
    vec3 agx(vec3 c){
      const mat3 toR = mat3(0.6274,0.0691,0.0164, 0.3293,0.9195,0.0880, 0.0433,0.0113,0.8956);
      const mat3 fromR = mat3(1.6605,-0.1246,-0.0182, -0.5876,1.1329,-0.1006, -0.0728,-0.0083,1.1187);
      const mat3 ins = mat3(0.856627153315983,0.137318972929847,0.11189821299995,0.0951212405381588,0.761241990602591,0.0767994186031903,0.0482516061458583,0.101439036467562,0.811302368396859);
      const mat3 outs = mat3(1.1271005818144368,-0.1413297634984383,-0.14132976349843826,-0.11060664309660323,1.157823702216272,-0.11060664309660294,-0.016493938717834573,-0.016493938717834257,1.2519364065950405);
      c = ins * (toR * c); c = max(c, 1e-10); c = clamp((log2(c) + 12.47393) / 16.5, 0.0, 1.0);
      c = agxC(c); c = outs * c; c = pow(max(vec3(0.0), c), vec3(2.2)); return clamp(fromR * c, 0.0, 1.0); }`;
  const VERT = `
    attribute vec2 uvlm;
    varying vec2 vUv; varying vec2 vUvLm; varying vec3 vW;
    void main(){ vUv = uv; vUvLm = uvlm; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w; }`;
  const FRAG = AGX + `
    uniform sampler2D map; uniform float hasMap; uniform vec3 color;
    uniform sampler2D lmO; uniform sampler2D lmC; uniform float uMix; uniform float uK; uniform float uExp; uniform float uSat; uniform float uMul;
    varying vec2 vUv; varying vec2 vUvLm; varying vec3 vW;
    uniform float uS;
    vec3 dec(vec3 e){ return (exp2(e * log2(1.0 + uK * uS)) - 1.0) / uS; }
    void main(){
      vec3 alb = color;
      if (hasMap > 0.5) { vec3 t = texture2D(map, vUv).rgb; alb *= pow(t, vec3(2.2)); }
      vec3 lm = mix(dec(texture2D(lmC, vUvLm).rgb), dec(texture2D(lmO, vUvLm).rgb), uMix);
      vec3 c = alb * lm * uExp * uMul;
      float g = dot(c, vec3(0.2126,0.7152,0.0722)); c = mix(vec3(g), c, uSat);
      vec3 o = agx(c); float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898,78.233))) * 43758.5453);
      gl_FragColor = vec4(o + (n - 0.5) / 180.0, 1.0);
      #include <encodings_fragment>
    }`;
  // kain: diterangi cahaya ruangan dari depan + tembus cahaya siang dari belakang (bagian di depan kaca)
  const FAB_V = `
    varying vec3 vN; varying vec3 vW;
    void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w; }`;
  const FAB_F = AGX + `
    uniform vec3 color; uniform float uAmb; uniform float uTrans; uniform float uDay; uniform float uExp;
    uniform vec4 uWin[3]; uniform vec2 uWinZ[3]; uniform int uNWin; uniform float uWinY;
    varying vec3 vN; varying vec3 vW;
    void main(){
      vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
      float facing = abs(n.z);                       // lipatan yang menghadap ke ruangan lebih terang
      float weave = 0.96 + 0.04 * sin(vW.x * 900.0) * sin(vW.y * 700.0);
      float behind = 0.0;
      for (int i = 0; i < 3; i++) { if (i >= uNWin) break;
        float inx = smoothstep(uWin[i].x - 0.06, uWin[i].x + 0.1, vW.x) * (1.0 - smoothstep(uWin[i].y - 0.1, uWin[i].y + 0.06, vW.x));
        float inz = smoothstep(uWinZ[i].x - 0.06, uWinZ[i].x + 0.12, vW.y) * (1.0 - smoothstep(uWinZ[i].y - 0.12, uWinZ[i].y + 0.06, vW.y));
        behind = max(behind, inx * inz); }
      vec3 front = color * uAmb * (0.25 + 0.75 * facing * facing);
      // cahaya tembus: lebih kuat di bagian kain yang tipis (sisi lipatan)
      vec3 glow = mix(color, vec3(1.0, 0.97, 0.9), 0.3) * uTrans * uDay * behind * (0.45 + 0.9 * (1.0 - facing));
      vec3 c = (front + glow) * weave * uExp;
      gl_FragColor = vec4(agx(c), 1.0);
      #include <encodings_fragment>
    }`;

  function mount(el, opts) {
    opts = opts || {};
    const touch = matchMedia('(pointer: coarse)').matches;
    const renderer = new T.WebGLRenderer({ antialias: !touch, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio, touch ? 1.5 : 2));
    renderer.outputEncoding = T.sRGBEncoding; renderer.toneMapping = T.NoToneMapping;
    el.appendChild(renderer.domElement);
    const scene = new T.Scene();
    const cam = new T.PerspectiveCamera(70, 1, 0.05, 200); cam.rotation.order = 'YXZ';
    let yaw = 0, pitch = -0.05, vyaw = 0, vpitch = 0, fov = 70, fovT = 70;
    let room = null, cur = null, loading = null, dirty = true;
    const listeners = {};
    const emit = (ev, d) => (listeners[ev] || []).forEach(f => f(d));
    const view = { on(ev, f) { (listeners[ev] = listeners[ev] || []).push(f); }, speed: 4, exposure: 1 };

    // --- kontrol melihat 360° ---
    let drag = null;
    const cv = renderer.domElement; cv.style.touchAction = 'none'; cv.style.cursor = 'grab';
    const pts = new Map();
    cv.addEventListener('pointerdown', e => { pts.set(e.pointerId, e); drag = { x: e.clientX, y: e.clientY, t: performance.now() }; cv.style.cursor = 'grabbing'; try { cv.setPointerCapture(e.pointerId); } catch (_) {} });
    cv.addEventListener('pointermove', e => {
      if (pts.size === 2 && pts.has(e.pointerId)) {
        const [a, b] = [...pts.values()]; const d0 = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
        pts.set(e.pointerId, e); const [c, d] = [...pts.values()]; const d1 = Math.hypot(c.clientX - d.clientX, c.clientY - d.clientY);
        fovT = Math.max(35, Math.min(85, fovT * d0 / d1)); return;
      }
      if (!drag) return; pts.set(e.pointerId, e);
      const k = fov / 70 * 0.0042; const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      yaw += dx * k; pitch += dy * k; vyaw = dx * k; vpitch = dy * k; drag.x = e.clientX; drag.y = e.clientY; dirty = true;
    });
    const up = e => { pts.delete(e.pointerId); if (!pts.size) { drag = null; cv.style.cursor = 'grab'; } };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', e => { e.preventDefault(); fovT = Math.max(35, Math.min(85, fovT + e.deltaY * 0.03)); }, { passive: false });
    const keys = {};
    addEventListener('keydown', e => { if (el.contains(document.activeElement) || el.matches(':hover')) keys[e.key] = 1; });
    addEventListener('keyup', e => { keys[e.key] = 0; });

    function resize() {
      const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return;
      renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); dirty = true;
    }
    new ResizeObserver(resize).observe(el); resize();

    // --- penutup jendela dinamis ---
    function makeCover(c, meta) {
      const fab = meta.fabric[c.fabric];
      const mat = new T.ShaderMaterial({
        vertexShader: FAB_V, fragmentShader: FAB_F, side: T.DoubleSide,
        uniforms: {
          color: { value: new T.Color(...fab.color) }, uAmb: { value: 0.3 }, uTrans: { value: fab.trans }, uDay: { value: 0.85 }, uExp: { value: 1 },
          uWin: { value: [0, 1, 2].map(i => { const w = meta.windows[i]; return w ? new T.Vector4(w.x0, w.x1, 0, 0) : new T.Vector4(); }) },
          uWinZ: { value: [0, 1, 2].map(i => { const w = meta.windows[i]; return w ? new T.Vector2(w.z0, w.z1) : new T.Vector2(); }) },
          uNWin: { value: meta.windows.length }, uWinY: { value: meta.D / 2 },
        }
      });
      const g = new T.Group(); const o = { c, fab, mat, group: g, pos: 1, target: 1, meshes: [] };
      // koordinat Blender (x, y, z) -> three (x, z, -y)
      if (c.type === 'curtain') {
        const half = c.width / 2;
        for (let s = 0; s < 2; s++) {
          const geo = new T.PlaneGeometry(1, 1, 64, 1);
          const m = new T.Mesh(geo, mat); g.add(m); o.meshes.push({ m, geo, side: s, folds: Math.max(5, Math.round(half / 0.1)) });
        }
        o.update = () => {
          const stack = 0.3, cl = 1 - o.pos, w = stack + (half - stack) * cl;
          o.meshes.forEach(({ geo, side, folds }) => {
            const p = geo.attributes.position, n = 64; const amp = 0.04 + 0.045 * (1 - cl);
            for (let i = 0; i <= n; i++) {
              const t = i / n; const x = side === 0 ? c.x0 + w * t : c.x1 - w * t;
              const yy = c.y + amp * Math.sin(t * folds * 2 * Math.PI);
              for (let r = 0; r < 2; r++) { const k = r * (n + 1) + i; p.setXYZ(k, x, r === 0 ? c.z_top : c.z_bot, -yy); }
            }
            p.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere();
          });
        };
      } else {
        const geo = new T.PlaneGeometry(1, 1, 1, 1); const m = new T.Mesh(geo, mat); g.add(m); o.meshes.push({ m, geo });
        const bar = new T.Mesh(new T.BoxGeometry(c.width - 0.02, 0.025, 0.02), new T.MeshBasicMaterial({ color: 0xbdbdbd })); g.add(bar);
        o.update = () => {
          const zb = c.z_top - (c.z_top - c.z_bot) * (1 - o.pos);
          const p = geo.attributes.position; const xs = [c.x0 + 0.01, c.x1 - 0.01];
          p.setXYZ(0, xs[0], c.z_top, -c.y); p.setXYZ(1, xs[1], c.z_top, -c.y); p.setXYZ(2, xs[0], zb, -c.y); p.setXYZ(3, xs[1], zb, -c.y);
          p.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere();
          bar.position.set((c.x0 + c.x1) / 2, zb, -c.y); bar.visible = o.pos < 0.995; m.visible = o.pos < 0.995;
        };
      }
      o.update(); return o;
    }

    function lightMix() {
      // F = hasil kali (o + (1-o)*transmisi) tiap lapisan; dinormalkan antara keadaan tertutup penuh dan terbuka penuh
      let F = 1, Fc = 1;
      room.covers.forEach(o => { const tr = o.fab.trans; F *= o.pos + (1 - o.pos) * tr; Fc *= tr; });
      return Fc >= 1 ? 1 : (F - Fc) / (1 - Fc);
    }

    async function build(id) {
      const D = window.SOMFY_ROOMS[id]; const meta = D.meta;
      const gltf = await new Promise((res, rej) => new T.GLTFLoader().load(D.glb, res, undefined, rej));
      const lmTex = {};
      await Promise.all(Object.entries(D.lm).map(async ([name, st]) => {
        lmTex[name] = { open: await tex(st.open, false), closed: st.closed ? await tex(st.closed, false) : null };
      }));
      const root = new T.Group(); const shared = { uMix: { value: 1 }, uExp: { value: 1 } };
      const mats = [];
      gltf.scene.traverse(n => {
        if (!n.isMesh) return;
        let obj = n; while (obj.parent && !lmTex[obj.name] && obj.parent !== gltf.scene) obj = obj.parent;
        const key = lmTex[n.name] ? n.name : lmTex[obj.name] ? obj.name : (n.name.split('_')[0] === 'room' ? 'room' : null);
        const L = lmTex[key] || lmTex[Object.keys(lmTex).find(k => n.name.startsWith(k))];
        if (!L) { console.warn('tanpa lightmap', n.name); return; }
        n.geometry.setAttribute('uvlm', n.geometry.attributes.uv2 || n.geometry.attributes.uv);
        const src = n.material;
        const m = new T.ShaderMaterial({
          vertexShader: VERT, fragmentShader: FRAG,
          uniforms: {
            map: { value: src.map || null }, hasMap: { value: src.map ? 1 : 0 }, color: { value: src.color.clone() },
            lmO: { value: L.open }, lmC: { value: L.closed || L.open }, uMix: L.closed ? shared.uMix : { value: 1 },
            uK: { value: D.K }, uS: { value: D.S || 1 }, uExp: shared.uExp, uSat: { value: 0.9 }, uMul: { value: key === 'outside' ? 1.6 : 1.0 },
          }
        });
        n.material = m; mats.push(m); n.matrixAutoUpdate = false; n.updateMatrix();
      });
      root.add(gltf.scene);
      scene.background = new T.Color(0xdfe8ef);
      if (D.sky) { const s = await tex(D.sky, true); s.flipY = true; s.needsUpdate = true;
        const sp = new T.Mesh(new T.SphereGeometry(150, 48, 24), new T.MeshBasicMaterial({ map: s, side: T.BackSide, toneMapped: false, depthWrite: false }));
        sp.renderOrder = -1; root.add(sp); }
      // kaca: pantulan tipis
      meta.windows.forEach(w => {
        const gl = new T.Mesh(new T.PlaneGeometry(w.x1 - w.x0, w.z1 - w.z0), new T.MeshBasicMaterial({ color: 0xe8f0f5, transparent: true, opacity: 0.06, depthWrite: false }));
        gl.position.set((w.x0 + w.x1) / 2, (w.z0 + w.z1) / 2, -(meta.D / 2 + meta.T * 0.55)); root.add(gl);
      });
      const covers = meta.covers.map(c => { const o = makeCover(c, meta); root.add(o.group); return o; });
      return { id, meta, root, covers, shared, mats };
    }

    view.load = async function (id) {
      if (cur === id && room) return room;
      cur = id; emit('loading', id);
      if (!window.SOMFY_ROOMS || !window.SOMFY_ROOMS[id]) await loadScript(ROOM_SRC(id));
      const r = await build(id);
      if (cur !== id) return;
      if (room) scene.remove(room.root);
      room = r; scene.add(r.root);
      const c = r.meta.cam; cam.position.set(c[0], c[2], -c[1]);
      yaw = opts.yaw != null ? opts.yaw : 0; pitch = -0.04; dirty = true;
      emit('ready', r); return r;
    };
    view.covers = () => room ? room.covers.map(o => ({ id: o.c.id, type: o.c.type, fabric: o.c.fabric, label: o.fab.label, motor: o.c.motor, pos: o.pos, target: o.target })) : [];
    view.cmd = (id, a) => { const o = room && room.covers.find(o => o.c.id === id); if (!o) return;
      o.target = a === 'up' ? 1 : a === 'down' ? 0 : o.pos; dirty = true; };
    view.setPos = (id, v) => { const o = room && room.covers.find(o => o.c.id === id); if (!o) return; o.target = o.pos = v; o.update(); dirty = true; };
    view.lookAt = (y, p) => { yaw = y; pitch = p || 0; dirty = true; };
    view.renderer = renderer; view.camera = cam;

    let last = performance.now(), visible = true;
    new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(el);
    function loop(now) {
      requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (!visible || !room) return;
      if (!drag) { yaw += vyaw; pitch += vpitch; vyaw *= 0.92; vpitch *= 0.92; if (Math.abs(vyaw) + Math.abs(vpitch) > 1e-5) dirty = true; }
      if (keys.ArrowLeft) { yaw += 1.2 * dt; dirty = true; } if (keys.ArrowRight) { yaw -= 1.2 * dt; dirty = true; }
      if (keys.ArrowUp) { pitch += 0.8 * dt; dirty = true; } if (keys.ArrowDown) { pitch -= 0.8 * dt; dirty = true; }
      pitch = Math.max(-1.25, Math.min(1.25, pitch));
      if (Math.abs(fovT - fov) > 0.01) { fov += (fovT - fov) * 0.15; cam.fov = fov; cam.updateProjectionMatrix(); dirty = true; }
      let moving = false;
      room.covers.forEach(o => {
        if (Math.abs(o.target - o.pos) > 1e-4) {
          // kecepatan kain dalam m/s: gorden per panel, tirai per tinggi
          const span = o.c.type === 'curtain' ? o.c.width / 2 - 0.3 : (o.c.z_top - o.c.z_bot);
          const v = (o.c.type === 'curtain' ? 0.15 : 0.12) * view.speed / span * dt;
          o.pos += Math.sign(o.target - o.pos) * Math.min(v, Math.abs(o.target - o.pos)); o.update(); moving = true; dirty = true;
        }
      });
      if (moving) emit('move', view.covers());
      const mix = lightMix();
      room.shared.uMix.value = mix; room.shared.uExp.value = (room.meta.exposure || 3.2) * view.exposure;
      const amb = (0.05 + 0.3 * mix);
      // gorden di depan tirai gulung hanya bercahaya sebanyak yang diteruskan tirai di belakangnya
      let behind = 1; room.covers.forEach(o => { if (o.c.type === 'roller') behind *= o.pos + (1 - o.pos) * o.fab.trans; });
      room.covers.forEach(o => { o.mat.uniforms.uAmb.value = amb; o.mat.uniforms.uExp.value = room.shared.uExp.value;
        o.mat.uniforms.uDay.value = 0.85 * (o.c.type === 'curtain' ? behind : 1); });
      if (!dirty) return; dirty = false;
      cam.rotation.set(pitch, yaw, 0);
      renderer.render(scene, cam);
    }
    requestAnimationFrame(loop);
    return view;
  }
  window.Ruang360 = { mount };
})();
