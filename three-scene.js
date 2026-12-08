(function () {
  'use strict';

  // ---------- 3D card tilt (works without WebGL) ----------
  document.querySelectorAll('.tilt').forEach((el) => {
    el.addEventListener('mousemove', (e) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      el.style.transform = `perspective(900px) rotateX(${(-y * 8).toFixed(2)}deg) rotateY(${(x * 8).toFixed(2)}deg) translateY(-6px)`;
    });
    el.addEventListener('mouseleave', () => { el.style.transform = ''; });
  });

  // ---------- Hero 3D scene ----------
  const container = document.getElementById('hero-3d');
  if (!container) return;

  function fallback() {
    document.body.classList.add('no-3d');
  }

  if (typeof THREE === 'undefined') {
    fallback();
    return;
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch (err) {
    fallback();
    return;
  }

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const INK = 0x0B0D10, PAPER = 0xF4F1EA, BLUE = 0x3D5AFE;

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.display = 'block';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.z = 8;

  // Lights
  scene.add(new THREE.AmbientLight(0xffffff, 0.7));
  const key = new THREE.DirectionalLight(0xffffff, 1.0);
  key.position.set(3, 4, 5);
  scene.add(key);
  const blueLight = new THREE.PointLight(BLUE, 2.0, 25);
  blueLight.position.set(-4, -2, 4);
  scene.add(blueLight);

  // Materials
  const inkMat = new THREE.MeshStandardMaterial({ color: INK, roughness: 0.35, metalness: 0.25 });
  const paperMat = new THREE.MeshStandardMaterial({ color: PAPER, roughness: 0.5, metalness: 0.05 });
  const blueMat = new THREE.MeshStandardMaterial({ color: BLUE, roughness: 0.3, metalness: 0.1 });

  const group = new THREE.Group();
  scene.add(group);

  // Core and wireframe shell
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.4, 1), inkMat);
  group.add(core);

  const shell = new THREE.Mesh(
    new THREE.IcosahedronGeometry(2.2, 1),
    new THREE.MeshBasicMaterial({ color: BLUE, wireframe: true, transparent: true, opacity: 0.3 })
  );
  group.add(shell);

  // Ring
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.7, 0.03, 12, 160), paperMat);
  ring.rotation.x = Math.PI / 2.4;
  group.add(ring);

  // Orbiting cubes
  const cubes = [];
  const cubeGeo = new THREE.BoxGeometry(0.42, 0.42, 0.42);
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(cubeGeo, i % 3 === 0 ? blueMat : paperMat);
    m.userData = {
      angle: (i / 6) * Math.PI * 2,
      radius: 3.1 + (i % 2) * 0.5,
      speed: 0.22 + i * 0.03,
      y: (i % 2 ? 0.9 : -0.7) * (i % 3 === 0 ? 1 : 0.6)
    };
    group.add(m);
    cubes.push(m);
  }

  // Particle field
  const COUNT = 180;
  const positions = new Float32Array(COUNT * 3);
  for (let i = 0; i < COUNT; i++) {
    const r = 4.2 + Math.random() * 2.8;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
    positions[i * 3 + 2] = r * Math.cos(phi);
  }
  const pointsGeo = new THREE.BufferGeometry();
  pointsGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const points = new THREE.Points(pointsGeo, new THREE.PointsMaterial({ color: BLUE, size: 0.04, transparent: true, opacity: 0.8 }));
  scene.add(points);

  // ---------- Sizing ----------
  function resize() {
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  if ('ResizeObserver' in window) {
    new ResizeObserver(resize).observe(container);
  } else {
    window.addEventListener('resize', resize);
  }

  // ---------- Interaction ----------
  let pointerX = 0, pointerY = 0;   // -1 to 1 within the hero
  let targetRotX = 0, targetRotY = 0;
  let scrollFactor = 0;

  const hero = container.closest('.hero') || container;
  hero.addEventListener('pointermove', (e) => {
    const r = container.getBoundingClientRect();
    pointerX = ((e.clientX - r.left) / r.width) * 2 - 1;
    pointerY = ((e.clientY - r.top) / r.height) * 2 - 1;
  });
  hero.addEventListener('pointerleave', () => { pointerX = 0; pointerY = 0; });

  window.addEventListener('scroll', () => {
    const r = container.getBoundingClientRect();
    // 0 when the scene is at the bottom of the screen, 1 when it leaves the top
    const progress = Math.min(1, Math.max(0, 1 - r.bottom / (window.innerHeight + r.height)));
    scrollFactor = progress;
  }, { passive: true });

  // ---------- Render loop (only while visible) ----------
  let visible = true;
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting;
    }, { threshold: 0 }).observe(container);
  }

  const clock = new THREE.Clock();
  let elapsed = 0;

  function frame() {
    requestAnimationFrame(frame);
    if (!visible) return;

    const dt = Math.min(clock.getDelta(), 0.05);
    if (!reduceMotion) elapsed += dt;

    // Follow the pointer with easing
    targetRotY = pointerX * 0.45 + scrollFactor * Math.PI * 0.6;
    targetRotX = pointerY * 0.3;
    group.rotation.y += (targetRotY - group.rotation.y) * 0.06;
    group.rotation.x += (targetRotX - group.rotation.x) * 0.06;

    core.rotation.x = elapsed * 0.2;
    core.rotation.y = elapsed * 0.3;
    shell.rotation.y = -elapsed * 0.12;
    shell.rotation.z = elapsed * 0.08;
    ring.rotation.z = elapsed * 0.1;

    cubes.forEach((m) => {
      const a = m.userData.angle + elapsed * m.userData.speed;
      m.position.x = Math.cos(a) * m.userData.radius;
      m.position.z = Math.sin(a) * m.userData.radius * 0.4;
      m.position.y = m.userData.y + Math.sin(elapsed * 1.2 + m.userData.angle) * 0.15;
      m.rotation.x = elapsed * 0.6;
      m.rotation.y = elapsed * 0.4;
    });

    points.rotation.y = elapsed * 0.02;

    renderer.render(scene, camera);
  }
  frame();
})();
