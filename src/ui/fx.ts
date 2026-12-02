import { reducedMotion } from './dom.js';

/** 3D tilt that follows the pointer. Cheap: only sets two CSS variables. */
export function tilt(el: HTMLElement, max = 7) {
  if (reducedMotion() || matchMedia('(pointer: coarse)').matches) return;
  el.classList.add('tilt');
  el.addEventListener('pointermove', (e) => {
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty('--ry', `${(x * max).toFixed(2)}deg`);
    el.style.setProperty('--rx', `${(-y * max).toFixed(2)}deg`);
    el.style.setProperty('--mx', `${((x + 0.5) * 100).toFixed(1)}%`);
    el.style.setProperty('--my', `${((y + 0.5) * 100).toFixed(1)}%`);
  });
  el.addEventListener('pointerleave', () => {
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
  });
}

/** Elements with data-depth drift with the mouse, for a layered feel. */
export function parallax(root: HTMLElement) {
  if (reducedMotion() || matchMedia('(pointer: coarse)').matches) return;
  const items = [...root.querySelectorAll<HTMLElement>('[data-depth]')];
  const move = (e: PointerEvent) => {
    if (!root.isConnected) return removeEventListener('pointermove', move);
    const x = e.clientX / innerWidth - 0.5;
    const y = e.clientY / innerHeight - 0.5;
    for (const it of items) {
      const d = Number(it.dataset.depth);
      it.style.translate = `${(x * d).toFixed(1)}px ${(y * d).toFixed(1)}px`;
    }
  };
  addEventListener('pointermove', move);
}

/** A short burst of confetti in the given colours. Self-cleaning canvas. */
export function confetti(colors: string[], origin: { x: number; y: number } = { x: 0.5, y: 0.35 }) {
  if (reducedMotion()) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'confetti';
  const dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = innerWidth * dpr;
  canvas.height = innerHeight * dpr;
  document.body.append(canvas);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);
  const parts = Array.from({ length: 140 }, () => {
    const a = Math.random() * Math.PI * 2;
    const v = 6 + Math.random() * 9;
    return {
      x: origin.x * innerWidth,
      y: origin.y * innerHeight,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 6,
      w: 6 + Math.random() * 7,
      h: 8 + Math.random() * 10,
      r: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.35,
      c: colors[Math.floor(Math.random() * colors.length)]!,
      round: Math.random() < 0.3,
    };
  });
  const start = performance.now();
  const frame = (now: number) => {
    const t = now - start;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    ctx.globalAlpha = Math.max(0, 1 - t / 2600);
    for (const p of parts) {
      p.vy += 0.32;
      p.vx *= 0.985;
      p.x += p.vx;
      p.y += p.vy;
      p.r += p.vr;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.r);
      ctx.fillStyle = p.c;
      if (p.round) {
        ctx.beginPath();
        ctx.arc(0, 0, p.w / 2, 0, Math.PI * 2);
        ctx.fill();
      } else ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 2)) + 2);
      ctx.restore();
    }
    if (t < 2600) requestAnimationFrame(frame);
    else canvas.remove();
  };
  requestAnimationFrame(frame);
}

/** Reveal elements with class .reveal as they scroll into view. */
export function revealOnScroll(root: ParentNode) {
  const els = [...root.querySelectorAll<HTMLElement>('.reveal')];
  if (reducedMotion() || !('IntersectionObserver' in window)) {
    els.forEach((e) => e.classList.add('in'));
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      for (const en of entries) {
        if (en.isIntersecting) {
          en.target.classList.add('in');
          io.unobserve(en.target);
        }
      }
    },
    { threshold: 0.15 },
  );
  els.forEach((e) => io.observe(e));
}
