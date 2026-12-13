(() => {
  const intervals = [10, 30, 60, 120, 300, 600];
  const clamp = (n) => Math.max(1, Math.min(59999, n));
  const available = (s) =>
    !s.locked && s.skin !== "classic" && s.phase !== "finished";
  const editable = (s) => available(s) && s.phase === "ready" && !s.isAgenda;

  window.initGestures = ({ getState, adjust, setDuration }) => {
    const overlay = document.createElement("div");
    overlay.className = "duration-picker";
    overlay.hidden = true;
    const dial = document.createElement("div");
    dial.setAttribute("role", "group");
    overlay.append(dial);
    document.body.append(overlay);
    const buttons = [...intervals, 0].map((seconds, i) => {
      const button = document.createElement("button");
      button.type = "button";
      if (seconds) {
        const angle = (i * Math.PI) / 3;
        button.style.left = `${50 + 34 * Math.sin(angle)}%`;
        button.style.top = `${50 - 34 * Math.cos(angle)}%`;
      }
      button.onclick = () => choose(button);
      dial.append(button);
      return button;
    });
    let press, origin, blocked, wheel;

    function openPicker(source) {
      const state = getState();
      if (!available(state)) return cancel();
      origin = source;
      blocked = source;
      const en = state.lang === "en";
      const add = source.id === "more";
      dial.setAttribute(
        "aria-label",
        add
          ? en
            ? "Add time"
            : "增加时间"
          : en
            ? "Subtract time"
            : "减少时间",
      );
      intervals.forEach((seconds, i) => {
        const button = buttons[i];
        const delta = add ? seconds : -seconds;
        button.dataset.delta = delta;
        button.disabled = clamp(state.budget + delta) !== state.budget + delta;
        const label =
          seconds < 60
            ? seconds + (en ? "s" : "秒")
            : seconds / 60 + (en ? "m" : "分");
        button.textContent = (add ? "+" : "−") + label;
      });
      buttons[6].textContent = en ? "Cancel" : "取消";
      document.body.classList.add("choosing");
      overlay.hidden = false;
      const rect = source.getBoundingClientRect();
      const size = dial.offsetWidth;
      const left = Math.max(
        8,
        Math.min(innerWidth - size - 8, rect.left + rect.width / 2 - size / 2),
      );
      dial.style.left = `${left}px`;
      dial.style.top = `${Math.max(8, rect.top - size - 12)}px`;
    }

    function closePicker() {
      if (!origin) return;
      overlay.hidden = true;
      document.body.classList.remove("choosing");
      buttons.forEach((b) => b.classList.remove("pointed"));
      if (overlay.contains(document.activeElement))
        origin.focus({ preventScroll: true });
      origin = null;
    }

    function choose(button) {
      if (!origin) return;
      closePicker();
      const delta = Number(button?.dataset.delta);
      const state = getState();
      if (
        delta &&
        available(state) &&
        clamp(state.budget + delta) === state.budget + delta
      )
        adjust(delta);
    }

    function cancel() {
      if (press) {
        clearTimeout(press.timeout);
        blocked = press.source;
        press.source.classList.remove("duration-drag");
        press = null;
      }
      closePicker();
    }

    function begin(e) {
      if (press) return cancel();
      blocked = wheel = null;
      if (origin || !e.isPrimary || e.button !== 0) return;
      const source = e.target.closest("#min,#sec,#less,#more");
      if (!source || source.disabled) return;
      const unit = source.id === "min" ? 60 : source.id === "sec" ? 1 : 0;
      if (!(unit ? editable : available)(getState())) return;
      source.setPointerCapture(e.pointerId);
      press = { source, unit, id: e.pointerId, x: e.clientX, y: e.clientY };
      if (!unit) press.timeout = setTimeout(() => openPicker(source), 450);
    }

    function hit(e) {
      const target = document.elementFromPoint(e.clientX, e.clientY);
      return buttons.find((b) => b === target && !b.disabled);
    }

    function move(e) {
      if (!press || press.id !== e.pointerId) return;
      const { source, unit, x, y } = press;
      const dx = Math.abs(e.clientX - x);
      const dy = y - e.clientY;
      if (origin) {
        const target = hit(e);
        buttons.forEach((b) => b.classList.toggle("pointed", b === target));
        return;
      }
      if (!press.dragging) {
        if (Math.max(dx, Math.abs(dy)) < 10) return;
        if (!unit || dx > Math.abs(dy)) return cancel();
        press.dragging = true;
        blocked = source;
        source.classList.add("duration-drag");
      }
      const state = getState();
      if (!editable(state)) return cancel();
      const steps = Math.trunc(dy / 18);
      if (!steps) return;
      press.y -= steps * 18;
      const next = clamp(state.budget + steps * unit);
      if (next !== state.budget) setDuration(next);
    }

    function end(e) {
      if (press?.id !== e.pointerId) return;
      move(e);
      if (!press) return;
      const { source, x, y, timeout } = press;
      clearTimeout(timeout);
      source.classList.remove("duration-drag");
      press = null;
      // Releasing in place leaves the dial open for a separate tap.
      if (origin && Math.hypot(e.clientX - x, e.clientY - y) >= 10)
        choose(hit(e));
    }

    function scroll(e) {
      const state = getState();
      if (
        press ||
        origin ||
        !editable(state) ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.shiftKey ||
        Math.abs(e.deltaX) >= Math.abs(e.deltaY)
      )
        return;
      e.preventDefault();
      const source = e.currentTarget;
      const direction = -Math.sign(e.deltaY);
      if (
        wheel?.source !== source ||
        wheel.direction !== direction ||
        e.timeStamp - wheel.time > 160
      )
        wheel = { source, direction, distance: 0 };
      wheel.time = e.timeStamp;
      wheel.distance += e.deltaMode ? 40 : Math.min(40, Math.abs(e.deltaY));
      if (wheel.distance < 40) return;
      wheel.distance -= 40;
      const next = clamp(
        state.budget + direction * (source.id === "min" ? 60 : 1),
      );
      if (next !== state.budget) setDuration(next);
    }

    for (const id of ["min", "sec"])
      document
        .getElementById(id)
        .addEventListener("wheel", scroll, { passive: false });
    document.addEventListener("pointerdown", begin, true);
    document.addEventListener("pointermove", move, true);
    document.addEventListener("pointerup", end, true);
    for (const event of ["pointercancel", "lostpointercapture"])
      document.addEventListener(
        event,
        (e) => {
          if (press?.id === e.pointerId) cancel();
        },
        true,
      );
    // Captured pointers can still synthesize a click after the digits change.
    document.addEventListener(
      "click",
      (e) => {
        // Touch browsers may retarget the synthetic click to the newly shown backdrop.
        if (
          !blocked ||
          !e.detail ||
          (!blocked.closest("button").contains(e.target) &&
            !overlay.contains(e.target))
        )
          return;
        blocked = null;
        e.preventDefault();
        e.stopImmediatePropagation();
      },
      true,
    );
    overlay.onclick = (e) => {
      if (e.target === overlay) closePicker();
    };
    document.addEventListener("contextmenu", (e) => {
      if (origin || press?.source.contains(e.target)) e.preventDefault();
    });
    document.addEventListener(
      "keydown",
      (e) => {
        if (!origin && !press) return;
        if (e.key === "Escape") {
          cancel();
          e.preventDefault();
        } else if (origin && e.key === "Tab") {
          const enabled = buttons.filter((b) => !b.disabled);
          const index = enabled.indexOf(document.activeElement);
          const next = e.shiftKey
            ? index <= 0
              ? enabled.length - 1
              : index - 1
            : (index + 1) % enabled.length;
          enabled[next].focus();
          e.preventDefault();
        } else if (!overlay.contains(e.target)) e.preventDefault();
        e.stopPropagation();
      },
      true,
    );
    window.addEventListener("blur", cancel);
    window.addEventListener("resize", cancel);
    document.addEventListener("visibilitychange", cancel);
  };
})();
