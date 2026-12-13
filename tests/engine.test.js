"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const Timer = require("../src/Timer.js");

const agenda = [
  { name: "A", minutes: 1 },
  { title: "Discussion", minutes: 5 },
];
const restore = (timer) =>
  new Timer(JSON.parse(JSON.stringify(timer.snapshot())));
function setup(t) {
  let now = 0;
  t.mock.method(Date, "now", () => now);
  const timer = new Timer();
  timer.setAgenda(agenda);
  return {
    timer,
    tick: (ms) => {
      now += ms;
    },
  };
}

test("plain script and CommonJS need no DOM, storage or scheduler", () => {
  const window = {};
  vm.runInNewContext(
    fs.readFileSync(require.resolve("../src/Timer.js"), "utf8"),
    { window },
  );
  assert.equal(new window.Timer().view().remaining, 600);
  const timer = new Timer(Timer.legacy());
  assert.equal(timer.isAgenda, false);
  assert.equal(timer.meetingStart, null);
  assert.equal(timer.items[0].name, "");
  assert.equal(timer.view().budget, 600);
});

test("finish advances synchronously and the next start uses the next budget", (t) => {
  const { timer, tick } = setup(t);
  timer.start();
  tick(10000);
  timer.finish();
  assert.equal(timer.index, 1);
  assert.equal(timer.phase, "ready");
  assert.equal(timer.view().remaining, 300);
  assert.equal(timer.finish(), false);
  timer.start();
  tick(70000);
  timer.finish();
  assert.equal(timer.phase, "finished");
  assert.equal(timer.start(), false);
  assert.deepEqual(timer.records[1], {
    id: timer.records[1].id,
    speakerName: "",
    title: "Discussion",
    plannedSeconds: 300,
    adjustedSeconds: 300,
    totalTime: 70,
    overtimeSeconds: 0,
    pausedSeconds: 0,
    timestamp: new Date(80000).toISOString(),
    meetingId: timer.meetingId,
  });
  assert.notEqual(timer.records[0].id, timer.records[1].id);
  const final = timer.view();
  tick(99999);
  assert.deepEqual(restore(timer).view(), final);
  assert.equal(final.delay, -280);
  const old = timer.meetingId;
  timer.setQuick({ seconds: 30 });
  assert.notEqual(timer.meetingId, old);
  assert.equal(timer.records.length, 2);
  assert.equal(timer.meetingStart, null);
});

test("running and paused refresh preserve fractions, adjustments, overtime and gaps", (t) => {
  const { timer, tick } = setup(t);
  timer.start();
  timer.adjust(5);
  tick(1250);
  timer.pause();
  tick(4000);
  const paused = restore(timer);
  assert.deepEqual(paused.view(), {
    remaining: 64,
    elapsed: 1,
    budget: 65,
    total: 360,
    delay: 9,
    eta: 369000,
  });
  paused.resume();
  tick(63750);
  assert.equal(paused.view().remaining, 0);
  const snapshot = paused.snapshot();
  tick(3000);
  const running = new Timer(snapshot);
  assert.equal(running.view().remaining, -3);
  assert.equal(running.view().delay, 12);
  running.adjust(4);
  assert.equal(running.view().remaining, 1);
  running.adjust(-5);
  running.pause();
  tick(2000);
  running.finish();
  assert.equal(running.records[0].adjustedSeconds, 64);
  assert.equal(running.records[0].totalTime, 68);
  assert.equal(running.records[0].pausedSeconds, 6);
  assert.equal(running.records[0].overtimeSeconds, 4);
  tick(7000);
  assert.equal(restore(running).view().delay, 21);
});

test("reset, navigation and invalid transitions cannot discard an active timer", (t) => {
  const { timer } = setup(t);
  assert.equal(timer.pause(), false);
  assert.equal(timer.resume(), false);
  assert.equal(timer.back(), false);
  timer.start();
  for (const phase of ["running", "paused"]) {
    if (phase === "paused") timer.pause();
    const before = timer.snapshot();
    assert.equal(timer.start(), false);
    assert.equal(timer.back(), false);
    assert.equal(timer.undo(), false);
    assert.equal(timer.setQuick({ seconds: 5 }), false);
    assert.equal(timer.setAgenda(agenda), false);
    assert.equal(timer.adjust(-60), false);
    assert.equal(timer.adjust(0.5), false);
    assert.deepEqual(timer.snapshot(), before);
  }
});

test("only upcoming items are editable; snapshots are detached", (t) => {
  const { timer } = setup(t);
  timer.start();
  const snapshot = timer.snapshot();
  snapshot.items[0].name = "changed";
  assert.equal(timer.editAgenda(snapshot.items), false);
  assert.equal(timer.items[0].name, "A");
  const next = [...timer.items, { title: "Q&A", seconds: 45 }];
  assert.equal(timer.editAgenda(next), true);
  next[2].seconds = 1;
  assert.equal(timer.view().total, 405);
  timer.finish();
  assert.equal(timer.editAgenda([timer.items[0]]), false);
  assert.equal(timer.editAgenda([agenda[1], agenda[0]]), false);
  assert.equal(timer.editAgenda(agenda), true);
  assert.equal(timer.view().total, 360);
});

test("undo finish after refresh removes just its record and counts undo wait as pause", (t) => {
  const { timer, tick } = setup(t);
  timer.start();
  tick(1000);
  timer.finish();
  timer.start();
  timer.adjust(-30);
  tick(5000);
  timer.finish();
  tick(8000);
  const reopened = restore(timer);
  assert.equal(reopened.undo(), true);
  assert.equal(reopened.phase, "paused");
  assert.equal(reopened.records.length, 1);
  assert.equal(reopened.view().remaining, 265);
  assert.equal(reopened.undo(), false);
  reopened.resume();
  tick(2000);
  reopened.finish();
  assert.equal(reopened.records[1].adjustedSeconds, 270);
  assert.equal(reopened.records[1].totalTime, 7);
  assert.equal(reopened.records[1].pausedSeconds, 8);
});

test("skip and back are reversible and never add records", (t) => {
  const { timer, tick } = setup(t);
  timer.skip();
  timer.back();
  assert.equal(timer.index, 0);
  timer.undo();
  assert.equal(timer.index, 1);
  assert.equal(timer.phase, "ready");
  timer.start();
  tick(3200);
  timer.skip();
  assert.equal(timer.phase, "finished");
  timer.undo();
  assert.equal(timer.phase, "paused");
  assert.equal(timer.view().elapsed, 3);
  assert.deepEqual(timer.records, []);
});

test("invalid agenda data fails atomically; quick timers allow unnamed entries", () => {
  const timer = new Timer();
  const before = timer.snapshot();
  for (const items of [
    [],
    [{ name: "  ", minutes: 2 }],
    [{ title: "x", seconds: 60 }],
    [{ name: "x", minutes: 0 }],
    agenda.map((item) => ({ ...item, id: "dup" })),
  ]) {
    assert.throws(() => timer.setAgenda(items));
    assert.deepEqual(timer.snapshot(), before);
  }
  timer.setQuick({ seconds: 1 });
  assert.equal(timer.view().remaining, 1);
});

test("legacy storage preserves history, agenda position and active quick mode", (t) => {
  const { tick } = setup(t);
  tick(100000);
  const records = [
    {
      speakerName: "Old",
      totalTime: 67,
      overtimeSeconds: 7,
      timestamp: "2026-01-01",
    },
  ];
  const state = {
    startTime: 10000,
    initialTime: 60,
    isRunning: true,
    isAgendaMode: false,
    timestamp: 95000,
    speakerName: "Quick",
    pauseTime: 30000,
  };
  const timer = new Timer(
    Timer.legacy(
      JSON.stringify(records),
      JSON.stringify(agenda),
      JSON.stringify(state),
    ),
  );
  assert.equal(timer.isAgenda, false);
  assert.equal(timer.view().remaining, -30);
  assert.equal(timer.records[0].plannedSeconds, 60);
  assert.equal(timer.records[0].adjustedSeconds, 60);
  assert.equal(timer.records[0].timestamp, "2026-01-01T00:00:00.000Z");
  const paused = new Timer(
    Timer.legacy([], agenda, {
      ...state,
      isAgendaMode: true,
      currentSpeakerIndex: 1,
      isRunning: false,
      initialTime: 300,
      speakerName: "",
    }),
  );
  assert.equal(paused.index, 1);
  assert.equal(paused.phase, "paused");
  assert.equal(paused.view().remaining, 280);
  tick(13 * 3600000);
  assert.equal(new Timer(Timer.legacy([], agenda, state)).phase, "ready");
});

test("finished meetings reopen through undo, not a second record for the last item", (t) => {
  const { timer } = setup(t);
  timer.skip();
  timer.start();
  timer.finish();
  assert.equal(timer.back(), false);
  assert.equal(timer.undo(), true);
  assert.equal(timer.phase, "paused");
  assert.equal(timer.records.length, 0);
});

test("early legacy finishes have unknown budgets; localized dates retain the original hour", () => {
  const [record] = Timer.legacy([
    { timestamp: "2026/12/12 下午2:05:00", totalTime: 30, overtimeSeconds: 0 },
  ]).records;
  assert.equal(record.plannedSeconds, null);
  assert.equal(record.adjustedSeconds, null);
  assert.equal(record.timestamp, new Date(2026, 11, 12, 14, 5).toISOString());
});

test("legacy uses planned duration only when adjusted duration is unknown", () => {
  const { records } = Timer.legacy([
    { plannedSeconds: 90, adjustedSeconds: null },
    { plannedSeconds: 90, adjustedSeconds: 75 },
  ]);
  assert.deepEqual(
    records.map((r) => r.adjustedSeconds),
    [90, 75],
  );
});

test("lockedCount and canUndo follow editing, navigation and refresh", (t) => {
  const { timer } = setup(t);
  assert.equal(timer.lockedCount, 0);
  assert.equal(timer.canUndo, false);
  timer.start();
  assert.equal(timer.lockedCount, 1);
  timer.finish();
  const next = restore(timer);
  assert.equal(next.lockedCount, 2);
  assert.equal(next.canUndo, true);
  assert.equal(next.editAgenda([next.items[0]]), false);
  next.back();
  assert.equal(next.lockedCount, 1);
  assert.equal(next.canUndo, true);
  next.undo();
  assert.equal(next.lockedCount, 2);
  assert.equal(next.canUndo, false);
  next.skip();
  assert.equal(next.canUndo, true);
  assert.equal(next.lockedCount, 2);
  next.setQuick({ minutes: 1 });
  next.start();
  assert.equal(next.lockedCount, 0);
  assert.equal(next.canUndo, false);
});
