"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const Files = require("../src/Files.js");
const read = (file) =>
  fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const item = {
  id: "a",
  name: '李, "明"',
  title: "Q1\r\nQ2",
  minutes: 0,
  seconds: 1,
};
const record = {
  id: "r",
  speakerName: 'A, "B"',
  title: "Q1\nQ2",
  plannedSeconds: 60,
  adjustedSeconds: 80,
  totalTime: 84,
  overtimeSeconds: 4,
  pausedSeconds: 7,
  timestamp: "2026-12-13T12:30:00.000Z",
  meetingId: "meeting,1",
};

test("classic script exposes the same public API without CommonJS", () => {
  const window = {};
  vm.runInNewContext(read("src/Files.js"), { window });
  assert.deepEqual(Object.keys(window.Files), ["parse", "parseBytes", "agenda", "records"]);
  assert.equal(window.Files.parse(read("example.csv"), "csv").length, 5);
});

test("legacy files and README headers import with unique IDs", () => {
  for (const [format, count, name] of [
    ["csv", 5, "张总"],
    ["json", 4, "开场致辞"],
  ]) {
    const rows = Files.parse(
      "\uFEFF" + read(`example.${format}`),
      format,
      "en",
    );
    assert.equal(rows.length, count);
    assert.equal(rows[0].name, name);
    assert.equal(rows[0].title, "");
    assert.ok(rows.every((r) => r.id));
    assert.equal(new Set(rows.map((r) => r.id)).size, count);
  }
  const [row] = Files.parse("Name,Minutes,Seconds\rAlice,05,09", "csv");
  assert.deepEqual(row, {
    id: row.id,
    name: "Alice",
    title: "",
    minutes: 5,
    seconds: 9,
  });
});

for (const lang of ["zh", "en"]) {
  for (const format of ["csv", "json"]) {
    test(`${lang} ${format} round trip preserves identity, quotes, multiline fields and limits`, () => {
      const items = [
        item,
        { id: "b", name: "", title: "主题", minutes: 999, seconds: 59 },
      ];
      const data = Files.agenda(items, format, lang);
      assert.deepEqual(
        Files.parse(data, format, lang === "zh" ? "en" : "zh"),
        items,
      );
    });
  }
}

test("reordered columns, title-only entries, and missing optional JSON fields", () => {
  const [row] = Files.parse("秒,议题,分钟\n1, 议题一 ,0", "csv");
  assert.deepEqual(row, {
    id: row.id,
    name: "",
    title: "议题一",
    minutes: 0,
    seconds: 1,
  });
  assert.equal(
    Files.parse('[{"name":"A","minutes":1,"seconds":0}]', "json")[0].title,
    "",
  );
});

test("invalid JSON rows fail as a whole, with localized positions", () => {
  for (const bad of [
    null,
    [],
    {},
    { ...item, id: " a " },
    { ...item, id: "" },
    ...[
      { name: " ", title: "" },
      { name: 3 },
      { title: null },
      { seconds: 0 },
      { minutes: 1000 },
      { seconds: 60 },
      { seconds: -1 },
      { seconds: 0.5 },
      { minutes: "1" },
      { seconds: undefined },
    ].map((patch) => ({ ...item, id: "b", ...patch })),
  ]) {
    const text = JSON.stringify({ speakers: [item, bad] });
    assert.throws(() => Files.parse(text, "json", "en"), /Row 2:/);
    assert.throws(() => Files.parse(text, "json", "zh"), /第 2 行/);
  }
  for (const text of ["", "{", "null", "{}", "[]", '{"speakers":1}']) {
    assert.throws(() => Files.parse(text, "json", "zh"), /[\u4e00-\u9fff]/);
  }
  assert.throws(() => Files.agenda([{ ...item, seconds: 60 }], "csv"), /时长/);
  assert.throws(() => Files.parse("abc", "xml", "en"), /CSV or JSON/);
});

test("bad CSV never silently skips a row, truncates numbers or repairs quoting", () => {
  const prefix = 'Name,Minutes,Seconds\r\n"A\nB",1,0\r\n';
  for (const row of [
    "A,1",
    "A,1,2,3",
    "A,,1",
    "A,0,0",
    "A,-1,0",
    "A,1,60",
    "A,1.3,0",
    "A,1e2,1",
    "A,12s,2",
    "A,1000,0",
    'A,"1"x,2',
    'A"b,1,0',
    '"A,1,0',
  ]) {
    assert.throws(() => Files.parse(prefix + row, "csv", "en"), /Row 4:/);
  }
  for (const text of [
    "Name,Minutes,Seconds",
    "A,1,0",
    "Name,Name,Minutes,Seconds\na,b,1,0",
    "Name,Minutes,Seconds,Unknown\nA,1,0,x",
  ])
    assert.throws(() => Files.parse(text, "csv"));
});

test("CSV guards dangerous spreadsheet text without changing JSON or agenda round trips", () => {
  for (const value of ["=1+2", "+1", "-5", "@x", "＝1", "'=1", "'A"]) {
    const items = [{ ...item, id: value, name: value, title: value }];
    const csv = Files.agenda(items, "csv");
    assert.ok(csv.endsWith(`"'${value}","'${value}","'${value}",0,1\r\n`));
    assert.deepEqual(Files.parse(csv, "csv"), items);
  }
  const rows = [
    {
      ...record,
      id: "@r",
      speakerName: "  =1",
      title: "\t+1",
      meetingId: "-3",
    },
  ];
  const csv = Files.records(rows, "csv");
  assert.ok(csv.includes(`"'@r","'  =1","'\t+1",60,80,84,4,7`));
  assert.ok(csv.endsWith(`"'-3"\r\n`));
  assert.deepEqual(JSON.parse(Files.records(rows, "json")).records, rows);
});

test("legacy unknown durations export as blank CSV cells and explicit JSON nulls", () => {
  const legacy = {
    ...record,
    plannedSeconds: null,
    adjustedSeconds: null,
    pausedSeconds: null,
  };
  const mixed = {
    ...record,
    id: "mixed",
    adjustedSeconds: null,
    pausedSeconds: 0,
  };
  const rows = [legacy, mixed];
  const csv = Files.records(rows, "csv");
  assert.ok(csv.includes(`"Q1\nQ2",,,84,4,,"${record.timestamp}"`));
  assert.ok(csv.includes(`"Q1\nQ2",60,,84,4,0,"${record.timestamp}"`));
  assert.deepEqual(JSON.parse(Files.records(rows, "json")).records, rows);
});

test("actual and overtime durations still require numbers", () => {
  for (const key of ["totalTime", "overtimeSeconds"]) {
    assert.throws(
      () => Files.records([{ ...record, [key]: null }], "json"),
      new RegExp(key),
    );
  }
});

test("record exports keep all ten fields in seconds and quote embedded delimiters", () => {
  const csv = Files.records([record], "csv", "en");
  assert.ok(csv.startsWith("\uFEFFID,Speaker,Title,"));
  assert.ok(
    csv.endsWith(
      '"r","A, ""B""","Q1\nQ2",60,80,84,4,7,"2026-12-13T12:30:00.000Z","meeting,1"\r\n',
    ),
  );
  assert.deepEqual(JSON.parse(Files.records([record], "json")).records, [
    record,
  ]);
  for (const patch of [
    { timestamp: "12/13/26, 11:00" },
    { totalTime: -1 },
    { pausedSeconds: "7" },
  ]) {
    assert.throws(
      () => Files.records([{ ...record, ...patch }], "csv", "en"),
      /Row 1:/,
    );
  }
  assert.throws(() => Files.records([], "csv", "en"), /No records/);
});

test("UTF-8 and legacy GBK agendas import the same speaker", () => {
  const utf8 = Buffer.from("姓名,分钟,秒数\n张三,10,30\n");
  const gbk = Buffer.from(
    "d0d5c3fb2cb7d6d6d32cc3ebcafd0ad5c5c8fd2c31302c33300a",
    "hex",
  );
  for (const bytes of [utf8, gbk]) {
    const [row] = Files.parseBytes(bytes, "csv");
    assert.deepEqual([row.name, row.minutes, row.seconds], ["张三", 10, 30]);
  }
  assert.throws(() => Files.parseBytes(gbk, "json"), /UTF-8/);
});
