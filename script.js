/* =========================================================
   TECHNOLOGIA STUDIO — Awwwards build
   script.js

   • Procedural studio environment (RoomEnvironment or built-in softboxes) via PMREMGenerator
   • Post-processing bloom (EffectComposer + UnrealBloomPass, low strength)
   • Champagne-gold Möbius ribbon (metalness 1.0, roughness 0.14, envMapIntensity 1.8)
   • Obsidian crystal prisms (MeshPhysicalMaterial, transmission 0.92, ior 1.5, clearcoat 1)
   • Vertex ripple when the pointer moves fast or the sculpture is dragged
   • Services drive sculpture formation, camera and rim-light colour
   • Lenis + GSAP ScrollTrigger, slide-over case study drawer
   ========================================================= */

(function () {
  'use strict';

  // ---------- Environment ----------
  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FINE = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const MOBILE = window.matchMedia('(max-width: 800px)').matches;
  const HAS_GSAP = typeof window.gsap !== 'undefined';
  const HAS_ST = HAS_GSAP && typeof window.ScrollTrigger !== 'undefined';
  const HAS_THREE = typeof window.THREE !== 'undefined';
  const HAS_LENIS = typeof window.Lenis !== 'undefined';
  if (HAS_ST) gsap.registerPlugin(ScrollTrigger);

  // ---------- Helpers ----------
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  const yearEl = $('#year');
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  // Shared pointer state
  const pointer = { nx: 0, ny: 0, x: -200, y: -200, speed: 0 };
  window.addEventListener('pointermove', (e) => {
    pointer.nx = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.ny = (e.clientY / window.innerHeight) * 2 - 1;
    pointer.x = e.clientX;
    pointer.y = e.clientY;
  }, { passive: true });

  function progress() {
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    return clamp(window.scrollY / max, 0, 1);
  }

  // =========================================================
  // 1. SMOOTH SCROLL (Lenis, synced with GSAP)
  // =========================================================
  let lenis = null;
  if (HAS_LENIS && HAS_GSAP && !REDUCED) {
    lenis = new Lenis({
      duration: 1.25,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      touchMultiplier: 1.2
    });
    lenis.on('scroll', () => { if (HAS_ST) ScrollTrigger.update(); });
    gsap.ticker.add((time) => lenis.raf(time * 1000));
    gsap.ticker.lagSmoothing(0);
  }

  // =========================================================
  // 2. HEADER, MENU, ANCHORS
  // =========================================================
  const header = $('#site-header');
  const menuBtn = $('#menu-btn');
  const navLinks = $('#nav-links');
  const navAnchors = $$('.nav-links a');

  function closeMenu() {
    if (!menuBtn || !navLinks) return;
    menuBtn.classList.remove('open');
    navLinks.classList.remove('open');
    menuBtn.setAttribute('aria-expanded', 'false');
  }

  if (menuBtn && navLinks) {
    menuBtn.addEventListener('click', () => {
      const open = menuBtn.classList.toggle('open');
      navLinks.classList.toggle('open', open);
      menuBtn.setAttribute('aria-expanded', String(open));
    });
  }

  function scrollToTarget(target) {
    if (lenis) lenis.scrollTo(target, { offset: 0 });
    else target.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth' });
  }

  $$('a[href^="#"]').forEach((a) => {
    a.addEventListener('click', (e) => {
      const id = a.getAttribute('href');
      if (!id || id.length < 2) return;
      const target = $(id);
      if (!target) return;
      e.preventDefault();
      scrollToTarget(target);
      closeMenu();
    });
  });

  // =========================================================
  // 3. THREE.JS: RENDERER, ENVIRONMENT, POST-PROCESSING
  // =========================================================
  const canvas = $('#scene');
  let renderer = null;
  let composer = null;
  let bloomPass = null;
  let scene = null;
  let camera = null;
  let envTex = null;

  let quality = MOBILE ? 0 : 1;          // 0 = low, 1 = high
  let pixelRatio = Math.min(window.devicePixelRatio || 1, MOBILE ? 1.5 : 2);

  function fallback3D() {
    document.documentElement.classList.add('no-3d');
    document.body.classList.add('no-3d');
  }

  function makeStudioScene() {
    // Built-in softbox studio, used if RoomEnvironment is not available
    const s = new THREE.Scene();
    s.background = new THREE.Color(0x060607);
    const softbox = (w, h, pos, color, intensity) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide })
      );
      m.position.set(pos[0], pos[1], pos[2]);
      m.lookAt(0, 0, 0);
      s.add(m);
    };
    softbox(10, 6, [0, 8, 0], 0xFFFFFF, 6);       // top key
    softbox(3, 10, [-9, 0, 2], 0xE5C76B, 3);      // champagne strip left
    softbox(3, 10, [9, 0, -2], 0x4F46E5, 2);      // indigo strip right
    softbox(12, 3, [0, -6, 4], 0xFFFFFF, 0.8);    // low fill
    softbox(8, 8, [0, 0, -10], 0xFFFFFF, 1.2);    // back panel
    return s;
  }

  function buildEnvironment() {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader && pmrem.compileEquirectangularShader();
    let envScene;
    if (typeof THREE.RoomEnvironment === 'function') {
      envScene = new THREE.RoomEnvironment();
    } else {
      envScene = makeStudioScene();
    }
    const tex = pmrem.fromScene(envScene, 0.04).texture;
    pmrem.dispose();
    return tex;
  }

  // Möbius ribbon with per-vertex parametric data for the ripple
  const RIBBON = { R: 1.9, W: 0.72 };

  function makeMobius(R, W, segU, segV) {
    const geo = new THREE.BufferGeometry();
    const count = (segU + 1) * (segV + 1);
    const pos = new Float32Array(count * 3);
    const uArr = new Float32Array(count);
    const vArr = new Float32Array(count);
    const idx = [];
    let k = 0;
    for (let i = 0; i <= segU; i++) {
      const u = (i / segU) * Math.PI * 2;
      for (let j = 0; j <= segV; j++) {
        const v = (j / segV - 0.5) * W;
        const r = R + v * Math.cos(u / 2);
        pos[k * 3] = r * Math.cos(u);
        pos[k * 3 + 1] = r * Math.sin(u);
        pos[k * 3 + 2] = v * Math.sin(u / 2);
        uArr[k] = u;
        vArr[k] = v;
        k++;
      }
    }
    for (let i = 0; i < segU; i++) {
      for (let j = 0; j < segV; j++) {
        const a = i * (segV + 1) + j;
        const b = (i + 1) * (segV + 1) + j;
        const c = b + 1;
        const d = a + 1;
        idx.push(a, b, d, b, c, d);
      }
    }
    geo.setIndex(idx);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    geo.userData = { base: pos.slice(), u: uArr, v: vArr, count: count, W: W };
    return geo;
  }

  // Obsidian prism with a precision chamfer
  function makePrismGeometry(radius, depth) {
    const shape = new THREE.Shape();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const x = Math.cos(a) * radius;
      const y = Math.sin(a) * radius;
      if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
    }
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: depth,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.05,
      bevelSegments: 2,
      steps: 1
    });
    geo.translate(0, 0, -depth / 2);
    return geo;
  }

  function makeMonolithGeometry(w, h, d) {
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2, -h / 2);
    shape.lineTo(w / 2, -h / 2);
    shape.lineTo(w / 2, h / 2);
    shape.lineTo(-w / 2, h / 2);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: d,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.06,
      bevelSegments: 2,
      steps: 1
    });
    geo.translate(0, 0, -d / 2);
    return geo;
  }

  // Materials and sculpture objects
  let goldMat, crystalMat, ribbon, monolith, prisms = [], wire, dust, rimLight, goldLight, keyLight, sculpture;
  let ribbonGeo = null;
  let energy = 0;   // ripple energy: pointer speed and drag add to it

  function buildScene() {
    renderer.setPixelRatio(pixelRatio);
    renderer.setClearColor(0x09090B, 1);

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x09090B);
    camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    camera.position.set(0, 0, 11);

    envTex = buildEnvironment();

    // Lighting: low ambient, warm key, indigo rim and champagne accent that track the pointer
    scene.add(new THREE.AmbientLight(0xF5F3EF, 0.18));
    keyLight = new THREE.DirectionalLight(0xF5F3EF, 0.9);
    keyLight.position.set(4, 6, 6);
    scene.add(keyLight);
    rimLight = new THREE.PointLight(0x4F46E5, 5, 30);
    scene.add(rimLight);
    goldLight = new THREE.PointLight(0xE5C76B, 3, 30);
    scene.add(goldLight);

    // 24k champagne gold
    goldMat = new THREE.MeshStandardMaterial({
      color: 0xD4AF37,
      metalness: 1.0,
      roughness: 0.14,
      envMap: envTex,
      envMapIntensity: 1.8,
      side: THREE.DoubleSide
    });

    // Dark obsidian crystal (physical transmission on high quality, cheaper glass on low)
    if (quality === 1) {
      crystalMat = new THREE.MeshPhysicalMaterial({
        color: 0x0B0D10,
        metalness: 0,
        roughness: 0.05,
        transmission: 0.92,
        ior: 1.5,
        thickness: 1.2,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        envMap: envTex,
        envMapIntensity: 1.2
      });
    } else {
      crystalMat = new THREE.MeshStandardMaterial({
        color: 0x0B0D10,
        metalness: 0.1,
        roughness: 0.08,
        transparent: true,
        opacity: 0.82,
        envMap: envTex
      });
    }

    sculpture = new THREE.Group();
    scene.add(sculpture);

    // Kinetic ribbon
    ribbonGeo = makeMobius(RIBBON.R, RIBBON.W, quality === 1 ? 220 : 110, quality === 1 ? 24 : 12);
    ribbon = new THREE.Mesh(ribbonGeo, goldMat);
    sculpture.add(ribbon);

    // Obsidian monolith through the centre
    monolith = new THREE.Mesh(makeMonolithGeometry(0.46, 2.6, 0.46), crystalMat);
    monolith.rotation.set(0.15, 0.4, 0.35);
    sculpture.add(monolith);

    // Chamfered prisms that intersect the ribbon
    const prismSpecs = [
      { pos: [1.9, 0.0, 0.2], rot: [0.0, 0.0, 0.3] },
      { pos: [-0.95, 1.65, -0.1], rot: [0.6, 0.3, 1.2] },
      { pos: [-0.95, -1.65, 0.15], rot: [-0.5, 0.2, -0.8] }
    ];
    const prismGeo = makePrismGeometry(0.2, 2.2);
    prismSpecs.forEach((s) => {
      const m = new THREE.Mesh(prismGeo, crystalMat);
      m.position.set(s.pos[0], s.pos[1], s.pos[2]);
      m.rotation.set(s.rot[0], s.rot[1], s.rot[2]);
      sculpture.add(m);
      prisms.push(m);
    });

    // Fine indigo wireframe halo
    wire = new THREE.Mesh(
      new THREE.IcosahedronGeometry(3.1, 1),
      new THREE.MeshBasicMaterial({ color: 0x4F46E5, wireframe: true, transparent: true, opacity: 0.08 })
    );
    scene.add(wire);

    // Gold dust
    const N = quality === 1 ? 700 : 300;
    const positions = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const r = 4 + Math.random() * 4.5;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = r * Math.cos(phi);
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    dust = new THREE.Points(
      dustGeo,
      new THREE.PointsMaterial({ color: 0xE5C76B, size: 0.03, transparent: true, opacity: 0.7, depthWrite: false })
    );
    scene.add(dust);

    // Post-processing: subtle bloom on high quality
    if (quality === 1 && HAS_THREE && THREE.EffectComposer && THREE.UnrealBloomPass) {
      composer = new THREE.EffectComposer(renderer);
      composer.setPixelRatio(pixelRatio);
      composer.addPass(new THREE.RenderPass(scene, camera));
      bloomPass = new THREE.UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.32, 0.55, 0.86);
      composer.addPass(bloomPass);
    }

    resizeScene();
  }

  function resizeScene() {
    if (!renderer) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (composer) composer.setSize(w, h);
    if (bloomPass) bloomPass.setSize(w, h);
  }

  function setPixelRatio(pr) {
    pixelRatio = clamp(pr, 0.75, 2);
    renderer.setPixelRatio(pixelRatio);
    if (composer) composer.setPixelRatio(pixelRatio);
    resizeScene();
  }

  if (HAS_THREE && canvas) {
    try {
      renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
      buildScene();
      window.addEventListener('resize', resizeScene);
    } catch (err) {
      renderer = null;
    }
  }
  if (!renderer) fallback3D();

  // =========================================================
  // 4. SERVICE FORMATIONS (sculpture pose, camera, rim colour)
  // =========================================================
  const FORMATIONS = [
    { rot: [0.25, 0.40, 0.00], pos: [2.2, 0.0, 0], s: 1.00, cam: 11.0, rim: 0x4F46E5 }, // Website: classic
    { rot: [0.00, 0.00, 0.90], pos: [2.0, 0.2, 0], s: 0.95, cam: 11.0, rim: 0xE5C76B }, // Graphic: flat disc
    { rot: [1.10, 0.30, 0.00], pos: [2.1, -0.2, 0], s: 0.90, cam: 10.5, rim: 0xA5B4FC }, // UI/UX: tilted plane
    { rot: [0.20, 1.57, 0.20], pos: [2.3, 0.0, 0], s: 1.05, cam: 11.5, rim: 0xE5C76B }, // Video: side profile
    { rot: [0.50, -0.80, 0.30], pos: [1.6, 0.4, 0], s: 0.80, cam: 12.0, rim: 0x7C86FF }, // App: compact
    { rot: [0.10, 0.10, 0.10], pos: [2.2, 0.0, 0], s: 1.15, cam: 9.5, rim: 0x4F46E5 }   // Security: monumental
  ];

  let activeFormation = -1;
  const cur = { x: 2.2, y: 0, s: 1, rx: 0, ry: 0, rz: 0, cam: 11 };

  // Scroll path (sculpture travels across sections when no service is hovered)
  const PATH = [
    { p: 0.00, x: 2.2, y: 0.0, s: 1.00 },
    { p: 0.22, x: -2.4, y: 0.6, s: 0.85 },
    { p: 0.45, x: 2.0, y: -0.8, s: 1.05 },
    { p: 0.68, x: -2.2, y: 0.5, s: 0.90 },
    { p: 0.86, x: 1.8, y: -0.3, s: 1.10 },
    { p: 1.00, x: 0.0, y: 0.0, s: 0.80 }
  ];

  function samplePath(p) {
    if (p <= PATH[0].p) return PATH[0];
    for (let i = 1; i < PATH.length; i++) {
      if (p <= PATH[i].p) {
        const a = PATH[i - 1];
        const b = PATH[i];
        const t = (p - a.p) / (b.p - a.p);
        const e = t * t * (3 - 2 * t);
        return { x: lerp(a.x, b.x, e), y: lerp(a.y, b.y, e), s: lerp(a.s, b.s, e) };
      }
    }
    return PATH[PATH.length - 1];
  }

  // =========================================================
  // 5. DRAG (hero) + ripple energy
  // =========================================================
  const drag = { active: false, lastX: 0, lastY: 0, rotX: 0, rotY: 0, velX: 0, velY: 0 };

  function isInteractive(el) {
    return !!(el && el.closest && el.closest('a, button, input, textarea, select, label, .svc-item, .work-row, .tilt, .btn, .pill, .drawer'));
  }

  function inHero() {
    const hero = $('#home');
    if (!hero) return false;
    const r = hero.getBoundingClientRect();
    return r.top < window.innerHeight * 0.5 && r.bottom > window.innerHeight * 0.5;
  }

  window.addEventListener('pointerdown', (e) => {
    if (!renderer || drawerIsOpen()) return;
    if (isInteractive(e.target) || !inHero()) return;
    drag.active = true;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    document.body.style.userSelect = 'none';
    setMode('drag');
  });

  let lastPX = null, lastPY = null;
  window.addEventListener('pointermove', (e) => {
    if (lastPX !== null) {
      const sx = e.clientX - lastPX;
      const sy = e.clientY - lastPY;
      pointer.speed = Math.hypot(sx, sy);
      // Fast cursor movement adds ripple energy
      energy = Math.min(1, energy + Math.min(0.12, pointer.speed * 0.0025));
    }
    lastPX = e.clientX;
    lastPY = e.clientY;

    if (!drag.active) return;
    const dx = e.clientX - drag.lastX;
    const dy = e.clientY - drag.lastY;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    drag.velY = dx * 0.0035;
    drag.velX = dy * 0.0025;
    drag.rotY += drag.velY;
    drag.rotX += drag.velX;
    energy = Math.min(1, energy + Math.hypot(dx, dy) * 0.004);
  }, { passive: true });

  function endDrag() {
    if (!drag.active) return;
    drag.active = false;
    document.body.style.userSelect = '';
    setMode('');
  }
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);

  // =========================================================
  // 6. CURSOR (fine pointers) with DRAG / VIEW labels
  // =========================================================
  const cursorDot = $('#cursor-dot');
  const cursorRing = $('#cursor-ring');
  const cursorLabel = $('#cursor-label');
  let mode = '';

  function setMode(next) {
    if (mode === next) return;
    mode = next;
    if (!cursorRing) return;
    cursorRing.classList.toggle('label', !!next);
    if (cursorLabel) cursorLabel.textContent = next === 'drag' ? 'DRAG' : next === 'view' ? 'VIEW' : '';
  }

  if (FINE && cursorDot && cursorRing) {
    document.documentElement.classList.add('has-cursor');
    let ringX = -200, ringY = -200;
    const hoverSelector = 'a, button, .tilt, .magnetic, .svc-item';

    window.addEventListener('pointermove', (e) => {
      cursorDot.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
      if (!drag.active && !drawerIsOpen()) {
        const t = e.target;
        if (t && t.closest && t.closest('.work-row')) setMode('view');
        else if (!isInteractive(t) && inHero()) setMode('drag');
        else setMode('');
      }
    }, { passive: true });

    document.addEventListener('mouseover', (e) => {
      if (e.target.closest && e.target.closest(hoverSelector)) cursorRing.classList.add('hover');
    });
    document.addEventListener('mouseout', (e) => {
      if (e.target.closest && e.target.closest(hoverSelector)) cursorRing.classList.remove('hover');
    });

    (function followRing() {
      ringX = lerp(ringX, pointer.x, 0.18);
      ringY = lerp(ringY, pointer.y, 0.18);
      cursorRing.style.transform = `translate3d(${ringX}px, ${ringY}px, 0)`;
      requestAnimationFrame(followRing);
    })();
  }

  // =========================================================
  // 7. PRELOADER (0–100%)
  // =========================================================
  const preloader = $('#preloader');
  const preNum = $('#pre-num');
  const preFill = $('#pre-fill');
  const preCounter = { v: 0 };
  let preFinished = false;

  function setPre(v) {
    if (preNum) preNum.textContent = Math.round(v);
    if (preFill) preFill.style.width = v + '%';
  }

  function finishPreloader() {
    if (preFinished || !preloader) return;
    preFinished = true;
    const done = () => {
      preloader.classList.add('done');
      document.body.classList.add('loaded');
      playIntro();
    };
    if (HAS_GSAP && !REDUCED) {
      gsap.killTweensOf(preCounter);
      gsap.to(preCounter, {
        v: 100,
        duration: 0.45,
        ease: 'power2.out',
        onUpdate: () => setPre(preCounter.v),
        onComplete: done
      });
    } else {
      setPre(100);
      done();
    }
  }

  function runPreloader() {
    if (!preloader) return;
    if (!HAS_GSAP || REDUCED) {
      finishPreloader();
      return;
    }
    gsap.to(preCounter, {
      v: 100,
      duration: 2.4,
      ease: 'power1.inOut',
      onUpdate: () => setPre(preCounter.v),
      onComplete: finishPreloader
    });
    setTimeout(finishPreloader, 3200);
  }

  // =========================================================
  // 8. TEXT SPLITTING + REVEALS
  // =========================================================
  function splitWords(el) {
    const text = el.textContent.trim();
    const words = text.split(/\s+/);
    el.setAttribute('aria-label', text);
    el.textContent = '';
    words.forEach((word, i) => {
      const outer = document.createElement('span');
      outer.className = 'w';
      outer.setAttribute('aria-hidden', 'true');
      const inner = document.createElement('span');
      inner.textContent = word;
      outer.appendChild(inner);
      el.appendChild(outer);
      if (i < words.length - 1) el.appendChild(document.createTextNode(' '));
    });
    return Array.from(el.querySelectorAll('.w > span'));
  }

  const heroTitle = $('[data-split]');
  const heroWords = heroTitle ? splitWords(heroTitle) : [];

  function playIntro() {
    if (!HAS_GSAP) return;
    if (heroWords.length) {
      gsap.from(heroWords, { yPercent: 110, duration: 1.3, ease: 'expo.out', stagger: 0.07, clearProps: 'transform' });
    }
    gsap.from('.hero [data-reveal]', {
      y: 30, opacity: 0, duration: 1.2, ease: 'expo.out', stagger: 0.12, delay: 0.25, clearProps: 'transform,opacity'
    });
  }

  function setupReveals() {
    if (!HAS_ST || REDUCED) return;

    $$('[data-split-block]').forEach((el) => {
      const words = splitWords(el);
      gsap.from(words, {
        yPercent: 110, duration: 1.1, ease: 'expo.out', stagger: 0.05,
        scrollTrigger: { trigger: el, start: 'top 85%', toggleActions: 'play none none none' }
      });
    });

    $$('[data-line]').forEach((el) => {
      gsap.from(el, {
        scaleX: 0, duration: 1.6, ease: 'expo.inOut', clearProps: 'transform',
        scrollTrigger: { trigger: el, start: 'top 90%', toggleActions: 'play none none none' }
      });
    });

    $$('[data-reveal]').forEach((el) => {
      if (el.closest('.hero')) return;
      gsap.from(el, {
        y: 50, opacity: 0, duration: 1.2, ease: 'expo.out', clearProps: 'transform,opacity',
        scrollTrigger: { trigger: el, start: 'top 88%', toggleActions: 'play none none none' }
      });
    });
  }

  // =========================================================
  // 9. SERVICES: split view, blueprint, live readout, formation
  // =========================================================
  const svcItems = $$('.svc-item');
  const svcPanels = $$('.svc-panel');
  const archs = $$('.arch');
  const svcStage = $('#svc-stage');
  const coords = $('#coords');

  function setService(index) {
    activeFormation = index;
    svcItems.forEach((item, i) => {
      const on = i === index;
      item.classList.toggle('is-active', on);
      item.setAttribute('aria-selected', String(on));
    });
    svcPanels.forEach((panel, i) => { panel.hidden = i !== index; });
    archs.forEach((a) => a.classList.toggle('is-on', Number(a.dataset.arch) === index));
  }

  svcItems.forEach((item) => {
    const index = Number(item.dataset.index);
    item.addEventListener('mouseenter', () => setService(index));
    item.addEventListener('focus', () => setService(index));
    item.addEventListener('click', () => setService(index));
  });

  if (svcStage && coords) {
    svcStage.addEventListener('pointermove', (e) => {
      const r = svcStage.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * 100;
      const y = ((e.clientY - r.top) / r.height) * 100;
      coords.textContent = `X ${x.toFixed(2).padStart(6, '0')} · Y ${y.toFixed(2).padStart(6, '0')} · AXIS 0${Math.max(0, activeFormation) + 1}`;
    }, { passive: true });
  }

  // =========================================================
  // 10. WORK: floating editorial preview with parallax depth
  // =========================================================
  const preview = $('#work-preview');
  const wpArts = $$('.wp-art');
  const wp = { x: 0, y: 0, tx: 0, ty: 0, rx: 0, ry: 0, tiltX: 0, tiltY: 0, ox: 0, oy: 0, tox: 0, toy: 0 };

  function showPreviewArt(key) {
    wpArts.forEach((a) => a.classList.toggle('active', a.dataset.preview === key));
  }

  $$('.work-row').forEach((row) => {
    row.addEventListener('mouseenter', () => {
      if (!FINE || !preview) return;
      showPreviewArt(row.dataset.art);
      preview.classList.add('visible');
    });
    row.addEventListener('mouseleave', () => {
      if (preview) preview.classList.remove('visible');
    });
  });

  window.addEventListener('pointermove', (e) => {
    wp.tx = e.clientX + 28;
    wp.ty = e.clientY - 150;
    wp.tiltX = -((e.clientY / window.innerHeight) - 0.5) * 12;
    wp.tiltY = ((e.clientX / window.innerWidth) - 0.5) * 16;
    if (preview) {
      const r = preview.getBoundingClientRect();
      wp.tox = clamp((e.clientX - (r.left + r.width / 2)) / r.width, -0.5, 0.5);
      wp.toy = clamp((e.clientY - (r.top + r.height / 2)) / r.height, -0.5, 0.5);
    }
  }, { passive: true });

  function wpLoop() {
    if (preview) {
      wp.x = lerp(wp.x, wp.tx, 0.16);
      wp.y = lerp(wp.y, wp.ty, 0.16);
      wp.rx = lerp(wp.rx, wp.tiltX, 0.12);
      wp.ry = lerp(wp.ry, wp.tiltY, 0.12);
      wp.ox = lerp(wp.ox, wp.tox, 0.12);
      wp.oy = lerp(wp.oy, wp.toy, 0.12);
      preview.style.transform =
        `translate3d(${wp.x.toFixed(1)}px, ${wp.y.toFixed(1)}px, 0) perspective(900px) rotateX(${wp.rx.toFixed(2)}deg) rotateY(${wp.ry.toFixed(2)}deg)`;
      // Depth layers move against the pointer for a parallax effect
      $$('.wp-svg', preview).forEach((el) => {
        el.style.transform = `translate3d(${(-wp.ox * 18).toFixed(1)}px, ${(-wp.oy * 18).toFixed(1)}px, 24px)`;
      });
      $$('.wp-type', preview).forEach((el) => {
        el.style.transform = `translate3d(${(-wp.ox * 30).toFixed(1)}px, ${(-wp.oy * 30).toFixed(1)}px, 40px)`;
      });
    }
    requestAnimationFrame(wpLoop);
  }
  wpLoop();

  // =========================================================
  // 11. CASE STUDY DRAWER
  // =========================================================
  const drawer = $('#drawer');
  const drawerIndexEl = $('#drawer-index');
  const drawerTitleEl = $('#drawer-title');
  const drawerCatEl = $('#dv-cat');
  const drawerBehance = $('#drawer-behance');
  const drawerContact = $('#drawer-contact');
  const drawerClose = $('#drawer-close');
  const drawerCases = $$('.case');
  const workRows = $$('.work-row');
  let lastFocus = null;

  function drawerIsOpen() {
    return !!drawer && drawer.classList.contains('open');
  }

  function openCase(index) {
    if (!drawer) return;
    const row = workRows[index];
    if (!row) return;
    const title = row.querySelector('.work-title').textContent.trim();
    const meta = row.querySelector('.work-meta').textContent.trim();
    const label = `0${index + 1} // ${meta}`;

    drawerIndexEl.textContent = label;
    drawerCatEl.textContent = label;
    drawerTitleEl.textContent = title;
    drawerBehance.setAttribute('href', row.getAttribute('href'));

    drawerCases.forEach((c, i) => { c.hidden = i !== index; });

    lastFocus = document.activeElement;
    drawer.classList.add('open');
    drawer.setAttribute('aria-hidden', 'false');
    document.body.classList.add('drawer-open');
    setMode('');
    if (lenis) lenis.stop();
    setTimeout(() => { if (drawerClose) drawerClose.focus(); }, 500);
  }

  function closeCase(after) {
    if (!drawer || !drawerIsOpen()) return;
    drawer.classList.remove('open');
    drawer.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('drawer-open');
    if (lenis) lenis.start();
    setTimeout(() => {
      if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus({ preventScroll: true });
      if (after) after();
    }, 700);
  }

  workRows.forEach((row, index) => {
    row.addEventListener('click', (e) => {
      // Allow new-tab and modified clicks to behave normally
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
      e.preventDefault();
      openCase(index);
    });
  });

  $$('[data-drawer-close]').forEach((el) => {
    el.addEventListener('click', () => closeCase());
  });

  if (drawerContact) {
    drawerContact.addEventListener('click', () => {
      const contact = $('#contact');
      closeCase(() => { if (contact) scrollToTarget(contact); });
    });
  }

  document.addEventListener('keydown', (e) => {
    if (!drawerIsOpen()) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      closeCase();
      return;
    }
    if (e.key === 'Tab') {
      // Keep focus inside the drawer
      const focusables = $$('button, a[href], [tabindex]:not([tabindex="-1"])', drawer).filter((el) => !el.disabled && el.offsetParent !== null);
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  // =========================================================
  // 12. TILT SHEEN + MAGNETIC BUTTONS
  // =========================================================
  if (FINE && !REDUCED) {
    $$('.tilt').forEach((el) => {
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width;
        const py = (e.clientY - r.top) / r.height;
        el.style.setProperty('--mx', (px * 100).toFixed(1) + '%');
        el.style.setProperty('--my', (py * 100).toFixed(1) + '%');
        el.style.transform =
          `perspective(1000px) rotateX(${((0.5 - py) * 7).toFixed(2)}deg) rotateY(${((px - 0.5) * 9).toFixed(2)}deg) translateY(-4px)`;
      });
      el.addEventListener('pointerleave', () => { el.style.transform = ''; });
    });
  }

  if (FINE && HAS_GSAP && !REDUCED) {
    $$('.magnetic').forEach((el) => {
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        const x = (e.clientX - (r.left + r.width / 2)) * 0.25;
        const y = (e.clientY - (r.top + r.height / 2)) * 0.25;
        gsap.to(el, { x: x, y: y, duration: 0.4, ease: 'power3.out' });
      });
      el.addEventListener('pointerleave', () => {
        gsap.to(el, { x: 0, y: 0, duration: 0.7, ease: 'elastic.out(1, 0.4)' });
      });
    });
  }

  // =========================================================
  // 13. CHROME: header, progress rail, section index, nav state
  // =========================================================
  const railFill = $('#rail-fill');
  const railNum = $('#rail-num');
  const railName = $('#rail-name');
  const sectionEls = $$('[data-section]');

  function updateChrome(p) {
    if (header) header.classList.toggle('scrolled', window.scrollY > 30);
    if (railFill) railFill.style.height = (p * 100).toFixed(2) + '%';

    let current = 0;
    sectionEls.forEach((el, i) => {
      if (el.getBoundingClientRect().top < window.innerHeight * 0.45) current = i;
    });
    if (railNum) railNum.textContent = String(current + 1).padStart(2, '0');
    if (railName && sectionEls[current]) railName.textContent = sectionEls[current].dataset.section;

    const currentId = sectionEls[current] ? sectionEls[current].id : '';
    navAnchors.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === '#' + currentId));
  }

  // =========================================================
  // 14. MAIN FRAME LOOP
  // =========================================================
  let parX = 0, parY = 0;
  let elapsed = 0;
  let last = performance.now();
  let frameTimes = [];
  let slowFrames = 0;

  const tmpColor = HAS_THREE ? new THREE.Color(0x4F46E5) : null;

  function ribbonRipple() {
    if (!ribbonGeo || energy < 0.01) return;
    const pos = ribbonGeo.attributes.position;
    const base = ribbonGeo.userData.base;
    const u = ribbonGeo.userData.u;
    const v = ribbonGeo.userData.v;
    const W = ribbonGeo.userData.W;
    const count = ribbonGeo.userData.count;
    for (let i = 0; i < count; i++) {
      const wave = Math.sin(u[i] * 5 - elapsed * 9) * (0.55 + (v[i] / W + 0.5) * 0.45);
      const k = energy * 0.14 * wave;
      pos.array[i * 3] = base[i * 3] + base[i * 3] * k * 0.12;
      pos.array[i * 3 + 1] = base[i * 3 + 1] + base[i * 3 + 1] * k * 0.12;
      pos.array[i * 3 + 2] = base[i * 3 + 2] + k;
    }
    pos.needsUpdate = true;
    if (energy > 0.02) ribbonGeo.computeVertexNormals();
  }

  function renderScene(now) {
    if (!renderer || !sculpture) return;

    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!REDUCED) elapsed += dt;

    const p = progress();

    // Ripple energy decays
    energy *= 0.95;

    // Drag inertia
    if (!drag.active) {
      drag.rotY += drag.velY;
      drag.rotX += drag.velX;
      drag.velY *= 0.93;
      drag.velX *= 0.93;
    }
    drag.rotX = clamp(drag.rotX, -0.9, 0.9);

    parX = lerp(parX, pointer.nx, 0.05);
    parY = lerp(parY, pointer.ny, 0.05);

    // Target pose: service formation while a service is active, otherwise the scroll path
    const aspectFactor = camera.aspect < 0.8 ? 0.55 : 1;
    let tgt;
    if (activeFormation >= 0 && !drawerIsOpen()) {
      const f = FORMATIONS[activeFormation];
      tgt = { x: f.pos[0] * aspectFactor, y: f.pos[1], s: f.s, rx: f.rot[0], ry: f.rot[1], rz: f.rot[2], cam: f.cam, rim: f.rim };
    } else {
      const k = samplePath(p);
      tgt = { x: k.x * aspectFactor, y: k.y, s: k.s, rx: 0, ry: p * Math.PI * 0.9, rz: 0, cam: 11, rim: 0x4F46E5 };
    }

    const ease = 0.05;
    cur.x = lerp(cur.x, tgt.x, ease);
    cur.y = lerp(cur.y, tgt.y, ease);
    cur.s = lerp(cur.s, tgt.s, ease);
    cur.rx = lerp(cur.rx, tgt.rx, ease);
    cur.ry = lerp(cur.ry, tgt.ry, ease);
    cur.rz = lerp(cur.rz, tgt.rz, ease);
    cur.cam = lerp(cur.cam, tgt.cam, ease);

    sculpture.position.set(cur.x, cur.y, 0);
    sculpture.scale.setScalar(cur.s);
    sculpture.rotation.set(
      cur.rx + drag.rotX + parY * 0.2,
      cur.ry + drag.rotY + parX * 0.3 + elapsed * 0.06,
      cur.rz
    );

    // Rim light colour eases toward the active service accent
    tmpColor.set(tgt.rim);
    rimLight.color.lerp(tmpColor, 0.06);

    monolith.rotation.y = elapsed * 0.3;
    prisms.forEach((m, i) => { m.rotation.y += (0.004 + i * 0.002); });
    wire.rotation.y = -elapsed * 0.08;
    wire.rotation.z = elapsed * 0.05;
    dust.rotation.y = elapsed * 0.02 + parX * 0.08;
    dust.rotation.x = parY * 0.05;

    ribbonRipple();

    // Cursor-tracking lights
    rimLight.position.set(-5 - pointer.nx * 2, 3 - pointer.ny * 2, -3);
    goldLight.position.set(4 + pointer.nx * 2.5, -3 + pointer.ny * 1.5, 5);

    // Camera: parallax plus formation distance
    camera.position.set(parX * 0.5, -parY * 0.35, cur.cam);
    camera.lookAt(0, 0, 0);

    if (composer) composer.render();
    else renderer.render(scene, camera);
  }

  // Adaptive quality: step down pixel ratio and effects if frames are slow
  function adaptQuality(now) {
    frameTimes.push(now);
    if (frameTimes.length > 90) frameTimes.shift();
    if (frameTimes.length < 90) return;
    const avg = (frameTimes[frameTimes.length - 1] - frameTimes[0]) / (frameTimes.length - 1);
    if (avg > 24) {
      slowFrames++;
      frameTimes = [];
      if (slowFrames >= 2) {
        slowFrames = 0;
        if (bloomPass && composer) {
          bloomPass.enabled = false;
        }
        if (pixelRatio > 0.85) setPixelRatio(pixelRatio - 0.25);
      }
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) return;
    updateChrome(progress());
    renderScene(now);
    if (renderer) adaptQuality(now);
  }

  // =========================================================
  // 15. BOOT
  // =========================================================
  function boot() {
    setupReveals();
    if (HAS_ST) ScrollTrigger.refresh();
    runPreloader();
    // Show the first service by default without forcing a sculpture formation
    svcPanels.forEach((p, i) => { p.hidden = i !== 0; });
    archs.forEach((a) => a.classList.toggle('is-on', Number(a.dataset.arch) === 0));
    requestAnimationFrame(frame);
  }

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(boot);
  } else {
    boot();
  }
})();
