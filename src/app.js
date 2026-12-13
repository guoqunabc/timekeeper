"use strict";
(() => {
  const $ = (id) => document.getElementById(id);
  const panel = $("panel"),
    content = $("content"),
    actions = $("actions"),
    confirmBox = $("confirm");
  const key = "timekeeper.v2";
  const defaults = {
    lang: "zh",
    theme: "dark",
    skin: "orbit",
    motion: "soft",
    effects: "full",
    preset: "standard",
    warn: 120,
    urgent: 30,
    sound: false,
    next: true,
  };
  let options = { ...defaults },
    timer,
    template = [],
    blocked = false,
    saved = null;
  try {
    saved = localStorage.getItem(key);
    if (saved !== null) {
      const data = JSON.parse(saved);
      timer = new Timer(data.state);
      options = { ...defaults, ...data.options };
      template = data.template || [];
    } else {
      const old = (k) => localStorage.getItem(k);
      timer = new Timer(
        Timer.legacy(
          old("timerRecords"),
          old("agendaSpeakers"),
          old("timerState"),
        ),
      );
      template = timer.isAgenda
        ? timer.items.map((i) => ({ ...i }))
        : new Timer(Timer.legacy([], old("agendaSpeakers"), null)).items.filter(
            (i) => i.name || i.title,
          );
      if (
        [
          "timerState",
          "timerRecords",
          "agendaSpeakers",
          "theme",
          "language",
        ].some((k) => old(k) !== null)
      )
        options.skin = "classic";
      if (old("language") === "en") options.lang = "en";
      if (old("theme") === "light") options.theme = "light";
    }
  } catch {
    blocked = true;
    timer = new Timer();
  }
  const t = (pair) => pair.split("|")[options.lang === "en" ? 1 : 0] ?? pair;
  const pad = (n) => String(n).padStart(2, "0");
  const duration = (s) =>
    pad(Math.floor(Math.abs(s) / 60)) + ":" + pad(Math.abs(s) % 60);
  function dayTime(ms) {
    const end = new Date(ms),
      now = new Date();
    const days = Math.round(
      (Date.UTC(end.getFullYear(), end.getMonth(), end.getDate()) -
        Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) /
        86400000,
    );
    return (days ? `${end.getMonth() + 1}/${end.getDate()} ` : "") + clock(ms);
  }
  const clock = (ms) => {
    const d = new Date(ms);
    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  };
  const current = () => timer.items[timer.index];
  const active = () => ["running", "paused"].includes(timer.phase);
  const label = (item) => item.title || item.name || t("自由计时|Quick timer");
  const esc = (value) =>
    String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  const text = (id, value) => {
    if ($(id).textContent !== value) $(id).textContent = value;
  };
  function persist() {
    try {
      if (blocked || localStorage.getItem(key) !== saved) throw Error();
      const value = JSON.stringify({
        state: timer.snapshot(),
        options,
        template,
      });
      localStorage.setItem(key, value);
      saved = value;
      $("storage").hidden = true;
      return true;
    } catch {
      $("storage").hidden = false;
      text(
        "storage",
        t(
          "未能保存，请导出记录并检查存储或其他窗口。点击重试。|Not saved. Export records and check storage or other tabs. Click to retry.",
        ),
      );
      return false;
    }
  }
  $("storage").onclick = persist;
  let toastId;
  function toast(message) {
    clearTimeout(toastId);
    text("toast", message);
    $("toast").hidden = false;
    toastId = setTimeout(() => ($("toast").hidden = true), 2500);
  }
  function applyTheme() {
    const light = options.theme === "light";
    document.body.classList.toggle("light", light);
    const toggle = $("themeToggle");
    toggle.innerHTML = icon(light ? "moon" : "sun");
    toggle.title = t(
      light
        ? "切换到深色模式|Switch to dark mode"
        : "切换到浅色模式|Switch to light mode",
    );
    toggle.setAttribute("aria-label", toggle.title);
  }
  $("themeToggle").onclick = () => {
    options.theme = options.theme === "light" ? "dark" : "light";
    persist();
    ClockMotion.appearance(options, applyTheme);
  };
  function localize() {
    document.documentElement.lang = options.lang === "en" ? "en" : "zh-CN";
    applyTheme();
    ClockMotion.configure(options);
    document.body.dataset.skin = options.skin;
    $("finish").dataset.label =
      options.skin === "classic" ? "停止|Stop" : "结束|End";
    for (const [id, label] of [
      ["classicName", "演讲者|Speaker"],
      ["classicMin", "分|Min"],
      ["classicSec", "秒|Sec"],
    ]) {
      $(id).placeholder = t(label);
      $(id).setAttribute("aria-label", t(label));
    }
    for (const el of document.querySelectorAll("[data-i]"))
      el.textContent = t(el.dataset.i);
    for (const el of document.querySelectorAll("[data-icon]")) {
      const name = t(el.dataset.label || el.dataset.title || "");
      el.innerHTML =
        icon(el.dataset.icon) +
        (el.dataset.label ? `<span>${name}</span>` : "");
      if (name) {
        el.title = name;
        el.setAttribute("aria-label", name);
      }
    }
    const github = $("github");
    github.title = t("在新标签页打开 GitHub 项目|Open GitHub repository in a new tab");
    github.setAttribute("aria-label", github.title);
    fullLabel();
  }
  function fullLabel() {
    const on = !!document.fullscreenElement;
    $("fullscreen").innerHTML = icon(on ? "shrink" : "expand");
    $("fullscreen").title = t(
      on ? "退出全屏|Exit fullscreen" : "全屏|Fullscreen",
    );
    $("fullscreen").setAttribute("aria-label", $("fullscreen").title);
  }
  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      toast(
        t(
          "浏览器不支持全屏，可使用系统全屏快捷键|Use the browser’s fullscreen shortcut",
        ),
      );
    }
  }
  $("fullscreen").onclick = fullscreen;
  document.addEventListener("fullscreenchange", fullLabel);
  let wake,
    requesting = false,
    audio;
  async function keepAwake() {
    if (document.hidden || !active()) {
      await wake?.release().catch(() => {});
      return;
    }
    if (wake || requesting || !navigator.wakeLock) return;
    requesting = true;
    try {
      const handle = await navigator.wakeLock.request("screen");
      wake = handle;
      handle.addEventListener("release", () => {
        if (wake === handle) wake = null;
      });
      if (!active() || document.hidden) await handle.release();
    } catch {
      toast(t("无法保持屏幕常亮，请检查系统设置|Screen wake lock unavailable"));
    } finally {
      requesting = false;
    }
  }
  function enableAudio() {
    if (!options.sound) return;
    try {
      audio ??= new AudioContext();
      audio.resume().catch(() => {});
    } catch {
      toast(t("当前浏览器不支持声音提醒|Audio unavailable"));
    }
  }
  function beep(level) {
    if (!options.sound || audio?.state !== "running") return;
    const tone = audio.createOscillator(),
      gain = audio.createGain(),
      now = audio.currentTime;
    tone.frequency.value = { warn: 660, urgent: 790, over: 880 }[level];
    tone.connect(gain).connect(audio.destination);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.1, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
    tone.start();
    tone.stop(now + 0.56);
  }
  let lastLevel = "",
    lastSecond,
    locked = false,
    hideId,
    navigating = false;
  document.addEventListener("pointerdown", () => (navigating = false), true);
  document.addEventListener(
    "keydown",
    (e) => {
      navigating = e.key === "Tab";
      if (
        document.body.classList.contains("quiet") &&
        !locked &&
        document.activeElement?.matches("button")
      )
        document.activeElement.blur();
    },
    true,
  );
  function reveal() {
    clearTimeout(hideId);
    document.body.classList.toggle("quiet", locked);
    if (
      !locked &&
      options.skin !== "classic" &&
      timer.phase === "running" &&
      !panel.open &&
      !confirmBox.open
    ) {
      hideId = setTimeout(() => {
        if (!navigating && !document.body.classList.contains("choosing"))
          document.body.classList.add("quiet");
      }, 3200);
    }
  }
  for (const event of ["pointermove", "pointerdown", "focusin", "keydown"])
    document.addEventListener(event, reveal, true);
  function refresh(action = "", delta = 0) {
    const item = current(),
      done = timer.phase === "finished",
      running = timer.phase === "running";
    text("subject", label(item));
    text("speaker", item.title ? item.name : "");
    text(
      "position",
      timer.isAgenda
        ? `${pad(timer.index + 1)} / ${pad(timer.items.length)}`
        : "",
    );
    const next = timer.items[timer.index + 1];
    text(
      "next",
      options.next && next
        ? `${t("下一项|Next")}  ·  ${label(next)}  ${duration(next.minutes * 60 + next.seconds)}`
        : "",
    );
    $("topic").title = $("timer").title = t(
      active()
        ? "调整计时|Adjust timer"
        : timer.isAgenda
          ? "编辑议程|Edit agenda"
          : "设置计时|Set timer",
    );
    if (
      timer.phase === "ready" &&
      !timer.isAgenda &&
      options.skin !== "classic"
    )
      $("timer").title = t(
        "上下拖动或滚轮调整，点击精确输入|Drag or scroll to adjust, click to edit",
      );
    $("topic").setAttribute(
      "aria-label",
      label(item) + " · " + $("topic").title,
    );
    $("start").innerHTML =
      icon(running ? "pause" : "play") +
      t(
        {
          ready: options.skin === "classic" ? "开始|Start" : "开始计时|Start",
          running: "暂停|Pause",
          paused: "继续|Resume",
          finished: "重新开始|Restart",
        }[timer.phase],
      );
    const classic = options.skin === "classic";
    $("finish").hidden = !classic && !active();
    $("finish").disabled = !active();
    if (classic) refreshClassic();
    else $("classicRows").replaceChildren();
    $("extra").hidden = !timer.isAgenda && !active() && !timer.canUndo;
    $("less").hidden = $("more").hidden = done;
    for (const id of ["more", "less"])
      $(id).title = t("长按选择调整时长|Hold to choose an interval");
    document.body.dataset.phase = timer.phase;
    document.body.dataset.editable = String(
      !timer.isAgenda && timer.phase === "ready" && options.skin !== "classic",
    );
    document.querySelector(".dock").classList.toggle("live", active());
    $("summary").hidden = !timer.isAgenda;
    $("summary").title = t("会议时间概览|Meeting timing");
    $("lock").disabled = done;
    $("agenda").disabled = !timer.isAgenda && active();
    update(action, delta);
    keepAwake();
    reveal();
  }
  function update(action = "", delta = 0) {
    const view = timer.view(),
      r = view.remaining,
      done = timer.phase === "finished";
    const level =
      timer.phase === "paused"
        ? "pause"
        : timer.phase !== "running"
          ? "normal"
          : r <= 0
            ? "over"
            : r <= options.urgent
              ? "urgent"
              : r <= options.warn
                ? "warn"
                : "normal";
    if (level !== lastLevel) {
      if (
        ["warn", "urgent", "over"].includes(level) &&
        timer.phase === "running" &&
        lastLevel !== "pause"
      )
        beep(level);
      document.body.dataset.level = level;
      lastLevel = level;
    } else if (level === "over" && r !== lastSecond && r < 0 && r % 60 === 0) {
      beep(level);
      if (
        document.body.dataset.motion === "soft" &&
        !matchMedia("(prefers-reduced-motion: reduce)").matches
      )
        $("timer").animate([{ opacity: 1 }, { opacity: 0.7 }, { opacity: 1 }], {
          duration: 1000,
          iterations: 2,
        });
    }
    lastSecond = r;
    const overtime = active() && r <= 0;
    const status = done
      ? "计时结束|Finished"
      : timer.phase === "ready"
        ? "准备就绪|Ready"
        : level === "pause"
          ? overtime
            ? "超时 · 已暂停|Overtime · Paused"
            : "已暂停|Paused"
          : overtime
            ? "已超时|Overtime"
            : level === "urgent"
              ? "即将结束|Ending soon"
              : "剩余时间|Remaining";
    text("status", t(status));
    const [m, s] = duration(r).split(":");
    ClockMotion.digits("min", m, overtime, action);
    ClockMotion.digits("sec", s, overtime, action);
    text("sign", overtime ? "+" : "");
    const scale = 4.6 / (4.6 + m.length - 2 + (overtime ? 0.8 : 0));
    $("timer").style.setProperty("--scale", scale);
    $("timer").setAttribute(
      "aria-label",
      `${t(status)} ${m}:${s} · ${$("timer").title}`,
    );
    $("progress").style.width =
      (overtime ? 100 : (Math.max(0, r) / Math.max(1, view.budget)) * 100) +
      "%";
    text("now", clock(Date.now()));
    const title = `${overtime ? "+" : ""}${m}:${s} · ${label(current())} · TimeKeeper`;
    if (document.title !== title) document.title = title;
    if (timer.isAgenda) {
      const delay =
        view.delay === 0
          ? t("准时|On time")
          : t(view.delay > 0 ? "延后 |Late " : "提前 |Early ") +
            duration(view.delay);
      text(
        "summary",
        `${t(done ? "结束 |Ended " : "预计结束 |Ends ")}${dayTime(view.eta).slice(0, -3)}  ·  ${delay}`,
      );
    }
    if (panel.open && $("stats")) renderStats(view);
    ClockMotion.update({
      remaining: r,
      budget: view.budget,
      phase: timer.phase,
      skin: options.skin,
      effects: document.body.dataset.effects,
      level,
      action,
      delta,
      success:
        action === "finish" && timer.records.at(-1)?.overtimeSeconds === 0,
    });
  }
  function change(action, ...args) {
    if (timer[action](...args) === false) {
      toast(t("当前无法执行此操作|Action unavailable"));
      return false;
    }
    if (timer.isAgenda && ["editAgenda", "setAgenda"].includes(action))
      template = timer.items.map((i) => ({ ...i }));
    persist();
    if (["finish", "skip", "back", "undo"].includes(action))
      ClockMotion.outgoing();
    refresh(action, action === "adjust" ? args[0] : 0);
    return true;
  }
  function start() {
    if (
      options.skin === "classic" &&
      !active() &&
      !timer.isAgenda &&
      !commitClassic()
    )
      return;
    enableAudio();
    if (timer.phase === "finished")
      change(
        timer.isAgenda ? "setAgenda" : "setQuick",
        timer.isAgenda ? timer.items : current(),
      );
    change({ ready: "start", paused: "resume", running: "pause" }[timer.phase]);
  }
  function ask(message, callback) {
    text("question", t(message));
    confirmBox.showModal();
    $("yes").focus();
    $("cancel").onclick = () => confirmBox.close();
    $("yes").onclick = () => {
      confirmBox.close();
      callback();
    };
  }
  function finish() {
    const running = timer.phase === "running";
    if (!active()) return;
    if (running) change("pause");
    let confirmed = false;
    ask("结束本项并保存记录？|End this item and save the record?", () => {
      confirmed = true;
      change("finish");
    });
    confirmBox.addEventListener(
      "close",
      () => {
        if (!confirmed && running && timer.phase === "paused") change("resume");
      },
      { once: true },
    );
  }
  function adjust(n) {
    if (timer.view().budget + n > 59999 || timer.view().budget + n < 1)
      return toast(t("时长范围为 00:01 至 999:59|Use 00:01 to 999:59"));
    if (change("adjust", n) && options.skin !== "classic")
      ClockMotion.cue((n > 0 ? "+" : "−") + duration(n), true);
  }
  initGestures({
    getState: () => ({
      skin: options.skin,
      phase: timer.phase,
      isAgenda: timer.isAgenda,
      budget: timer.view().budget,
      locked: locked || panel.open || confirmBox.open,
      lang: options.lang,
      effects: document.body.dataset.effects,
    }),
    adjust,
    setDuration(seconds) {
      if (timer.phase !== "ready" || timer.isAgenda || locked) return;
      timer.setQuick({
        ...current(),
        minutes: Math.floor(seconds / 60),
        seconds: seconds % 60,
      });
      persist();
      refresh("scrub");
    },
  });
  $("start").onclick = start;
  $("finish").onclick = finish;
  $("less").onclick = () => adjust(-60);
  $("more").onclick = () => adjust(60);
  function button(parent, title, fn, cls = "", symbol = "") {
    const b = document.createElement("button");
    b.className = cls;
    b.title = t(title);
    b.setAttribute("aria-label", b.title);
    if (symbol) b.innerHTML = icon(symbol);
    else b.textContent = b.title;
    b.onclick = () => {
      try {
        fn();
      } catch (e) {
        error(e.message);
      }
    };
    parent.append(b);
    return b;
  }
  function error(msg) {
    if (panel.open) text("error", msg);
    else toast(msg);
  }
  function show(title, html, wide = false) {
    panel.classList.toggle("wide", wide);
    panel.querySelector("h2").textContent = t(title);
    content.innerHTML = html;
    actions.innerHTML = '<p id="error" role="alert"></p>';
    content.scrollTop = 0;
    content.ondrop = content.ondragover = content.ondragleave = null;
    if (!panel.open) panel.showModal();
  }
  function close() {
    panel.close();
  }
  $("close").onclick = close;
  panel.addEventListener("close", reveal);
  confirmBox.addEventListener("close", reveal);
  function save(fn, title = "保存|Save") {
    button(
      actions,
      title,
      () => {
        if (fn() !== false) close();
      },
      "primary",
    );
  }
  function field(id, title, value, type = "text", max = 999) {
    return `<label for="${id}">${t(title)}</label><input id="${id}" type="${type}" value="${esc(value)}" ${type === "number" ? `min="0" max="${max}" inputmode="numeric" required` : 'maxlength="120"'}>`;
  }
  function valid() {
    for (const el of content.querySelectorAll("input"))
      if (!el.reportValidity()) return false;
    return true;
  }
  function quick() {
    const item = timer.isAgenda ? { minutes: 10, seconds: 0 } : current();
    const budget =
      !timer.isAgenda && timer.phase === "ready"
        ? timer.view().budget
        : item.minutes * 60 + item.seconds;
    show(
      "设置计时|Set timer",
      field("name", "演讲者（选填）|Speaker (optional)", item.name) +
        field("title", "议题（选填）|Topic (optional)", item.title) +
        `<div class="row"><div>${field("minutes", "分钟|Minutes", Math.floor(budget / 60), "number")}</div><div>${field("seconds", "秒|Seconds", budget % 60, "number", 59)}</div></div><p class="wrap" id="presets"></p>`,
    );
    for (const n of [3, 5, 10, 15, 30])
      button($("presets"), `${n} 分|${n} min`, () => {
        $("minutes").value = n;
        $("seconds").value = 0;
      });
    save(() => {
      if (!valid()) return false;
      const minutes = +$("minutes").value,
        seconds = +$("seconds").value;
      if (!minutes && !seconds) {
        error(t("请设置大于 0 秒的时长|Set a duration above zero"));
        return false;
      }
      return change("setQuick", {
        name: $("name").value,
        title: $("title").value,
        minutes,
        seconds,
      });
    });
    $("minutes").focus();
    $("minutes").select();
  }
  $("timer").onclick = $("topic").onclick = () =>
    active() ? extra() : timer.isAgenda ? agenda() : quick();
  function download(kind, items, format) {
    const data = Files[kind](items, format, options.lang);
    const blob = new Blob([data], {
      type: format === "csv" ? "text/csv;charset=utf-8" : "application/json",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `TimeKeeper-${kind}-${Date.now()}.${format}`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  function exportsTo(parent, kind, items) {
    for (const f of ["csv", "json"])
      button(parent, `导出 ${f.toUpperCase()}|Export ${f.toUpperCase()}`, () =>
        download(kind, items(), f),
      );
  }
  function agenda() {
    const editing =
      timer.isAgenda &&
      timer.phase !== "finished" &&
      timer.meetingStart !== null;
    if (!timer.isAgenda && active()) {
      toast(
        t(
          "请先结束自由计时，再切换到会议议程|End the quick timer before switching to an agenda",
        ),
      );
      return;
    }
    const lockedRows = editing ? timer.lockedCount : 0;
    const empty = () => ({ title: "", name: "", minutes: 10, seconds: 0 });
    let draft = template.length ? template.map((i) => ({ ...i })) : [empty()];
    show(
      "会议议程|Meeting agenda",
      `<div class="wrap" id="tools"></div><input id="file" type="file" accept=".csv,.json" hidden><p>${t(editing ? "当前及已进行的议程已锁定，可编辑后续安排。导入将追加到末尾。|Current and past items are protected. Imports append to this agenda." : "讲者、议题至少填写一项。可拖入 CSV 或 JSON 文件。|Enter a speaker or topic. Drop a CSV or JSON file here.")}</p><div id="entries"></div><div class="between"><button id="add">${t("＋ 添加议程|＋ Add item")}</button><small id="sum"></small></div>`,
      true,
    );
    const entries = $("entries");
    let drag = -1;
    function total() {
      text(
        "sum",
        t("合计 |Total ") +
          duration(
            draft.reduce((s, i) => s + (i.minutes * 60 + +i.seconds || 0), 0),
          ),
      );
    }
    function move(from, to) {
      if (from < lockedRows || to < lockedRows || to >= draft.length) return;
      draft.splice(to, 0, draft.splice(from, 1)[0]);
      render();
    }
    function render() {
      entries.replaceChildren();
      error("");
      total();
      draft.forEach((item, i) => {
        const row = document.createElement("div"),
          fixed = i < lockedRows;
        row.className =
          "entry" + (editing && i === timer.index ? " active" : "");
        row.innerHTML = `<span>${pad(i + 1)}</span>`;
        for (const [key, title] of [
          ["title", "议题|Topic"],
          ["name", "讲者|Speaker"],
          ["minutes", "分|Min"],
          ["seconds", "秒|Sec"],
        ]) {
          const input = document.createElement("input");
          input.placeholder = t(title);
          input.title = t(title);
          input.setAttribute("aria-label", `${i + 1} ${t(title)}`);
          const numeric = ["minutes", "seconds"].includes(key);
          if (numeric) {
            input.type = "number";
            input.inputMode = "numeric";
            input.min = 0;
            input.max = key === "minutes" ? 999 : 59;
            input.required = true;
          } else input.maxLength = 120;
          input.value = item[key];
          input.disabled = fixed;
          input.oninput = () => {
            item[key] = numeric ? input.valueAsNumber : input.value;
            total();
          };
          if (numeric) {
            const box = document.createElement("label");
            box.className = "unit";
            box.append(input, document.createTextNode(t(title)));
            row.append(box);
          } else row.append(input);
        }
        const controls = document.createElement("div");
        controls.className = "wrap";
        row.append(controls);
        if (!fixed) {
          row.draggable = true;
          row.ondragstart = (e) => {
            drag = i;
            e.dataTransfer.setData("text/plain", String(i));
          };
          row.ondragend = () => (drag = -1);
          row.ondragover = (e) => e.preventDefault();
          row.ondrop = (e) => {
            if (drag >= 0) {
              e.preventDefault();
              move(drag, i);
              drag = -1;
            }
          };
          button(
            controls,
            "上移|Move up",
            () => move(i, i - 1),
            "",
            "up",
          ).disabled = i === lockedRows;
          button(
            controls,
            "下移|Move down",
            () => move(i, i + 1),
            "",
            "down",
          ).disabled = i === draft.length - 1;
          button(
            controls,
            "移除|Remove",
            () => {
              draft.splice(i, 1);
              render();
            },
            "danger",
            "trash",
          );
        } else controls.innerHTML = icon("lock");
        entries.append(row);
      });
    }
    const file = $("file");
    let reading = false;
    async function load(f) {
      if (!f || reading) return;
      reading = true;
      try {
        const rows = Files.parseBytes(
          await f.arrayBuffer(),
          f.name.split(".").pop().toLowerCase(),
          options.lang,
        );
        if (!panel.open || !file.isConnected) return;
        if (editing) draft.push(...rows.map(({ id, ...item }) => item));
        else draft = rows;
        render();
      } catch (e) {
        if (file.isConnected) error(e.message);
      } finally {
        reading = false;
        file.value = "";
      }
    }
    file.onchange = () => load(file.files[0]);
    content.ondragover = (e) => e.preventDefault();
    content.ondrop = (e) => {
      e.preventDefault();
      load(e.dataTransfer.files[0]);
    };
    button($("tools"), "导入|Import", () => file.click());
    exportsTo($("tools"), "agenda", () => draft);
    button(
      $("tools"),
      editing ? "清空后续|Clear future" : "清空|Clear",
      () =>
        ask("清空可编辑的议程项？|Clear all editable items?", () => {
          draft.splice(lockedRows);
          render();
        }),
      "danger",
    );
    $("add").onclick = () => {
      draft.push(empty());
      render();
      entries.lastChild.querySelector("input").focus();
    };
    if (!active() && timer.isAgenda)
      button(actions, "自由计时|Quick timer", () => {
        if (editing)
          ask(
            "退出本场会议？已保存的发言记录会保留。|Leave meeting? Saved records will be kept.",
            () => {
              change("setQuick", { minutes: 10 });
              close();
            },
          );
        else quick();
      });
    save(
      () => {
        if (reading || !valid()) return false;
        if (!draft.length && !editing) {
          template = [];
          return change("setQuick", { minutes: 10 });
        }
        const list = Files.parse(JSON.stringify(draft), "json", options.lang);
        return change(editing ? "editAgenda" : "setAgenda", list);
      },
      editing ? "保存后续安排|Save changes" : "保存并应用|Apply",
    );
    render();
  }
  $("agenda").onclick = agenda;
  function removeRecord(id) {
    ask(
      id == null
        ? "永久清空所有发言记录？|Permanently clear all records?"
        : "删除这条发言记录？|Delete this record?",
      () => {
        timer.records =
          id == null ? [] : timer.records.filter((r) => r.id !== id);
        persist();
        if (options.skin === "classic") classicRecords();
        if (panel.open) history();
      },
    );
  }
  function classicRecords() {
    const rows = $("classicRows");
    rows.replaceChildren();
    timer.records.forEach((r, i) => {
      const row = document.createElement("div");
      row.className = "classicRow";
      const name =
        [r.title, r.speakerName].filter(Boolean).join(" · ") ||
        t("未命名|Unnamed");
      const result = r.overtimeSeconds
        ? t("超时 |Over ") + duration(r.overtimeSeconds)
        : t("准时完成|On time");
      const span = document.createElement("span");
      span.textContent = `${name} [${i + 1}] · ${t("时长 |Duration ")}${duration(r.totalTime)} · ${result}`;
      row.append(span);
      const del = button(row, "删除记录|Delete record", () =>
        removeRecord(r.id),
      );
      del.textContent = "×";
      rows.append(row);
    });
    rows.scrollTop = rows.scrollHeight;
    $("classicClear").disabled = $("classicExport").disabled =
      !timer.records.length;
  }
  $("classicClear").onclick = () => removeRecord(null);
  $("classicExport").onclick = () => {
    show(
      "导出演讲记录|Export records",
      '<div id="formats" class="wrap"></div>',
    );
    exportsTo($("formats"), "records", () => timer.records);
  };
  function refreshClassic() {
    const item = current();
    const budget =
      timer.phase === "finished"
        ? item.minutes * 60 + item.seconds
        : timer.view().budget;
    $("classicName").value = timer.isAgenda
      ? [item.title, item.name].filter(Boolean).join(" · ")
      : item.name;
    $("classicName").title = $("classicName").value;
    $("classicMin").value = Math.floor(budget / 60);
    $("classicSec").value = pad(budget % 60);
    for (const input of $("classicInputs").querySelectorAll("input"))
      input.disabled = active() || timer.isAgenda;
    classicRecords();
  }
  function commitClassic(report = true) {
    if (active() || timer.isAgenda || options.skin !== "classic") return true;
    const min = $("classicMin"),
      sec = $("classicSec");
    const minutes = min.valueAsNumber,
      seconds = sec.valueAsNumber,
      name = $("classicName").value.trim();
    if (!min.validity.valid || !sec.validity.valid || minutes + seconds === 0) {
      if (report)
        toast(t("请设置 00:01 至 999:59 的有效时长|Use 00:01 to 999:59"));
      return false;
    }
    const item = current();
    const budget =
      timer.phase === "finished"
        ? item.minutes * 60 + item.seconds
        : timer.view().budget;
    if (name !== item.name || minutes * 60 + seconds !== budget) {
      return change("setQuick", { name, title: item.title, minutes, seconds });
    }
    return true;
  }
  $("classicInputs").addEventListener("change", () => commitClassic(false));
  function history() {
    show(
      "演讲记录|History",
      '<div class="wrap" id="tools"></div><div id="records"></div>',
      true,
    );
    if (!timer.records.length) {
      $("records").textContent = t("暂无记录|No records yet");
      return;
    }
    exportsTo($("tools"), "records", () => timer.records);
    button(
      $("tools"),
      "清空记录|Clear all",
      () => removeRecord(null),
      "danger",
    );
    for (const r of [...timer.records].reverse()) {
      const row = document.createElement("div");
      row.className = "record between";
      const name =
        [r.title, r.speakerName].filter(Boolean).join(" · ") ||
        t("自由计时|Quick timer");
      const parts = [
        new Date(r.timestamp).toLocaleString(
          options.lang === "en" ? "en-US" : "zh-CN",
        ),
      ];
      if (r.plannedSeconds != null)
        parts.push(t("计划 |Planned ") + duration(r.plannedSeconds));
      if (r.adjustedSeconds != null && r.adjustedSeconds !== r.plannedSeconds)
        parts.push(t("调整后 |Adjusted ") + duration(r.adjustedSeconds));
      parts.push(t("实际 |Actual ") + duration(r.totalTime));
      if (r.overtimeSeconds > 0)
        parts.push(t("超时 |Over ") + duration(r.overtimeSeconds));
      row.innerHTML = `<div><b>${esc(name)}</b><small>${esc(parts.join(" · "))}</small></div>`;
      button(
        row,
        "删除记录|Delete record",
        () => removeRecord(r.id),
        "danger icon",
        "trash",
      );
      $("records").append(row);
    }
  }
  $("history").onclick = history;
  function renderStats(v) {
    const end = timer.endedAt ?? Date.now();
    const values = [
      duration(v.total),
      duration(Math.floor((end - (timer.meetingStart ?? end)) / 1000)),
      dayTime(v.eta),
      (v.delay > 0 ? "+" : v.delay < 0 ? "−" : "") + duration(v.delay),
    ];
    values.forEach((value, i) => text("stat" + i, value));
  }
  function extra() {
    show(
      "时间管理|Timing",
      `<div class="stats" id="stats">${["计划总时长|Planned total", "已用时间|Elapsed", timer.phase === "finished" ? "结束时间|Ended" : "预计结束|Projected end", "预计偏差|Schedule drift"].map((title, i) => `<div><small>${t(title)}</small><b id="stat${i}"></b></div>`).join("")}</div><p>${t("按首项开始时间计算，含暂停和换场。时长以分、秒显示。|Includes pauses and transitions since the first start. Durations in min:sec.")}</p><div id="adjust" class="wrap"></div><p class="wrap" id="jump"></p>`,
    );
    renderStats(timer.view());
    if (active()) {
      const reminders = document.createElement("div");
      reminders.className = "wrap";
      reminders.id = "reminders";
      content.append(reminders);
      for (const label of [
        "请注意时间|Watch the time",
        "请进入总结|Please summarize",
        "请准备结束|Please wrap up",
      ])
        button(reminders, label, () => {
          close();
          ClockMotion.cue(t(label));
        });
    }
    if (timer.phase !== "finished")
      for (const n of [-5, -1, 1, 5])
        button(
          $("adjust"),
          `${n > 0 ? "+" : ""}${n} 分|${n > 0 ? "+" : ""}${n} min`,
          () => {
            adjust(n * 60);
            close();
          },
        ).disabled =
          timer.view().budget + n * 60 < 1 ||
          timer.view().budget + n * 60 > 59999;
    if (timer.isAgenda) {
      if (timer.phase === "ready" && timer.index > 0)
        button($("jump"), "上一项|Previous", () => {
          change("back");
          close();
        });
      if (timer.phase !== "finished")
        button($("jump"), "跳过本项|Skip", () =>
          ask(
            "跳过本项？本次计时不会保存。|Skip this item without saving a record?",
            () => {
              change("skip");
              close();
            },
          ),
        );
      button($("jump"), "编辑议程|Edit agenda", agenda);
    }
    if (timer.canUndo)
      button($("jump"), "撤销上一步|Undo last step", () => {
        change("undo");
        close();
      });
  }
  $("summary").onclick = $("extra").onclick = extra;
  function settings() {
    const selected = (name) =>
      content.querySelector(`input[name="${name}"]:checked`).value;
    const choices = (id, label, items) =>
      `<fieldset class="choices" id="${id}"><legend>${t(label)}</legend><div>${Object.entries(
        items,
      )
        .map(([value, title]) => {
          const [name, detail] = t(title).split(" · ");
          const symbol =
            id === "theme" ? icon(value === "light" ? "sun" : "moon") : "";
          return `<label><input type="radio" name="${id}" value="${value}" ${options[id] === value ? "checked" : ""}><span>${symbol}${name}</span>${detail ? `<small>${detail}</small>` : ""}</label>`;
        })
        .join("")}</div></fieldset>`;
    const toggle = (id, label) =>
      `<label class="switchBlock">${t(label)}<input type="checkbox" role="switch" id="${id}" ${options[id] ? "checked" : ""}></label>`;
    const presets = { short: [30, 10], standard: [120, 30], long: [300, 60] };
    show(
      "设置|Settings",
      `<fieldset class="skins"><legend>${t("主题皮肤|Skin")}</legend>${[
        ["classic", "经典|Classic"],
        ["orbit", "星穹|Orbit"],
        ["anime", "二次元|Anime"],
        ["winter", "冬季|Winter"],
      ]
        .map(
          ([id, name]) =>
            `<label><div class="sample ${id}" aria-hidden="true">10:00</div><span><input type="radio" name="skin" value="${id}" ${options.skin === id ? "checked" : ""}>${t(name)}</span></label>`,
        )
        .join("")}</fieldset>
      <small id="skinHint"></small>` +
        choices("theme", "显示模式|Appearance", {
          dark: "深色|Dark",
          light: "浅色|Light",
        }) +
        choices("preset", "提醒时间|Alerts", {
          short: "短发言 · 30 秒 / 10 秒|Short · 30s / 10s",
          standard: "标准 · 2 分 / 30 秒|Standard · 2m / 30s",
          long: "长汇报 · 5 分 / 1 分|Long · 5m / 1m",
          custom: "自定义|Custom",
        }) +
        `<div class="row" id="custom"><div>${field("warn", "黄色提醒（秒）|Yellow (s)", options.warn, "number", 59999)}</div><div>${field("urgent", "橙色提醒（秒）|Orange (s)", options.urgent, "number", 59999)}</div></div>` +
        choices("effects", "整体动效|Visual effects", {
          full: "完整|Full",
          soft: "克制|Subtle",
          off: "关闭|Off",
        }) +
        choices("motion", "提醒动效|Animation", {
          soft: "柔和呼吸|Gentle pulse",
          strong: "持续闪烁|Continuous flash",
          none: "仅变色|Color only",
        }) +
        `<div class="switches">` +
        toggle("sound", "提示音|Chime") +
        toggle("preview", "显示下一项|Show next item") +
        `</div>` +
        choices("lang", "语言 / Language", { zh: "简体中文", en: "English" }),
    );

    function describeSkin() {
      const classic = selected("skin") === "classic";
      text(
        "skinHint",
        t(
          classic
            ? "经典会在主屏显示演讲记录。锁定可隐藏记录。|Classic shows records on screen. Lock to hide them."
            : "开始后自动隐藏控件，移动鼠标或轻触空白处恢复。|Controls fade while running. Move or tap to restore.",
        ),
      );
      $("preview").parentElement.hidden = classic;
      $("effects").hidden = classic;
      $("motion").hidden = !classic && selected("effects") === "off";
    }
    content.querySelector(".skins").onchange = describeSkin;
    $("effects").onchange = describeSkin;
    describeSkin();
    $("preview").checked = options.next;
    $("preset").onchange = () =>
      ($("custom").hidden = selected("preset") !== "custom");
    $("preset").onchange();
    save(() => {
      const preset = selected("preset");
      const [warn, urgent] = presets[preset] || [
        +$("warn").value,
        +$("urgent").value,
      ];
      if (preset === "custom" && (!valid() || warn <= urgent || urgent < 1)) {
        error(
          t(
            "黄色提醒应早于橙色提醒，且都大于零|Yellow must be earlier than orange. Both must be positive.",
          ),
        );
        return false;
      }
      const oldSkin = options.skin,
        oldTheme = options.theme;
      options = {
        preset,
        warn,
        urgent,
        lang: selected("lang"),
        theme: selected("theme"),
        skin: selected("skin"),
        motion: selected("motion"),
        effects: selected("effects"),
        sound: $("sound").checked,
        next: $("preview").checked,
      };
      enableAudio();
      persist();
      const commit = () => {
        localize();
        refresh();
      };
      if (oldSkin !== options.skin || oldTheme !== options.theme) {
        close();
        ClockMotion.appearance(options, commit);
        return false;
      }
      commit();
    });
  }
  $("settings").onclick = settings;
  function shortcuts() {
    show(
      "快捷键|Shortcuts",
      [
        ["Space", "开始 / 暂停 / 继续|Start / Pause / Resume"],
        ["Enter", "结束计时 / 确认|End / Confirm"],
        ["+ / −", "增减一分钟|Adjust one minute"],
        ["R", "请注意时间|Watch the time"],
        ["F", "切换全屏|Fullscreen"],
        ["L", "锁定 / 解锁|Lock / Unlock"],
        ["A", "会议议程|Agenda"],
        ["Esc", "关闭弹窗 / 取消|Close / Cancel"],
        ["?", "快捷键|Shortcuts"],
      ]
        .map(
          ([key, cmd]) =>
            `<div class="between">${t(cmd)}<kbd>${key}</kbd></div>`,
        )
        .join(""),
    );
  }
  $("keys").onclick = shortcuts;
  function setLock(value) {
    locked = value;
    document.body.classList.toggle("locked", value);
    $("unlock").hidden = !value;
    for (const el of document.querySelectorAll(
      "header,main,.dock,footer,#classicHistory",
    ))
      el.inert = value;
    reveal();
  }
  $("lock").onclick = () => setLock(true);
  let hold;
  $("unlock").onpointerdown = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    hold = setTimeout(() => setLock(false), 900);
  };
  $("unlock").onpointercancel = $("unlock").onpointerup = () =>
    clearTimeout(hold);
  $("unlock").oncontextmenu = (e) => e.preventDefault();
  $("unlock").onclick = (e) => {
    if (e.detail === 0) setLock(false);
  };
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
    if ($("classicInputs").contains(e.target)) {
      if (e.key === "Enter" && !e.repeat) {
        e.preventDefault();
        start();
      }
      return;
    }
    if (e.key === "Enter" && e.target.closest("a[href]")) return;
    if (e.repeat) {
      if ([" ", "Enter"].includes(e.key)) e.preventDefault();
      return;
    }
    const k = e.key.toLowerCase();
    if (confirmBox.open) {
      if (k === "enter" && e.target !== $("cancel")) {
        e.preventDefault();
        $("yes").click();
      }
      return;
    }
    if (panel.open) {
      if (
        k === "enter" &&
        e.target.tagName === "INPUT" &&
        ["number", "text"].includes(e.target.type)
      ) {
        e.preventDefault();
        actions.querySelector(".primary")?.click();
      }
      return;
    }
    if (k === "l" && timer.phase !== "finished") {
      setLock(!locked);
      return;
    }
    if (locked) return;
    if (
      document.activeElement?.matches("button:focus-visible") &&
      ["enter", " "].includes(k) &&
      document.activeElement !== $("start")
    )
      return;
    const fn = {
      " ": start,
      enter: finish,
      "+": () => adjust(60),
      "=": () => adjust(60),
      "-": () => adjust(-60),
      r: () => {
        if (active()) ClockMotion.cue(t("请注意时间|Watch the time"));
      },
      f: fullscreen,
      a: agenda,
      "?": shortcuts,
    }[k];
    if (fn) {
      e.preventDefault();
      fn();
    }
  });
  document.addEventListener("visibilitychange", () => {
    update();
    keepAwake();
    reveal();
  });
  window.addEventListener("pageshow", () => {
    keepAwake();
    update();
  });
  ClockMotion.reduced.addEventListener("change", () => {
    ClockMotion.configure(options);
    update();
  });
  localize();
  refresh();
  persist();
  setInterval(update, 200);
})();
