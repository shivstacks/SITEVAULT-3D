// Cinematic intro: the building starts as a flat 2D blueprint, then extrudes into 3D.
// This file only drives the overlay text/buttons; the 3D itself is played by world.js.

export function initIntro({ world, skip = false, onEnter } = {}) {
  const root = document.documentElement;
  const el = document.getElementById('intro');
  const steps = [...el.querySelectorAll('[data-step]')];
  const bar = el.querySelector('#intro-bar');
  const enterBtn = el.querySelector('#enter-workspace');
  const skipBtn = el.querySelector('#skip-intro');
  let entered = true;
  let ready = false;

  const setStage = (i) => steps.forEach((s, k) => {
    s.classList.toggle('on', k === i);
    s.classList.toggle('past', k < i);
  });

  function enter() {
    if (entered) return;
    entered = true;
    root.classList.remove('intro-on');
    root.classList.add('app-on');
    world?.setMode('ambient', 1.9);
    el.classList.add('leaving');
    setTimeout(() => { el.hidden = true; }, 1100);
    onEnter?.();
  }

  function play() {
    if (!world) { onEnter?.(); return; }
    entered = false;
    ready = false;
    el.hidden = false;
    el.classList.remove('leaving', 'ready');
    root.classList.add('intro-on');
    root.classList.remove('app-on');
    setStage(0);
    bar.style.transform = 'scaleX(0)';
    world.setMode('hero', 0);
    world.playIntro({
      onStage: setStage,
      onProgress: (p) => { bar.style.transform = `scaleX(${p})`; },
      onDone: () => { ready = true; setStage(3); el.classList.add('ready'); },
    });
  }

  enterBtn.addEventListener('click', enter);
  skipBtn.addEventListener('click', () => world?.skipIntro());
  window.addEventListener('keydown', (e) => {
    if (entered || el.hidden) return;
    if (e.key === 'Escape') world?.skipIntro();
    if ((e.key === 'Enter' || e.key === ' ') && ready) { e.preventDefault(); enter(); }
  });

  if (skip || !world) {
    el.hidden = true;
    root.classList.add('app-on');
    world?.setMode('ambient', 0);
  } else {
    play();
  }

  return { replay: play };
}
