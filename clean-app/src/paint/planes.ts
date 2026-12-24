interface Plane { el: HTMLElement; x: number; y: number; vx: number; vy: number; size: number; phase: number }

/** Paper planes that glide across the sky and turn away from the pointer. */
export function createPlanes(box: HTMLElement) {
  const planes: Plane[] = Array.from(box.children, (child, i) => {
    const el = child as HTMLElement;
    return { el, x: Number(el.dataset.x), y: Number(el.dataset.y), vx: 0, vy: 0, size: Number(el.dataset.size), phase: i * 2.1 };
  });
  let pointer: [number, number] | null = null;
  let before = 0;
  return {
    point(x: number, y: number) { pointer = [x, y]; },
    leave() { pointer = null; },
    draw(now: number) {
      const dt = Math.min(0.05, (now - before) / 1000 || 0);
      before = now;
      const W = box.clientWidth;
      const H = box.clientHeight;
      for (const p of planes) {
        const t = now / 1000 + p.phase;
        const speed = 16 + p.size * 0.42;
        // Glide right, and rise and sink like a paper plane.
        p.vx += (speed - p.vx) * dt * 0.8;
        p.vy += (Math.sin(t * 0.55) * 13 + (Number(p.el.dataset.y) - p.y) * H * 0.25 - p.vy) * dt * 0.8;
        if (pointer) {
          const dx = (p.x - pointer[0]) * W;
          const dy = (p.y - pointer[1]) * H;
          const far = Math.hypot(dx, dy) || 1;
          if (far < 150) {
            const force = (1 - far / 150) * 1500 * dt;
            p.vx += (dx / far) * force;
            p.vy += (dy / far) * force;
          }
        }
        p.x += (p.vx * dt) / W;
        p.y += (p.vy * dt) / H;
        if (p.x > 1.1) p.x = -0.1;
        if (p.x < -0.12) p.x = 1.08;
        const lean = Math.atan2(p.vy, Math.abs(p.vx) + 14);
        p.el.style.transform = `translate3d(${p.x * W}px, ${p.y * H}px, 0) scaleX(${p.vx < -4 ? -1 : 1}) rotate(${lean}rad) rotateX(${Math.sin(t * 1.3) * 16}deg)`;
      }
    }
  };
}
