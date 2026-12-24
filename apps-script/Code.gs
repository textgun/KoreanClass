// 학생 결과를 시트에 적고, 학생 페이지에 단원을 내주고, 선생님 페이지를 여는 웹 앱 (Apps Script)

// 권한을 이 스크립트가 붙은 스프레드시트 하나로 좁힌다. 없으면 드라이브의 모든 스프레드시트 권한을 요청한다
/** @OnlyCurrentDoc */

const SHEET_NAME = '결과';
const HEADERS = ['id', '학습 시각', '받은 시각', '학생', '단원', '활동', '점수', '정답', '오답', '정답률(%)', '최고 콤보', '언어'];

// 단원은 '단원' 탭에 한 줄에 하나. 줄 순서가 학생 화면의 순서다. 학생 페이지는 내용(JSON)만 읽는다
const UNIT_SHEET = '단원';
const UNIT_HEADERS = ['id', '제목', '난이도', '내용(JSON)'];
// 시트 한 칸은 5만 자까지 들어간다
const UNIT_JSON_MAX = 45000;
// 선생님 페이지에서 바꾼 것을 한 줄씩 남긴다. admin 페이지(Admin.gs)가 이 탭을 읽는다
const LOG_SHEET = '작업 기록';
const LOG_HEADERS = ['시각', '작업', '대상', '자세히'];
// js/config.js의 LANGS·LEVELS와 같아야 한다
const LANG_CODES = ['en', 'zh', 'ja', 'th', 'es', 'vi', 'ne', 'hi'];
const LEVEL_CODES = ['basic', 'intermediate', 'advanced', 'master'];
const HANGUL = /[가-힣]/;
// 선생님 화면에 보내는 최근 기록 수. 이보다 오래된 기록은 시트에서 직접 본다
const RESULT_ROWS_MAX = 3000;
const AI_DEFAULTS = { provider: 'claude', claudeModel: 'claude-opus-5-5', geminiModel: 'gemini-4-hydrogen' };

// ?units=1 이면 학생 페이지에 단원을 준다. 선생님 계정으로 열면 선생님 페이지, 그 밖에는 작동 확인 글
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.units) return studentUnits_('');
  if (isOwner_()) {
    return HtmlService.createHtmlOutputFromFile('Teacher')
      .setTitle('말이음 - 신길한국어센터 · 선생님')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  }
  return reply('말이음 - 신길한국어센터 결과 수신기가 작동 중입니다.');
}

function doPost(e) {
  const body = parseBody(e);
  if (body && body.action === 'studentUnits') return studentUnits_(body.student);
  const row = toRow(body);
  if (!row) return reply('invalid');

  // 학생 여럿이 동시에 보내도 줄이 섞이지 않게 한 번에 하나씩 적는다
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getSheet();
    // 학생 페이지는 끊긴 전송을 다시 보낸다. 같은 id는 한 번만 적는다
    const dup = sheet.getRange('A:A').createTextFinder(row[0]).matchEntireCell(true).findNext();
    if (dup) return reply('duplicate');
    sheet.appendRow(row);
    return reply('ok');
  } finally {
    lock.releaseLock();
  }
}

function parseBody(e) {
  try { return JSON.parse(e.postData.contents); } catch (err) { return null; }
}

// 받은 값을 그대로 믿지 않는다. 주소를 아는 누구나 보낼 수 있기 때문이다
function toRow(d) {
  if (!d || typeof d !== 'object') return null;
  const id = text(d.id, 40);
  const student = text(d.student, 30);
  if (!id || !student) return null;
  const studiedAt = new Date(d.studiedAt);
  return [
    id,
    isNaN(studiedAt.getTime()) ? '' : studiedAt,
    new Date(),
    student,
    text(d.unitTitle || d.unitId, 100),
    text(d.activityName || d.activity, 40),
    num(d.score),
    num(d.correct),
    num(d.wrong),
    num(d.percent),
    num(d.maxCombo),
    text(d.language, 10)
  ];
}

// = + - @ 로 시작하는 글은 시트가 수식으로 읽는다. 앞에 ' 를 붙여 글자로 남긴다
function text(v, max) {
  const s = String(v == null ? '' : v).trim().slice(0, max);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.min(Math.round(n), 1000000)) : 0;
}

function getSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function reply(msg) {
  return ContentService.createTextOutput(msg);
}

/* ---------- 선생님 페이지가 부르는 함수 (google.script.run) ----------
   학생용 배포와 선생님용 배포가 같은 코드라, 함수마다 선생님 계정인지 다시 확인한다.
   이름이 _로 끝나는 함수는 Apps Script가 브라우저에서 부를 수 없게 막는다. 내부 함수는 모두 _로 끝낸다 */

function teacherLoad() {
  requireOwner_();
  const results = readResults_();
  return { units: readUnits_(), results: results, students: summarizeResults_(results, new Date()), settings: settingsView_() };
}

// id가 없으면 새 단원, 있으면 그 단원을 바꾼다
function teacherSaveUnit(input) {
  requireOwner_();
  const unit = validateUnit_(input);
  return withLock_(function () {
    const units = readUnits_();
    const i = unit.id ? units.findIndex(function (u) { return u.id === unit.id; }) : -1;
    if (i >= 0) {
      units[i] = unit;
    } else {
      if (!unit.id) unit.id = newUnitId_(units);
      units.push(unit);
    }
    writeUnits_(units);
    logWork_(i >= 0 ? '단원 수정' : '단원 추가', unit.title, unit.id);
    return { unit: unit, units: units };
  });
}

function teacherDeleteUnit(id) {
  requireOwner_();
  return withLock_(function () {
    const all = readUnits_();
    const gone = all.find(function (u) { return u.id === id; });
    const units = all.filter(function (u) { return u.id !== id; });
    writeUnits_(units);
    if (gone) logWork_('단원 삭제', gone.title, gone.id);
    return units;
  });
}

// delta가 음수면 한 칸 위로, 양수면 한 칸 아래로
function teacherMoveUnit(id, delta) {
  requireOwner_();
  return withLock_(function () {
    const units = readUnits_();
    const i = units.findIndex(function (u) { return u.id === id; });
    const j = i + (delta < 0 ? -1 : 1);
    if (i >= 0 && j >= 0 && j < units.length) {
      const t = units[i]; units[i] = units[j]; units[j] = t;
      writeUnits_(units);
      logWork_('단원 순서', t.title, delta < 0 ? '위로' : '아래로');
    }
    return units;
  });
}

// 단원 하나 또는 배열. 전부 검사를 통과해야 넣는다.
// 이미 있는 id면 덮어쓰지 않고 새 id로 더한다. 실수로 같은 걸 두 번 넣어도 기존 단원이 사라지지 않는다
function teacherImportUnits(jsonText) {
  requireOwner_();
  let data;
  try { data = JSON.parse(jsonText); } catch (err) { throw new Error('JSON 형식이 아니에요. 괄호와 따옴표를 확인하세요.'); }
  const list = Array.isArray(data) ? data : [data];
  if (list.length === 0) throw new Error('가져올 단원이 없어요.');
  const checked = list.map(function (u, i) {
    try { return validateUnit_(u); } catch (err) { throw new Error((i + 1) + '번째 단원\n' + err.message); }
  });
  return withLock_(function () {
    const units = readUnits_();
    checked.forEach(function (u) {
      if (!u.id || units.some(function (x) { return x.id === u.id; })) u.id = newUnitId_(units);
      units.push(u);
    });
    writeUnits_(units);
    logWork_('단원 가져오기', checked.length + '개', checked.map(function (u) { return u.title; }).join(', '));
    return { added: checked.length, units: units };
  });
}

// 키는 빈 값이면 그대로 두고, null이면 지운다. 화면에는 가린 키만 돌려준다
function teacherSaveSettings(s) {
  requireOwner_();
  s = s || {};
  const p = PropertiesService.getScriptProperties();
  // 작업 기록에는 바뀐 칸만 적는다. 키는 값 대신 바꿨는지 지웠는지만 적는다
  const names = { AI_PROVIDER: '사용 AI', CLAUDE_MODEL: 'Claude 모델', GEMINI_MODEL: 'Gemini 모델', CLAUDE_KEY: 'Claude 키', GEMINI_KEY: 'Gemini 키' };
  const before = {};
  Object.keys(names).forEach(function (k) { before[k] = p.getProperty(k); });
  try {
    if (s.provider === 'claude' || s.provider === 'gemini') p.setProperty('AI_PROVIDER', s.provider);
    [['claudeModel', 'CLAUDE_MODEL'], ['geminiModel', 'GEMINI_MODEL']].forEach(function (f) {
      if (typeof s[f[0]] !== 'string') return;
      const m = s[f[0]].trim();
      if (!m) { p.deleteProperty(f[1]); return; }
      if (!/^[A-Za-z0-9._-]{1,60}$/.test(m)) throw new Error('모델 이름에는 영문·숫자·. - _ 만 쓸 수 있어요: ' + m);
      p.setProperty(f[1], m);
    });
    [['claudeKey', 'CLAUDE_KEY'], ['geminiKey', 'GEMINI_KEY']].forEach(function (f) {
      if (s[f[0]] === null) { p.deleteProperty(f[1]); return; }
      if (typeof s[f[0]] !== 'string' || !s[f[0]].trim()) return;
      const k = s[f[0]].trim();
      if (/\s/.test(k) || k.length > 300) throw new Error('API 키 모양이 아니에요. 공백 없이 한 줄로 붙여 넣으세요.');
      p.setProperty(f[1], k);
    });
  } finally {
    // 중간에 잘못된 칸이 있어도 그 앞 칸은 이미 저장됐다. 저장된 것은 빠짐없이 남긴다
    const changes = Object.keys(names).filter(function (k) { return p.getProperty(k) !== before[k]; }).map(function (k) {
      const v = p.getProperty(k);
      return names[k] + ' ' + (/_KEY$/.test(k) ? (v ? '바꿈' : '지움') : (v || '기본값'));
    });
    if (changes.length) logWork_('AI 설정', '', changes.join(', '));
  }
  return settingsView_();
}

// 학생 링크 끝의 ?t=코드. js/config.js의 TEACHERS에 등록한 코드와 같아야 학생 링크가 열린다. 비우면 기본 주소
function teacherSaveStudentCode(code) {
  requireOwner_();
  code = String(code == null ? '' : code).trim();
  if (!/^[a-z0-9-]{0,20}$/.test(code)) throw new Error('코드에는 영어 소문자·숫자·- 만 20자까지 쓸 수 있어요.');
  const p = PropertiesService.getScriptProperties();
  if (code === (p.getProperty('STUDENT_CODE') || '')) return settingsView_();
  if (code) p.setProperty('STUDENT_CODE', code); else p.deleteProperty('STUDENT_CODE');
  logWork_('학생 링크', code || '기본 주소', '');
  return settingsView_();
}

// AI로 단원을 만들 때만 키를 선생님 페이지로 내려보낸다. 호출은 브라우저가 한다 (context-notes 결정 17)
function teacherAiConfig(provider) {
  requireOwner_();
  const prov = provider === 'gemini' ? 'gemini' : 'claude';
  const key = PropertiesService.getScriptProperties().getProperty(prov === 'claude' ? 'CLAUDE_KEY' : 'GEMINI_KEY');
  if (!key) throw new Error((prov === 'claude' ? 'Claude' : 'Gemini') + ' API 키가 없어요. 설정 탭에서 먼저 넣어 주세요.');
  return { provider: prov, model: settingsView_()[prov + 'Model'], key: key };
}

/* ---------- 내부 함수 ---------- */

// 방문자가 스크립트 주인일 때만 참. 익명 방문자는 이메일이 빈 문자열이다
function isOwner_() {
  const owner = Session.getEffectiveUser().getEmail();
  return !!owner && Session.getActiveUser().getEmail() === owner;
}

function requireOwner_() {
  if (!isOwner_()) throw new Error('선생님 계정으로만 쓸 수 있어요.');
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try { return fn(); } finally { lock.releaseLock(); }
}

// 시트마다 주인이 한 명이라 '누가'는 적지 않는다. 대상·자세히는 선생님이 넣은 글이라 수식으로 읽히지 않게 한다
function logWork_(action, target, detail) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(LOG_SHEET) || ss.insertSheet(LOG_SHEET);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(LOG_HEADERS);
    sheet.setFrozenRows(1);
  }
  sheet.appendRow([new Date(), action, text(target, 100), text(detail, 300)]);
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function readUnits_() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(UNIT_SHEET);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, UNIT_HEADERS.length).getValues();
  const units = [];
  rows.forEach(function (r) {
    // 시트를 손으로 고치다 깨진 줄은 건너뛴다. 한 줄 때문에 학생 화면 전체가 비지 않게 한다
    try { if (r[3]) units.push(JSON.parse(r[3])); } catch (err) {}
  });
  return units;
}

// 매번 표 전체를 다시 쓴다. 추가·수정·삭제·순서 바꾸기를 한 가지 방법으로 처리한다
function writeUnits_(units) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(UNIT_SHEET) || ss.insertSheet(UNIT_SHEET);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(UNIT_HEADERS);
    sheet.setFrozenRows(1);
  }
  const last = sheet.getLastRow();
  if (last > 1) sheet.getRange(2, 1, last - 1, UNIT_HEADERS.length).clearContent();
  if (units.length > 0) {
    sheet.getRange(2, 1, units.length, UNIT_HEADERS.length).setValues(units.map(function (u) {
      return [u.id, text(u.title, 100), u.level, JSON.stringify(u)];
    }));
  }
}

function newUnitId_(units) {
  let id;
  do {
    id = 'u-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  } while (units.some(function (u) { return u.id === id; }));
  return id;
}

// 학생 화면이 깨지지 않게 저장 전에 검사한다. 통과하면 쓰는 칸만 남긴 단원을, 아니면 이유를 모아 던진다
function validateUnit_(u) {
  if (!u || typeof u !== 'object' || Array.isArray(u)) throw new Error('단원 형식이 아니에요.');
  const errors = [];
  const str = function (v, max) { return String(v == null ? '' : v).trim().slice(0, max); };
  const list = function (v) { return Array.isArray(v) ? v : []; };
  const langs = function (obj, max) {
    const out = {};
    if (obj && typeof obj === 'object') LANG_CODES.forEach(function (c) { const s = str(obj[c], max); if (s) out[c] = s; });
    return out;
  };
  const out = {};

  const id = u.id == null ? '' : String(u.id).trim();
  if (id) {
    if (/^[A-Za-z0-9_-]{1,40}$/.test(id)) out.id = id;
    else errors.push('id는 영문·숫자·-·_ 로 40자까지예요: ' + id);
  }
  if (u.level && LEVEL_CODES.indexOf(u.level) < 0) errors.push('모르는 난이도예요: ' + u.level);
  out.level = LEVEL_CODES.indexOf(u.level) >= 0 ? u.level : 'basic';
  out.title = str(u.title, 100);
  if (!out.title) errors.push('단원 제목이 비었어요.');

  // 칸을 전부 비워 둔 항목은 편집기에서 '추가'만 누른 것이라 조용히 뺀다
  out.vocabulary = list(u.vocabulary).map(function (v) {
    v = v || {};
    const item = { word: str(v.word, 50), romanization: str(v.romanization, 80), emoji: str(v.emoji, 16), translations: langs(v.translations, 200) };
    if (v.image != null) {
      if (!GALLERY_CARDS.some(c => c[0] === v.image)) errors.push('그림 자료실에 없는 번호입니다.');
      else item.image = v.image;
    }
    return item;
  }).filter(function (v) { return v.image || v.word || v.romanization || Object.keys(v.translations).length; });
  out.vocabulary.forEach(function (v, i) {
    const label = '단어 ' + (i + 1) + (v.word ? '(' + v.word + ')' : '');
    if (!v.word) errors.push(label + ': 한국어 단어가 비었어요.');
    if (!v.translations.en) errors.push(label + ': 영어 뜻이 비었어요.');
    Object.keys(v.translations).forEach(function (c) {
      if (HANGUL.test(v.translations[c])) errors.push(label + ': ' + c + ' 뜻에 한글이 섞였어요.');
    });
  });

  out.grammar = list(u.grammar).map(function (g) {
    g = g || {};
    return {
      pattern: str(g.pattern, 80),
      explanation: langs(g.explanation, 600),
      examples: list(g.examples).map(function (ex) {
        const item = Object.assign({ ko: str(ex && ex.ko, 200) }, langs(ex, 200));
        if (ex && str(ex.oxWrong, 200)) {
          item.oxWrong = str(ex.oxWrong, 200);
          item.oxReason = langs(ex.oxReason, 200);
        }
        // 문장 순서 게임이 정답으로 받을 다른 어순
        const orders = list(ex && ex.orders).map(function (o) { return str(o, 200); }).filter(Boolean);
        if (orders.length) item.orders = orders;
        return item;
      })
        .filter(function (ex) { return ex.ko || Object.keys(ex).length > 1; })
    };
  }).filter(function (g) { return g.pattern || g.examples.length || Object.keys(g.explanation).length; });
  out.grammar.forEach(function (g, i) {
    const label = '문법 ' + (i + 1) + (g.pattern ? '(' + g.pattern + ')' : '');
    if (!g.pattern) errors.push(label + ': 문법 패턴이 비었어요.');
    // 빈칸 채우기·문장 순서·OX 퀴즈는 예문으로 문제를 만든다
    if (g.examples.length === 0) errors.push(label + ': 예문이 하나 이상 있어야 해요.');
    g.examples.forEach(function (ex, j) {
      if (ex.oxWrong) {
        const tokens = function (s) { return s.replace(/[.!?,]/g, '').split(/\s+/).sort().join(' '); };
        if (tokens(ex.ko) === tokens(ex.oxWrong)) errors.push(label + ' 예문 ' + (j + 1) + ': OX 오답은 어순이나 문장 부호만 바꾸면 안 돼요.');
      }
      // 학생은 예문 낱말 카드(문장 끝 부호만 뗀 것)로 문장을 만든다. 낱말이 하나라도 다르면 그 어순은 만들 수 없다
      const cards = function (s) { return s.replace(/[.?!]+$/, '').trim().split(/\s+/).sort().join(' '); };
      (ex.orders || []).forEach(function (o) {
        if (cards(o) !== cards(ex.ko)) errors.push(label + ' 예문 ' + (j + 1) + ': 다른 어순은 예문 낱말을 빠짐없이 한 번씩만 써야 해요. (' + o + ')');
      });
      if (!ex.ko) errors.push(label + ' 예문 ' + (j + 1) + ': 한국어 문장이 비었어요.');
      if (!ex.en) errors.push(label + ' 예문 ' + (j + 1) + ': 영어 번역이 비었어요.');
      LANG_CODES.forEach(function (c) {
        if (ex[c] && HANGUL.test(ex[c])) errors.push(label + ' 예문 ' + (j + 1) + ': ' + c + ' 번역에 한글이 섞였어요.');
      });
    });
  });

  out.quizzes = list(u.quizzes).map(function (q) {
    q = q || {};
    // 빈 보기는 빼고, 정답 번호를 남은 보기에 맞춰 옮긴다
    const raw = list(q.options).map(function (o) { return str(o, 100); });
    const correct = Number(q.correct);
    const options = [];
    let newCorrect = -1;
    raw.forEach(function (o, i) {
      if (!o) return;
      if (i === correct) newCorrect = options.length;
      options.push(o);
    });
    return { question: str(q.question, 300), options: options, correct: newCorrect, hint: langs(q.hint, 300) };
  }).filter(function (q) { return q.question || q.options.length || Object.keys(q.hint).length; });
  out.quizzes.forEach(function (q, i) {
    const label = '문제 ' + (i + 1);
    if (!q.question) errors.push(label + ': 문제 문장이 비었어요.');
    if (q.options.length < 2) errors.push(label + ': 보기가 2개 이상 있어야 해요.');
    else if (q.correct < 0) errors.push(label + ': 정답 보기를 골라 주세요.');
  });

  if (!out.vocabulary.length && !out.grammar.length && !out.quizzes.length) {
    errors.push('단어·문법·문제 중 하나는 있어야 해요.');
  }
  if (errors.length === 0 && JSON.stringify(out).length > UNIT_JSON_MAX) {
    errors.push('단원이 너무 커요. 두 단원으로 나눠 주세요.');
  }
  if (errors.length > 0) {
    const shown = errors.slice(0, 10);
    if (errors.length > 10) shown.push('…그 밖에 ' + (errors.length - 10) + '개');
    throw new Error(shown.join('\n'));
  }
  return out;
}

// google.script.run은 Date를 넘기지 못한다. 시각은 ISO 문자열로 바꿔 보낸다
function readResults_() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const last = sheet.getLastRow();
  const start = Math.max(2, last - RESULT_ROWS_MAX + 1);
  return sheet.getRange(start, 1, last - start + 1, HEADERS.length).getValues().map(function (r) {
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

function iso_(v) {
  return v && typeof v.getTime === 'function' && !isNaN(v.getTime()) ? v.toISOString() : '';
}

// 학생별 활동 수·최근 7일·평균 정답률·마지막 학습. 최근에 공부한 학생이 위로 온다.
// 학생 이름은 누구나 보낼 수 있어 '__proto__' 같은 이름도 올 수 있다. 그래서 객체 대신 Map에 모은다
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

function settingsView_() {
  const p = PropertiesService.getScriptProperties();
  return {
    provider: p.getProperty('AI_PROVIDER') || AI_DEFAULTS.provider,
    claudeModel: p.getProperty('CLAUDE_MODEL') || AI_DEFAULTS.claudeModel,
    geminiModel: p.getProperty('GEMINI_MODEL') || AI_DEFAULTS.geminiModel,
    claudeKey: mask_(p.getProperty('CLAUDE_KEY')),
    geminiKey: mask_(p.getProperty('GEMINI_KEY')),
    studentCode: p.getProperty('STUDENT_CODE') || ''
  };
}

function mask_(k) {
  return k ? k.slice(0, 6) + '…' + k.slice(-4) : '';
}

// 교사용 원문은 공개 단원 JSON과 분리한다. 저장할 때마다 새 버전을 추가한다.
const MATERIAL_SHEET = '교재 Markdown';
function teacherSaveMarkdown(markdown, level) {
  requireOwner_();
  if (typeof markdown !== 'string' || !markdown.trim()) throw new Error('교재 내용이 비어 있어요.');
  if (LEVEL_CODES.indexOf(level) < 0) throw new Error('난이도를 확인하세요.');
  const body = JSON.stringify(markdown);
  if (body.length > 49000) throw new Error('시트 한 칸에 담기 어려워요. MD로 내려받거나 단원별로 나눠 주세요.');
  const heading = markdown.match(/^#\s+(.+)$/m);
  return withLock_(function () {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(MATERIAL_SHEET) || ss.insertSheet(MATERIAL_SHEET);
    if (!sheet.getLastRow()) sheet.appendRow(['저장 시각','난이도','제목','Markdown (JSON)']);
    const name = heading ? heading[1].trim().slice(0,100) : '교재';
    sheet.appendRow([new Date().toISOString(),level,'MD · ' + name,body]);
    logWork_('교재 저장', name, level);
    return sheet.getLastRow();
  });
}
function teacherListMarkdown() {
  requireOwner_();
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(MATERIAL_SHEET);
  if (!sheet || sheet.getLastRow() < 2) return [];
  return sheet.getRange(2,1,sheet.getLastRow()-1,3).getValues().map(function (r,i) {
    return { row:i+2, date:String(r[0]), level:r[1], title:String(r[2]) };
  }).reverse();
}
function teacherReadMarkdown(row) {
  requireOwner_();
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(MATERIAL_SHEET);
  if (!sheet || !Number.isInteger(row) || row < 2 || row > sheet.getLastRow()) throw new Error('교재를 찾지 못했어요.');
  const data = sheet.getRange(row,2,1,3).getValues()[0];
  return { level:data[0], markdown:JSON.parse(data[2]) };
}

// js/primer-data.js와 일치하는지 tests/gallery.test.mjs에서 검사한다. [그림 번호, 단어, 과]
const GALLERY_CARDS = [
  [24,"아이",3], [28,"오이",3], [32,"우유",3],
  [43,"고구마",4], [47,"노아",4], [51,"거미",4], [55,"나무",4],
  [62,"토마토",5], [66,"카드",5], [70,"코코아",5], [74,"기도",5], [78,"쿠키",5], [82,"코",5],
  [89,"차",6], [93,"포도",6], [97,"자두",6], [101,"바다",6],
  [108,"하나님",7], [112,"하루",7], [116,"호두",7], [120,"도로",7], [124,"후추",7], [128,"다리",7], [132,"하마",7], [136,"나라",7],
  [143,"버스",8], [147,"의자",8], [151,"우리",8], [155,"지도",8], [159,"의사",8], [163,"기도",8],
  [170,"여자",9], [174,"우유",9], [178,"야구",9], [182,"요리",9],
  [189,"얘기",10], [193,"예수",10], [197,"새우",10], [201,"에너지",10],
  [208,"사과",11], [212,"위로",11], [216,"회개",11], [220,"스웨터",11], [224,"교회",11], [228,"귀",11], [232,"돼지",11], [236,"구원",11],
  [245,"쓰다",12], [249,"꿈",12], [253,"뛰다",12], [257,"뿌리",12], [261,"찌개",12], [265,"꼬리",12],
  [282,"책",15], [286,"손",15], [290,"은혜",15], [294,"구원",15], [298,"부엌",15], [302,"수박",15], [306,"눈",15], [310,"아멘",15], [314,"천국",15], [318,"밖",15],
  [325,"걷다",16], [329,"꽃",16], [333,"옷",16], [337,"좋다",16], [341,"밭",16], [345,"빛",16], [349,"낮",16], [353,"있다",16],
  [362,"밤",17], [366,"입",17], [370,"믿음",17], [374,"숲",17], [378,"기쁨",17], [382,"십자가",17], [386,"하나님",17], [390,"옆",17],
  [397,"공",18], [401,"물",18], [405,"얼굴",18], [409,"부활",18], [413,"가방",18], [417,"사랑",18], [421,"성경",18], [425,"하늘",18], [429,"찬양",18], [433,"열매",18], [437,"성령",18], [441,"말씀",18],
  [451,"앉다",19], [455,"젊다",19], [459,"많다",19], [463,"핥다",19], [467,"없다",19], [471,"밝다",19], [475,"넓다",19], [479,"읽다",19], [483,"싫다",19], [487,"값",19],
];
const GALLERY_SHEET = '입문 그림 교체';
const GALLERY_HEADERS = ['그림 번호', '단어', '교체 그림', '수정 번호'];

// 파일명이나 외부 주소는 받지 않는다. 캔버스가 다시 인코딩한 이미지 한 장만 저장한다.
function validPicture_(src) {
  return typeof src === 'string' && src.length <= 48000 &&
    /^data:image\/(?:webp;base64,UklGR[A-Za-z0-9+/]{6}XRUJQ|png;base64,iVBORw0KGgo|jpeg;base64,\/9j\/)[A-Za-z0-9+/]+={0,2}$/.test(src);
}

function galleryRows_(sheet) {
  if (!sheet || !sheet.getLastRow()) return [];
  const header = sheet.getRange(1,1,1,4).getValues()[0];
  if (header.join('|') !== GALLERY_HEADERS.join('|')) throw new Error('입문 그림 교체 시트의 열 제목을 확인하세요.');
  const n = sheet.getLastRow()-1;
  return n ? sheet.getRange(2,1,n,4).getValues() : [];
}

function galleryData_() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(GALLERY_SHEET);
  const pictures = {}, revisions = {};
  for (const [id, , src, rev] of galleryRows_(sheet)) {
    if (!GALLERY_CARDS.some(c => c[0] === id)) continue;
    if (validPicture_(src)) pictures[id] = src;
    revisions[id] = Number(rev) || 0;
  }
  return { pictures, revisions };
}

function teacherGallery() {
  requireOwner_();
  return Object.assign({ cards:GALLERY_CARDS },galleryData_());
}

function teacherChangePicture(id, image, revision) {
  requireOwner_();
  const card = GALLERY_CARDS.find(c => c[0] === id);
  if (!card) throw new Error('등록되지 않은 그림입니다.');
  if (image !== null && !validPicture_(image)) throw new Error('그림 형식이나 크기를 확인하세요.');
  return withLock_(function () {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(GALLERY_SHEET) || ss.insertSheet(GALLERY_SHEET);
    const rows = galleryRows_(sheet);
    const i = rows.findIndex(r => r[0] === id);
    const current = i < 0 ? 0 : Number(rows[i][3]) || 0;
    if (current !== revision) throw new Error('다른 창에서 그림이 바뀌었어요. 자료실을 새로고침하고 다시 선택하세요.');
    if (!sheet.getLastRow()) { sheet.appendRow(GALLERY_HEADERS); sheet.setFrozenRows(1); }
    const row = [id,card[1],image || '',current+1];
    if (i < 0) sheet.appendRow(row);
    else sheet.getRange(i+2,1,1,4).setValues([row]);
    logWork_(image ? '그림 교체' : '그림 되돌림', id + ' ' + card[1], '입문 ' + card[2] + '과');
    return current+1;
  });
}
const INTRO_TITLES = ["한글의 원리","자음과 모음","ㅏ ㅓ ㅗ ㅜ","ㄱ ㄴ ㅁ ㅅ ㅇ","ㄱ ㅋ ㄷ ㅌ","ㅂ ㅍ ㅈ ㅊ","ㄹ ㅇ ㅎ","ㅡ ㅣ ㅢ","ㅑ ㅕ ㅛ ㅠ","ㅐ ㅒ ㅔ ㅖ","ㅚ ㅘ ㅙ ㅟ ㅝ ㅞ","쌍자음","자모 조합표","음절의 구조","받침 ㄱ ㅋ ㄲ ㄴ","받침 ㄷ ㅌ ㅅ ㅈ ㅊ ㅎ ㅆ","받침 ㅁ ㅂ ㅍ","받침 ㄹ ㅇ","겹받침","종합 복습"];
const ACCESS_SHEET = '학생별 단원';
const ACCESS_HEADERS = ['대상(JSON)', '공개 단원(JSON)', '수정 번호'];

function accessCatalog_() {
  return INTRO_TITLES.map((title,i) => ({id:'intro:'+(i+1),title:(i+1)+'과 · '+title,level:'intro'}))
    .concat(readUnits_().map(u => ({id:u.id,title:u.title,level:u.level || 'basic'})));
}

// 빈 이름은 공통 기본값. null은 앞으로 생길 단원까지 전체, []는 모두 닫기.
function accessRows_() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ACCESS_SHEET);
  if (!sheet || !sheet.getLastRow()) return [];
  if (sheet.getRange(1,1,1,3).getValues()[0].join('|') !== ACCESS_HEADERS.join('|'))
    throw new Error('학생별 단원 시트의 첫 행을 확인하세요.');
  const n = sheet.getLastRow()-1;
  if (!n) return [];
  return sheet.getRange(2,1,n,3).getValues().map(function (row) {
    const name = JSON.parse(row[0]);
    const ids = JSON.parse(row[1]);
    if (typeof name !== 'string' || !(ids === null || ids === 'default' || Array.isArray(ids)))
      throw new Error('학생별 단원 설정을 확인하세요.');
    return {name,ids,revision:Number(row[2])};
  });
}

function teacherAccess() {
  requireOwner_();
  return {catalog:accessCatalog_(), rules:accessRows_()};
}

function teacherSaveAccess(name, ids, revision) {
  requireOwner_();
  if (typeof name !== 'string' || name.length > 30 || (name && !name.trim())) throw new Error('학생 이름을 확인하세요.');
  name = name.trim().normalize('NFC');
  return withLock_(function () {
    if (Array.isArray(ids)) {
      const valid = new Set(accessCatalog_().map(u => u.id));
      if (!ids.every(id => valid.has(id))) throw new Error('단원이 변경됐어요. 새로고침 후 다시 선택하세요.');
      ids = Array.from(new Set(ids));
    } else if (ids !== null && !(name && ids === 'default')) throw new Error('공개 방식을 확인하세요.');
    const rows = accessRows_();
    const i = rows.findIndex(r => r.name === name);
    if (revision !== (i < 0 ? 0 : rows[i].revision)) throw new Error('다른 창에서 설정이 바뀌었어요. 새로고침해 주세요.');
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(ACCESS_SHEET) || ss.insertSheet(ACCESS_SHEET);
    if (!sheet.getLastRow()) { sheet.appendRow(ACCESS_HEADERS); sheet.setFrozenRows(1); }
    const row = [JSON.stringify(name),JSON.stringify(ids),revision+1];
    if (i < 0) sheet.appendRow(row);
    else sheet.getRange(i+2,1,1,3).setValues([row]);
    logWork_('단원 공개', name || '모든 학생 기본값', ids === null ? '전체 공개' : ids === 'default' ? '기본값 따름' : ids.length + '개 단원');
    return {name,ids,revision:revision+1};
  });
}

function studentUnits_(name) {
  const rules = accessRows_();
  const key = String(name || '').trim().normalize('NFC');
  const rule = rules.find(r => r.name === key && r.ids !== 'default') || rules.find(r => !r.name);
  const allowed = rule && Array.isArray(rule.ids) ? new Set(rule.ids) : null;
  const result = { units:readUnits_().filter(u => !allowed || allowed.has(u.id)),
    introIds:INTRO_TITLES.map((_,i) => 'intro:'+(i+1)).filter(id => !allowed || allowed.has(id)) };
  try {
    const pictures = galleryData_().pictures;
    const linked = new Set(result.units.flatMap(u => (u.vocabulary || []).map(v => v.image)));
    result.pictures = {};
    for (const [id,,lesson] of GALLERY_CARDS) {
      if (pictures[id] && (linked.has(id) || result.introIds.includes('intro:'+lesson))) result.pictures[id] = pictures[id];
    }
  } catch (err) { console.warn('그림 자료실 조회 실패',err.message); }
  return json_(result);
}
