(() => {
  'use strict';

  const {gsap, ScrollTrigger} = window;
  if (!gsap || !ScrollTrigger || !window.IntersectionObserver || !window.ResizeObserver) return;

  const vertexSource = `
    attribute vec2 a_position;
    void main() { gl_Position = vec4(a_position, 0.0, 1.0); }
  `;

  const mandelbrotSource = `
    precision highp float;
    uniform vec2 u_size;
    uniform vec2 u_center;
    uniform float u_span;
    uniform int u_limit;

    void main() {
      vec2 uv = gl_FragCoord.xy / u_size;
      vec2 delta = (uv - vec2(0.70, 0.50)) * vec2(u_size.x / u_size.y, 1.0);
      vec2 c = u_center + u_span * delta;
      vec3 interior = vec3(0.0);

      // The main cardioid and period-two bulb provably belong to the set.
      float x = c.x - 0.25;
      float y2 = c.y * c.y;
      float q = x * x + y2;
      vec2 bulb = c + vec2(1.0, 0.0);
      if (q * (q + x) <= 0.25 * y2 || dot(bulb, bulb) <= 0.0625) {
        gl_FragColor = vec4(interior, 1.0);
        return;
      }

      vec2 z = vec2(0.0);
      for (int i = 0; i < 288; ++i) {
        if (i >= u_limit) break;
        z = vec2(z.x * z.x - z.y * z.y, 2.0 * z.x * z.y) + c;
        float r2 = dot(z, z);
        if (r2 > 4.0) {
          float n = float(i + 1);
          float mu = n + 1.0 - log2(0.5 * log(r2));
          float band = 0.5 + 0.5 * cos(6.2831853 * (1.20 * log2(1.0 + max(mu, 0.0)) - 0.12));
          float depth = smoothstep(3.0, 12.0, mu) * (0.38 + 0.62 * band);
          vec3 navy = mix(vec3(0.0), vec3(24.0, 57.0, 105.0), depth);
          float silver = pow(band, 3.4) * smoothstep(8.0, 29.0, mu);
          gl_FragColor = vec4(mix(navy, vec3(198.0, 212.0, 229.0), silver) / 255.0, 1.0);
          return;
        }
      }
      // Unescaped after this view's finite iteration budget.
      gl_FragColor = vec4(interior, 1.0);
    }
  `;

  const newtonSource = `
    precision highp float;
    uniform vec2 u_size;
    uniform vec2 u_center;
    uniform float u_span;
    uniform int u_limit;

    void main() {
      vec2 uv = gl_FragCoord.xy / u_size;
      vec2 delta = (uv - vec2(0.51, 0.50)) * vec2(u_size.x / u_size.y, 1.0);
      vec2 z = u_center + u_span * delta;
      const vec2 upperRoot = vec2(-0.5, 0.8660254);
      const vec2 lowerRoot = vec2(-0.5, -0.8660254);
      vec3 color = vec3(0.006, 0.014, 0.030);

      for (int i = 0; i < 64; ++i) {
        if (i >= u_limit) break;
        float r2 = dot(z, z);
        if (r2 < 1.0e-12) break;
        // Newton's step for z³ − 1 is (2z + 1/z²) / 3 in the complex plane.
        vec2 inverse = vec2(z.x, -z.y) / r2;
        vec2 inverseSquared = vec2(inverse.x * inverse.x - inverse.y * inverse.y, 2.0 * inverse.x * inverse.y);
        z = (2.0 * z + inverseSquared) / 3.0;
        vec2 r = z - vec2(1.0, 0.0);
        vec2 g = z - upperRoot;
        vec2 b = z - lowerRoot;
        vec3 distances = vec3(dot(r,r), dot(g,g), dot(b,b));
        float err = min(distances.x, min(distances.y, distances.z));
        if (err < 0.0001) {
          // Quadratic convergence lets adjacent contour bands meet smoothly.
          float steps = float(i + 1) - log2(max(1.0, log(max(err, 1.0e-16)) / log(0.0001)));
          vec3 tint = vec3(0.27, 0.47, 0.80);
          if (err == distances.y) tint = vec3(0.27, 0.67, 0.71);
          if (err == distances.z) tint = vec3(0.51, 0.45, 0.70);
          float depth = smoothstep(2.0, 19.0, steps);
          float phase = 6.2831853 * (0.79 * steps + 0.07);
          float ridge = pow(0.5 + 0.5 * cos(phase), 7.0);
          float wash = 0.52 + 0.48 * cos(phase * 0.5);
          color = tint * (0.025 + 0.30 * depth + 0.23 * depth * wash);
          color += mix(tint, vec3(0.86, 0.91, 0.98), depth * 0.72) * ridge * (0.09 + 0.69 * depth);
          break;
        }
      }
      gl_FragColor = vec4(color, 1.0);
    }
  `;

  const desktop = matchMedia('(min-width: 56rem) and (pointer: fine)');
  const motionPreference = matchMedia('(prefers-reduced-motion: no-preference)');
  const root = document.documentElement;
  const header = document.querySelector('.site-header');

  function attachFractal({selector, fieldSelector, fragmentSource, start, target, span, magnification, iterationRange, fadeIn, id, compact}) {
    const chapter = document.querySelector(selector);
    const field = chapter?.querySelector(fieldSelector);
    const canvas = field?.querySelector('canvas');
    if (!canvas) return;
    const scaleLabel = field.querySelector('[data-fractal-scale]');
    const camera = {progress: 0};
    let tween = null;
    let gl = null;
    let uniforms = null;
    let failed = false;
    let lost = false;
    let visible = false;
    let frame = 0;
    let lastDraw = -Infinity;
    let lastProgress = -1;

    function compile(type, source) {
      const shader = gl.createShader(type);
      if (!shader) throw new Error('Shader creation failed.');
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        gl.deleteShader(shader);
        throw new Error('Shader compilation failed.');
      }
      return shader;
    }

    function initialize() {
      gl = canvas.getContext('webgl', {
        alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power'
      });
      if (!gl || (gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT)?.precision ?? 0) < 23) {
        throw new Error('High precision WebGL unavailable.');
      }
      const vertex = compile(gl.VERTEX_SHADER, vertexSource);
      const fragment = compile(gl.FRAGMENT_SHADER, fragmentSource);
      const program = gl.createProgram();
      gl.attachShader(program, vertex);
      gl.attachShader(program, fragment);
      gl.linkProgram(program);
      gl.deleteShader(vertex);
      gl.deleteShader(fragment);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        gl.deleteProgram(program);
        throw new Error('Program linking failed.');
      }
      gl.useProgram(program);
      // One oversized triangle covers the drawing buffer with no diagonal seam.
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const position = gl.getAttribLocation(program, 'a_position');
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
      uniforms = {
        size: gl.getUniformLocation(program, 'u_size'),
        center: gl.getUniformLocation(program, 'u_center'),
        span: gl.getUniformLocation(program, 'u_span'),
        limit: gl.getUniformLocation(program, 'u_limit')
      };
    }

    function cancelFrame() {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
    }

    function schedule() {
      if (!frame && tween && visible && !document.hidden && !lost && !failed) frame = requestAnimationFrame(draw);
    }

    function updateCamera() {
      if (compact && !desktop.matches) {
        const zoom = Math.pow(3.8, camera.progress);
        field.style.setProperty('--poster-zoom', zoom.toFixed(4));
      }
      schedule();
    }

    function draw(now) {
      frame = 0;
      if (!tween || !visible || document.hidden || lost || failed) return;
      const lowPower = desktop.matches ? null : compact;
      if (now - lastDraw < 1000 / (lowPower ? 24 : 30) - 1) { schedule(); return; }

      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (!width || !height) return;
      const pixelBudget = lowPower?.pixels ?? 720000;
      const edgeLimit = lowPower ? 720 : 1600;
      const ratio = Math.min(1, Math.sqrt(pixelBudget / (width * height)), edgeLimit / Math.max(width, height));
      const w = Math.max(1, Math.round(width * ratio));
      const h = Math.max(1, Math.round(height * ratio));
      const resized = canvas.width !== w || canvas.height !== h;
      const p = Math.max(0, Math.min(1, camera.progress));
      if (!resized && lastProgress === p) return;

      try {
        if (resized) { canvas.width = w; canvas.height = h; }
        if (!uniforms) initialize();
        const zoom = Math.pow(lowPower?.magnification ?? magnification, p);
        const [firstIteration, lastIteration] = lowPower?.iterationRange ?? iterationRange;
        gl.viewport(0, 0, w, h);
        gl.uniform2f(uniforms.size, w, h);
        gl.uniform2f(uniforms.center, target[0] + (start[0] - target[0]) / zoom, target[1] + (start[1] - target[1]) / zoom);
        gl.uniform1f(uniforms.span, span / zoom);
        gl.uniform1i(uniforms.limit, Math.round(firstIteration + (lastIteration - firstIteration) * p));
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        if (gl.isContextLost()) return;

        const fade = fadeIn ? Math.min(1, p / fadeIn) : 1;
        field.style.setProperty('--fractal-reveal', (fade * fade * (3 - 2 * fade)).toFixed(4));
        if (scaleLabel) {
          const value = (zoom < 10 ? Number(zoom.toFixed(1)) : Math.round(zoom)) + '×';
          if (scaleLabel.textContent !== value) scaleLabel.textContent = value;
        }
        field.classList.add('has-fractal');
        lastProgress = p;
        lastDraw = now;
      } catch (error) {
        failed = true;
        field.classList.remove('has-fractal');
      }
    }

    function syncMode() {
      const enable = motionPreference.matches && (desktop.matches || compact) && root.dataset.motion === 'on';
      if (enable && !tween) {
        camera.progress = 0;
        tween = gsap.to(camera, {
          progress: 1, ease: 'none', duration: 1, onUpdate: updateCamera,
          scrollTrigger: {
            id, trigger: chapter,
            start: () => 'top ' + (header?.offsetHeight || 0) + 'px',
            end: 'bottom bottom', scrub: 0.85
          }
        });
        lastProgress = -1;
        schedule();
      } else if (!enable && tween) {
        tween.scrollTrigger.kill();
        tween.kill();
        tween = null;
        cancelFrame();
        field.classList.remove('has-fractal');
        field.style.removeProperty('--fractal-reveal');
        field.style.removeProperty('--poster-zoom');
        // Keep only the tiny compiled program to make resuming instant.
        if (uniforms && !lost) { canvas.width = 1; canvas.height = 1; }
      } else if (enable) {
        lastProgress = -1;
        updateCamera();
      }
    }

    function resumePaint() {
      lastProgress = -1;
      schedule();
    }

    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) resumePaint(); else cancelFrame();
    }).observe(chapter);
    new ResizeObserver(schedule).observe(field);
    new MutationObserver(syncMode).observe(root, {attributes: true, attributeFilter: ['data-motion']});
    desktop.addEventListener('change', syncMode);
    motionPreference.addEventListener('change', syncMode);
    document.addEventListener('visibilitychange', () => { if (document.hidden) cancelFrame(); else resumePaint(); });
    canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      lost = true;
      uniforms = null;
      cancelFrame();
      field.classList.remove('has-fractal');
    });
    canvas.addEventListener('webglcontextrestored', () => {
      lost = false;
      failed = false;
      lastProgress = -1;
      schedule();
    });
    syncMode();
  }

  attachFractal({
    selector: '#coding', fieldSelector: '.fractal-field', fragmentSource: mandelbrotSource,
    start: [-0.65, 0], target: [-0.743643887, 0.131825904],
    span: 2.85, magnification: 650, iterationRange: [112, 288], fadeIn: 0.36, id: 'mandelbrot-zoom',
    compact: {magnification: 120, iterationRange: [80, 176], pixels: 180000}
  });
  attachFractal({
    selector: '.algorithm-sequence', fieldSelector: '.newton-field', fragmentSource: newtonSource,
    start: [0.02, 0.25], target: [0.092, 0.637],
    span: 2.10, magnification: 160, iterationRange: [52, 64], fadeIn: 0, id: 'newton-zoom'
  });
})();
