/* =========================================================
   TECHNOLOGIA STUDIO — interactive 3D layer
   script.js

   • Three.js sculpture (native code, no external 3D files)
   • Drag / orbit inside the hero, mouse parallax everywhere
   • Lenis smooth scroll + GSAP ScrollTrigger reveals
   • Scroll physics that move and rotate the sculpture
   • Magnetic cursor with DRAG / VIEW labels
   • Preloader, progress rail, services split view, work preview
   ========================================================= */

(function () {
  'use strict';

  // ---------- Environment ----------
  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FINE = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const HAS_GSAP = typeof window.gsap !== 'undefined';
  const HAS_ST = HAS_GSAP && typeof window.ScrollTrigger !== 'undefined';
  const HAS_THREE = typeof window.THREE !== 'undefined';
  const HAS_LENIS = typeof window.Lenis !== 'undefined';
  if (HAS_ST) gsap.registerPlugin(ScrollTrigger);

  // ---------- Helpers ----------
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  const year = $('#year');
  if (year) year.textContent = new Date().getFullYear();

  // Shared pointer state
  const pointer = { nx: 0, ny: 0, x: -200, y: -200 };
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
  // 2. HEADER + MOBILE MENU + ANCHORS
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

  $$('a[href^="#"]').forEach((a) => {
    a.addEventListener('click', (e) => {
      const id = a.getAttribute('href');
      if (!id || id.length < 2) return;
      const target = $(id);
      if (!target) return;
      e.preventDefault();
      if (lenis) lenis.scrollTo(target, { offset: 0 });
      else target.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth' });
      closeMenu();
    });
  });

  // =========================================================
  // 3. THREE.JS SCULPTURE
  // =========================================================
  const canvas = $('#scene');
  let renderer = null;

  function fallback3D() {
    document.documentElement.classList.add('no-3d');
    document.body.classList.add('no-3d');
  }

  if (HAS_THREE && canvas) {
    try {
      renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
    } catch (err) {
      renderer = null;
    }
  }

  let scene, camera, sculpture, core, wire, dust, rimLight, goldLight;
  const rings = [];

  // Sculpture path as the page scrolls (0 = hero, 1 = end of page)
  const PATH = [
    { p: 0.00, x: 2.2,  y: 0.0,  s: 1.00 },
    { p: 0.22, x: -2.4, y: 0.6,  s: 0.85 },
    { p: 0.45, x: 2.0,  y: -0.8, s: 1.05 },
    { p: 0.68, x: -2.2, y: 0.5,  s: 0.90 },
    { p: 0.86, x: 1.8,  y: -0.3, s: 1.10 },
    { p: 1.00, x: 0.0,  y: 0.0,  s: 0.80 }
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

  function buildScene() {
    const GOLD = 0xD4AF37;
    const GOLD_L = 0xE5C76B;
    const INDIGO = 0x4F46E5;
    const ALABASTER = 0xF5F3EF;
    const SMOKED = 0x121216;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    camera.position.set(0, 0, 11);

    // Studio lighting: warm key, indigo rim, gold accent that tracks the pointer
    scene.add(new THREE.AmbientLight(ALABASTER, 0.22));
    const key = new THREE.DirectionalLight(ALABASTER, 1.1);
    key.position.set(4, 6, 6);
    scene.add(key);
    rimLight = new THREE.PointLight(INDIGO, 4, 30);
    scene.add(rimLight);
    goldLight = new THREE.PointLight(GOLD_L, 3, 30);
    scene.add(goldLight);

    // Materials: brushed gold metal and smoked glass
    const goldMat = new THREE.MeshStandardMaterial({ color: GOLD, metalness: 1, roughness: 0.26 });
    const glassMat = new THREE.MeshStandardMaterial({ color: SMOKED, metalness: 0.2, roughness: 0.06, transparent: true, opacity: 0.86 });

    sculpture = new THREE.Group();
    scene.add(sculpture);

    // Smoked glass core
    core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.8, 2), glassMat);
    sculpture.add(core);

    // Indigo wireframe shell
    wire = new THREE.Mesh(
      new THREE.IcosahedronGeometry(2.25, 1),
      new THREE.MeshBasicMaterial({ color: INDIGO, wireframe: true, transparent: true, opacity: 0.14 })
    );
    sculpture.add(wire);

    // Three gold rings with nodes
    const specs = [
      { r: 1.5, base: [0, 0, 0], speed: 0.18 },
      { r: 2.05, base: [Math.PI / 3, 0.5, 0], speed: -0.12 },
      { r: 2.6, base: [0.7, -0.45, Math.PI / 4], speed: 0.09 }
    ];
    const nodeGeo = new THREE.SphereGeometry(0.065, 16, 16);
    specs.forEach((s) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(s.r, 0.03, 20, 220), goldMat);
      ring.rotation.set(s.base[0], s.base[1], s.base[2]);
      ring.userData = { base: s.base.slice(), speed: s.speed };
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const node = new THREE.Mesh(nodeGeo, goldMat);
        node.position.set(Math.cos(a) * s.r, Math.sin(a) * s.r, 0);
        ring.add(node);
      }
      sculpture.add(ring);
      rings.push(ring);
    });

    // Floating gold dust
    const N = 600;
    const positions = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const r = 3.8 + Math.random() * 4.2;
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
      new THREE.PointsMaterial({ color: GOLD_L, size: 0.03, transparent: true, opacity: 0.7, depthWrite: false })
    );
    scene.add(dust);

    resizeScene();
  }

  function resizeScene() {
    if (!renderer) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  if (renderer) {
    buildScene();
    window.addEventListener('resize', resizeScene);
  } else {
    fallback3D();
  }

  // =========================================================
  // 4. DRAG / ORBIT (hero) with inertia
  // =========================================================
  const drag = { active: false, lastX: 0, lastY: 0, rotX: 0, rotY: 0, velX: 0, velY: 0 };

  function isInteractive(el) {
    return !!(el && el.closest && el.closest('a, button, input, textarea, select, label, .svc-item, .work-row, .tilt, .btn, .pill'));
  }

  // True only while the hero fills the middle of the screen
  function inHero() {
    const hero = $('#home');
    if (!hero) return false;
    const r = hero.getBoundingClientRect();
    return r.top < window.innerHeight * 0.5 && r.bottom > window.innerHeight * 0.5;
  }

  window.addEventListener('pointerdown', (e) => {
    if (!renderer) return;
    if (isInteractive(e.target) || !inHero()) return;
    drag.active = true;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    document.body.style.userSelect = 'none';
    setMode('drag');
  });

  window.addEventListener('pointermove', (e) => {
    if (!drag.active) return;
    const dx = e.clientX - drag.lastX;
    const dy = e.clientY - drag.lastY;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    drag.velY = dx * 0.0035;
    drag.velX = dy * 0.0025;
    drag.rotY += drag.velY;
    drag.rotX += drag.velX;
  });

  function endDrag() {
    if (!drag.active) return;
    drag.active = false;
    document.body.style.userSelect = '';
    setMode('');
  }
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);

  // =========================================================
  // 5. CURSOR (fine pointers) with DRAG / VIEW labels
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

      if (!drag.active) {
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
  // 6. PRELOADER (0–100%)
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
    // Never hold the page longer than 3.2 seconds
    setTimeout(finishPreloader, 3200);
  }

  // =========================================================
  // 7. TEXT SPLITTING + REVEALS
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
      gsap.from(heroWords, {
        yPercent: 110,
        duration: 1.3,
        ease: 'expo.out',
        stagger: 0.07,
        clearProps: 'transform'
      });
    }
    gsap.from('.hero [data-reveal]', {
      y: 30,
      opacity: 0,
      duration: 1.2,
      ease: 'expo.out',
      stagger: 0.12,
      delay: 0.25,
      clearProps: 'transform,opacity'
    });
  }

  function setupReveals() {
    if (!HAS_ST || REDUCED) return;

    // Section titles split into words and rise on scroll
    $$('[data-split-block]').forEach((el) => {
      const words = splitWords(el);
      gsap.from(words, {
        yPercent: 110,
        duration: 1.1,
        ease: 'expo.out',
        stagger: 0.05,
        scrollTrigger: { trigger: el, start: 'top 85%', toggleActions: 'play none none none' }
      });
    });

    // Hairlines draw in from the left
    $$('[data-line]').forEach((el) => {
      gsap.from(el, {
        scaleX: 0,
        duration: 1.6,
        ease: 'expo.inOut',
        clearProps: 'transform',
        scrollTrigger: { trigger: el, start: 'top 90%', toggleActions: 'play none none none' }
      });
    });

    // Everything else fades and rises
    $$('[data-reveal]').forEach((el) => {
      if (el.closest('.hero')) return;
      gsap.from(el, {
        y: 50,
        opacity: 0,
        duration: 1.2,
        ease: 'expo.out',
        clearProps: 'transform,opacity',
        scrollTrigger: { trigger: el, start: 'top 88%', toggleActions: 'play none none none' }
      });
    });
  }

  // =========================================================
  // 8. SERVICES SPLIT VIEW
  // =========================================================
  const svcItems = $$('.svc-item');
  const svcPanels = $$('.svc-panel');
  const svcArt = $('#svc-art');

  function setService(index) {
    svcItems.forEach((item, i) => {
      const on = i === index;
      item.classList.toggle('is-active', on);
      item.setAttribute('aria-selected', String(on));
    });
    svcPanels.forEach((panel, i) => {
      panel.hidden = i !== index;
    });
    if (svcArt) svcArt.dataset.shape = String(index);
  }

  svcItems.forEach((item) => {
    const index = Number(item.dataset.index);
    item.addEventListener('mouseenter', () => setService(index));
    item.addEventListener('focus', () => setService(index));
    item.addEventListener('click', () => setService(index));
  });

  // =========================================================
  // 9. WORK INDEX: floating 3D-tilted preview
  // =========================================================
  const preview = $('#work-preview');
  const wpArts = $$('.wp-art');
  const wp = { x: 0, y: 0, tx: 0, ty: 0, rx: 0, ry: 0, tiltX: 0, tiltY: 0 };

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
    wp.ty = e.clientY - 140;
    wp.tiltX = -((e.clientY / window.innerHeight) - 0.5) * 12;
    wp.tiltY = ((e.clientX / window.innerWidth) - 0.5) * 16;
  }, { passive: true });

  function wpLoop() {
    if (preview) {
      wp.x = lerp(wp.x, wp.tx, 0.16);
      wp.y = lerp(wp.y, wp.ty, 0.16);
      wp.rx = lerp(wp.rx, wp.tiltX, 0.12);
      wp.ry = lerp(wp.ry, wp.tiltY, 0.12);
      preview.style.transform =
        `translate3d(${wp.x.toFixed(1)}px, ${wp.y.toFixed(1)}px, 0) perspective(900px) rotateX(${wp.rx.toFixed(2)}deg) rotateY(${wp.ry.toFixed(2)}deg)`;
    }
    requestAnimationFrame(wpLoop);
  }
  wpLoop();

  // =========================================================
  // 10. TILT SHEEN (process, testimonials) + MAGNETIC BUTTONS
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
  // 11. MAIN FRAME LOOP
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

  let sculptureX = 2.2, sculptureY = 0, sculptureS = 1;
  let parX = 0, parY = 0;
  let elapsed = 0;
  let last = performance.now();

  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) return;

    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!REDUCED) elapsed += dt;

    const p = progress();
    updateChrome(p);

    if (!renderer || !sculpture) return;

    // Drag inertia
    if (!drag.active) {
      drag.rotY += drag.velY;
      drag.rotX += drag.velX;
      drag.velY *= 0.93;
      drag.velX *= 0.93;
    }
    drag.rotX = clamp(drag.rotX, -0.9, 0.9);

    // Mouse parallax, eased
    parX = lerp(parX, pointer.nx, 0.05);
    parY = lerp(parY, pointer.ny, 0.05);

    // Scroll physics: the sculpture travels and scales with the page
    const k = samplePath(p);
    const aspectFactor = camera.aspect < 0.8 ? 0.55 : 1;
    sculptureX = lerp(sculptureX, k.x * aspectFactor, 0.06);
    sculptureY = lerp(sculptureY, k.y, 0.06);
    sculptureS = lerp(sculptureS, k.s, 0.06);

    sculpture.position.set(sculptureX, sculptureY, 0);
    sculpture.scale.setScalar(sculptureS);
    sculpture.rotation.y = drag.rotY + p * Math.PI * 0.9 + parX * 0.3 + elapsed * 0.06;
    sculpture.rotation.x = drag.rotX + parY * 0.2;

    core.rotation.y = elapsed * 0.2;
    core.rotation.x = elapsed * 0.1;
    wire.rotation.y = -elapsed * 0.08;
    wire.rotation.z = elapsed * 0.05;

    rings.forEach((ring) => {
      const b = ring.userData.base;
      ring.rotation.set(b[0], b[1], b[2] + elapsed * ring.userData.speed);
    });

    dust.rotation.y = elapsed * 0.02 + parX * 0.08;
    dust.rotation.x = parY * 0.05;

    // Cursor-tracking rim and gold lights
    rimLight.position.set(-5 - pointer.nx * 2, 3 - pointer.ny * 2, -3);
    goldLight.position.set(4 + pointer.nx * 2.5, -3 + pointer.ny * 1.5, 5);

    // Camera parallax
    camera.position.x = parX * 0.5;
    camera.position.y = -parY * 0.35;
    camera.lookAt(0, 0, 0);

    renderer.render(scene, camera);
  }

  // =========================================================
  // 12. BOOT
  // =========================================================
  function boot() {
    setupReveals();
    if (HAS_ST) ScrollTrigger.refresh();
    runPreloader();
    requestAnimationFrame(frame);
  }

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(boot);
  } else {
    boot();
  }
})();
