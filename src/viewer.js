import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { palettes } from './palette.js';
import { createBuilding, clamp01, easeInOut, isVisibleDeep } from './building.js';
import { makeRadar, makeContactShadow, disposeTree } from './scenery.js';

const TARGET = new THREE.Vector3(0, 1.4, 0);
// the original starter camera (8, 7, 10) expressed as spherical coordinates around TARGET
const ISO = { r: 13.98, phi: 1.16, theta: 0.6747 };
const TOP = { r: 17, phi: 0.06 };

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Interactive building viewer used inside the dashboard panels.
 * Handles orbit controls, picking, layer visibility and the 2D <-> 3D morph.
 */
export function createViewer(host, opts = {}) {
  const { theme = 'dark', animate = true, onHover, onSelect, onMorph } = opts;
  let pal = palettes[theme];

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.setClearColor(0x000000, 0);
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 120);

  const hemi = new THREE.HemisphereLight(pal.sky, 0x556070, 1.5);
  const key = new THREE.DirectionalLight(0xffffff, 2.6);
  key.position.set(6, 10, 8);
  const rim = new THREE.DirectionalLight(pal.rim, 1.8);
  rim.position.set(-8, 4, -7);
  scene.add(hemi, key, rim);

  const radar = makeRadar(pal.accent);
  scene.add(radar.group);
  const shadow = makeContactShadow(10, pal.shadow);
  scene.add(shadow);

  const building = createBuilding(pal);
  scene.add(building.root);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enablePan = false;
  controls.minDistance = 6;
  controls.maxDistance = 30;
  controls.maxPolarAngle = Math.PI * 0.495;
  controls.target.copy(TARGET);

  // ----- camera helpers ----------------------------------------------------
  function getCam() {
    const v = camera.position.clone().sub(TARGET);
    const r = v.length();
    return { r, phi: Math.acos(THREE.MathUtils.clamp(v.y / r, -1, 1)), theta: Math.atan2(v.x, v.z) };
  }
  function setCam(r, phi, theta) {
    camera.position.set(
      TARGET.x + r * Math.sin(phi) * Math.sin(theta),
      TARGET.y + r * Math.cos(phi),
      TARGET.z + r * Math.sin(phi) * Math.cos(theta),
    );
    camera.lookAt(TARGET);
  }

  // ----- morph playback ----------------------------------------------------
  let morph = animate ? 0 : 1;
  let tween = null;
  let idleTimer = 0;

  function applyMorph(t) {
    morph = t;
    building.setMorph(t);
    onMorph?.(t);
  }

  function animateTo(target, duration = 2400) {
    const from = getCam();
    const to = target >= 0.5
      ? { r: ISO.r, phi: ISO.phi, theta: ISO.theta }
      : { r: TOP.r, phi: TOP.phi, theta: from.theta };
    tween = {
      t0: performance.now(),
      duration,
      m0: morph,
      m1: target,
      from,
      to,
      dTheta: wrap(to.theta - from.theta),
    };
    controls.enabled = false;
    controls.autoRotate = false;
    clearTimeout(idleTimer);
  }

  function finishTween() {
    tween = null;
    controls.enabled = true;
    controls.update();
    idleTimer = setTimeout(() => { controls.autoRotate = true; }, 2500);
  }

  // initial state
  if (animate) {
    applyMorph(0);
    setCam(TOP.r, TOP.phi, ISO.theta);
    controls.update();
    // short pause so the flat plan is seen before it rises
    setTimeout(() => animateTo(1, 2800), 350);
  } else {
    applyMorph(1);
    setCam(ISO.r, ISO.phi, ISO.theta);
    controls.update();
    controls.autoRotate = true;
  }
  controls.autoRotateSpeed = 0.7;
  controls.addEventListener('start', () => { controls.autoRotate = false; clearTimeout(idleTimer); });
  controls.addEventListener('end', () => {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => { controls.autoRotate = true; }, 5000);
  });

  // ----- picking -----------------------------------------------------------
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let highlight = null;
  let down = null;

  function pick(e) {
    const r = renderer.domElement.getBoundingClientRect();
    pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(pointer, camera);
    return ray.intersectObjects(building.pickables, false).find((h) => isVisibleDeep(h.object));
  }

  const dom = renderer.domElement;
  dom.addEventListener('pointermove', (e) => {
    if (tween) return;
    const hit = pick(e);
    dom.style.cursor = hit ? 'pointer' : 'grab';
    onHover?.(hit ? `${hit.object.userData.name} · ${hit.object.userData.layer}` : '');
  });
  dom.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
  dom.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) { down = null; return; }
    down = null;
    const hit = pick(e);
    if (!hit) return;
    select(hit.object);
    onSelect?.({ name: hit.object.userData.name, layer: hit.object.userData.layer });
  });

  function select(mesh) {
    if (highlight) { scene.remove(highlight); highlight.geometry.dispose(); highlight.material.dispose(); }
    highlight = new THREE.BoxHelper(mesh, new THREE.Color(pal.accentSoft));
    highlight.material.depthTest = false;
    highlight.renderOrder = 10;
    highlight.userData.target = mesh;
    scene.add(highlight);
  }

  // ----- sizing + loop -----------------------------------------------------
  function resize() {
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  let onScreen = true;
  const io = new IntersectionObserver((entries) => { onScreen = entries[0]?.isIntersecting ?? true; });
  io.observe(host);

  let raf = 0;
  let disposed = false;
  function frame(now) {
    if (disposed) return;
    raf = requestAnimationFrame(frame);
    if (!onScreen) return;

    if (tween) {
      const p = clamp01((now - tween.t0) / tween.duration);
      applyMorph(THREE.MathUtils.lerp(tween.m0, tween.m1, p));
      const c = easeInOut(p);
      setCam(
        THREE.MathUtils.lerp(tween.from.r, tween.to.r, c),
        THREE.MathUtils.lerp(tween.from.phi, tween.to.phi, c),
        tween.from.theta + tween.dTheta * c,
      );
      if (p >= 1) finishTween();
    } else {
      controls.update();
    }

    building.update(now / 1000);
    radar.spokes.rotation.y += 0.0008;
    if (highlight) highlight.update();
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);

  // ----- public API --------------------------------------------------------
  return {
    animateTo,
    replay() { applyMorph(0); setCam(TOP.r, TOP.phi, ISO.theta); setTimeout(() => animateTo(1, 2800), 250); },
    resetCamera() { animateTo(1, 900); },
    getMorph: () => morph,
    setLayerVisible(name, visible) { if (building.layers[name]) building.layers[name].visible = visible; },
    setTheme(t) {
      pal = palettes[t];
      building.setPalette(pal);
      radar.setColor(pal.accent);
      hemi.color.set(pal.sky);
      rim.color.set(pal.rim);
      shadow.material.opacity = pal.shadow;
      if (highlight) highlight.material.color.set(pal.accentSoft);
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      clearTimeout(idleTimer);
      ro.disconnect();
      io.disconnect();
      controls.dispose();
      if (highlight) { highlight.geometry.dispose(); highlight.material.dispose(); }
      building.dispose();
      disposeTree(radar.group);
      disposeTree(shadow);
      renderer.dispose();
      renderer.forceContextLoss?.();
      renderer.domElement.remove();
    },
  };
}
