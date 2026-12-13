(() => {
  "use strict";
  const ribbons = new Set();
  function clearMotion() {
    for (const piece of ribbons) piece.remove();
    ribbons.clear();
  }

  function celebrate(big, soft) {
    const colors = ["#ff91bc", "#ffda68", "#61e2c3", "#b5a0ff", "#86dfff"];
    const count = soft ? 10 : big ? 48 : 24;
    for (let i = 0; i < count; i++) {
      const side = i % 2 ? 1 : -1;
      const piece = document.createElement("span");
      piece.className = "af-ribbon";
      piece.setAttribute("aria-hidden", "true");
      document.body.append(piece);
      ribbons.add(piece);
      piece.style.background = colors[i % colors.length];
      piece.style.left = `${50 - side * (soft ? 30 : 44)}%`;
      const x = side * (soft ? 5 : 12 + Math.random() * (big ? 49 : 25));
      const y = soft ? 6 : 14 + Math.random() * (big ? 42 : 23);
      const pose = (dx, dy, spin) =>
        `translate(${dx}vw,${dy}vh) rotate(${spin}deg) rotateY(${spin * 2}deg)`;
      const flight = piece.animate(
        [
          { transform: pose(0, 0, 0), opacity: 0, easing: "ease-out" },
          {
            transform: pose(x * 0.65, -y, side * 130),
            opacity: 1,
            offset: 0.4,
            easing: "ease-in",
          },
          { transform: pose(x, soft ? 4 : 33, side * 370), opacity: 0 },
        ],
        {
          duration: soft ? 650 : 1200 + Math.random() * 700,
          delay: Math.random() * 140,
        },
      );
      flight.onfinish = flight.oncancel = () => {
        piece.remove();
        ribbons.delete(piece);
      };
    }
  }

  function update({ skin, phase, effects, action, success }) {
    if (skin !== "anime" || effects === "off" || document.hidden || action)
      clearMotion();
    if (
      skin === "anime" &&
      effects !== "off" &&
      !document.hidden &&
      success &&
      document.body.animate
    ) {
      celebrate(phase === "finished", effects === "soft");
    }
  }
  window.AnimeFX = { update };
})();
