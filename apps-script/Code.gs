// 학생 페이지가 보낸 활동 결과를 구글 시트 '결과' 탭에 한 줄씩 적는 웹 앱 (Apps Script)

// 권한을 이 스크립트가 붙은 스프레드시트 하나로 좁힌다. 없으면 드라이브의 모든 스프레드시트 권한을 요청한다
/** @OnlyCurrentDoc */

const SHEET_NAME = '결과';
const HEADERS = ['id', '학습 시각', '받은 시각', '학생', '단원', '활동', '점수', '정답', '오답', '정답률(%)', '최고 콤보', '언어'];

// 배포 주소를 브라우저로 열어 보면 이 글이 나온다. 배포가 됐는지 확인하는 용도다
function doGet() {
  return reply('KoreanClass 결과 수신기가 작동 중입니다.');
}

function doPost(e) {
  const row = toRow(parseBody(e));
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
