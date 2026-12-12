import * as THREE from 'three';
import { palettes } from './palette.js';
import { createBuilding, clamp01, easeInOut } from './building.js';
import { makeGrid, makeRadar } from './scenery.js';

const lerp = THREE.MathUtils.lerp;

// tiny seeded random so the scene looks identical on every load
function rng(seed) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Intro timeline (seconds)
const T_REVEAL = 1.6;       // blueprint lines draw on
const T_MORPH_AT = 1.7;     // extrusion starts
const T_MORPH = 3.6;        // extrusion length
const T_END = 5.4;

/**
 * The full-screen 3D world that sits behind the whole website:
 * floor rings, drifting particles, floating wireframe solids and a hero
 * building. It plays the 2D blueprint -> 3D extrusion intro, then settles into
 * an ambient mode behind the UI. Mouse position and page scroll move the camera.
 */
export function createWorld(host, { theme = 'dark' } = {}) {
  let pal = palettes[theme];

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.setClearColor(0x000000, 0);
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(pal.bg, pal.fogDensity);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);

  // lights
  const hemi = new THREE.HemisphereLight(pal.sky, 0x4a5262, 1.4);
  const key = new THREE.DirectionalLight(0xffffff, 2.4);
  key.position.set(6, 10, 8);
  const rim = new THREE.DirectionalLight(pal.rim, 2.0);
  rim.position.set(-9, 4, -8);
  scene.add(hemi, key, rim);

  // floor
  const grid = makeGrid(140, 140, pal.accent, 0.1);
  scene.add(grid);
  const radar = makeRadar(pal.accent, [4.4, 6.4, 9.5, 14, 20]);
  scene.add(radar.group);

  // hero building
  const building = createBuilding(pal);
  scene.add(building.root);

  // particles
  const rand = rng(7);
  const COUNT = 700;
  const ppos = new Float32Array(COUNT * 3);
  for (let i = 0; i < COUNT; i++) {
    ppos[i * 3] = (rand() - 0.5) * 80;
    ppos[i * 3 + 1] = rand() * 26 - 1;
    ppos[i * 3 + 2] = (rand() - 0.5) * 80;
  }
  const pgeo = new THREE.BufferGeometry();
  pgeo.setAttribute('position', new THREE.BufferAttribute(ppos, 3));
  const pmat = new THREE.PointsMaterial({
    color: pal.accent, size: 0.09, sizeAttenuation: true, transparent: true, opacity: 0.75, depthWrite: false,
    blending: pal.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const particles = new THREE.Points(pgeo, pmat);
  scene.add(particles);

  // floating wireframe solids (depth + parallax)
  const shapeGeos = [
    new THREE.IcosahedronGeometry(1, 0),
    new THREE.OctahedronGeometry(1.1, 0),
    new THREE.BoxGeometry(1.4, 1.4, 1.4),
    new THREE.TetrahedronGeometry(1.2, 0),
    new THREE.TorusGeometry(1, 0.28, 8, 24),
  ];
  const shapes = new THREE.Group();
  const shapeMats = [];
  for (let i = 0; i < 10; i++) {
    const g = shapeGeos[i % shapeGeos.length];
    const wire = i % shapeGeos.length === 4 ? new THREE.WireframeGeometry(g) : new THREE.EdgesGeometry(g);
    const mat = new THREE.LineBasicMaterial({ color: pal.accent, transparent: true, opacity: 0.32 });
    shapeMats.push(mat);
    const m = new THREE.LineSegments(wire, mat);
    const ang = rand() * Math.PI * 2;
    const rad = 13 + rand() * 16;
    m.position.set(Math.cos(ang) * rad, 2 + rand() * 13, Math.sin(ang) * rad);
    m.scale.setScalar(0.6 + rand() * 1.5);
    m.userData = { spin: (rand() - 0.5) * 0.5, bob: rand() * 6.28, base: m.position.y };
    shapes.add(m);
  }
  scene.add(shapes);

  // ----- state -------------------------------------------------------------
  const S = {
    m: 0, mTarget: 0, dur: 1.8,         // 0 = hero, 1 = ambient
    orbit: 0.675,
    px: 0, py: 0, spx: 0, spy: 0,       // pointer, raw + smoothed
    intro: null,
    w: 1, h: 1,
  };

  function resize() {
    S.w = window.innerWidth;
    S.h = window.innerHeight;
    camera.aspect = S.w / S.h;
    renderer.setSize(S.w, S.h, false);
  }
  window.addEventListener('resize', resize);
  resize();

  window.addEventListener('pointermove', (e) => {
    S.px = (e.clientX / window.innerWidth) * 2 - 1;
    S.py = (e.clientY / window.innerHeight) * 2 - 1;
  }, { passive: true });

  // ----- frame -------------------------------------------------------------
  let last = performance.now();
  let time = 0;
  let raf = 0;

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    time += dt;

    // hero <-> ambient blend
    if (S.m !== S.mTarget) {
      const step = S.dur <= 0 ? 1 : dt / S.dur;
      const d = S.mTarget - S.m;
      S.m = Math.abs(d) <= step ? S.mTarget : S.m + Math.sign(d) * step;
    }
    const me = easeInOut(S.m);
    S.orbit += dt * lerp(0.1, 0.035, me);

    let r = lerp(15.5, 27, me);
    let phi = lerp(1.02, 1.2, me);
    let th = S.orbit;
    let ty = lerp(2.1, 1.2, me);

    // intro: blueprint draws on -> extrudes into 3D while the camera swoops down
    if (S.intro) {
      const it = S.intro;
      const e = (now - it.t0) / 1000;
      building.setReveal(clamp01(e / T_REVEAL));
      building.setMorph(easeInOut(clamp01((e - T_MORPH_AT) / T_MORPH)));
      const pc = easeInOut(clamp01((e - 1.2) / 4.0));
      r = lerp(19, 15.5, pc);
      phi = lerp(0.05, 1.02, pc);
      th = S.orbit + (1 - pc) * -1.1;
      ty = lerp(0.4, 2.1, pc);

      const stage = e < T_MORPH_AT ? 0 : e < T_MORPH_AT + T_MORPH ? 1 : 2;
      if (stage !== it.stage) { it.stage = stage; it.cb.onStage?.(stage); }
      it.cb.onProgress?.(clamp01(e / T_END));
      if (e >= T_END) {
        building.setMorph(1);
        building.setReveal(1);
        S.intro = null;
        it.cb.onDone?.();
      }
    }

    // pointer + scroll parallax
    S.spx += (S.px - S.spx) * Math.min(1, dt * 3);
    S.spy += (S.py - S.spy) * Math.min(1, dt * 3);
    th += S.spx * 0.16 + (window.scrollY || 0) * 0.0007;
    phi = THREE.MathUtils.clamp(phi - S.spy * 0.05, 0.03, 1.5);

    camera.position.set(r * Math.sin(phi) * Math.sin(th), ty + r * Math.cos(phi), r * Math.sin(phi) * Math.cos(th));
    camera.lookAt(0, ty, 0);

    // shift the building to the right so it never sits behind the UI text
    const wide = S.w > 900;
    const sx = lerp(wide ? 0.2 : 0, wide ? 0.3 : 0, me);
    const sy = lerp(wide ? 0 : 0.2, 0, me);
    camera.setViewOffset(S.w, S.h, -S.w * sx, S.h * sy, S.w, S.h);

    building.setGhost(lerp(1, 0.36, me));
    building.update(time);

    particles.rotation.y += dt * 0.012;
    shapes.rotation.y += dt * 0.01;
    shapes.children.forEach((m) => {
      m.rotation.x += dt * m.userData.spin;
      m.rotation.y += dt * m.userData.spin * 1.3;
      m.position.y = m.userData.base + Math.sin(time * 0.35 + m.userData.bob) * 0.5;
    });
    radar.spokes.rotation.y += dt * 0.03;
    radar.group.scale.setScalar(1 + Math.sin(time * 0.6) * 0.012);

    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);

  // ----- public API --------------------------------------------------------
  return {
    setMode(mode, duration = 1.8) {
      S.mTarget = mode === 'ambient' ? 1 : 0;
      S.dur = duration;
      if (duration <= 0) S.m = S.mTarget;
    },
    playIntro(cb = {}) {
      S.mTarget = 0; S.m = 0;
      building.setMorph(0);
      building.setReveal(0);
      S.intro = { t0: performance.now(), cb, stage: -1 };
    },
    skipIntro() { if (S.intro) S.intro.t0 -= 1e6; },
    setTheme(t) {
      pal = palettes[t];
      scene.fog.color.set(pal.bg);
      scene.fog.density = pal.fogDensity;
      building.setPalette(pal);
      grid.material.color.set(pal.accent);
      radar.setColor(pal.accent);
      hemi.color.set(pal.sky);
      rim.color.set(pal.rim);
      pmat.color.set(pal.accent);
      pmat.blending = pal.additive ? THREE.AdditiveBlending : THREE.NormalBlending;
      pmat.needsUpdate = true;
      shapeMats.forEach((m) => m.color.set(pal.accent));
    },
    dispose() {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      building.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
