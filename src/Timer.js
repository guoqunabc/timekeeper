// Pure meeting clock. The host owns rendering, scheduling and persistence.
(function () {
  "use strict";

  const id = () =>
    globalThis.crypto?.randomUUID?.() ??
    `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const seconds = (item) => item.minutes * 60 + item.seconds;
  const copy = (value) => JSON.parse(JSON.stringify(value));
  const active = (phase) => phase === "running" || phase === "paused";
  const text = (value) => String(value ?? "").trim();
  const validDuration = (n) =>
    Number.isSafeInteger(n) && n > 0 && Number.isSafeInteger(n * 1000);

  function normalize(items, agenda) {
    if (
      !Array.isArray(items) ||
      !items.length ||
      (!agenda && items.length !== 1)
    ) {
      throw new TypeError("Expected a nonempty agenda or one quick timer");
    }
    const ids = new Set();
    return items.map((raw) => {
      const item = {
        id: raw.id ?? id(),
        name: text(raw.name),
        title: text(raw.title),
        minutes: Number(raw.minutes ?? 0),
        seconds: Number(raw.seconds ?? 0),
      };
      if (
        (agenda && !item.name && !item.title) ||
        !text(item.id) ||
        ids.has(item.id) ||
        !Number.isInteger(item.minutes) ||
        item.minutes < 0 ||
        !Number.isInteger(item.seconds) ||
        item.seconds < 0 ||
        item.seconds >= 60 ||
        !validDuration(seconds(item))
      )
        throw new RangeError("Invalid timer item");
      ids.add(item.id);
      return item;
    });
  }

  function clock(index) {
    return {
      index,
      phase: "ready",
      startedAt: null,
      pausedAt: null,
      pausedMs: 0,
      adjustment: 0,
      endedAt: null,
    };
  }

  class Timer {
    constructor(snapshot = null) {
      if (snapshot === null) {
        this.records = [];
        this.setQuick({ minutes: 10 });
        return;
      }
      const s = copy(snapshot);
      const items = normalize(s.items, s.isAgenda);
      if (
        !Number.isInteger(s.index) ||
        !items[s.index] ||
        !Array.isArray(s.records) ||
        !["ready", "running", "paused", "finished"].includes(s.phase) ||
        !validDuration(seconds(items[s.index]) + s.adjustment) ||
        (active(s.phase) && !Number.isFinite(s.startedAt)) ||
        (s.phase === "paused" && !Number.isFinite(s.pausedAt)) ||
        (s.phase === "finished" && !Number.isFinite(s.endedAt))
      ) {
        throw new TypeError("Invalid timer snapshot");
      }
      this.items = items;
      this.records = s.records;
      this.meetingId = s.meetingId;
      this.meetingStart = s.meetingStart;
      this.isAgenda = s.isAgenda;
      this._locked = s.locked;
      this._undo = s.undo;
      for (const key of Object.keys(clock(0))) this[key] = s[key];
    }

    _newMeeting(items, agenda) {
      if (active(this.phase)) return false;
      this.items = normalize(items, agenda);
      this.isAgenda = agenda;
      this.meetingId = id();
      this.meetingStart = null;
      this._locked = 0;
      this._undo = null;
      Object.assign(this, clock(0));
      return true;
    }

    setQuick(item) {
      return this._newMeeting([item], false);
    }
    setAgenda(items) {
      return this._newMeeting(items, true);
    }

    get lockedCount() {
      if (!this.isAgenda) return 0;
      return Math.max(
        this._locked,
        this.meetingStart === null ? 0 : this.index + 1,
      );
    }

    get canUndo() {
      return Boolean(this._undo) && !active(this.phase);
    }

    // Accept a full list. Once underway, only the unvisited suffix is editable.
    editAgenda(items) {
      if (!this.isAgenda || this.phase === "finished" || !Array.isArray(items))
        return false;
      const count = this.lockedCount;
      if (items.length < count) return false;
      const next = normalize(
        items.map((item, i) => ({
          ...item,
          id: item.id ?? (i < count ? this.items[i].id : undefined),
        })),
        true,
      );
      for (let i = 0; i < count; i++) {
        if (
          Object.keys(next[i]).some(
            (key) => next[i][key] !== this.items[i][key],
          )
        )
          return false;
      }
      this.items = next;
      return true;
    }

    start() {
      if (this.phase !== "ready") return false;
      this.startedAt = Date.now();
      this.meetingStart ??= this.startedAt;
      this.phase = "running";
      this._locked = Math.max(this._locked, this.index + 1);
      this._undo = null;
      return true;
    }

    pause() {
      if (this.phase !== "running") return false;
      this.pausedAt = Date.now();
      this.phase = "paused";
      return true;
    }

    resume() {
      if (this.phase !== "paused") return false;
      this.pausedMs += Math.max(0, Date.now() - this.pausedAt);
      this.pausedAt = null;
      this.phase = "running";
      return true;
    }

    adjust(deltaSeconds) {
      if (
        this.phase === "finished" ||
        !Number.isSafeInteger(deltaSeconds) ||
        !validDuration(
          seconds(this.items[this.index]) + this.adjustment + deltaSeconds,
        )
      )
        return false;
      this.adjustment += deltaSeconds;
      return true;
    }

    _times(now) {
      const paused =
        this.pausedMs +
        (this.phase === "paused" ? Math.max(0, now - this.pausedAt) : 0);
      const elapsed = active(this.phase)
        ? Math.max(0, now - this.startedAt - paused)
        : 0;
      return { elapsed, paused };
    }

    view() {
      const now = Date.now();
      const total = this.items.reduce((sum, item) => sum + seconds(item), 0);
      const finished = this.phase === "finished";
      const budget = finished
        ? 0
        : seconds(this.items[this.index]) + this.adjustment;
      const elapsedMs = this._times(now).elapsed;
      const elapsed = Math.floor(elapsedMs / 1000);
      const future = this.items
        .slice(this.index + 1)
        .reduce((sum, item) => sum + seconds(item), 0);
      // Keep millisecond precision until the final projection, including idle gaps.
      const eta = finished
        ? this.endedAt
        : now + Math.max(0, budget * 1000 - elapsedMs) + future * 1000;
      const delay =
        Math.trunc((eta - (this.meetingStart ?? this.endedAt ?? now)) / 1000) -
        total;
      return {
        remaining: budget - elapsed,
        elapsed,
        budget,
        delay,
        eta,
        total,
      };
    }

    _checkpoint(now, recordId = null) {
      this._undo = {
        ...clock(this.index),
        phase: active(this.phase) ? "paused" : this.phase,
        startedAt: this.startedAt,
        pausedAt: this.pausedAt ?? (active(this.phase) ? now : null),
        pausedMs: this.pausedMs,
        adjustment: this.adjustment,
        endedAt: this.endedAt,
        locked: this._locked,
        meetingStart: this.meetingStart,
        recordId,
      };
    }

    _advance(now) {
      this.meetingStart ??= now;
      this._locked = Math.max(this._locked, this.index + 1);
      if (this.index + 1 < this.items.length)
        Object.assign(this, clock(this.index + 1));
      else
        Object.assign(this, clock(this.index), {
          phase: "finished",
          endedAt: now,
        });
      return true;
    }

    finish() {
      if (!active(this.phase)) return false;
      const now = Date.now();
      const item = this.items[this.index];
      const { elapsed, paused } = this._times(now);
      const plannedSeconds = seconds(item);
      const adjustedSeconds = plannedSeconds + this.adjustment;
      const totalTime = Math.floor(elapsed / 1000);
      const record = {
        id: id(),
        speakerName: item.name,
        title: item.title,
        plannedSeconds,
        adjustedSeconds,
        totalTime,
        overtimeSeconds: Math.max(0, totalTime - adjustedSeconds),
        pausedSeconds: Math.floor(paused / 1000),
        timestamp: new Date(now).toISOString(),
        meetingId: this.meetingId,
      };
      this._checkpoint(now, record.id);
      this.records.push(record);
      return this._advance(now);
    }

    skip() {
      if (this.phase === "finished") return false;
      const now = Date.now();
      this._checkpoint(now);
      return this._advance(now);
    }

    back() {
      if (this.phase !== "ready" || !this.index) return false;
      this._checkpoint(Date.now());
      Object.assign(this, clock(this.index - 1));
      return true;
    }

    undo() {
      if (!this.canUndo) return false;
      const { recordId, locked, meetingStart, ...previous } = this._undo;
      if (recordId !== null)
        this.records = this.records.filter((r) => r.id !== recordId);
      Object.assign(this, previous);
      this.meetingStart = meetingStart;
      this._locked = locked;
      this._undo = null;
      return true;
    }

    snapshot() {
      const state = {
        items: this.items,
        records: this.records,
        meetingId: this.meetingId,
        meetingStart: this.meetingStart,
        isAgenda: this.isAgenda,
        locked: this._locked,
        undo: this._undo,
      };
      for (const key of Object.keys(clock(0))) state[key] = this[key];
      return copy(state);
    }

    static legacy(records, agenda, state) {
      const timer = new Timer();
      const now = Date.now();
      const parse = (value) => {
        if (typeof value !== "string") return value;
        try {
          return JSON.parse(value);
        } catch {
          return null;
        }
      };
      records = parse(records);
      agenda = parse(agenda);
      state = parse(state);
      if (state && now - state.timestamp > 12 * 3600000) state = null;
      const integer = (value) => Math.max(0, Math.floor(Number(value) || 0));
      timer.records = (Array.isArray(records) ? records : [])
        .filter(Boolean)
        .map((r) => {
          const totalTime = integer(r.totalTime);
          const overtimeSeconds = integer(r.overtimeSeconds);
          // Old records did not store the budget. Early finishes only give a lower bound.
          const plannedSeconds =
            r.plannedSeconds ??
            (overtimeSeconds > 0
              ? Math.max(0, totalTime - overtimeSeconds)
              : null);
          const timestamp =
            typeof r.timestamp === "string"
              ? r.timestamp.replace(
                  /(上午|下午)\s*(\d{1,2}):/,
                  (_, period, hour) =>
                    `${(Number(hour) % 12) + (period === "下午" ? 12 : 0)}:`,
                )
              : r.timestamp;
          const date = new Date(timestamp);
          return {
            id: r.id ?? id(),
            speakerName: text(r.speakerName),
            title: text(r.title),
            plannedSeconds,
            adjustedSeconds: r.adjustedSeconds ?? plannedSeconds,
            totalTime,
            overtimeSeconds,
            pausedSeconds: r.pausedSeconds ?? null,
            meetingId: r.meetingId ?? "legacy",
            timestamp: (Number.isFinite(date.getTime())
              ? date
              : new Date(now)
            ).toISOString(),
          };
        });
      const list = [];
      let index = 0;
      if (Array.isArray(agenda) && state?.isAgendaMode !== false) {
        agenda.forEach((item, i) => {
          try {
            const [valid] = normalize([item], true);
            if (i === state?.currentSpeakerIndex) index = list.length;
            list.push(valid);
          } catch {
            /* Ignore invalid rows from the old editor. */
          }
        });
      }
      if (list.length) timer.setAgenda(list);
      timer.index = index;
      const current = timer.items[index];
      const running = state?.isRunning && Number.isFinite(state.startTime);
      const paused =
        !running &&
        Number.isFinite(state?.pauseTime) &&
        Number.isFinite(state?.startTime);
      const input = integer(state?.minutes) * 60 + integer(state?.seconds);
      const duration =
        (running || paused) && validDuration(state.initialTime)
          ? state.initialTime
          : input;
      if (state) {
        current.name =
          text(state.speakerName ?? current.name) ||
          (current.title ? "" : current.name);
        if (validDuration(duration)) {
          current.minutes = Math.floor(duration / 60);
          current.seconds = duration % 60;
        }
      }
      if (running || paused) {
        timer.phase = running ? "running" : "paused";
        timer.startedAt = state.startTime;
        timer.pausedAt = paused ? state.pauseTime : null;
        const prior = list
          .slice(0, index)
          .reduce((sum, item) => sum + seconds(item), 0);
        timer.meetingStart = state.startTime - prior * 1000;
        timer._locked = index + 1;
      } else timer._locked = index;
      return timer.snapshot();
    }
  }

  if (typeof window !== "undefined") window.Timer = Timer;
  if (typeof module !== "undefined" && module.exports) module.exports = Timer;
})();
