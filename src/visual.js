// A static, deterministic night sky. Only repaint when the viewport changes.
(() => {
  const canvas = document.getElementById("sky");
  function draw() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    const ratio = Math.min(devicePixelRatio, 2);
    canvas.width = w * ratio;
    canvas.height = h * ratio;
    const ctx = canvas.getContext("2d");
    ctx.scale(ratio, ratio);
    let seed = 27;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < (w * h) / 1950; i++) {
      const x = random() * w,
        y = random() * h;
      ctx.fillStyle = `rgba(166,204,255,${random() ** 3 * 0.5 + 0.04})`;
      ctx.beginPath();
      ctx.arc(x, y, random() ** 3 * 0.85 + 0.32, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  draw();
  window.addEventListener("resize", draw);
})();
const paths = {
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5",
  moon: "M21 13.2A9.3 9.3 0 0 1 10.8 3 9.1 9.1 0 1 0 21 13.2Z",
  list: "M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1",
  history: "M3 4v6h6M3 10a9 9 0 1 1 1 7M12 7v5l3 2",
  settings:
    "M3 7h5m4 0h9M3 17h9m4 0h5M12 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M17 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0",
  expand: "M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6",
  shrink: "M9 3v6H3m12-6v6h6M9 21v-6H3m12 6v-6h6",
  clock: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2",
  edit: "M4 16 16 4q1-1 2 0l2 2q1 1 0 2L8 20l-5 1zM14 6l4 4",
  lock: "M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3",
  keyboard:
    "M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2M6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M8 15h8",
  play: "M6 4q0-1 1-.5l13 8q1 .5 0 1l-13 8q-1 .5-1-.5z",
  pause: "M6 5h3v14H6zM15 5h3v14h-3z",
  stop: "M5 5h14v14H5z",
  dots: "M5 12h.1M12 12h.1M19 12h.1",
  close: "M6 6l12 12M6 18 18 6",
  down: "m6 9 6 6 6-6",
  up: "m6 15 6-6 6 6",
  trash: "M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7",
};
function icon(name) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="${["play", "pause", "stop"].includes(name) ? "currentColor" : "none"}" stroke="currentColor" stroke-width="${name === "dots" ? 3 : 1.7}" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
}
