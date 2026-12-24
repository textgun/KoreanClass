// 학생 이름·언어·학습 기록을 이 기기에 저장하고, 시트에서 단원을 받고, 활동 결과를 구글 시트로 보낸다

// 링크 끝의 ?t=코드로 선생님 시트를 고른다. 코드가 없으면 RESULTS_URL(admin 시트)이다.
// 모르는 코드는 admin 시트로 돌리지 않고 막는다. 돌리면 학생이 모르는 사이 엉뚱한 선생님에게 기록이 간다
const TEACHER = new URLSearchParams(location.search).get('t');
const BAD_LINK = TEACHER !== null && !Object.keys(TEACHERS).includes(TEACHER);
const SHEET_URL = BAD_LINK ? '' : TEACHER === null ? RESULTS_URL : TEACHERS[TEACHER];
// 받은 단원과 못 보낸 결과는 선생님별로 따로 둔다. 한 기기에서 링크를 바꿔 열어도 섞이지 않는다
const byTeacher = (key) => TEACHER === null ? key : key + '_' + TEACHER;

const NAME_KEY = 'kc_student_name';
const LANG_KEY = 'kc_language';
const STATS_KEY = 'kc_stats_v1';
const OUTBOX_KEY = byTeacher('kc_outbox_v1');
const ASSIGNED_KEY = byTeacher('kc_assigned_v1');
let unitRequest = 0;
const UNITS_KEY = byTeacher('kc_units_v1');
// 시트 주소를 오래 비워 두어도 localStorage가 가득 차지 않게 최근 것만 남긴다
const OUTBOX_MAX = 300;
const NAME_MAX = 30;

function defaultStats() { return { xp: 0, level: 1, streak: 0, badges: [], bestScores: {} }; }

function readJSON(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch (e) {
    console.warn('읽기 실패:', key, e);
    return fallback;
  }
}
function writeJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); }
  catch (e) { console.warn('저장 실패:', key, e); }
}

function loadLocal() {
  state.currentStudent = localStorage.getItem(NAME_KEY) || null;
  state.language = localStorage.getItem(LANG_KEY) || 'en';
  state.stats = { ...defaultStats(), ...readJSON(STATS_KEY, {}) };
  if (state.currentStudent && SHEET_URL) {
    state.units = [];
    state.introIds = [];
    return;
  }
  const units = readJSON(UNITS_KEY, []);
  state.units = Array.isArray(units) ? units : [];
}
function saveName(name) { localStorage.setItem(NAME_KEY, name); state.currentStudent = name; }
function saveLanguage(code) { localStorage.setItem(LANG_KEY, code); state.language = code; }
function saveStats() { writeJSON(STATS_KEY, state.stats); }

/* ---------- 단원 받기 ---------- */

// 시트에서 단원을 받아 이 기기에 남긴다. 못 받으면 마지막으로 받은 단원을 그대로 쓴다.
// 화면을 다시 그려야 하면 true. 단원이 바뀌었거나, '불러오는 중'·오류를 보여 주고 있을 때다
async function loadUnits() {
  if (!SHEET_URL) return false;
  const request = ++unitRequest;
  const student = state.currentStudent;
  state.unitsLoading = true;
  try {
    // 학생 이름은 주소와 방문 기록에 남기지 않는다.
    const res = student ? await fetch(SHEET_URL, {
      method:'POST', headers:{'Content-Type':'text/plain;charset=UTF-8'},
      body:JSON.stringify({action:'studentUnits',student}), cache:'no-store'
    }) : await fetch(SHEET_URL + '?units=1', { cache: 'no-store' });
    const data = await res.json();
    if (request !== unitRequest || student !== state.currentStudent) return false;
    if (!data || !Array.isArray(data.units) || (student && !Array.isArray(data.introIds))) throw new Error('단원 목록이 아닙니다');
    const changed = JSON.stringify(data.units) !== JSON.stringify(state.units);
    state.units = data.units;
    state.introIds = data.introIds;
    // 그림은 단원 캐시와 분리한다. 이미 열어 둔 활동은 다시 시작하지 않는다.
    state.pictures = data.pictures || {};
    if (typeof document !== 'undefined') {
      document.querySelectorAll('img[data-picture]').forEach(img => setPrimerSource(img, img.dataset.picture));
    }
    state.loadError = null;
    if (student) {
      writeJSON(ASSIGNED_KEY,{student,units:data.units,introIds:data.introIds});
      return true;
    }
    writeJSON(UNITS_KEY, data.units);
    return changed || data.units.length === 0;
  } catch (e) {
    if (request !== unitRequest || student !== state.currentStudent) return false;
    if (student) {
      const cached = readJSON(ASSIGNED_KEY,null);
      if (cached && cached.student === student && Array.isArray(cached.units) && Array.isArray(cached.introIds)) {
        state.units = cached.units;
        state.introIds = cached.introIds;
      }
      state.loadError = 'loadErrorOffline';
      return true;
    }
    console.warn('단원을 받지 못했습니다. 이 기기에 남은 단원을 씁니다:', e);
    if (state.units.length === 0) state.loadError = 'loadErrorOffline'; // 화면에서 고른 언어로 바꾼다 (i18n.js)
    return state.units.length === 0;
  } finally {
    if (request === unitRequest) state.unitsLoading = false;
  }
}

/* ---------- 결과 전송 ---------- */

// 재전송으로 같은 결과가 두 번 가도 시트가 id로 걸러 낸다
function newResultId() {
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

// 시트 한 줄이 될 활동 결과. 열 이름은 apps-script/Code.gs의 HEADERS와 맞춘다
function makeResult(g) {
  return {
    id: newResultId(),
    studiedAt: new Date().toISOString(),
    student: state.currentStudent,
    unitId: g.unit.id,
    unitTitle: g.unit.title,
    activity: g.activity,
    activityName: ACTIVITIES[g.activity].name,
    score: g.score,
    correct: g.correct,
    wrong: g.wrong,
    percent: g.finalPercent,
    maxCombo: g.maxCombo,
    language: state.language
  };
}

// 결과는 먼저 상자에 넣고 나서 보낸다. 보내다 끊겨도 상자에 남아 다음에 다시 간다
function queueResult(result) {
  const box = readJSON(OUTBOX_KEY, []);
  box.push(result);
  writeJSON(OUTBOX_KEY, box.slice(-OUTBOX_MAX));
}

let _flushing = false;
async function flushOutbox() {
  if (!SHEET_URL || _flushing) return;
  _flushing = true;
  try {
    let box = readJSON(OUTBOX_KEY, []);
    while (box.length > 0) {
      const item = box[0];
      // Apps Script 웹 앱은 CORS 헤더를 주지 않는다. no-cors로 보내면 응답은 못 읽지만 요청은 도착한다.
      // 본문을 문자열로 보내면 text/plain이 되어 사전 요청(preflight)도 생기지 않는다
      await fetch(SHEET_URL, { method: 'POST', mode: 'no-cors', body: JSON.stringify(item) });
      // 보내는 사이 새 결과가 들어왔을 수 있어 다시 읽고 보낸 것만 뺀다
      box = readJSON(OUTBOX_KEY, []).filter(r => r.id !== item.id);
      writeJSON(OUTBOX_KEY, box);
    }
  } catch (e) {
    // 오프라인 등으로 못 보냈다. 상자에 남겨 두고 다음 기회에 보낸다
    console.warn('결과 전송 실패. 다음에 다시 보냅니다:', e);
  } finally {
    _flushing = false;
  }
}

function recordResult(g) {
  queueResult(makeResult(g));
  flushOutbox();
}


function refreshStudentUnits() {
  if (!SHEET_URL) { render(); return; }
  state.units = [];
  state.introIds = [];
  state.loadError = null;
  state.pictures = {};
  const pending = loadUnits();
  render();
  pending.then(changed => { if (changed && state.view === 'student') render(); });
}
