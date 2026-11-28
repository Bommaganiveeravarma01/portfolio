(() => {
  'use strict';

  const sequence = document.querySelector('.cosmic-sequence');
  const stage = sequence?.querySelector('.cosmic-stage');
  const home = sequence?.querySelector('#home');
  const grip = home?.querySelector('.hero-art');
  const about = sequence?.querySelector('#about');
  const coding = sequence?.querySelector('#coding');
  const horizon = about?.querySelector('.horizon-field');
  const photo = horizon?.querySelector('img');
  const fractal = coding?.querySelector('.fractal-backdrop');
  const label = horizon?.querySelector('[data-horizon-scale]');
  const closing = document.querySelector('.attention-sequence');
  const {gsap, ScrollTrigger} = window;
  if (!stage || !grip || !photo || !fractal || !closing || !gsap || !ScrollTrigger) return;

  const desktop = matchMedia('(min-width: 56rem) and (pointer: fine)');
  const motionPreference = matchMedia('(prefers-reduced-motion: no-preference)');
  const root = document.documentElement;
  const header = document.querySelector('.site-header');
  const camera = {approach: 0, dive: 0};
  const belowHeader = () => 'top ' + header.offsetHeight + 'px';
  let motion, input, wide;

  function ease(value) {
    const p = Math.max(0, Math.min(1, value));
    return p * p * (3 - 2 * p);
  }

  function syncCamera() {
    // Both scroll ranges move the same photograph, meeting at the About anchor.
    const approach = ease(camera.approach);
    const dive = ease((camera.dive - 0.09) / 0.68);
    const scale = (1.07 + 0.13 * approach) * Math.pow(3.8 / 1.2, dive);
    photo.style.transform = 'scale(' + scale.toFixed(4) + ')';
    photo.style.opacity = String(1 - 0.67 * dive);
    horizon.style.opacity = String(1 - ease((camera.dive - 0.76) / 0.24));
    const measure = ease(dive / 0.22);
    horizon.style.setProperty('--horizon-caption', ease((approach - 0.44) / 0.56) * (1 - measure));
    horizon.style.setProperty('--horizon-measure', measure);
    label.textContent = Number(scale.toFixed(1)) + '×';
  }

  function enablePanning() {
    const controller = new AbortController();
    const options = {signal: controller.signal};
    let x = 0, y = 0, drag;
    function pan(nextX, nextY) {
      const maxX = grip.clientWidth * 0.013;
      const maxY = grip.clientHeight * 0.025;
      x = Math.min(maxX, Math.max(-maxX, nextX));
      y = Math.min(maxY, Math.max(-maxY, nextY));
      photo.style.setProperty('--pan-x', x + 'px');
      photo.style.setProperty('--pan-y', y + 'px');
    }
    grip.tabIndex = 0;
    grip.setAttribute('role', 'group');
    grip.setAttribute('aria-label', 'Black-hole artwork. Drag or use the arrow keys to pan.');
    grip.addEventListener('pointerdown', event => {
      if (event.button !== 0 || !event.isPrimary) return;
      grip.setPointerCapture(event.pointerId);
      drag = {id: event.pointerId, x: event.clientX - x, y: event.clientY - y};
    }, options);
    grip.addEventListener('pointermove', event => {
      if (drag?.id === event.pointerId) pan(event.clientX - drag.x, event.clientY - drag.y);
    }, options);
    grip.addEventListener('lostpointercapture', () => { drag = null; }, options);
    grip.addEventListener('keydown', event => {
      const step = {ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8]}[event.key];
      if (!step) return;
      event.preventDefault();
      pan(x + step[0], y + step[1]);
    }, options);
    return controller;
  }

  function enableMotion() {
    stage.append(fractal, horizon);
    sequence.classList.add('cosmic-motion');
    wide = desktop.matches;
    sequence.classList.toggle('cosmic-pointer', wide);
    if (wide) {
      closing.classList.add('attention-motion');
      input = enablePanning();
    }
    const scrub = wide ? 0.85 : 0.6;
    motion = gsap.context(() => {
      gsap.fromTo(camera, {approach: 0}, {
        approach: 1, ease: 'none', onUpdate: syncCamera,
        scrollTrigger: {id: 'home-approach', trigger: home, endTrigger: about, start: belowHeader, end: belowHeader, scrub}
      });
      gsap.fromTo(camera, {dive: 0}, {
        dive: 1, ease: 'none', onUpdate: syncCamera,
        scrollTrigger: {id: 'black-hole-zoom', trigger: about, endTrigger: coding, start: belowHeader, end: belowHeader, scrub}
      });

      if (!wide) return;
      const overview = closing.querySelector('.attention-wide img');
      const close = closing.querySelector('.attention-close');
      const detail = close.querySelector('img');
      const transition = gsap.timeline({
        defaults: {ease: 'none'},
        scrollTrigger: {id: 'attention-zoom', trigger: closing, start: belowHeader, end: 'clamp(bottom bottom)', scrub: 0.85}
      });
      transition.fromTo(overview, {scale: 1}, {scale: 1.62, duration: 0.78}, 0);
      transition.fromTo(close, {opacity: 0}, {opacity: 1, duration: 0.44, ease: 'sine.inOut'}, 0.37);
      transition.fromTo(detail, {scale: 1}, {scale: 1.18, duration: 0.64}, 0.36);
    });
    syncCamera();
  }

  function disableMotion() {
    motion.revert();
    motion = null;
    input?.abort();
    input = null;
    for (const name of ['role', 'tabindex', 'aria-label']) grip.removeAttribute(name);
    for (const property of ['transform', 'opacity', '--pan-x', '--pan-y']) photo.style.removeProperty(property);
    for (const property of ['opacity', '--horizon-caption', '--horizon-measure']) horizon.style.removeProperty(property);
    about.prepend(horizon);
    coding.prepend(fractal);
    sequence.classList.remove('cosmic-motion', 'cosmic-pointer');
    closing.classList.remove('attention-motion');
  }

  function syncMode() {
    const enabled = motionPreference.matches && root.dataset.motion === 'on';
    if (enabled === Boolean(motion) && (!enabled || wide === desktop.matches)) return;
    if (motion) disableMotion();
    if (enabled) enableMotion();
    requestAnimationFrame(() => ScrollTrigger.refresh());
  }

  new MutationObserver(syncMode).observe(root, {attributes: true, attributeFilter: ['data-motion']});
  desktop.addEventListener('change', syncMode);
  motionPreference.addEventListener('change', syncMode);
  syncMode();
})();
