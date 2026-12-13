// 학생 이름·언어·학습 기록을 이 기기에 저장하고, 활동 결과를 구글 시트로 보낸다

const NAME_KEY = 'kc_student_name';
const LANG_KEY = 'kc_language';
const STATS_KEY = 'kc_stats_v1';
const OUTBOX_KEY = 'kc_outbox_v1';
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
}
function saveName(name) { localStorage.setItem(NAME_KEY, name); state.currentStudent = name; }
function saveLanguage(code) { localStorage.setItem(LANG_KEY, code); state.language = code; }
function saveStats() { writeJSON(STATS_KEY, state.stats); }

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
  if (!RESULTS_URL || _flushing) return;
  _flushing = true;
  try {
    let box = readJSON(OUTBOX_KEY, []);
    while (box.length > 0) {
      const item = box[0];
      // Apps Script 웹 앱은 CORS 헤더를 주지 않는다. no-cors로 보내면 응답은 못 읽지만 요청은 도착한다.
      // 본문을 문자열로 보내면 text/plain이 되어 사전 요청(preflight)도 생기지 않는다
      await fetch(RESULTS_URL, { method: 'POST', mode: 'no-cors', body: JSON.stringify(item) });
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
