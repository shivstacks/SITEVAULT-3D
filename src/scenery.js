import * as THREE from 'three';

// A flat square grid made of plain lines (recolourable, fog-friendly).
export function makeGrid(size, divisions, color, opacity) {
  const half = size / 2;
  const step = size / divisions;
  const pts = [];
  for (let i = 0; i <= divisions; i++) {
    const p = -half + i * step;
    pts.push(-half, 0, p, half, 0, p, p, 0, -half, p, 0, half);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity });
  return new THREE.LineSegments(geo, mat);
}

// Concentric "radar" rings + spokes laid on the ground under the building.
export function makeRadar(color, radii = [4.2, 6, 8.5, 11.5], spokes = 36) {
  const group = new THREE.Group();
  const mats = [];
  radii.forEach((r, i) => {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: Math.max(0.12, 0.55 - i * 0.12),
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.012, r + 0.012, 160), mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.012;
    group.add(ring);
    mats.push(mat);
  });

  const pts = [];
  const r0 = radii[0];
  const r1 = radii[radii.length - 1];
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2;
    pts.push(Math.cos(a) * r0, 0.012, Math.sin(a) * r0, Math.cos(a) * r1, 0.012, Math.sin(a) * r1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const spokeMat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.14 });
  const spokesMesh = new THREE.LineSegments(geo, spokeMat);
  group.add(spokesMesh);
  mats.push(spokeMat);

  return {
    group,
    spokes: spokesMesh,
    setColor(c) { mats.forEach((m) => m.color.set(c)); },
  };
}

// Soft dark blob under the building so it feels grounded.
export function makeContactShadow(size = 9, opacity = 0.55) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 8, 128, 128, 128);
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.42)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity, depthWrite: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -0.03;
  return mesh;
}

export function disposeTree(root) {
  root.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    const m = o.material;
    if (m) (Array.isArray(m) ? m : [m]).forEach((x) => { x.map?.dispose?.(); x.dispose(); });
  });
}
