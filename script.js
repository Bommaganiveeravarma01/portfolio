(() => {
  'use strict';

  const root = document.documentElement;
  const header = document.querySelector('.site-header');
  const nav = header.querySelector('nav');
  const progress = header.querySelector('.progress span');
  const motionButton = header.querySelector('.motion');
  const navItems = Array.from(nav.querySelectorAll('a'), (link) => ({link, section: document.querySelector(link.hash)}));
  let lastActive = null;
  let frame = 0;

  function updateNavigation() {
    frame = 0;
    const maxScroll = root.scrollHeight - window.innerHeight;
    const fraction = maxScroll > 0 ? Math.min(1, Math.max(0, window.scrollY / maxScroll)) : 0;
    const marker = Math.max(header.offsetHeight + 22, window.innerHeight * .27);
    let current = null;
    for (const {link, section} of navItems) {
      if (section.getBoundingClientRect().top <= marker) current = link;
    }
    if (fraction >= .997) current = navItems.at(-1).link;

    progress.style.transform = `scaleX(${fraction})`;
    if (lastActive === current) return;
    lastActive?.removeAttribute('aria-current');
    current?.setAttribute('aria-current', 'location');
    lastActive = current;
    if (current && nav.scrollWidth > nav.clientWidth && !nav.contains(document.activeElement)) {
      const item = current.getBoundingClientRect();
      const strip = nav.getBoundingClientRect();
      if (item.left < strip.left || item.right > strip.right) {
        nav.scrollLeft += item.left - strip.left - (strip.width - item.width) / 2;
      }
    }
  }

  function requestNavigationUpdate() {
    if (!frame) frame = requestAnimationFrame(updateNavigation);
  }

  window.addEventListener('scroll', requestNavigationUpdate, {passive: true});
  window.addEventListener('resize', requestNavigationUpdate);
  window.addEventListener('pageshow', requestNavigationUpdate);
  requestNavigationUpdate();

  // The HTML and CSS never hide content before the animation libraries load.
  const {gsap, ScrollTrigger} = window;
  if (!gsap || !ScrollTrigger) return;
  gsap.registerPlugin(ScrollTrigger);

  const systemMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let effects = null;
  let paused = false;

  const exploreLink = document.querySelector('.hero-link');
  const featuredWork = document.querySelector(exploreLink.hash);
  let workScroll = null;

  function cancelWorkScroll() {
    workScroll?.kill();
    workScroll = null;
  }

  // Only the hero link takes the scenic route. Every input keeps its native action.
  for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown', 'popstate', 'hashchange', 'pagehide']) {
    window.addEventListener(type, cancelWorkScroll, {passive: true});
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cancelWorkScroll();
  });

  exploreLink.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
        event.shiftKey || event.altKey || root.dataset.motion !== 'on') return;

    const start = window.scrollY;
    const inset = parseFloat(getComputedStyle(root).scrollPaddingTop) || header.offsetHeight;
    const target = Math.min(root.scrollHeight - window.innerHeight, start + featuredWork.getBoundingClientRect().top - inset);
    const distance = Math.abs(target - start);
    if (distance < 2) return;

    event.preventDefault();
    cancelWorkScroll();
    const position = {y: start};
    workScroll = gsap.to(position, {
      y: target,
      duration: 2.3,
      ease: 'sine.inOut',
      onUpdate() {
        // This tween supplies the easing; native smooth scroll would restart on every frame.
        window.scrollTo({top: position.y, behavior: 'instant'});
      },
      onComplete() {
        workScroll = null;
        if (location.hash !== exploreLink.hash) {
          try {
            history.pushState(history.state, '', exploreLink.hash);
          } catch {
            location.hash = exploreLink.hash;
          }
        }
        featuredWork.focus({preventScroll: true});
      }
    });
  });

  // Smooth user-selected links only. ScrollTrigger can then measure and restore
  // the document synchronously when layout or motion preferences change.
  document.addEventListener('click', (event) => {
    const link = event.target.closest?.('a[href^="#"]');
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey ||
        event.ctrlKey || event.shiftKey || event.altKey || root.dataset.motion !== 'on') return;
    const section = document.getElementById(link.hash.slice(1));
    if (!section || !history.pushState) return;
    try {
      if (location.hash !== link.hash) history.pushState(history.state, '', link.hash);
    } catch { return; }
    event.preventDefault();
    if (!section.hasAttribute('tabindex')) section.tabIndex = -1;
    section.focus({preventScroll: true});
    section.scrollIntoView({behavior: 'smooth', block: 'start'});
  });

  function buildTimelines() {
    const media = gsap.matchMedia();
    const groups = Array.from(document.querySelectorAll('[data-reveal]'));
    media.add({base: 'all', compact: '(max-width: 43rem)', narrow: '(max-width: 25rem)'}, (context) => {
      const {compact, narrow} = context.conditions;
      // Each group has its own trigger range, pacing, and depth instead of a page-wide reveal preset.
      const styles = {
        about:     {start: 97, end: 57, y: 62, alpha: .07, gap: .27, scrub: .9},
        copy:      {start: 98, end: 61, y: 49, alpha: .08, gap: .23, scrub: .85},
        interests: {start: 89, end: 58, y: 42, alpha: .18, gap: .28, scrub: .83},
        tech:      {start: 97, end: 56, y: 57, alpha: .09, gap: .22, scrub: .92},
        visual:    {start: 99, end: 58, y: 56, alpha: .14, gap: 0, scrub: 1.05, scale: .968},
        workflow:  {start: 95, end: 57, y: 44, alpha: .13, gap: .25, scrub: .95},
        project:   {start: 97, end: 63, y: 53, alpha: .08, gap: .2, scrub: .9},
        details:   {start: 95, end: 69, y: 43, alpha: .15, gap: .3, scrub: .82},
        badges:    {start: 97, end: 55, y: 56, alpha: .11, gap: .29, scrub: .93, scale: .965},
        contacts:  {start: 97, end: 73, y: 42, alpha: .16, gap: .28, scrub: .8}
      };

      groups.forEach((group, groupIndex) => {
        const type = group.dataset.reveal;
        const members = Array.from(group.children).filter((child) => child.hasAttribute('data-layer'));
        if (!members.length) return;
        const config = styles[type];
        // On a narrow layout, stacked badges have independent viewport ranges.
        const tracks = narrow && type === 'badges'
          ? members.map((member) => [member]) : [members];
        tracks.forEach((layers, trackIndex) => {
          const split = tracks.length > 1;
          const timeline = gsap.timeline({scrollTrigger: {
            id: `${type}-${groupIndex}-${trackIndex}`,
            trigger: split ? layers[0] : group,
            start: `top ${config.start}%`,
            end: `clamp(top ${compact ? Math.max(config.end, 69) : config.end}%)`,
            scrub: config.scrub
          }});
          layers.forEach((layer, i) => {
            const label = layer.matches('.eyebrow');
            const distance = config.y * (compact ? .61 : 1) * (label ? .6 : 1);
            const from = {y: distance, opacity: config.alpha};
            const to = {y: 0, opacity: 1, duration: label ? .44 : .73, ease: 'none'};
            if (config.scale) { from.scale = config.scale; to.scale = 1; }
            timeline.fromTo(layer, from, to, i * config.gap);
          });
        });
      });

      // Nothing is pinned: the opening and the About scene can share the viewport.
      const opening = gsap.timeline({scrollTrigger: {
        id: 'opening-transition', trigger: '.hero', start: 'top top', end: 'bottom 21%', scrub: 1
      }});
      opening.to('.hero-drift', {y: compact ? -19 : -54, duration: 1, ease: 'none'}, 0);
      opening.to('.hero-copy', {opacity: .42, duration: .6, ease: 'none'}, .4);
      gsap.fromTo('[data-depth]', {y: compact ? 10 : 27}, {y: compact ? -8 : -27, ease: 'none', scrollTrigger: {
        id: 'label-parallax', trigger: '.feature-visual', start: 'top bottom', end: 'bottom top', scrub: .9
      }});

      // A deep link, restored history entry, or fast scroll should settle to its current position.
      ScrollTrigger.refresh();
    });
    return media;
  }

  function syncMotion() {
    const reduced = systemMotion.matches;
    motionButton.hidden = reduced;
    motionButton.setAttribute('aria-pressed', String(paused));
    motionButton.title = paused ? 'Resume motion' : 'Pause motion';
    motionButton.firstElementChild.textContent = paused ? '▶' : 'Ⅱ';
    if (reduced || paused) {
      cancelWorkScroll();
      effects?.revert();
      effects = null;
      root.dataset.motion = 'off';
    } else {
      try {
        if (!effects) effects = buildTimelines();
        root.dataset.motion = 'on';
      } catch (error) {
        // Strip only motion styles so an incomplete setup never leaves content dimmed.
        ScrollTrigger.getAll().forEach((trigger) => trigger.kill(true));
        const motionTargets = document.querySelectorAll('[data-layer], [data-depth], .hero-drift, .hero-copy');
        gsap.set(motionTargets, {clearProps: 'opacity,transform,transformOrigin'});
        root.dataset.motion = 'off';
        motionButton.hidden = true;
        console.warn('The portfolio is using the static layout.', error);
      }
    }
    requestNavigationUpdate();
  }

  motionButton.addEventListener('click', () => { paused = !paused; syncMotion(); });
  systemMotion.addEventListener('change', syncMotion);
  syncMotion();
})();
