(() => {
  "use strict";
  let field, previous, burstFrame;
  const clamp = (n) => Math.max(0, Math.min(1, n));
  const random = (min, max) => min + Math.random() * (max - min);

  function mount() {
    const sky = document.querySelector(".sky");
    if (!sky) return false;
    // Sparse concentric trails, in two independently moving depth planes.
    let layers = "";
    for (let plane = 0; plane < 2; plane++) {
      let stars = "";
      for (let i = 1; i <= 85; i++) {
        const r = random(60, 615),
          a = random(0, 360);
        const length = random(0.003, 0.065);
        stars += `<g transform="rotate(${a})" opacity="${random(0.18, 0.8)}">
          <path d="M${r} 0A${r} ${r} 0 0 1 ${r * Math.cos(length)} ${r * Math.sin(length)}"/>
          <circle cx="${r}" r="${random(0.25, 0.85)}"/></g>`;
      }
      layers += `<svg class="orbit-plane" viewBox="-650 -650 1300 1300">${stars}</svg>`;
    }
    sky.insertAdjacentHTML(
      "beforeend",
      `<div class="orbit-field" aria-hidden="true">${layers}<i></i><i></i><canvas></canvas></div>`,
    );
    field = sky.querySelector(".orbit-field");
    document.addEventListener(
      "pointermove",
      (event) => {
        if (
          previous?.effects !== "full" ||
          previous.phase === "paused" ||
          event.pointerType !== "mouse"
        )
          return;
        const x = event.clientX / innerWidth - 0.5,
          y = event.clientY / innerHeight - 0.5;
        field.style.setProperty("--tilt-x", `${x * 12}px`);
        field.style.setProperty("--tilt-y", `${y * 10}px`);
      },
      { passive: true },
    );
    return true;
  }

  function clearBurst() {
    cancelAnimationFrame(burstFrame);
    const canvas = field.querySelector("canvas");
    canvas.width = canvas.height = 0;
  }

  // Allocate the full-screen layer only for short-lived transients.
  function burst(kind, soft) {
    clearBurst();
    const canvas = field.querySelector("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const w = field.clientWidth,
      h = field.clientHeight;
    const scale = Math.min(
      window.devicePixelRatio || 1,
      2,
      2400 / Math.max(w, h),
    );
    canvas.width = w * scale;
    canvas.height = h * scale;
    ctx.scale(scale, scale);
    const light = document.body.classList.contains("light");
    const colors = light
      ? ["#07547e", "#3368a3", "#99621b"]
      : ["#b7ebff", "#87aaff", "#ffe8ac"];
    const warp = kind === "start",
      win = kind === "win",
      zero = kind === "zero";
    const ink =
      zero || kind === "minus" ? (light ? "#a02521" : "#ff936e") : colors[0];
    const particles = Array.from(
      { length: soft ? 16 : w < 600 ? 55 : 116 },
      (_, i) => ({
        angle: random(0, Math.PI * 2),
        speed: random(0.4, 1.15),
        lag: random(0, 0.3),
        x: random(0.03, 0.97) * w,
        y: random(0.08, 0.62) * h,
        color: colors[i % 3],
      }),
    );
    const start = performance.now(),
      duration = soft ? 480 : win ? 1700 : 980;
    function draw(now) {
      const t = clamp((now - start) / duration);
      if (t === 1) return clearBurst();
      ctx.clearRect(0, 0, w, h);
      const cx = w / 2,
        cy = h * 0.77;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, cy);
      ctx.clip();
      if (!warp && !win) {
        const r =
          (kind === "minus" ? 1 - t : t) *
          Math.min(w, h) *
          (soft ? 0.07 : 0.26);
        ctx.strokeStyle = ink;
        ctx.globalAlpha = Math.sin(Math.PI * t) * 0.55;
        ctx.beginPath();
        ctx.ellipse(cx, cy, r * 2, r * 0.45, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      for (const p of particles) {
        const u = clamp((t - p.lag) / 0.7);
        if (!u || u === 1) continue;
        const fade = Math.sin(Math.PI * u);
        ctx.globalAlpha = fade * (soft ? 0.4 : 0.82);
        ctx.strokeStyle = win || warp ? p.color : ink;
        ctx.beginPath();
        if (win || (soft && warp)) {
          const x = p.x,
            y = p.y - (soft ? 0 : 32 * u),
            size = fade * p.speed * 5;
          ctx.moveTo(x - size, y);
          ctx.lineTo(x + size, y);
          ctx.moveTo(x, y - size * 1.5);
          ctx.lineTo(x, y + size * 1.5);
        } else {
          const dx = Math.cos(p.angle),
            dy = Math.sin(p.angle);
          const v = kind === "minus" ? 1 - u : u;
          const d = warp
            ? 0.12 + u * u * 0.76
            : 0.012 + v * (soft ? 0.04 : 0.18);
          const x = (warp ? w / 2 : cx) + dx * w * d * p.speed;
          const y = (warp ? h * 0.45 : cy) + dy * h * d * p.speed;
          const tail = warp ? fade * 85 : 4;
          ctx.moveTo(x, y);
          ctx.lineTo(x - dx * tail, y - dy * tail);
        }
        ctx.stroke();
      }
      ctx.restore();
      burstFrame = requestAnimationFrame(draw);
    }
    burstFrame = requestAnimationFrame(draw);
  }

  function update({ remaining, phase, skin, effects, action, delta, success }) {
    if (skin !== "orbit") {
      if (previous) {
        clearBurst();
        delete document.body.dataset.orbitFx;
        previous = null;
      }
      return;
    }
    if (!field && !mount()) return;
    const changed = previous?.effects !== effects;
    if (changed) {
      document.body.dataset.orbitFx = effects;
      clearBurst();
    }
    const running = phase === "running";
    if (effects !== "off" && !document.hidden) {
      if (action === "finish" && success) burst("win", effects === "soft");
      else if (action === "start") burst("start", effects === "soft");
      else if (
        running &&
        remaining <= 0 &&
        previous?.remaining > 0 &&
        previous.phase === phase
      )
        burst("zero", effects === "soft");
      else if (action === "adjust" && delta)
        burst(delta > 0 ? "plus" : "minus", effects === "soft");
      else if (action) clearBurst();
    }
    previous = { effects, phase, remaining };
  }
  window.OrbitFX = { update };
})();
