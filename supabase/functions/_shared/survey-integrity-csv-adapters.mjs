// 구글폼 CSV(2025·2026) → survey-integrity-v1 정규 레코드 변환기
// Node 전용(fs 사용은 scripts 쪽에서만; 이 파일은 문자열 파싱만 한다).

import {
  normalizeSpace,
  parseCircledOption,
  stripOptionPrefix,
  splitMulti,
  parseTimeToMinutes,
} from "./survey-integrity-v1.mjs";

// RFC4180 호환 CSV 파서(따옴표·줄바꿈 포함 셀 처리)
export function parseCsv(input) {
  let text = String(input ?? "");
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch === "\r") {
      // skip
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  const nonEmpty = rows.filter((r) => r.some((c) => String(c).trim() !== ""));
  const header = nonEmpty.shift() || [];
  return { header, rows: nonEmpty };
}

// "2026. 10. 30 오전 10:12:17" → ISO(KST +09:00)
export function parseKoreanTimestamp(raw) {
  const s = normalizeSpace(raw);
  if (!s) return null;
  const m = s.match(/^(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})\s*(오전|오후)?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!m) {
    const t = Date.parse(s);
    return Number.isFinite(t) ? new Date(t).toISOString() : null;
  }
  const [, y, mo, d, ap, hRaw, mi, seRaw] = m;
  let h = Number(hRaw);
  if (ap === "오후" && h < 12) h += 12;
  if (ap === "오전" && h === 12) h = 0;
  const pad = (n) => String(n).padStart(2, "0");
  return `${y}-${pad(mo)}-${pad(d)}T${pad(h)}:${mi}:${seRaw || "00"}+09:00`;
}

// ---------------------------------------------------------------------------
// 2026 (q51_2026.csv) 컬럼 지도 — 0-based
// ---------------------------------------------------------------------------
export const LEGACY_2026_COLUMNS = Object.freeze({
  timestamp: 0,
  region: 1,
  school: 21,
  schoolType: 22,
  career: 23,
  single: Object.freeze({
    // Q01..Q21 = 24..44
    ...Object.fromEntries(Array.from({ length: 21 }, (_, i) => [`Q${String(i + 1).padStart(2, "0")}`, 24 + i])),
    Q23: 48, Q24: 49, Q25: 50,
    Q28: 57, Q29: 58, Q30: 59, Q31: 60,
    Q34: 71, Q38: 75, Q39: 76, Q50: 132,
  }),
  time: Object.freeze({ Q19: 42, Q20: 43 }),
  multi: Object.freeze({ Q26: 51, Q35: 72, Q36: 73, Q37: 74, Q43: 101, Q44: 102 }),
  grid: Object.freeze({
    Q22: Object.freeze([45, 46, 47]),
    Q27: Object.freeze([52, 53, 54, 55, 56]),
    Q32: Object.freeze([61, 62, 63, 64, 65, 66, 67]),
    Q33: Object.freeze([68, 69, 70]),
    Q40: Object.freeze([77, 78, 79, 80, 81]),
    Q41: Object.freeze([82, 83, 84, 85]),
    Q42: Object.freeze([86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100]),
    Q45: Object.freeze([103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115]),
    Q46: Object.freeze([116, 117, 118, 119, 120, 121, 122]),
    Q47: Object.freeze([123, 124, 125]),
    Q48: Object.freeze([126, 127, 128, 129]),
    Q49: Object.freeze([130, 131]),
  }),
  gridMultiRows: Object.freeze(["Q45"]),
  text: Object.freeze({ Q51: 133, improvement: 134, feedback: 136 }),
  inviteCode: 135,
});

export function recordFrom2026Row(cells, rowIndex) {
  const map = LEGACY_2026_COLUMNS;
  const answers = {};
  const ordinals = {};
  const texts = {};
  const cell = (i) => (cells[i] ?? "").trim();

  const assignChoice = (key, raw) => {
    if (!raw.trim()) return;
    const parsed = parseCircledOption(raw);
    answers[key] = stripOptionPrefix(raw);
    if (parsed) ordinals[key] = parsed.ordinal;
  };

  for (const [key, col] of Object.entries(map.single)) assignChoice(key, cell(col));
  for (const [key, col] of Object.entries(map.time)) {
    const raw = cell(col);
    if (raw) {
      const minutes = parseTimeToMinutes(raw, { clockOut: key === "Q20" });
      if (minutes != null) answers[key] = minutes;
    }
  }
  for (const [key, col] of Object.entries(map.multi)) {
    const vals = splitMulti(cell(col));
    if (vals.length) answers[key] = vals;
  }
  for (const [key, cols] of Object.entries(map.grid)) {
    const isMultiRow = map.gridMultiRows.includes(key);
    cols.forEach((col, rowIdx) => {
      const raw = cell(col);
      if (!raw) return;
      const flatKey = `${key}#${rowIdx}`;
      if (isMultiRow) {
        const vals = splitMulti(raw);
        if (vals.length) answers[flatKey] = vals;
      } else {
        const parsed = parseCircledOption(raw);
        answers[flatKey] = stripOptionPrefix(raw);
        if (parsed) ordinals[flatKey] = parsed.ordinal;
      }
    });
  }
  for (const [key, col] of Object.entries(map.text)) {
    const raw = cell(col);
    if (raw) texts[key] = raw;
  }
  const school = normalizeSpace(cell(map.school));
  const region = normalizeSpace(cell(map.region));
  const schoolType = stripOptionPrefix(cell(map.schoolType));

  return {
    id: `2026-${String(rowIndex + 1).padStart(5, "0")}`,
    year: 2026,
    sourceRow: rowIndex + 1,
    timestamp: parseKoreanTimestamp(cell(map.timestamp)),
    region,
    school,
    schoolType,
    answers,
    ordinals,
    texts,
    meta: {
      career: stripOptionPrefix(cell(map.career)),
      inviteCode: cell(map.inviteCode) || null,
      source: "google_form_csv_2026",
    },
  };
}

// ---------------------------------------------------------------------------
// 2025 (y2025.csv) 컬럼 지도 — 0-based
// ---------------------------------------------------------------------------
export const LEGACY_2025_COLUMNS = Object.freeze({
  timestamp: 0,
  region: 1,
  school: 18,
  single: Object.freeze({
    L01: 19, L02: 20, L05: 23, L06: 24, L07: 25, L08: 26, L09: 27, L10: 28,
    L11: 29, L12: 30, L13: 31, L14: 32, L15: 33, L16: 34, L17: 35, L18: 36,
    L19: 37, L20: 38, L21: 39, L22: 40, L23: 41, L24: 42, L25: 43, L26: 44,
    L27: 45, L28: 46, L29: 47,
  }),
  plainMulti: Object.freeze({ L03: 21, L04: 22, L30: 48 }),
  yesNoGrid: Object.freeze({
    L31: 49, L32: 50, L33: 51, L34: 52, L35: 53, L36: 54, L37: 55, L38: 56,
    L39: 57, L40: 58, L41: 59, L42: 60, L43: 61, L44: 62, L45: 63, L46: 64,
    L47: 65, L48: 66, L49: 67, L50: 68,
  }),
  text: Object.freeze({ L51: 69, feedback: 70 }),
});

export function recordFrom2025Row(cells, rowIndex) {
  const map = LEGACY_2025_COLUMNS;
  const answers = {};
  const ordinals = {};
  const texts = {};
  const cell = (i) => (cells[i] ?? "").trim();

  for (const [key, col] of Object.entries(map.single)) {
    const raw = cell(col);
    if (!raw) continue;
    const parsed = parseCircledOption(raw);
    answers[key] = stripOptionPrefix(raw);
    if (parsed) ordinals[key] = parsed.ordinal;
  }
  for (const [key, col] of Object.entries(map.plainMulti)) {
    const raw = normalizeSpace(cell(col));
    if (raw) answers[key] = raw; // 자유 텍스트형 복수선택(쉼표 구분) — 투표 벡터에서는 제외
  }
  for (const [key, col] of Object.entries(map.yesNoGrid)) {
    const raw = normalizeSpace(cell(col));
    if (raw) answers[key] = raw;
  }
  for (const [key, col] of Object.entries(map.text)) {
    const raw = cell(col);
    if (raw) texts[key] = raw;
  }
  return {
    id: `2025-${String(rowIndex + 1).padStart(5, "0")}`,
    year: 2025,
    sourceRow: rowIndex + 1,
    timestamp: parseKoreanTimestamp(cell(map.timestamp)),
    region: normalizeSpace(cell(map.region)),
    school: normalizeSpace(cell(map.school)),
    schoolType: "",
    answers,
    ordinals,
    texts,
    meta: { source: "google_form_csv_2025" },
  };
}

export function recordsFromCsv(year, csvText) {
  const { header, rows } = parseCsv(csvText);
  const y = Number(year);
  if (y === 2026) return { header, records: rows.map((r, i) => recordFrom2026Row(r, i)) };
  if (y === 2025) return { header, records: rows.map((r, i) => recordFrom2025Row(r, i)) };
  throw new Error(`UNSUPPORTED_YEAR:${year}`);
}
