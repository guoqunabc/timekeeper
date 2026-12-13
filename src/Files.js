// File formats shared by the classic browser script and the Node test suite.
(function () {
  "use strict";

  const agendaKeys = ["id", "name", "title", "minutes", "seconds"];
  const agendaHeaders = {
    zh: ["ID", "讲者", "议题", "分钟", "秒数"],
    en: ["ID", "Name", "Title", "Minutes", "Seconds"],
  };
  const nullableDurations = new Set([
    "plannedSeconds",
    "adjustedSeconds",
    "pausedSeconds",
  ]);
  const recordKeys = [
    "id",
    "speakerName",
    "title",
    "plannedSeconds",
    "adjustedSeconds",
    "totalTime",
    "overtimeSeconds",
    "pausedSeconds",
    "timestamp",
    "meetingId",
  ];
  const recordHeaders = {
    zh: [
      "ID",
      "讲者",
      "议题",
      "计划时长(秒)",
      "调整后时长(秒)",
      "实际时长(秒)",
      "超时时长(秒)",
      "暂停时长(秒)",
      "记录时间(ISO)",
      "会议ID",
    ],
    en: [
      "ID",
      "Speaker",
      "Title",
      "Planned (s)",
      "Adjusted (s)",
      "Total (s)",
      "Overtime (s)",
      "Paused (s)",
      "Timestamp (ISO)",
      "Meeting ID",
    ],
  };

  function fail(lang, zh, en, row) {
    const prefix = !row
      ? ""
      : lang === "en"
        ? `Row ${row}: `
        : `第 ${row} 行：`;
    throw new Error(prefix + (lang === "en" ? en : zh));
  }

  function checkFormat(format, lang) {
    if (format !== "json" && format !== "csv") {
      fail(lang, "请选择 CSV 或 JSON 格式。", "Choose CSV or JSON format.");
    }
  }

  // Prefix risky text, including leading whitespace and full-width operators.
  // Double a literal leading apostrophe so our own CSV can be imported losslessly.
  const risky = /^[\s\u0000-\u001f\u200b]*[=+@\-＝＋＠－]|^[\t\r\n]/u;
  function cell(value) {
    if (value === null) return "";
    if (typeof value === "number") return String(value);
    let text = value ?? "";
    if (risky.test(text) || text.startsWith("'")) text = "'" + text;
    return `"${text.replace(/"/g, '""')}"`;
  }

  function csv(items, keys, headers) {
    const rows = items.map((item) =>
      keys.map((key) => cell(item[key])).join(","),
    );
    return "\uFEFF" + [headers.join(","), ...rows].join("\r\n") + "\r\n";
  }

  // Track physical lines for diagnostics, even inside quoted fields.
  function readCsv(text, lang) {
    const rows = [];
    let fields = [],
      field = "",
      line = 1,
      start = 1,
      state = "start";
    function finishField() {
      fields.push(field);
      field = "";
      state = "start";
    }
    function finishRow() {
      if (fields.length || state !== "start") {
        finishField();
        rows.push({ fields, row: start });
        fields = [];
      }
    }
    for (let i = 0; i < text.length; i++) {
      let ch = text[i];
      const newline = ch === "\r" || ch === "\n";
      if (newline) {
        if (ch === "\r" && text[i + 1] === "\n") ch += text[++i];
        line++;
      }
      if (state === "quoted") {
        if (ch !== '"') field += ch;
        else if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else state = "closed";
      } else if (newline) {
        finishRow();
        start = line;
      } else if (ch === ",") {
        finishField();
      } else if (ch === '"' && state === "start") {
        state = "quoted";
      } else if (ch === '"' || state === "closed") {
        fail(lang, "CSV 引号位置错误。", "Invalid CSV quoting.", line);
      } else {
        field += ch;
        state = "plain";
      }
    }
    if (state === "quoted")
      fail(lang, "CSV 引号未闭合。", "Unclosed CSV quote.", start);
    finishRow();
    return rows;
  }

  const columns = new Map([
    ["id", "id"],
    ["姓名", "name"],
    ["讲者", "name"],
    ["演讲者", "name"],
    ["name", "name"],
    ["speaker", "name"],
    ["议题", "title"],
    ["主题", "title"],
    ["title", "title"],
    ["topic", "title"],
    ["分钟", "minutes"],
    ["minutes", "minutes"],
    ["秒数", "seconds"],
    ["秒", "seconds"],
    ["seconds", "seconds"],
  ]);
  function parseCsv(text, lang) {
    const [header, ...rows] = readCsv(text, lang);
    const keys =
      header?.fields.map((s) => columns.get(s.trim().toLowerCase())) || [];
    if (
      keys.includes(undefined) ||
      new Set(keys).size !== keys.length ||
      !keys.includes("minutes") ||
      !keys.includes("seconds") ||
      !(keys.includes("name") || keys.includes("title"))
    ) {
      fail(
        lang,
        "CSV 表头无效。请使用导出的议程表头。",
        "Invalid CSV header. Use the exported agenda columns.",
      );
    }
    const ownHeader = Object.values(agendaHeaders).some(
      (labels) =>
        labels.length === keys.length &&
        labels.every((label, i) => label === header.fields[i]),
    );
    return rows.map(({ fields, row }) => {
      if (fields.length !== keys.length) {
        fail(
          lang,
          "列数与表头不一致。",
          "Column count does not match the header.",
          row,
        );
      }
      const item = {};
      keys.forEach((key, i) => {
        let value = fields[i];
        if (key === "minutes" || key === "seconds") {
          value = /^\d+$/.test(value.trim()) ? Number(value) : NaN;
        } else if (
          ownHeader &&
          value.startsWith("'") &&
          (value.startsWith("''") || risky.test(value.slice(1)))
        ) {
          value = value.slice(1);
        }
        if (key !== "id" || value.trim()) item[key] = value;
      });
      return { item, row };
    });
  }

  function newId() {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
    return `agenda-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  function normalize(rows, lang) {
    if (!rows.length)
      fail(lang, "议程为空，请添加至少一项。", "Add at least one agenda item.");
    const ids = new Set();
    return rows.map(({ item, row }) => {
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        fail(lang, "议程项必须是对象。", "Expected an agenda object.", row);
      }
      const { name = "", title = "", minutes, seconds, id = newId() } = item;
      if (
        typeof name !== "string" ||
        typeof title !== "string" ||
        !(name.trim() || title.trim())
      ) {
        fail(
          lang,
          "讲者和议题必须是文本，至少填写一项。",
          "Name and title must be text. Fill in at least one.",
          row,
        );
      }
      if (
        !Number.isInteger(minutes) ||
        minutes < 0 ||
        minutes > 999 ||
        !Number.isInteger(seconds) ||
        seconds < 0 ||
        seconds > 59 ||
        minutes + seconds === 0
      ) {
        fail(
          lang,
          "时长须为 0:01 至 999:59，分、秒须为整数，秒数不能超过 59。",
          "Duration must be 0:01 to 999:59 with whole minutes and seconds (0–59).",
          row,
        );
      }
      if (typeof id !== "string" || !id.trim() || ids.has(id.trim())) {
        fail(
          lang,
          "ID 须为非空且不重复的文本。",
          "ID must be unique, non-empty text.",
          row,
        );
      }
      ids.add(id.trim());
      return {
        id: id.trim(),
        name: name.trim(),
        title: title.trim(),
        minutes,
        seconds,
      };
    });
  }

  function agendaRows(items, lang) {
    if (!Array.isArray(items)) {
      fail(
        lang,
        "议程须为数组或包含 speakers 数组的对象。",
        "Expected an agenda array or an object with a speakers array.",
      );
    }
    return normalize(
      Array.from(items, (item, i) => ({ item, row: i + 1 })),
      lang,
    );
  }

  function parse(text, format, lang = "zh") {
    checkFormat(format, lang);
    if (typeof text !== "string" || !text.trim())
      fail(lang, "文件为空。", "The file is empty.");
    text = text.replace(/^\uFEFF/, "");
    if (format === "csv") return normalize(parseCsv(text, lang), lang);
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      fail(
        lang,
        "JSON 格式错误，请检查文件。",
        "Invalid JSON. Check the file syntax.",
      );
    }
    return agendaRows(Array.isArray(data) ? data : data?.speakers, lang);
  }

  function agenda(items, format, lang = "zh") {
    checkFormat(format, lang);
    const speakers = agendaRows(items, lang);
    return format === "json"
      ? JSON.stringify(
          { speakers, exportTime: new Date().toISOString() },
          null,
          2,
        )
      : csv(speakers, agendaKeys, agendaHeaders[lang] || agendaHeaders.zh);
  }

  function records(items, format, lang = "zh") {
    checkFormat(format, lang);
    if (!Array.isArray(items) || !items.length)
      fail(lang, "没有记录可导出。", "No records to export.");
    const rows = Array.from(items, (record, i) => {
      if (!record || typeof record !== "object" || Array.isArray(record)) {
        fail(lang, "记录格式错误。", "Invalid record.", i + 1);
      }
      const row = {};
      for (const key of recordKeys) {
        const value = record[key];
        const duration = key.endsWith("Seconds") || key === "totalTime";
        const valid = duration
          ? (value === null && nullableDurations.has(key)) ||
            (Number.isSafeInteger(value) && value >= 0)
          : typeof value === "string";
        if (
          !valid ||
          ((key === "id" || key === "meetingId") && !value.trim())
        ) {
          fail(
            lang,
            `记录字段 ${key} 格式错误。`,
            `Invalid record field: ${key}.`,
            i + 1,
          );
        }
        row[key] = value;
      }
      if (
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(
          row.timestamp,
        ) ||
        !Number.isFinite(Date.parse(row.timestamp))
      ) {
        fail(
          lang,
          "记录时间须为带时区的 ISO 时间。",
          "Expected an ISO timestamp with a time zone.",
          i + 1,
        );
      }
      return row;
    });
    return format === "json"
      ? JSON.stringify(
          { records: rows, exportTime: new Date().toISOString() },
          null,
          2,
        )
      : csv(rows, recordKeys, recordHeaders[lang] || recordHeaders.zh);
  }

  // Older Windows spreadsheets may export CSV in GBK instead of UTF-8.
  function parseBytes(bytes, format, lang = "zh") {
    let text;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      if (format !== "csv")
        fail(lang, "JSON 文件请使用 UTF-8 编码。", "Use UTF-8 for JSON files.");
      try {
        text = new TextDecoder("gbk", { fatal: true }).decode(bytes);
      } catch {
        fail(
          lang,
          "CSV 文件请使用 UTF-8 或 GBK 编码。",
          "Use UTF-8 or GBK for CSV files.",
        );
      }
    }
    return parse(text, format, lang);
  }

  const Files = { parse, parseBytes, agenda, records };
  if (typeof window !== "undefined") window.Files = Files;
  if (typeof module !== "undefined" && module.exports) module.exports = Files;
})();
