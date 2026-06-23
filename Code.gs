/**
 * SIGN-ON — 교직원 온라인 연수 등록부 (오픈 등록)
 *
 * Script Properties (프로젝트 설정 > 스크립트 속성):
 *   SPREADSHEET_ID   — Google 스프레드시트 ID
 *   ADMIN_USERNAME   — 관리자 아이디 (예: china2026)
 *   ADMIN_PASSWORD   — 관리자 비밀번호
 *
 * 시트: 연수목록 | 서명기록
 */

const SHEET_EVENTS = "연수목록";
const SHEET_SIGS = "서명기록";

const HEADERS = {
  events: ["eventId", "eventCode", "title", "date", "location", "description", "status", "active"],
  sigs: ["timestamp", "eventId", "eventTitle", "schoolName", "name", "signatureData", "userAgent", "entryId"],
};

function doPost(e) {
  return handleRequest_(e);
}

function doGet(e) {
  return jsonResponse_({ ok: true, data: { service: "SIGN-ON", version: "1.0" } });
}

function handleRequest_(e) {
  try {
    const body = e.postData && e.postData.contents ? JSON.parse(e.postData.contents) : {};
    const action = body.action;
    const payload = body.payload || {};
    const adminToken = body.adminToken || "";

    if (!action) {
      return jsonResponse_({ ok: false, message: "action이 필요합니다." });
    }

    ensureSheets_();

    const adminActions = [
      "getAdminEvents",
      "createEvent",
      "updateEvent",
      "deleteEvent",
      "getSignatureList",
      "getPrintableRegister",
      "deleteSignature",
    ];

    if (adminActions.indexOf(action) >= 0) {
      requireAdmin_(adminToken);
    }

    let data;
    switch (action) {
      case "loginAdmin":
        data = loginAdmin_(payload);
        break;
      case "getEventByCode":
        data = getEventByCode_(payload.eventCode);
        break;
      case "getEvents":
        data = getEvents_(false);
        break;
      case "getAdminEvents":
        data = getEvents_(true);
        break;
      case "createEvent":
        data = createEvent_(payload);
        break;
      case "updateEvent":
        data = updateEvent_(payload);
        break;
      case "deleteEvent":
        data = deleteEvent_(payload.eventId);
        break;
      case "checkSignature":
        data = checkSignature_(payload);
        break;
      case "submitSignature":
        data = submitSignature_(payload);
        break;
      case "getSignatureList":
        data = getSignatureList_(payload.eventId);
        break;
      case "getPrintableRegister":
        data = getPrintableRegister_(payload.eventId);
        break;
      case "deleteSignature":
        data = deleteSignature_(payload);
        break;
      default:
        return jsonResponse_({ ok: false, message: "알 수 없는 action: " + action });
    }

    return jsonResponse_({ ok: true, data: data });
  } catch (err) {
    return jsonResponse_({ ok: false, message: err.message || String(err) });
  }
}

/* ───────────── 시트 ───────────── */

function getSpreadsheet_() {
  let id = PropertiesService.getScriptProperties().getProperty("SPREADSHEET_ID");
  if (!id) throw new Error("SPREADSHEET_ID가 설정되지 않았습니다. 스크립트 속성을 확인해 주세요.");
  id = String(id).trim();

  if (/스프레드시트\s*ID/i.test(id) || id === "YOUR_SPREADSHEET_ID") {
    throw new Error(
      "SPREADSHEET_ID에 안내 문구가 들어가 있습니다. Google 시트 URL에서 실제 ID만 복사해 넣어 주세요.\n" +
        "예: https://docs.google.com/spreadsheets/d/1abc...xyz/edit → 1abc...xyz"
    );
  }

  const urlMatch = id.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch) id = urlMatch[1];

  if (!/^[a-zA-Z0-9-_]{20,}$/.test(id)) {
    throw new Error(
      "SPREADSHEET_ID 형식이 올바르지 않습니다. 시트 주소창의 긴 영문·숫자 ID를 넣어 주세요.\n" +
        "입력값: " + id.slice(0, 30) + (id.length > 30 ? "…" : "")
    );
  }

  try {
    return SpreadsheetApp.openById(id);
  } catch (e) {
    throw new Error(
      "스프레드시트를 열 수 없습니다. ① ID가 맞는지 ② GAS를 실행하는 Google 계정이 시트 소유자/편집자인지 확인해 주세요.\n" +
        "(원인: " + (e.message || e) + ")"
    );
  }
}

function ensureSheets_() {
  const ss = getSpreadsheet_();
  ensureSheet_(ss, SHEET_EVENTS, HEADERS.events);
  ensureSheet_(ss, SHEET_SIGS, HEADERS.sigs);
  return ss;
}

function ensureSheet_(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(headers);
    sh.getRange(1, 1, 1, headers.length).setFontWeight("bold");
    return sh;
  }
  if (sh.getLastRow() === 0) {
    sh.appendRow(headers);
  }
  return sh;
}

function readSheetObjects_(sheetName) {
  const sh = getSpreadsheet_().getSheetByName(sheetName);
  if (!sh || sh.getLastRow() < 2) return [];
  const values = sh.getDataRange().getValues();
  const headers = values[0].map(String);
  const rows = [];
  for (let i = 1; i < values.length; i++) {
    const obj = {};
    headers.forEach(function (h, j) {
      obj[h] = values[i][j];
    });
    rows.push(obj);
  }
  return rows;
}

function appendRow_(sheetName, rowObj) {
  const sh = getSpreadsheet_().getSheetByName(sheetName);
  const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  const row = headers.map(function (h) {
    return rowObj[h] !== undefined ? rowObj[h] : "";
  });
  sh.appendRow(row);
}

function updateRowById_(sheetName, idField, idValue, updates) {
  const sh = getSpreadsheet_().getSheetByName(sheetName);
  const data = sh.getDataRange().getValues();
  const headers = data[0].map(String);
  const idCol = headers.indexOf(idField);
  if (idCol < 0) throw new Error(idField + " 컬럼 없음");

  for (let i = 1; i < data.length; i++) {
    if (String(data[i][idCol]) === String(idValue)) {
      Object.keys(updates).forEach(function (key) {
        const col = headers.indexOf(key);
        if (col >= 0) data[i][col] = updates[key];
      });
      sh.getRange(i + 1, 1, 1, data[i].length).setValues([data[i]]);
      return true;
    }
  }
  return false;
}

function deleteRowById_(sheetName, idField, idValue) {
  const sh = getSpreadsheet_().getSheetByName(sheetName);
  const data = sh.getDataRange().getValues();
  const headers = data[0].map(String);
  const idCol = headers.indexOf(idField);
  for (let i = data.length - 1; i >= 1; i--) {
    if (String(data[i][idCol]) === String(idValue)) {
      sh.deleteRow(i + 1);
      return true;
    }
  }
  return false;
}

/* ───────────── 관리자 ───────────── */

function getAdminUsername_() {
  const v = PropertiesService.getScriptProperties().getProperty("ADMIN_USERNAME");
  if (!v || !String(v).trim()) throw new Error("ADMIN_USERNAME가 설정되지 않았습니다.");
  return String(v).trim();
}

function getAdminPassword_() {
  const v = PropertiesService.getScriptProperties().getProperty("ADMIN_PASSWORD");
  if (!v) throw new Error("ADMIN_PASSWORD가 설정되지 않았습니다.");
  return v;
}

function loginAdmin_(payload) {
  const expectedUser = getAdminUsername_();
  const expectedPw = getAdminPassword_();
  const username = String(payload.username || "").trim();
  const password = String(payload.password || "");

  if (!username || !password) {
    throw new Error("아이디와 비밀번호를 입력해 주세요.");
  }
  if (username !== expectedUser || password !== expectedPw) {
    throw new Error("아이디 또는 비밀번호가 올바르지 않습니다.");
  }

  const token = Utilities.getUuid();
  CacheService.getScriptCache().put("admin_" + token, "1", 21600);
  return { token: token };
}

function requireAdmin_(token) {
  if (!token) throw new Error("관리자 로그인이 필요합니다.");
  if (!CacheService.getScriptCache().get("admin_" + token)) {
    throw new Error("인증이 만료되었습니다. 다시 로그인해 주세요.");
  }
}

/* ───────────── 연수 ───────────── */

function normalizeEventCode_(code) {
  return String(code || "").trim().toLowerCase();
}

function normalizeEvent_(r) {
  return {
    eventId: String(r.eventId || ""),
    eventCode: String(r.eventCode || ""),
    title: String(r.title || ""),
    date: formatDate_(r.date),
    location: String(r.location || ""),
    description: String(r.description || ""),
    status: String(r.status || "진행중"),
    active: String(r.active || "Y"),
  };
}

function getEvents_(adminMode) {
  const rows = readSheetObjects_(SHEET_EVENTS);
  return rows
    .filter(function (r) {
      if (adminMode) return true;
      const status = String(r.status || "");
      const active = String(r.active || "Y").toUpperCase();
      return status === "진행중" && active !== "N";
    })
    .map(normalizeEvent_);
}

function getEventById_(eventId) {
  const rows = readSheetObjects_(SHEET_EVENTS);
  const found = rows.find(function (r) {
    return String(r.eventId) === String(eventId);
  });
  return found ? normalizeEvent_(found) : null;
}

function getEventByCode_(eventCode) {
  const code = normalizeEventCode_(eventCode);
  if (!code) throw new Error("연수 코드를 입력해 주세요.");

  const rows = readSheetObjects_(SHEET_EVENTS);
  const found = rows.find(function (r) {
    return normalizeEventCode_(r.eventCode) === code;
  });

  if (!found) throw new Error("연수 코드를 찾을 수 없습니다. 코드를 확인해 주세요.");

  const ev = normalizeEvent_(found);
  if (ev.status === "마감") throw new Error("마감된 연수입니다. 서명을 받을 수 없습니다.");
  if (String(ev.active || "Y").toUpperCase() === "N") {
    throw new Error("종료된 연수입니다.");
  }
  return ev;
}

function assertUniqueEventCode_(eventCode, exceptEventId) {
  const code = normalizeEventCode_(eventCode);
  if (!code) throw new Error("연수 코드는 필수입니다.");
  const dup = readSheetObjects_(SHEET_EVENTS).some(function (r) {
    if (exceptEventId && String(r.eventId) === String(exceptEventId)) return false;
    return normalizeEventCode_(r.eventCode) === code;
  });
  if (dup) throw new Error("이미 사용 중인 연수 코드입니다: " + eventCode);
}

function createEvent_(p) {
  const eventCode = String(p.eventCode || "").trim();
  assertUniqueEventCode_(eventCode, null);

  const eventId = "ev_" + Utilities.getUuid().replace(/-/g, "").slice(0, 12);
  appendRow_(SHEET_EVENTS, {
    eventId: eventId,
    eventCode: eventCode,
    title: p.title,
    date: p.date,
    location: p.location || "",
    description: p.description || "",
    status: p.status || "진행중",
    active: p.status === "보관" ? "N" : "Y",
  });
  return { eventId: eventId, eventCode: eventCode };
}

function updateEvent_(p) {
  if (!p.eventId) throw new Error("eventId가 필요합니다.");
  const eventCode = String(p.eventCode || "").trim();
  assertUniqueEventCode_(eventCode, p.eventId);

  const updated = updateRowById_(SHEET_EVENTS, "eventId", p.eventId, {
    eventCode: eventCode,
    title: p.title,
    date: p.date,
    location: p.location || "",
    description: p.description || "",
    status: p.status,
    active: p.status === "보관" ? "N" : "Y",
  });
  if (!updated) throw new Error("연수를 찾을 수 없습니다.");
  return { eventId: p.eventId };
}

function deleteEvent_(eventId) {
  if (!eventId) throw new Error("eventId가 필요합니다.");
  if (!deleteRowById_(SHEET_EVENTS, "eventId", eventId)) {
    throw new Error("연수를 찾을 수 없습니다.");
  }
  deleteSignaturesByEventId_(eventId);
  return { deleted: true, eventId: eventId };
}

function deleteSignaturesByEventId_(eventId) {
  const sh = getSpreadsheet_().getSheetByName(SHEET_SIGS);
  if (!sh || sh.getLastRow() < 2) return;
  const data = sh.getDataRange().getValues();
  const headers = data[0].map(String);
  const eventCol = headers.indexOf("eventId");
  if (eventCol < 0) return;
  for (let i = data.length - 1; i >= 1; i--) {
    if (String(data[i][eventCol]) === String(eventId)) {
      sh.deleteRow(i + 1);
    }
  }
}

/* ───────────── 서명 ───────────── */

function signatureKey_(schoolName, name) {
  return String(schoolName || "").trim() + "|" + String(name || "").trim();
}

function checkSignature_(payload) {
  const eventId = String(payload.eventId || "");
  const key = signatureKey_(payload.schoolName, payload.name);
  const sigs = readSheetObjects_(SHEET_SIGS);
  const exists = sigs.some(function (s) {
    return String(s.eventId) === eventId && signatureKey_(s.schoolName, s.name) === key;
  });
  return { exists: exists };
}

function submitSignature_(payload) {
  const ev = getEventById_(payload.eventId);
  if (!ev) throw new Error("연수를 찾을 수 없습니다.");
  if (ev.status === "마감") throw new Error("마감된 연수에는 제출할 수 없습니다.");

  const schoolName = String(payload.schoolName || "").trim();
  const name = String(payload.name || "").trim();
  if (!schoolName || !name) throw new Error("소속 학교와 성함을 입력해 주세요.");

  const sigData = String(payload.signatureData || "");
  if (!sigData || sigData.indexOf("data:image/") !== 0) {
    throw new Error("서명 데이터가 올바르지 않습니다.");
  }

  const sigs = readSheetObjects_(SHEET_SIGS);
  const key = signatureKey_(schoolName, name);
  let existingIdx = -1;
  for (let i = 0; i < sigs.length; i++) {
    if (String(sigs[i].eventId) !== String(payload.eventId)) continue;
    if (signatureKey_(sigs[i].schoolName, sigs[i].name) === key) {
      existingIdx = i;
      break;
    }
  }

  if (existingIdx >= 0 && !payload.overwrite) {
    throw new Error("이미 제출한 기록이 있습니다.");
  }

  const row = {
    timestamp: Utilities.formatDate(new Date(), "Asia/Seoul", "yyyy-MM-dd HH:mm:ss"),
    eventId: payload.eventId,
    eventTitle: ev.title,
    schoolName: schoolName,
    name: name,
    signatureData: sigData,
    userAgent: "",
    entryId: existingIdx >= 0 ? String(sigs[existingIdx].entryId || "") : "en_" + Utilities.getUuid().replace(/-/g, "").slice(0, 12),
  };

  if (existingIdx >= 0 && !row.entryId) {
    row.entryId = "en_" + Utilities.getUuid().replace(/-/g, "").slice(0, 12);
  }

  const sh = getSpreadsheet_().getSheetByName(SHEET_SIGS);
  const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);

  if (existingIdx >= 0) {
    const sheetRow = existingIdx + 2;
    headers.forEach(function (h, col) {
      if (row[h] !== undefined) sh.getRange(sheetRow, col + 1).setValue(row[h]);
    });
  } else {
    appendRow_(SHEET_SIGS, row);
  }

  return { success: true, entryId: row.entryId };
}

function getSignatureList_(eventId) {
  if (!eventId) throw new Error("eventId가 필요합니다.");
  const sigs = readSheetObjects_(SHEET_SIGS).filter(function (s) {
    return String(s.eventId) === String(eventId);
  });

  const list = sigs.map(function (s) {
    return {
      entryId: String(s.entryId || ""),
      schoolName: String(s.schoolName || ""),
      name: String(s.name || ""),
      timestamp: String(s.timestamp || ""),
      signatureData: String(s.signatureData || ""),
    };
  });

  list.sort(function (a, b) {
    const schoolCmp = a.schoolName.localeCompare(b.schoolName, "ko");
    if (schoolCmp !== 0) return schoolCmp;
    return a.name.localeCompare(b.name, "ko");
  });

  return {
    total: list.length,
    signatures: list,
  };
}

function deleteSignature_(payload) {
  const eventId = String(payload.eventId || "").trim();
  const entryId = String(payload.entryId || "").trim();
  if (!eventId || !entryId) throw new Error("삭제할 서명 정보가 필요합니다.");

  const sh = getSpreadsheet_().getSheetByName(SHEET_SIGS);
  if (!sh || sh.getLastRow() < 2) throw new Error("서명 기록을 찾을 수 없습니다.");

  const data = sh.getDataRange().getValues();
  const headers = data[0].map(String);
  const eventCol = headers.indexOf("eventId");
  const entryCol = headers.indexOf("entryId");

  for (let i = data.length - 1; i >= 1; i--) {
    if (String(data[i][eventCol]) !== eventId) continue;
    if (String(data[i][entryCol]) === entryId) {
      sh.deleteRow(i + 1);
      return { deleted: true };
    }
  }
  throw new Error("서명 기록을 찾을 수 없습니다.");
}

function getPrintableRegister_(eventId) {
  const ev = getEventById_(eventId);
  if (!ev) throw new Error("연수를 찾을 수 없습니다.");

  const data = getSignatureList_(eventId);
  const rows = data.signatures.map(function (s, idx) {
    return {
      num: idx + 1,
      schoolName: s.schoolName,
      name: s.name,
      signatureData: s.signatureData,
      remarks: "",
      timestamp: s.timestamp,
    };
  });

  return {
    title: ev.title,
    date: ev.date,
    location: ev.location,
    description: ev.description,
    rows: rows,
    total: rows.length,
  };
}

/* ───────────── 유틸 ───────────── */

function formatDate_(val) {
  if (!val) return "";
  if (val instanceof Date) {
    return Utilities.formatDate(val, "Asia/Seoul", "yyyy-MM-dd");
  }
  return String(val).slice(0, 10);
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/**
 * 최초 1회: 시트 생성
 */
function setupSignOnSheets() {
  ensureSheets_();
  Logger.log("SIGN-ON 시트 준비 완료");
}
