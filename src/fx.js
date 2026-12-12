// UI depth effects: 3D card tilt with light glare, and staggered "rise from depth"
// entrances when a page opens.

const TILT_SELECTOR = '.stat,.data-card,.recent-panel,.milestone-panel,.inspector,.timeline-card,.settings-card';
const RISE_SELECTOR = '.content-head,.stat,.model-panel,.inspector,.recent-panel,.milestone-panel,.data-card,.panel,.table-wrap,.timeline-item,.toolbar,.notice-banner,.empty';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function initFX() {
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (!fine || reduced()) return;

  let current = null;
  const reset = (el) => {
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
    el.style.setProperty('--tx', '0');
    el.style.setProperty('--ty', '0');
    el.style.setProperty('--glare', '0');
  };

  document.addEventListener('pointermove', (e) => {
    const el = e.target.closest?.(TILT_SELECTOR) || null;
    if (current && current !== el) { reset(current); current = null; }
    if (!el) return;
    current = el;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    el.style.setProperty('--rx', `${((0.5 - py) * 7).toFixed(2)}deg`);
    el.style.setProperty('--ry', `${((px - 0.5) * 9).toFixed(2)}deg`);
    el.style.setProperty('--tx', ((px - 0.5) * -8).toFixed(2));
    el.style.setProperty('--ty', ((py - 0.5) * -8).toFixed(2));
    el.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
    el.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
    el.style.setProperty('--glare', '1');
  }, { passive: true });

  document.addEventListener('pointerleave', () => { if (current) { reset(current); current = null; } });
}

export function riseIn(container) {
  if (!container || reduced()) return;
  [...container.querySelectorAll(RISE_SELECTOR)].forEach((el, i) => {
    el.style.setProperty('--i', Math.min(i, 14));
    el.classList.remove('rise');
    void el.offsetWidth; // restart the animation
    el.classList.add('rise');
  });
}
