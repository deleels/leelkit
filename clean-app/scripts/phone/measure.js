// Runs on the phone. Every 3 seconds it sends how evenly frames came and what the visitor was doing.
(() => {
  const session = Math.random().toString(36).slice(2, 8);
  const now = () => Math.round(performance.now());
  const send = (kind, data) => navigator.sendBeacon('/__measure', JSON.stringify({ session, kind, t: now(), ...data }));
  let backend = null;
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    const context = getContext.call(this, type, ...rest);
    if (/webgpu|webgl2/.test(type) && context) backend = type;
    return context;
  };
  send('device', {
    agent: navigator.userAgent, screen: [screen.width, screen.height], dpr: devicePixelRatio, cores: navigator.hardwareConcurrency,
    memory: navigator.deviceMemory, secure: isSecureContext, gpu: 'gpu' in navigator, path: location.pathname
  });
  let pressed = null;
  let scrolled = -9999;
  let tilted = -9999;
  let shown = 0;
  let gone = 0;
  addEventListener('pointerdown', (e) => { pressed = [Math.round(e.clientX), Math.round(e.clientY)]; }, { capture: true, passive: true });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => { pressed = null; }, { capture: true, passive: true });
  addEventListener('scroll', () => { scrolled = now(); }, { capture: true, passive: true });
  addEventListener('deviceorientation', (e) => { if (e.beta !== null) tilted = now(); });
  addEventListener('error', (e) => send('error', { text: String(e.message).slice(0, 300) }));
  addEventListener('unhandledrejection', (e) => send('error', { text: String(e.reason).slice(0, 300) }));
  const doing = () => {
    const canvas = document.querySelector('.jk-valley canvas');
    if (!gone && document.body && !document.getElementById('jk-loader')) send('loader', { gone: (gone = now()) });
    if (!shown && canvas?.style.opacity === '1') send('valley', { shown: (shown = now()), backend, size: [canvas.width, canvas.height] });
    if (!gone) return 'loading';
    if (shown && now() - shown < 5600) return 'arriving';
    if (now() - scrolled < 200) return 'scrolling';
    if (pressed) return 'pulling';
    return now() - tilted < 500 ? 'tilting' : 'resting';
  };
  let last = 0;
  let from = 0;
  let frames = {};
  let worst = [];
  const flush = () => {
    const canvas = document.querySelector('.jk-valley canvas');
    if (Object.keys(frames).length) send('frames', { frames, worst, full: !!document.querySelector('.jk-scene[data-explore]'), canvas: canvas?.width });
    [frames, worst] = [{}, []];
  };
  requestAnimationFrame(function tick(t) {
    const gap = t - last;
    if (last && gap < 5000) {
      const what = doing();
      // Counts of gaps: up to 9, 13, 18, 26, 35, 51, 101 ms, and longer
      const bins = (frames[what] ??= [0, 0, 0, 0, 0, 0, 0, 0]);
      const k = [9, 13, 18, 26, 35, 51, 101].findIndex((most) => gap <= most);
      bins[k < 0 ? 7 : k]++;
      if (gap > 40 && worst.length < 12) worst.push([Math.round(t), Math.round(gap), what, pressed]);
    }
    last = t;
    if (t - from > 3000) {
      from = t;
      flush();
    }
    requestAnimationFrame(tick);
  });
  document.addEventListener('visibilitychange', () => {
    last = 0;
    if (document.hidden) flush();
  });
})();
