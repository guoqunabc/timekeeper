// The clock never waits for an effect. All animation state is disposable.
window.ClockMotion = (() => {
  const $ = (id) => document.getElementById(id);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const root = document.documentElement,
    body = document.body;
  const active = new Set();
  let transition, noticeTimeout, previous, swap;
  const enabled = () => body.dataset.effects !== "off" && !document.hidden;
  const mode = (options) =>
    reduced.matches || options.skin === "classic" ? "off" : options.effects;
  function play(el, frames, duration, easing = "cubic-bezier(.2,.72,.28,1)") {
    if (!enabled() || !el.animate) return;
    const animation = el.animate(frames, { duration, easing });
    active.add(animation);
    const remove = () => active.delete(animation);
    animation.onfinish = animation.oncancel = remove;
    return animation;
  }
  // Move tiled layers by exactly one tile. Rate changes preserve their position.
  const snow = $("snow");
  let snowfall = [];
  function updateSnow({ skin, effects, level, phase }) {
    if (skin !== "winter" || effects === "off" || !snow.animate) {
      if (snowfall.length) {
        snowfall.forEach((flight) => flight.cancel());
        snowfall = [];
        snow.replaceChildren();
      }
      return;
    }
    if (!snowfall.length) {
      snowfall = [24, 16, 10].map((seconds, depth) => {
        const layer = document.createElement("div");
        const size = 1 + depth * 0.65;
        layer.style.backgroundImage = Array.from({ length: 15 - depth * 4 }, () => {
          const point = () => `${Math.random() * 100}%`;
          return `radial-gradient(circle at ${point()} ${point()}, white ${size - 0.6}px, transparent ${size + 0.8}px)`;
        }).join(",");
        snow.append(layer);
        return layer.animate(
          ["none", `translate(${depth === 1 ? -18 : 14}px, 180px)`, "translate(0, 360px)"].map(
            (transform) => ({ transform }),
          ),
          { duration: seconds * 1000, iterations: Infinity },
        );
      });
    }
    const intensity = { warn: 1, urgent: 2, over: 2 }[level] || 0;
    const soft = effects === "soft";
    const rate = [1, 1.8, 2.8][intensity] * (soft ? 0.65 : 1);
    const paused = document.hidden || phase === "paused" || phase === "finished";
    snowfall.forEach((flight, i) => {
      if (flight.playbackRate !== rate) flight.updatePlaybackRate(rate);
      if (paused && flight.playState !== "paused") flight.pause();
      if (!paused && flight.playState === "paused") flight.play();
      const opacity = [0.58, 0.45, 0.22][i] + intensity * 0.14;
      snow.children[i].style.opacity = opacity * (soft ? 0.55 : 1);
    });
  }
  function clearCue() {
    clearTimeout(noticeTimeout);
    $("cue").hidden = true;
    body.classList.remove("show-cue");
  }
  function reset() {
    for (const animation of active) animation.cancel();
    active.clear();
    swap?.remove();
    clearCue();
    document
      .querySelectorAll("#timer [data-old]")
      .forEach((d) => delete d.dataset.old);
  }
  function configure(options) {
    const effects = mode(options);
    if (body.dataset.effects !== effects || body.dataset.skin !== options.skin)
      reset();
    body.dataset.effects = effects;
    body.dataset.motion =
      reduced.matches ||
      (options.skin !== "classic" && options.effects === "off")
        ? "none"
        : options.motion;
  }
  // Native view snapshots avoid cloning IDs, input state or canvas pixels.
  function appearance(next, commit, origin) {
    transition?.skipTransition();
    if (
      !document.startViewTransition ||
      reduced.matches ||
      next.effects === "off" ||
      document.hidden
    )
      return commit();
    const skinChange = next.skin !== body.dataset.skin;
    if (!skinChange && next.skin === "classic") return commit();
    const rect = (origin || $("themeToggle")).getBoundingClientRect();
    root.style.setProperty("--reveal-x", `${rect.x + rect.width / 2}px`);
    root.style.setProperty("--reveal-y", `${rect.y + rect.height / 2}px`);
    root.dataset.reveal = skinChange ? next.skin : "theme";
    root.style.setProperty(
      "--reveal-time",
      next.effects === "full" ? "540ms" : "330ms",
    );
    const vt = (transition = document.startViewTransition(commit));
    vt.ready.catch(() => {});
    vt.finished.finally(() => {
      if (transition === vt) {
        delete root.dataset.reveal;
        transition = null;
      }
    });
  }
  function digits(id, value, reverse, action) {
    const block = $(id);
    if (block.textContent === value) return;
    const animate =
      enabled() && action !== "scrub" && !!block.childElementCount;
    const anime = body.dataset.skin === "anime",
      full = body.dataset.effects === "full";
    while (block.childElementCount > value.length) block.firstChild.remove();
    while (block.childElementCount < value.length)
      block.prepend(document.createElement("b"));
    Array.from(block.children).forEach((digit, i) => {
      const old = digit.textContent;
      if (old === value[i]) return;
      digit.getAnimations?.().forEach((a) => a.cancel());
      delete digit.dataset.old;
      digit.textContent = value[i];
      if (!animate || !old) return;
      if (anime) {
        play(
          digit,
          [
            { transform: "scale(1.07,.86)" },
            {
              transform: full ? "scale(.92,1.12)" : "scale(.97,1.05)",
              offset: 0.45,
            },
            { transform: "scale(1)" },
          ],
          full ? 320 : 210,
          "ease-out",
        );
      } else {
        // Previous face is generated content; the actual DOM always holds the new time.
        const direction = reverse ? 1 : -1;
        digit.dataset.old = old;
        digit.style.setProperty("--old-y", `${-direction * 100}%`);
        const roll = play(
          digit,
          [
            { transform: `translateY(${direction * 100}%)` },
            { transform: "translateY(0)" },
          ],
          full ? 220 : 165,
        );
        if (roll)
          roll.addEventListener("finish", () => delete digit.dataset.old);
        else delete digit.dataset.old;
      }
    });
  }
  function outgoing() {
    if (!enabled()) return;
    swap?.remove();
    const heading = document.querySelector("main > .heading:not(.old-heading)");
    swap = document.createElement("div");
    swap.className = "heading";
    swap.setAttribute("aria-hidden", "true");
    swap.inert = true;

    const old = swap;
    old.classList.add("old-heading");
    old.textContent = $("subject").textContent;
    old.style.fontSize = getComputedStyle(heading.querySelector("h1")).fontSize;
    heading.after(old);
    const anim = play(
      old,
      [
        { opacity: 0.65, translate: "0 0" },
        { opacity: 0, translate: "0 -35px" },
      ],
      180,
    );
    if (anim)
      anim.finished.then(
        () => old.remove(),
        () => old.remove(),
      );
    else old.remove();
  }
  function cue(message, feedback = false) {
    clearCue();
    const el = $("cue");
    el.textContent = message;
    el.hidden = false;
    body.classList.add("show-cue");
    el.classList.toggle("feedback", feedback);
    el.getAnimations?.().forEach((a) => a.cancel());
    const duration = feedback ? 1150 : 2600;
    play(
      el,
      [
        { opacity: 0, translate: "0 8px" },
        { opacity: 1, translate: "0 0", offset: 0.14 },
        { opacity: 1, offset: 0.8 },
        { opacity: 0, translate: "0 -5px" },
      ],
      duration,
      "linear",
    );
    if (!feedback) {
      const ring = $("focusRing");
      ring.getAnimations?.().forEach((a) => a.cancel());
      play(
        ring,
        [
          { opacity: 0, scale: 0.92 },
          { opacity: 0.85, offset: 0.2 },
          { opacity: 0, scale: 1.1 },
        ],
        1050,
      );
    }
    noticeTimeout = setTimeout(clearCue, duration);
  }
  function update(state) {
    const { action, phase, remaining, effects, delta } = state;
    if (action && action !== "adjust") clearCue();
    if (enabled()) {
      const full = effects === "full";
      if (["finish", "skip", "back", "undo"].includes(action)) {
        play(
          document.querySelector(".heading"),
          [
            { opacity: 0, translate: "0 24px" },
            { opacity: 0, offset: 0.24 },
            { opacity: 1, translate: "0 0" },
          ],
          full ? 510 : 360,
        );
      }
      if (action === "adjust" || action === "start" || action === "resume") {
        const y = action === "adjust" ? -Math.sign(delta) * (full ? 11 : 5) : 0;
        play(
          $("timer"),
          [
            { scale: 0.985 },
            { scale: full ? 1.025 : 1.01, translate: `0 ${y}px`, offset: 0.4 },
            { scale: 1, translate: "0 0" },
          ],
          320,
          "ease-out",
        );
        if (action === "start")
          play($("start"), [{ scale: 0.92 }, { scale: 1 }], 360);
      }
      if (
        phase === "running" &&
        remaining >= 0 &&
        remaining <= 3 &&
        remaining !== previous &&
        body.dataset.motion !== "none"
      ) {
        play($("timer"), [{ scale: 1 }, { scale: 1.023 }, { scale: 1 }], 350);
      }
    }
    previous = remaining;
    updateSnow(state);
    window.OrbitFX?.update(state);
    window.AnimeFX?.update(state);
  }
  return {
    configure,
    appearance,
    digits,
    outgoing,
    update,
    cue,
    reduced,
    reset,
  };
})();
