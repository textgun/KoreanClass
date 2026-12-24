// 선생님들의 시트 사본을 읽어 admin에게 선생님별 학생 기록·작업 기록·단원을 모아 보여 주는 웹 앱 (KoreanClass 시트와 따로 둔 Apps Script 프로젝트)

// 이 프로젝트에는 시트가 붙어 있지 않다. 선생님이 admin 계정에 공유한 시트를 주소로 열어 읽기만 하고, 아무것도 쓰지 않는다.
// 다른 시트를 여는 권한은 이 프로젝트에만 있다. 선생님 사본(Code.gs)은 자기 시트 하나만 연다 (context-notes 결정 24)
// Code.gs 맨 위의 권한 좁히기 지시는 이름도 여기 적지 않는다. Apps Script가 설명 글 안의 것도 지시로 읽어 시트를 못 열게 된다

// Code.gs와 같은 탭 이름·열 순서. Code.gs를 바꾸면 여기도 맞춘다. tests/admin.test.mjs가 Code.gs로 쓴 시트를 이 파일로 읽어 본다
const RESULT_SHEET = '결과';
const RESULT_COLS = 12;
const UNIT_SHEET = '단원';
const LOG_SHEET = '작업 기록';
const RESULT_ROWS_MAX = 3000;
const LOG_ROWS_MAX = 500;
// 선생님 목록 [{ name, id }]. 이 프로젝트의 스크립트 속성에 JSON으로 둔다
const TEACHERS_KEY = 'TEACHERS';

// '나만' 배포로 올린다. 그래도 주소가 새어 다른 계정이 열 때를 생각해 한 번 더 확인한다
function doGet() {
  if (!isOwner_()) return ContentService.createTextOutput('admin 계정으로만 열 수 있어요.');
  return HtmlService.createHtmlOutputFromFile('Admin')
    .setTitle('말이음 - 신길한국어센터 · admin')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/* ---------- admin 페이지가 부르는 함수 (google.script.run) ---------- */

// 선생님마다 요약 한 줄. 시트를 못 여는 선생님이 있어도 나머지는 보여 준다
function adminLoad() {
  requireOwner_();
  const now = new Date();
  const weekAgo = now.getTime() - 7 * 24 * 60 * 60 * 1000;
  return teachers_().map(function (t) {
    try {
      const ss = openSheet_(t.id);
      const results = readResults_(ss);
      return {
        name: t.name,
        id: t.id,
        sheetName: ss.getName(),
        students: summarizeResults_(results, now).length,
        activities: results.length,
        recent7: results.filter(function (r) { return Date.parse(r.studiedAt) >= weekAgo; }).length,
        lastStudyAt: results.reduce(function (m, r) { return r.studiedAt > m ? r.studiedAt : m; }, ''),
        units: readUnits_(ss).length,
        lastWork: readLog_(ss, 1)[0] || null
      };
    } catch (err) {
      return { name: t.name, id: t.id, error: err.message };
    }
  });
}

// 선생님 한 명의 학생 기록·작업 기록·단원
function adminTeacher(id) {
  requireOwner_();
  const t = teachers_().find(function (x) { return x.id === id; });
  if (!t) throw new Error('선생님 목록에 없는 시트예요. 새로고침해 주세요.');
  const ss = openSheet_(t.id);
  const results = readResults_(ss);
  return {
    name: t.name,
    id: t.id,
    sheetName: ss.getName(),
    results: results,
    students: summarizeResults_(results, new Date()),
    log: readLog_(ss, LOG_ROWS_MAX),
    units: readUnits_(ss)
  };
}

// 시트를 실제로 열 수 있을 때만 넣는다. 공유가 안 된 시트를 넣어 두고 나중에 헤매지 않게 한다
function adminAddTeacher(name, url) {
  requireOwner_();
  name = String(name == null ? '' : name).trim().slice(0, 30);
  if (!name) throw new Error('선생님 이름을 넣어 주세요.');
  const id = sheetId_(url);
  if (!id) throw new Error('구글 시트 주소를 확인하세요. https://docs.google.com/spreadsheets/d/… 모양이에요.');
  const list = teachers_();
  if (list.some(function (t) { return t.id === id; })) throw new Error('이미 넣은 시트예요.');
  openSheet_(id);
  list.push({ name: name, id: id });
  saveTeachers_(list);
  return adminLoad();
}

// 목록에서만 뺀다. 선생님 시트는 건드리지 않는다
function adminRemoveTeacher(id) {
  requireOwner_();
  saveTeachers_(teachers_().filter(function (t) { return t.id !== id; }));
  return adminLoad();
}

/* ---------- 내부 함수 (이름이 _로 끝나면 브라우저에서 부를 수 없다) ---------- */

// 방문자가 이 프로젝트 주인일 때만 참. 익명 방문자는 이메일이 빈 문자열이다
function isOwner_() {
  const owner = Session.getEffectiveUser().getEmail();
  return !!owner && Session.getActiveUser().getEmail() === owner;
}

function requireOwner_() {
  if (!isOwner_()) throw new Error('admin 계정으로만 쓸 수 있어요.');
}

function teachers_() {
  const raw = PropertiesService.getScriptProperties().getProperty(TEACHERS_KEY);
  const list = raw ? JSON.parse(raw) : [];
  return Array.isArray(list) ? list : [];
}

function saveTeachers_(list) {
  PropertiesService.getScriptProperties().setProperty(TEACHERS_KEY, JSON.stringify(list));
}

// 시트 주소 전체나 시트 id만 받는다
function sheetId_(url) {
  const s = String(url == null ? '' : url).trim();
  const m = s.match(/\/spreadsheets\/d\/([A-Za-z0-9_-]+)/);
  const id = m ? m[1] : s;
  return /^[A-Za-z0-9_-]{20,100}$/.test(id) ? id : '';
}

function openSheet_(id) {
  try {
    return SpreadsheetApp.openById(id);
  } catch (err) {
    throw new Error('시트를 열지 못했어요. 그 선생님이 이 계정에 시트를 공유했는지 확인하세요.');
  }
}

// Code.gs의 readResults_와 같다. google.script.run은 Date를 넘기지 못해 시각은 ISO 문자열로 바꾼다
function readResults_(ss) {
  const sheet = ss.getSheetByName(RESULT_SHEET);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const last = sheet.getLastRow();
  const start = Math.max(2, last - RESULT_ROWS_MAX + 1);
  return sheet.getRange(start, 1, last - start + 1, RESULT_COLS).getValues().map(function (r) {
    return {
      studiedAt: iso_(r[1]) || iso_(r[2]),
      receivedAt: iso_(r[2]),
      student: String(r[3]),
      unit: String(r[4]),
      activity: String(r[5]),
      score: Number(r[6]) || 0,
      correct: Number(r[7]) || 0,
      wrong: Number(r[8]) || 0,
      percent: Number(r[9]) || 0,
      maxCombo: Number(r[10]) || 0,
      language: String(r[11])
    };
  });
}

// Code.gs의 summarizeResults_와 같다. 학생 이름은 누구나 보낼 수 있어 객체 대신 Map에 모은다
function summarizeResults_(results, now) {
  const weekAgo = now.getTime() - 7 * 24 * 60 * 60 * 1000;
  const map = new Map();
  results.forEach(function (r) {
    if (!map.has(r.student)) map.set(r.student, { name: r.student, count: 0, recent7: 0, percentSum: 0, lastAt: '' });
    const s = map.get(r.student);
    s.count++;
    s.percentSum += r.percent;
    if (Date.parse(r.studiedAt) >= weekAgo) s.recent7++;
    if (r.studiedAt > s.lastAt) s.lastAt = r.studiedAt;
  });
  return Array.from(map.values()).map(function (s) {
    return { name: s.name, count: s.count, recent7: s.recent7, avgPercent: Math.round(s.percentSum / s.count), lastAt: s.lastAt };
  }).sort(function (a, b) { return a.lastAt < b.lastAt ? 1 : a.lastAt > b.lastAt ? -1 : 0; });
}

// 단원 내용 전체 대신 제목·난이도와 단어·문법·문제 수만. 내용(JSON)이 깨진 줄은 학생 화면처럼 건너뛴다
function readUnits_(ss) {
  const sheet = ss.getSheetByName(UNIT_SHEET);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const units = [];
  sheet.getRange(2, 1, sheet.getLastRow() - 1, 4).getValues().forEach(function (r) {
    let u = null;
    try { if (r[3]) u = JSON.parse(r[3]); } catch (err) {}
    if (!u || typeof u !== 'object') return;
    const count = function (k) { return Array.isArray(u[k]) ? u[k].length : 0; };
    units.push({
      id: String(u.id || r[0]),
      title: String(u.title || r[1]),
      level: String(u.level || 'basic'),
      vocabulary: count('vocabulary'),
      grammar: count('grammar'),
      quizzes: count('quizzes')
    });
  });
  return units;
}

// 최근 작업이 위로 온다
function readLog_(ss, max) {
  const sheet = ss.getSheetByName(LOG_SHEET);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const last = sheet.getLastRow();
  const start = Math.max(2, last - max + 1);
  return sheet.getRange(start, 1, last - start + 1, 4).getValues().map(function (r) {
    return { at: iso_(r[0]), action: String(r[1]), target: String(r[2]), detail: String(r[3]) };
  }).reverse();
}

function iso_(v) {
  return v && typeof v.getTime === 'function' && !isNaN(v.getTime()) ? v.toISOString() : '';
}
