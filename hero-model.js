(() => {
  'use strict';

  const housing = document.querySelector('.hero-art');
  const canvas = housing?.querySelector('canvas');
  if (!canvas || !window.ResizeObserver || !window.IntersectionObserver) return;
  const ctx = canvas.getContext('2d', {alpha: true});
  if (!ctx) return;

  const root = document.documentElement;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const plateCount = 52;
  const rimSteps = 44;
  const thickness = .026;
  const cameraDistance = 9;
  const plates = [];
  const topX = new Float64Array(rimSteps);
  const topY = new Float64Array(rimSteps);
  const baseX = new Float64Array(rimSteps);
  const baseY = new Float64Array(rimSteps);

  // Each fin is a thin extruded superellipse. Turning the fins about a curved
  // spine forms the ribbon; all of its edges have real positions in depth.
  for (let i = 0; i < plateCount; i++) {
    const t = i / (plateCount - 1);
    const y = (t - .5) * 2.85;
    const twist = -.75 + 3.65 * t;
    const length = .91 + .19 * Math.cos(2 * Math.PI * t + .45);
    const breadth = .18 + .055 * Math.sin(Math.PI * t);
    const spineX = .17 * Math.sin(t * Math.PI * 2 - .8);
    const spineZ = .14 * Math.cos(t * Math.PI * 1.5);
    const rim = [];
    for (let j = 0; j < rimSteps; j++) {
      const angle = j * 2 * Math.PI / rimSteps;
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      const u = length * Math.sign(c) * Math.pow(Math.abs(c), .70);
      const v = breadth * Math.sign(s) * Math.pow(Math.abs(s), .70);
      rim.push({
        x: spineX + u * Math.cos(twist) - v * Math.sin(twist),
        z: spineZ + u * Math.sin(twist) + v * Math.cos(twist)
      });
    }
    plates.push({y, twist, rim});
  }

  let width = 0;
  let height = 0;
  let pixelRatio = 1;
  let frame = 0;
  let lastDraw = null;
  let rotation = 0;
  let manualYaw = 0;
  let manualTilt = 0;
  let drag = null;
  let inView = false;
  let suspended = false;
  let needsPaint = true;
  const cameraRoll = .36;

  function measure() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5, 1350 / Math.max(w, h, 1));
    if (w === width && h === height && dpr === pixelRatio) return;
    width = w;
    height = h;
    pixelRatio = dpr;
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    needsPaint = true;
  }

  function draw() {
    const scroll = Math.max(0, Math.min(1, -housing.getBoundingClientRect().top / height));
    const yaw = -.27 + rotation + manualYaw + scroll * .80;
    const pitch = .34 + manualTilt + .055 * Math.sin(rotation * .7);
    const yawCos = Math.cos(yaw), yawSin = Math.sin(yaw);
    const pitchCos = Math.cos(pitch), pitchSin = Math.sin(pitch);
    const rollCos = Math.cos(cameraRoll), rollSin = Math.sin(cameraRoll);
    const scale = Math.min(width * .46, height * .34);
    const centerX = width * .59;
    const centerY = height * .49;

    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    ctx.clearRect(0, 0, width, height);

    // The camera is above the stack. Drawing the fins from bottom to top
    // correctly occludes each lower fin wherever their projections overlap.
    for (const plate of plates) {
      let left = 0, right = 0;
      for (let j = 0; j < rimSteps; j++) {
        const p = plate.rim[j];
        const x = p.x * yawCos - p.z * yawSin;
        const z = p.x * yawSin + p.z * yawCos;
        const y = plate.y * pitchCos - z * pitchSin;
        const depth = plate.y * pitchSin + z * pitchCos;
        const k = scale * cameraDistance / (cameraDistance - depth);
        topX[j] = centerX + (x * rollCos - y * rollSin) * k;
        topY[j] = centerY - (x * rollSin + y * rollCos) * k;
        const baseY3D = y - thickness * pitchCos;
        const baseK = scale * cameraDistance / (cameraDistance - depth + thickness * pitchSin);
        baseX[j] = centerX + (x * rollCos - baseY3D * rollSin) * baseK;
        baseY[j] = centerY - (x * rollSin + baseY3D * rollCos) * baseK;
        if (topX[j] < topX[left]) left = j;
        if (topX[j] > topX[right]) right = j;
      }

      const reflected = .5 + .5 * Math.cos(2 * (plate.twist + yaw) - .55);
      const gleam = Math.round(115 + 104 * reflected);
      const ridge = Math.round(88 + 100 * reflected);
      // Long softbox reflections, a dark return and a fine machined edge.
      const topMetal = ctx.createLinearGradient(topX[left], topY[left], topX[right], topY[right]);
      topMetal.addColorStop(0, '#48484a');
      topMetal.addColorStop(.24, 'rgb(' + gleam + ',' + gleam + ',' + gleam + ')');
      topMetal.addColorStop(.54, '#707073');
      topMetal.addColorStop(.82, '#323235');
      topMetal.addColorStop(1, '#ababaf');

      // The lower silhouette and the top face form a closed, beveled extrusion.
      ctx.fillStyle = '#424245';
      ctx.beginPath();
      ctx.moveTo(baseX[0], baseY[0]);
      for (let j = 1; j < rimSteps; j++) ctx.lineTo(baseX[j], baseY[j]);
      ctx.closePath();
      ctx.fill();

      // In this ring's winding order the visible rim runs from right to left.
      // Join silhouettes at the ends, including edge-on views of a fin.
      const sideMetal = ctx.createLinearGradient(topX[left], topY[left], topX[right], topY[right]);
      sideMetal.addColorStop(0, '#252527');
      sideMetal.addColorStop(.42, 'rgb(' + ridge + ',' + ridge + ',' + ridge + ')');
      sideMetal.addColorStop(.70, '#3c3c3f');
      sideMetal.addColorStop(1, '#171719');
      ctx.beginPath();
      ctx.moveTo(topX[right], topY[right]);
      for (let j = right; j !== left;) {
        j = (j + 1) % rimSteps;
        ctx.lineTo(topX[j], topY[j]);
      }
      for (let j = left;; j = (j + rimSteps - 1) % rimSteps) {
        ctx.lineTo(baseX[j], baseY[j]);
        if (j === right) break;
      }
      ctx.closePath();
      ctx.fillStyle = sideMetal;
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(topX[0], topY[0]);
      for (let j = 1; j < rimSteps; j++) ctx.lineTo(topX[j], topY[j]);
      ctx.closePath();
      ctx.fillStyle = topMetal;
      ctx.fill();
      ctx.lineWidth = Math.max(.48, Math.min(.95, scale * .0043));
      ctx.strokeStyle = 'rgba(248,248,250,' + (.29 + .54 * reflected) + ')';
      ctx.stroke();
    }
    if (!housing.classList.contains('has-model')) {
      housing.classList.add('has-model');
      canvas.tabIndex = 0;
    }
  }

  function canMove() {
    return root.dataset.motion === 'on' && !reducedMotion.matches && drag === null;
  }

  function paint(now) {
    frame = 0;
    if (!inView || document.hidden || suspended || !width || !height) return;
    const moving = canMove();
    const interval = 1000 / 30;
    if (needsPaint || lastDraw === null || now - lastDraw >= interval - 1) {
      if (moving && lastDraw !== null) rotation += .00024 * Math.min(now - lastDraw, 80);
      draw();
      lastDraw = now;
      needsPaint = false;
    }
    if (moving) frame = requestAnimationFrame(paint);
  }

  function turn(yaw, tilt) {
    manualYaw += yaw;
    // The painter's ordering requires the camera to stay above the top fin.
    manualTilt = Math.max(-.08, Math.min(.52, manualTilt + tilt));
    needsPaint = true;
    if (!frame && inView && !suspended && !document.hidden) frame = requestAnimationFrame(paint);
  }

  function releaseDrag() {
    if (!drag) return;
    const id = drag.id;
    drag = null;
    housing.classList.remove('is-dragging');
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  }

  function endDrag() {
    if (!drag) return;
    releaseDrag();
    sync();
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0 || drag || suspended) return;
    canvas.setPointerCapture(event.pointerId);
    drag = {id: event.pointerId, x: event.clientX, y: event.clientY};
    housing.classList.add('is-dragging');
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!drag || drag.id !== event.pointerId || !width || !height) return;
    const yaw = (drag.x - event.clientX) / width * 2 * Math.PI;
    const tilt = (event.clientY - drag.y) / height * 1.6;
    drag.x = event.clientX;
    drag.y = event.clientY;
    turn(yaw, tilt);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, (event) => {
      if (drag?.id === event.pointerId) endDrag();
    });
  }
  canvas.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    switch (event.key) {
      case 'ArrowLeft': turn(.20, 0); break;
      case 'ArrowRight': turn(-.20, 0); break;
      case 'ArrowUp': turn(0, -.07); break;
      case 'ArrowDown': turn(0, .07); break;
      default: return;
    }
    event.preventDefault();
  });
  window.addEventListener('blur', endDrag);

  function sync() {
    if (!inView || document.hidden || suspended) releaseDrag();
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    lastDraw = null;
    needsPaint = true;
    if (inView && !document.hidden && !suspended) frame = requestAnimationFrame(paint);
  }

  measure();
  new ResizeObserver(() => { measure(); sync(); }).observe(canvas);
  new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; sync(); }).observe(housing);
  new MutationObserver(sync).observe(root, {attributes: true, attributeFilter: ['data-motion']});
  document.addEventListener('visibilitychange', sync);
  reducedMotion.addEventListener('change', sync);
  canvas.addEventListener('contextlost', (event) => {
    event.preventDefault();
    suspended = true;
    housing.classList.remove('has-model');
    canvas.removeAttribute('tabindex');
    sync();
  });
  canvas.addEventListener('contextrestored', () => { suspended = false; sync(); });
})();
