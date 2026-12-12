import * as THREE from 'three';

export const clamp01 = (v) => Math.min(1, Math.max(0, v));
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOut = (t) => 1 - Math.pow(1 - t, 3);
// progress of p inside the window [a, b], clamped to 0..1
const seg = (p, a, b) => clamp01((p - a) / (b - a));

export function isVisibleDeep(obj) {
  for (let o = obj; o; o = o.parent) if (!o.visible) return false;
  return true;
}

/**
 * The SITEVAULT concept building.
 *
 *   setMorph(0) -> flat 2D architectural plan (everything lies on the ground)
 *   setMorph(1) -> full 3D building (slabs lifted, walls/columns extruded,
 *                  pipes and conduits drawn, windows lit)
 *
 * Any value in between is a valid frame, so the same object can play forwards,
 * backwards, or be scrubbed.
 */
export function createBuilding(palette) {
  const root = new THREE.Group();
  const layers = {
    plumbing: new THREE.Group(),
    electrical: new THREE.Group(),
    structure: new THREE.Group(),
  };
  Object.values(layers).forEach((g) => root.add(g));

  const state = { morph: 1, ghost: 1, bp: 1 };
  const materials = [];
  const reg = (m) => {
    m.transparent = true;
    m.userData.base = m.opacity;
    materials.push(m);
    return m;
  };

  const mats = {
    wall: reg(new THREE.MeshStandardMaterial({ color: palette.wall, opacity: 0.22, roughness: 0.3, metalness: 0.15, side: THREE.DoubleSide, depthWrite: false })),
    slab: reg(new THREE.MeshStandardMaterial({ color: palette.slab, opacity: 0.72, roughness: 0.5, metalness: 0.25 })),
    column: reg(new THREE.MeshStandardMaterial({ color: palette.structure, roughness: 0.38, metalness: 0.55 })),
    base: reg(new THREE.MeshStandardMaterial({ color: palette.base, roughness: 0.7, metalness: 0.2 })),
    pipe: reg(new THREE.MeshStandardMaterial({ color: palette.plumbing, emissive: palette.plumbing, emissiveIntensity: 0.4, roughness: 0.3, metalness: 0.45 })),
    electric: reg(new THREE.MeshStandardMaterial({ color: palette.electric, emissive: palette.electric, emissiveIntensity: 0.4, roughness: 0.3, metalness: 0.45 })),
    glass: reg(new THREE.MeshStandardMaterial({ color: palette.glass, emissive: palette.glass, emissiveIntensity: 0.95, opacity: 0.9, roughness: 0.2 })),
    pulse: reg(new THREE.MeshBasicMaterial({ color: palette.accentSoft })),
  };
  const lineMat = reg(new THREE.LineBasicMaterial({ color: palette.accent, opacity: 0.5 }));
  const bpMat = reg(new THREE.LineBasicMaterial({ color: palette.accent, opacity: 1 }));

  const pickables = [];
  const growers = []; // things that extrude upward from their base
  const slabs = [];
  const windows = [];
  const tubes = [];
  const pulses = [];

  // ---------- structure ----------------------------------------------------
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.22, 5.4), mats.base);
  plinth.position.y = -0.13;
  plinth.userData = { name: 'Plinth', layer: 'Structure' };
  plinth.add(new THREE.LineSegments(new THREE.EdgesGeometry(plinth.geometry), lineMat));
  layers.structure.add(plinth);
  pickables.push(plinth);

  const SLAB_Y = [0.1, 2.6, 5.1];
  SLAB_Y.forEach((y, i) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.16, 4.2), mats.slab);
    m.userData = { name: 'Floor slab', layer: 'Structure' };
    m.add(new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), lineMat));
    m.position.set(0, 0.1, 0);
    layers.structure.add(m);
    pickables.push(m);
    slabs.push({ m, y, i });
  });

  // a box whose base sits at yBottom and which extrudes upward as it grows
  function grower(layer, label, name, x, yBottom, z, sx, sy, sz, mat, a, b, edges = true) {
    const g = new THREE.Group();
    g.position.set(x, yBottom, z);
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
    m.position.y = sy / 2;
    m.userData = { name, layer: label };
    if (edges) m.add(new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), lineMat));
    g.add(m);
    layer.add(g);
    pickables.push(m);
    growers.push({ g, a, b });
    return m;
  }

  // walls, floor by floor (open at the front so the inside can be seen)
  [0.18, 2.68].forEach((yb, f) => {
    const a = 0.2 + f * 0.2;
    const b = a + 0.4;
    grower(layers.structure, 'Structure', 'Building shell', 0, yb, -2, 5.4, 2.3, 0.12, mats.wall, a, b);
    grower(layers.structure, 'Structure', 'Building shell', -2.6, yb, 0, 0.12, 2.3, 4, mats.wall, a, b);
    grower(layers.structure, 'Structure', 'Building shell', 2.6, yb, 0, 0.12, 2.3, 4, mats.wall, a, b);
  });

  // columns
  [-2.4, 0, 2.4].forEach((x) => {
    [-1.8, 1.8].forEach((z) => {
      grower(layers.structure, 'Structure', 'Reinforced column', x, 0.1, z, 0.17, 5, 0.17, mats.column, 0.15, 0.75, false);
    });
  });

  // roof parapet
  grower(layers.structure, 'Structure', 'Roof parapet', 0, 5.18, 2.05, 5.4, 0.3, 0.08, mats.slab, 0.8, 1, true);
  grower(layers.structure, 'Structure', 'Roof parapet', 0, 5.18, -2.05, 5.4, 0.3, 0.08, mats.slab, 0.8, 1, true);
  grower(layers.structure, 'Structure', 'Roof parapet', -2.66, 5.18, 0, 0.08, 0.3, 4.2, mats.slab, 0.8, 1, true);
  grower(layers.structure, 'Structure', 'Roof parapet', 2.66, 5.18, 0, 0.08, 0.3, 4.2, mats.slab, 0.8, 1, true);

  // lit windows (back wall + right wall)
  [1.45, 3.95].forEach((y) => {
    [-1.6, 0, 1.6].forEach((x) => {
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.0, 0.04), mats.glass);
      w.position.set(x, y, -1.92);
      w.userData = { name: 'Window', layer: 'Structure' };
      layers.structure.add(w);
      pickables.push(w);
      windows.push({ m: w, axis: 'xy' });
    });
    const w2 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.0, 1.0), mats.glass);
    w2.position.set(2.52, y, 0.2);
    w2.userData = { name: 'Window', layer: 'Structure' };
    layers.structure.add(w2);
    pickables.push(w2);
    windows.push({ m: w2, axis: 'yz' });
  });

  // ---------- services -----------------------------------------------------
  function tube(layer, label, name, pts, radius, mat, pulseCount) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 72, radius, 8, false), mat);
    mesh.userData = { name, layer: label };
    layer.add(mesh);
    pickables.push(mesh);
    tubes.push({ mesh, total: mesh.geometry.index.count });
    for (let i = 0; i < pulseCount; i++) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.9, 12, 12), mats.pulse);
      layer.add(p);
      pulses.push({ mesh: p, curve, offset: i / pulseCount + Math.random() * 0.1, speed: 0.11 + Math.random() * 0.05 });
    }
  }

  tube(layers.plumbing, 'Plumbing', 'Plumbing riser', [[-1.8, 0.3, 1.5], [-1.8, 2.7, 1.5], [-1.8, 4.9, 1.5]], 0.055, mats.pipe, 2);
  tube(layers.plumbing, 'Plumbing', 'Water supply branch', [[-1.8, 1, 1.5], [-0.8, 1, 1.5], [-0.8, 1, 0.2], [1, 1, 0.2]], 0.045, mats.pipe, 1);
  tube(layers.plumbing, 'Plumbing', 'Water supply branch', [[-1.8, 3.5, 1.5], [-0.5, 3.5, 1.5], [-0.5, 3.5, -0.4], [1.3, 3.5, -0.4]], 0.045, mats.pipe, 1);
  tube(layers.electrical, 'Electrical', 'Electrical conduit', [[-2.3, 0.5, -1.7], [-2.3, 1.9, -1.7], [0, 1.9, -1.7], [2.3, 1.9, -1.7]], 0.035, mats.electric, 2);
  tube(layers.electrical, 'Electrical', 'Electrical conduit', [[-2.3, 3.1, -1.7], [-2.3, 4.5, -1.7], [0, 4.5, -1.7], [2.3, 4.5, -1.7]], 0.035, mats.electric, 2);
  tube(layers.electrical, 'Electrical', 'Distribution run', [[2.3, 1.9, -1.7], [2.3, 1.9, 0], [1.2, 2.3, 0.8]], 0.03, mats.electric, 1);

  // ---------- 2D blueprint -------------------------------------------------
  const bpPairs = [];
  const line = (x1, z1, x2, z2) => bpPairs.push(x1, 0, z1, x2, 0, z2);
  const rect = (x1, z1, x2, z2) => { line(x1, z1, x2, z1); line(x2, z1, x2, z2); line(x2, z2, x1, z2); line(x1, z2, x1, z1); };
  const arc = (cx, cz, r, a0, a1, n = 14) => {
    for (let i = 0; i < n; i++) {
      const s = a0 + ((a1 - a0) * i) / n;
      const e = a0 + ((a1 - a0) * (i + 1)) / n;
      line(cx + Math.cos(s) * r, cz + Math.sin(s) * r, cx + Math.cos(e) * r, cz + Math.sin(e) * r);
    }
  };

  rect(-2.7, -2.1, 2.7, 2.1);          // outer wall line
  rect(-2.58, -1.98, 2.58, 1.98);      // inner wall line
  line(-0.6, -1.98, -0.6, 0.3);        // partitions
  line(-2.58, 0.3, -0.6, 0.3);
  line(1.0, -1.98, 1.0, 0.9);
  line(1.0, 0.9, 2.58, 0.9);
  arc(-0.6, 0.3, 0.7, Math.PI / 2, Math.PI);   // door swings
  arc(1.0, 0.9, 0.6, 0, Math.PI / 2);
  [-2.4, 0, 2.4].forEach((x) => {      // columns + grid axes
    [-1.8, 1.8].forEach((z) => rect(x - 0.09, z - 0.09, x + 0.09, z + 0.09));
    line(x, -2.1, x, -2.5);
    arc(x, -2.7, 0.2, 0, Math.PI * 2, 16);
  });
  line(-2.7, 2.65, 2.7, 2.65);         // dimension lines
  line(-2.7, 2.53, -2.7, 2.77);
  line(2.7, 2.53, 2.7, 2.77);
  line(3.15, -2.1, 3.15, 2.1);
  line(3.03, -2.1, 3.27, -2.1);
  line(3.03, 2.1, 3.27, 2.1);

  const bpGeo = new THREE.BufferGeometry();
  bpGeo.setAttribute('position', new THREE.Float32BufferAttribute(bpPairs, 3));
  const bpCount = bpPairs.length / 3;
  const blueprint = new THREE.LineSegments(bpGeo, bpMat);
  blueprint.position.y = 0.2;
  root.add(blueprint);

  // ---------- animation ----------------------------------------------------
  function applyMaterials() {
    materials.forEach((m) => {
      m.opacity = m.userData.base * state.ghost * (m === bpMat ? state.bp : 1);
    });
  }

  let pipeProgress = 1;

  function setMorph(t) {
    state.morph = t;

    slabs.forEach(({ m, y, i }) => {
      const k = easeOut(seg(t, 0.04 + i * 0.12, 0.5 + i * 0.12));
      m.position.y = THREE.MathUtils.lerp(0.1, y, k);
      m.visible = i === 0 || k > 0.001;
    });

    growers.forEach(({ g, a, b }) => {
      const k = easeOut(seg(t, a, b));
      g.scale.y = Math.max(k, 0.0001);
      g.visible = k > 0.001;
    });

    windows.forEach(({ m, axis }) => {
      const k = easeOut(seg(t, 0.72, 0.95));
      const s = Math.max(k, 0.0001);
      if (axis === 'xy') m.scale.set(s, s, 1); else m.scale.set(1, s, s);
      m.visible = k > 0.001;
    });

    pipeProgress = seg(t, 0.5, 0.92);
    tubes.forEach(({ mesh, total }) => {
      mesh.geometry.setDrawRange(0, Math.floor((total * pipeProgress) / 6) * 6);
      mesh.visible = pipeProgress > 0.001;
    });

    state.bp = 1 - 0.78 * easeInOut(seg(t, 0.05, 0.7));
    applyMaterials();
  }

  // 0..1: how much of the blueprint has been "drawn" so far
  function setReveal(u) {
    bpGeo.setDrawRange(0, Math.floor((bpCount * clamp01(u)) / 2) * 2);
  }

  function setGhost(g) {
    if (Math.abs(g - state.ghost) < 0.002) return;
    state.ghost = g;
    applyMaterials();
  }

  function setPalette(p) {
    mats.wall.color.set(p.wall);
    mats.slab.color.set(p.slab);
    mats.column.color.set(p.structure);
    mats.base.color.set(p.base);
    mats.pipe.color.set(p.plumbing); mats.pipe.emissive.set(p.plumbing);
    mats.electric.color.set(p.electric); mats.electric.emissive.set(p.electric);
    mats.glass.color.set(p.glass); mats.glass.emissive.set(p.glass);
    mats.pulse.color.set(p.accentSoft);
    lineMat.color.set(p.accent);
    bpMat.color.set(p.accent);
  }

  // flow pulses travelling along the pipes and conduits
  function update(time) {
    const live = pipeProgress > 0.98;
    pulses.forEach((p) => {
      p.mesh.visible = live;
      if (!live) return;
      const u = (time * p.speed + p.offset) % 1;
      p.mesh.position.copy(p.curve.getPointAt(Math.min(u, 0.999)));
    });
  }

  function dispose() {
    root.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
    });
    materials.forEach((m) => m.dispose());
  }

  setMorph(1);
  setReveal(1);

  return { root, layers, pickables, setMorph, setReveal, setGhost, setPalette, update, dispose, getMorph: () => state.morph };
}
