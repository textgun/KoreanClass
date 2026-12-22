// 선생님 페이지가 부르는 Apps Script 함수(단원 저장·검사·순서, 기록 요약, 설정)와 잠금을 검사하는 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadAppsScript, sampleUnit } from './helpers.mjs';

const TEACHER_FNS = [
  ['teacherLoad', []],
  ['teacherSaveUnit', [{ title: 'x', vocabulary: [{ word: '물', translations: { en: 'water' } }] }]],
  ['teacherDeleteUnit', ['u09-park']],
  ['teacherMoveUnit', ['u09-park', 1]],
  ['teacherImportUnits', ['{}']],
  ['teacherSaveSettings', [{ claudeKey: 'sk-ant-xxx' }]],
  ['teacherAiConfig', ['claude']]
];

function withSample(opts) {
  const app = loadAppsScript(opts);
  app.get('teacherImportUnits')(JSON.stringify(sampleUnit()));
  return app;
}
const errorOf = (fn) => { try { fn(); } catch (e) { return e.message; } assert.fail('오류가 나야 한다'); };
const units = (app) => app.plain(app.get('doGet')({ parameter: { units: '1' } })).text;

/* ---------- 잠금 ---------- */

test('선생님 계정으로 열면 선생님 페이지, 다른 사람에게는 작동 확인 글만 보인다', () => {
  assert.equal(loadAppsScript().get('doGet')({ parameter: {} }).file, 'Teacher');
  for (const visitor of ['', 'student@example.com']) {
    const out = loadAppsScript({ visitor }).get('doGet')({ parameter: {} });
    assert.equal(out.file, undefined, `방문자 '${visitor}'에게 선생님 페이지가 열렸다`);
    assert.match(out.text, /작동 중/);
  }
  // 주인 이메일을 못 읽는 경우에도 빈 이메일끼리 같다고 통과시키지 않는다
  assert.equal(loadAppsScript({ owner: '', visitor: '' }).get('doGet')({ parameter: {} }).file, undefined);
});

for (const [name, args] of TEACHER_FNS) {
  test(`${name}은 선생님 계정이 아니면 아무것도 하지 않는다`, () => {
    for (const visitor of ['', 'student@example.com']) {
      const app = withSample({ visitor: 'teacher@example.com' });
      app.env.visitor = visitor;
      assert.match(errorOf(() => app.get(name)(...args)), /선생님 계정/);
      app.env.visitor = 'teacher@example.com';
      assert.equal(app.plain(app.get('teacherLoad')()).units.length, 1, '단원이 바뀌었다');
    }
  });
}

/* ---------- 학생에게 단원 주기 ---------- */

test('단원은 누구에게나 JSON으로 준다', () => {
  const app = withSample({ visitor: 'teacher@example.com' });
  app.env.visitor = '';
  const out = app.get('doGet')({ parameter: { units: '1' } });
  assert.equal(out.mime, 'application/json');
  assert.deepEqual(JSON.parse(out.text).units, [sampleUnit()]);
});

test('단원이 없으면 빈 목록을 준다', () => {
  assert.deepEqual(JSON.parse(units(loadAppsScript())).units, []);
});

test('시트에서 깨진 줄은 건너뛰고 나머지 단원을 준다', () => {
  const app = withSample();
  app.rows('단원').push(['broken', '깨진 줄', 'basic', '{깨짐']);
  assert.deepEqual(JSON.parse(units(app)).units.map(u => u.id), ['u09-park']);
});

/* ---------- 단원 저장·순서·삭제·가져오기 ---------- */

test('9단원은 검사를 통과하고 그대로 옮겨진다', () => {
  const app = withSample();
  assert.deepEqual(app.plain(app.get('teacherLoad')()).units, [sampleUnit()]);
  const row = app.rows('단원')[1];
  assert.deepEqual([...row.slice(0, 3)], ['u09-park', '9단원 - 공원에서 산책했어요', 'basic']);
});

test('id 없이 저장하면 새 단원이 끝에 붙고, 같은 id로 저장하면 그 단원이 바뀐다', () => {
  const app = withSample();
  const res = app.plain(app.get('teacherSaveUnit')({ title: '10단원 - 시장', level: 'intermediate', vocabulary: [{ word: '시장', translations: { en: 'market' } }] }));
  assert.match(res.unit.id, /^u-/);
  assert.deepEqual(res.units.map(u => u.title), ['9단원 - 공원에서 산책했어요', '10단원 - 시장']);

  app.get('teacherSaveUnit')({ ...res.unit, title: '10단원 - 전통 시장' });
  const after = app.plain(app.get('teacherLoad')()).units;
  assert.equal(after.length, 2);
  assert.equal(after[1].title, '10단원 - 전통 시장');
  assert.equal(after[1].id, res.unit.id);
});

test('순서를 바꾸고, 끝에서 더 밀면 그대로 둔다', () => {
  const app = withSample();
  const b = app.plain(app.get('teacherSaveUnit')({ title: 'B', vocabulary: [{ word: '비', translations: { en: 'rain' } }] })).unit;
  assert.deepEqual(app.plain(app.get('teacherMoveUnit')(b.id, -1)).map(u => u.title), ['B', '9단원 - 공원에서 산책했어요']);
  assert.deepEqual(app.plain(app.get('teacherMoveUnit')(b.id, -1)).map(u => u.title), ['B', '9단원 - 공원에서 산책했어요']);
  assert.deepEqual(app.plain(app.get('teacherMoveUnit')(b.id, 1)).map(u => u.title), ['9단원 - 공원에서 산책했어요', 'B']);
});

test('지우면 시트에서도 사라지고 남은 줄이 위로 붙는다', () => {
  const app = withSample();
  app.get('teacherSaveUnit')({ title: 'B', vocabulary: [{ word: '비', translations: { en: 'rain' } }] });
  assert.deepEqual(app.plain(app.get('teacherDeleteUnit')('u09-park')).map(u => u.title), ['B']);
  assert.equal(app.env.sheets.get('단원').getLastRow(), 2);
  assert.deepEqual(JSON.parse(units(app)).units.map(u => u.title), ['B']);
});

test('같은 단원을 또 가져오면 덮어쓰지 않고 새 id로 더한다', () => {
  const app = withSample();
  const res = app.plain(app.get('teacherImportUnits')(JSON.stringify([sampleUnit()])));
  assert.equal(res.added, 1);
  assert.equal(res.units.length, 2);
  assert.equal(res.units[0].id, 'u09-park');
  assert.notEqual(res.units[1].id, 'u09-park');
});

test('가져올 단원 중 하나라도 틀리면 아무것도 넣지 않는다', () => {
  const app = withSample();
  const msg = errorOf(() => app.get('teacherImportUnits')(JSON.stringify([sampleUnit(), { title: '' }])));
  assert.match(msg, /2번째 단원/);
  assert.equal(app.plain(app.get('teacherLoad')()).units.length, 1);
  assert.match(errorOf(() => app.get('teacherImportUnits')('{깨짐')), /JSON 형식/);
});

/* ---------- 단원 검사 (전에 tests/units.test.mjs가 하던 일) ---------- */

const validate = (u) => loadAppsScript().get('validateUnit_')(u);
const bad = (u) => errorOf(() => validate(u));
const base = () => ({ title: '테스트', vocabulary: [{ word: '물', translations: { en: 'water' } }] });

test('제목·난이도·id가 틀리면 저장하지 않는다', () => {
  assert.match(bad({ ...base(), title: '  ' }), /제목이 비었어요/);
  assert.match(bad({ ...base(), level: 'expert' }), /모르는 난이도/);
  assert.match(bad({ ...base(), id: '한글 id' }), /id는/);
  assert.match(bad({ title: '빈 단원' }), /하나는 있어야/);
  assert.equal(validate(base()).level, 'basic', '난이도가 없으면 기초로 둔다');
});

test('단어에는 한국어와 영어 뜻이 있어야 하고, 다른 언어 뜻에 한글이 섞이면 안 된다', () => {
  assert.match(bad({ title: 't', vocabulary: [{ word: '', translations: { en: 'park' } }] }), /단어 1: 한국어 단어/);
  assert.match(bad({ title: 't', vocabulary: [{ word: '공원', translations: { ja: '公園' } }] }), /공원.*영어 뜻/);
  assert.match(bad({ title: 't', vocabulary: [{ word: '공원', translations: { en: 'park', ja: '공원' } }] }), /ja 뜻에 한글/);
});

test('문법에는 패턴과 예문이 있어야 하고, 예문에는 한국어와 영어가 있어야 한다', () => {
  assert.match(bad({ title: 't', grammar: [{ pattern: '~에서', examples: [] }] }), /예문이 하나 이상/);
  assert.match(bad({ title: 't', grammar: [{ pattern: '~에서', examples: [{ ko: '집에서 쉬어요.' }] }] }), /예문 1: 영어 번역/);
  assert.match(bad({ title: 't', grammar: [{ explanation: { en: 'x' }, examples: [{ ko: 'a', en: 'b' }] }] }), /문법 패턴이 비었어요/);
  assert.match(bad({ title: 't', grammar: [{ pattern: '~에서', examples: [{ ko: '집에서 쉬어요.', en: 'I rest at home.', vi: '집에서' }] }] }), /예문 1: vi 번역에 한글/);
});

test('문제의 빈 보기는 빼고 정답 번호를 맞춰 옮긴다', () => {
  const u = validate({ title: 't', quizzes: [{ question: '도서관___ 읽어요', options: ['', '에서', '', '을'], correct: 3 }] });
  assert.deepEqual([...u.quizzes[0].options], ['에서', '을']);
  assert.equal(u.quizzes[0].correct, 1);
  assert.match(bad({ title: 't', quizzes: [{ question: 'q', options: ['a', 'b'], correct: 5 }] }), /정답 보기를 골라/);
  assert.match(bad({ title: 't', quizzes: [{ question: 'q', options: ['a', ''], correct: 0 }] }), /보기가 2개 이상/);
});

test('칸을 다 비운 항목은 빼고, 모르는 칸과 모르는 언어는 버린다', () => {
  const u = validate({
    ...base(), extra: 'x',
    vocabulary: [{ word: '물', translations: { en: 'water', fr: 'eau' }, color: 'blue' }, { word: '', translations: {} }],
    grammar: [{ pattern: '', explanation: {}, examples: [{ ko: '', en: '' }] }],
    quizzes: [{ question: '', options: ['', ''], hint: {} }]
  });
  assert.deepEqual(JSON.parse(JSON.stringify(u)), {
    level: 'basic', title: '테스트',
    vocabulary: [{ word: '물', romanization: '', emoji: '', translations: { en: 'water' } }],
    grammar: [], quizzes: []
  });
});

test('시트 한 칸에 안 들어가는 단원은 막는다', () => {
  const vocabulary = Array.from({ length: 400 }, (_, i) => ({ word: '단어' + i, translations: { en: 'x'.repeat(150) } }));
  assert.match(bad({ title: 't', vocabulary }), /너무 커요/);
});

/* ---------- 기록 요약 ---------- */

function postResult(app, r) {
  app.get('doPost')({ postData: { contents: JSON.stringify({ unitTitle: '9단원', activityName: 'OX 퀴즈', score: 10, ...r }) } });
}

test('기록은 학생별로 묶고 최근에 공부한 학생이 위로 온다', () => {
  const app = loadAppsScript();
  const now = Date.now();
  const ago = (days) => new Date(now - days * 864e5).toISOString();
  postResult(app, { id: '1', student: '민지', studiedAt: ago(10), percent: 60 });
  postResult(app, { id: '2', student: '민지', studiedAt: ago(1), percent: 100 });
  postResult(app, { id: '3', student: '__proto__', studiedAt: ago(0.5), percent: 50 });
  postResult(app, { id: '4', student: '<img src=x onerror=alert(1)>', studiedAt: ago(30), percent: 0 });

  const data = app.plain(app.get('teacherLoad')());
  assert.deepEqual(data.students.map(s => [s.name, s.count, s.recent7, s.avgPercent]), [
    ['__proto__', 1, 1, 50],
    ['민지', 2, 1, 80],
    ['<img src=x onerror=alert(1)>', 1, 0, 0]
  ]);
  assert.equal(data.results.length, 4);
  assert.equal(typeof data.results[0].studiedAt, 'string', 'google.script.run은 Date를 넘기지 못한다');
  assert.equal(data.results[1].student, '민지');
});

test('기록이 없으면 빈 목록이다', () => {
  const data = loadAppsScript().plain(loadAppsScript().get('teacherLoad')());
  assert.deepEqual([data.results, data.students], [[], []]);
});

/* ---------- 설정 ---------- */

test('API 키는 가려서 보여 주고, AI를 부를 때만 그대로 내준다', () => {
  const app = loadAppsScript();
  const view = app.plain(app.get('teacherSaveSettings')({ provider: 'gemini', claudeKey: ' sk-ant-api03-abcdefgh1234 ' }));
  assert.equal(view.provider, 'gemini');
  assert.equal(view.claudeKey, 'sk-ant…1234');
  assert.equal(view.geminiKey, '');
  assert.equal(view.claudeModel, 'claude-opus-5-5');
  assert.deepEqual(app.plain(app.get('teacherAiConfig')('claude')), { provider: 'claude', model: 'claude-opus-5-5', key: 'sk-ant-api03-abcdefgh1234' });
  assert.match(errorOf(() => app.get('teacherAiConfig')('gemini')), /Gemini API 키가 없어요/);
});

test('빈 키는 그대로 두고 null이면 지운다. 모델 이름을 비우면 기본값으로 돌아간다', () => {
  const app = loadAppsScript({ properties: { CLAUDE_KEY: 'sk-ant-keep-0000', GEMINI_MODEL: 'gemini-old' } });
  app.get('teacherSaveSettings')({ claudeKey: '', geminiModel: '' });
  assert.equal(app.env.props.get('CLAUDE_KEY'), 'sk-ant-keep-0000');
  assert.equal(app.plain(app.get('teacherLoad')()).settings.geminiModel, 'gemini-4-hydrogen');
  app.get('teacherSaveSettings')({ claudeKey: null });
  assert.equal(app.env.props.has('CLAUDE_KEY'), false);
});

test('모델 이름과 키 모양이 이상하면 저장하지 않는다', () => {
  const app = loadAppsScript();
  assert.match(errorOf(() => app.get('teacherSaveSettings')({ geminiModel: 'models/../x' })), /모델 이름/);
  assert.match(errorOf(() => app.get('teacherSaveSettings')({ claudeKey: 'two words' })), /API 키 모양/);
});

test('예문 번역은 저장 후 학생 API까지 유지되고 미지원 키는 제외한다', () => {
  const app = loadAppsScript();
  const u = sampleUnit();
  Object.assign(u.grammar[0].examples[0], { vi: 'Tôi dọn nhà.', ja: '掃除します。', other: 'x' });
  app.get('teacherSaveUnit')(u);
  const ex = JSON.parse(units(app)).units[0].grammar[0].examples[0];
  assert.equal(ex.vi, 'Tôi dọn nhà.');
  assert.equal(ex.ja, '掃除します。');
  assert.equal(ex.other, undefined);
});

test('OX 해설은 학생에게 전달하고 어순만 바꾼 오답은 저장하지 않는다', () => {
  const app = loadAppsScript();
  const u = sampleUnit();
  const ex = u.grammar[1].examples[0];
  ex.oxWrong = '책을 도서관에서 읽었어요.';
  assert.throws(() => app.get('teacherSaveUnit')(u), /어순/);
  ex.oxWrong = '도서관에서 책를 읽었어요.';
  ex.oxReason = { vi: 'Dùng 을 sau phụ âm.' };
  app.get('teacherSaveUnit')(u);
  const saved = JSON.parse(units(app)).units[0].grammar[1].examples[0];
  assert.equal(saved.oxReason.vi, ex.oxReason.vi);
  assert.equal(saved.oxWrong, ex.oxWrong);
});

test('문장 순서 다른 어순은 저장해 학생에게 주고, 예문과 낱말이 다르면 저장하지 않는다', () => {
  const app = loadAppsScript();
  const u = sampleUnit();
  const ex = u.grammar[1].examples[0];
  ex.orders = ['책을 도서관에서 읽었어요', '책을 도서관에서 봤어요.'];
  assert.throws(() => app.get('teacherSaveUnit')(u), /다른 어순.*봤어요/);
  ex.orders = ['책을 도서관에서 읽었어요.', '  '];
  app.get('teacherSaveUnit')(u);
  const saved = JSON.parse(units(app)).units[0].grammar;
  assert.deepEqual(saved[1].examples[0].orders, ['책을 도서관에서 읽었어요.']);
  assert.equal(saved[0].examples[0].orders, undefined);
});
