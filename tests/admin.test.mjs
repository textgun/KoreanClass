// admin 프로젝트(Admin.gs)가 admin 계정에서만 열리고, Code.gs로 쓴 선생님 시트를 그대로 읽어 모아 보여 주는지 검사하는 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadAppsScript, read, sampleUnit } from './helpers.mjs';

const ADMIN = 'admin@example.com';
const ID_A = '1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-ab';
const ID_B = '1ZyXwVuTsRqPoNmLkJiHgFeDcBa9876543210_-zz';
const url = (id) => `https://docs.google.com/spreadsheets/d/${id}/edit#gid=0`;

// 선생님 한 명의 시트를 실제 Code.gs로 채운다. 단원 1개, 학생 둘의 결과 3개, 작업 기록 2줄
function teacherSheet() {
  const app = loadAppsScript();
  app.get('teacherImportUnits')(JSON.stringify(sampleUnit()));
  app.get('teacherSaveAccess')('민지', ['intro:1'], 0);
  const post = (id, student, daysAgo, percent) => app.get('doPost')({ postData: { contents: JSON.stringify({
    id, student, studiedAt: new Date(Date.now() - daysAgo * 864e5).toISOString(),
    unitTitle: '9단원 - 공원에서 산책했어요', activityName: 'OX 퀴즈', score: 10, correct: 3, wrong: 1, percent
  }) } });
  post('r1', '민지', 1, 80);
  post('r2', '민지', 10, 60);
  post('r3', 'Tran', 2, 100);
  return app;
}

function admin(opts = {}) {
  const a = teacherSheet();
  const b = loadAppsScript();
  const spreadsheets = { [ID_A]: { name: '김 선생님 수업', sheets: a.env.sheets }, [ID_B]: { name: '빈 시트', sheets: b.env.sheets } };
  const app = loadAppsScript({ file: 'apps-script/Admin.gs', owner: ADMIN, visitor: ADMIN, spreadsheets, ...opts });
  return { app, a, b, call: (name, ...args) => app.plain(app.get(name)(...args)) };
}
const errorOf = (fn) => { try { fn(); } catch (e) { return e.message; } assert.fail('오류가 나야 한다'); };
const isDate = (v) => Object.prototype.toString.call(v) === '[object Date]';
const hasDate = (v) => isDate(v) || (!!v && typeof v === 'object' && Object.values(v).some(hasDate));

/* ---------- 잠금 ---------- */

test('admin 계정으로 열면 admin 페이지, 다른 사람에게는 안내 글만 보인다', () => {
  assert.equal(admin().app.get('doGet')({ parameter: {} }).file, 'Admin');
  for (const visitor of ['', 'teacher@example.com']) {
    const out = admin({ visitor }).app.get('doGet')({ parameter: {} });
    assert.equal(out.file, undefined, `방문자 '${visitor}'에게 admin 페이지가 열렸다`);
    assert.match(out.text, /admin 계정/);
  }
  assert.equal(admin({ owner: '', visitor: '' }).app.get('doGet')({ parameter: {} }).file, undefined);
});

for (const [name, args] of [['adminLoad', []], ['adminTeacher', [ID_A]], ['adminAddTeacher', ['김', url(ID_A)]], ['adminRemoveTeacher', [ID_A]]]) {
  test(`${name}은 admin 계정이 아니면 아무것도 하지 않는다`, () => {
    const { app, call } = admin();
    call('adminAddTeacher', '김', url(ID_A));
    const before = app.env.props.get('TEACHERS');
    for (const visitor of ['', 'teacher@example.com']) {
      app.env.visitor = visitor;
      assert.match(errorOf(() => app.get(name)(...args)), /admin 계정/);
    }
    assert.equal(app.env.props.get('TEACHERS'), before);
  });
}

/* ---------- 선생님 넣기·빼기 ---------- */

test('시트 주소로 선생님을 넣으면 요약이 보이고, 시트 id만 넣어도 된다', () => {
  const { call } = admin();
  const list = call('adminAddTeacher', '  김 선생님  ', url(ID_A));
  assert.equal(list.length, 1);
  const t = list[0];
  assert.deepEqual(
    { name: t.name, id: t.id, sheetName: t.sheetName, students: t.students, activities: t.activities, recent7: t.recent7, units: t.units },
    { name: '김 선생님', id: ID_A, sheetName: '김 선생님 수업', students: 2, activities: 3, recent7: 2, units: 1 }
  );
  assert.equal(t.lastWork.action, '단원 공개');
  assert.ok(Date.parse(t.lastStudyAt) > Date.now() - 2 * 864e5);
  assert.deepEqual(call('adminAddTeacher', '박', ID_B).map((x) => x.name), ['김 선생님', '박']);
});

test('빈 이름·시트가 아닌 주소·이미 넣은 시트·공유받지 않은 시트는 넣지 않는다', () => {
  const { app, call } = admin();
  call('adminAddTeacher', '김', url(ID_A));
  const before = app.env.props.get('TEACHERS');
  const add = app.get('adminAddTeacher');
  assert.match(errorOf(() => add('  ', url(ID_B))), /이름/);
  for (const bad of ['', 'https://example.com/x', 'abc', undefined]) assert.match(errorOf(() => add('박', bad)), /주소/);
  assert.match(errorOf(() => add('또 김', ID_A)), /이미/);
  assert.match(errorOf(() => add('최', url('1NotSharedNotSharedNotShared0000'))), /공유/);
  assert.equal(app.env.props.get('TEACHERS'), before);
});

test('빼면 목록에서만 사라지고 선생님 시트는 그대로다', () => {
  const { a, call } = admin();
  call('adminAddTeacher', '김', url(ID_A));
  call('adminAddTeacher', '박', url(ID_B));
  const rows = JSON.stringify([...a.env.sheets].map(([n, s]) => [n, s._rows]));
  assert.deepEqual(call('adminRemoveTeacher', ID_A).map((x) => x.name), ['박']);
  assert.equal(JSON.stringify([...a.env.sheets].map(([n, s]) => [n, s._rows])), rows);
});

test('공유가 끊긴 선생님은 그 줄에만 이유가 보이고 나머지는 그대로 보인다', () => {
  const { app, call } = admin();
  call('adminAddTeacher', '김', url(ID_A));
  call('adminAddTeacher', '박', url(ID_B));
  delete app.env.spreadsheets[ID_A];
  const list = call('adminLoad');
  assert.match(list[0].error, /공유/);
  assert.equal(list[1].error, undefined);
  assert.match(errorOf(() => app.get('adminTeacher')(ID_A)), /공유/);
});

test('목록에 없는 시트 id로는 읽지 않는다', () => {
  const { app } = admin();
  assert.match(errorOf(() => app.get('adminTeacher')(ID_A)), /목록에 없는/);
});

/* ---------- 선생님 한 명 ---------- */

test('학생 기록은 선생님 페이지(Code.gs)가 보는 것과 같다', () => {
  const { a, call } = admin();
  call('adminAddTeacher', '김', url(ID_A));
  const d = call('adminTeacher', ID_A);
  const teacher = a.plain(a.get('teacherLoad')());
  assert.deepEqual(d.results, teacher.results);
  assert.deepEqual(d.students, teacher.students);
  assert.deepEqual(d.students.map((s) => [s.name, s.count, s.recent7, s.avgPercent]), [['민지', 2, 1, 70], ['Tran', 1, 1, 100]]);
});

test('단원은 제목·난이도와 단어·문법·문제 수로 보이고, 깨진 줄은 건너뛴다', () => {
  const { a, call } = admin();
  a.rows('단원').push(['broken', '깨진 줄', 'basic', '{깨짐']);
  call('adminAddTeacher', '김', url(ID_A));
  const u = sampleUnit();
  assert.deepEqual(call('adminTeacher', ID_A).units, [{
    id: u.id, title: u.title, level: u.level, vocabulary: u.vocabulary.length, grammar: u.grammar.length, quizzes: u.quizzes.length
  }]);
});

test('작업 기록은 최근 것이 위로 온다', () => {
  const { a, call } = admin();
  a.get('teacherSaveSettings')({ claudeKey: 'sk-ant-xxxxxxxx' });
  call('adminAddTeacher', '김', url(ID_A));
  const log = call('adminTeacher', ID_A).log;
  assert.deepEqual(log.map((w) => w.action), ['AI 설정', '단원 공개', '단원 가져오기']);
  assert.deepEqual([log[0].target, log[0].detail], ['', 'Claude 키 바꿈']);
  assert.ok(log.every((w) => !isNaN(Date.parse(w.at))));
});

test('탭이 하나도 없는 새 시트는 빈 목록으로 보인다', () => {
  const { call } = admin();
  call('adminAddTeacher', '박', url(ID_B));
  const d = call('adminTeacher', ID_B);
  assert.deepEqual([d.results, d.students, d.log, d.units], [[], [], [], []]);
  const t = call('adminLoad')[0];
  assert.deepEqual([t.students, t.activities, t.units, t.lastWork, t.lastStudyAt], [0, 0, 0, null, '']);
});

test('google.script.run으로 넘기는 값에 Date가 없다', () => {
  const { app } = admin();
  app.get('adminAddTeacher')('김', url(ID_A));
  assert.equal(hasDate(app.get('adminLoad')()), false);
  assert.equal(hasDate(app.get('adminTeacher')(ID_A)), false);
});

// Apps Script는 @OnlyCurrentDoc을 // 설명 안에 적어도 지시로 읽는다. 그러면 Admin.gs가 openById로 시트를 하나도 못 연다 (2026-12-24 실제로 겪음)
test('권한을 시트 하나로 좁히는 지시는 Code.gs에만 있다', () => {
  assert.match(read('apps-script/Code.gs'), /\/\*\* @OnlyCurrentDoc \*\//);
  assert.doesNotMatch(read('apps-script/Admin.gs'), /@OnlyCurrentDoc/);
});
