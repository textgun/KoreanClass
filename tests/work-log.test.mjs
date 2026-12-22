// 선생님 페이지에서 바꾼 것이 시트의 '작업 기록' 탭에 한 줄씩 남는지 검사하는 테스트 (admin 페이지가 읽는다)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadAppsScript, sampleUnit } from './helpers.mjs';

// 머리줄을 뺀 [작업, 대상, 자세히]
const log = (app) => app.plain(app.rows('작업 기록').slice(1).map((r) => [r[1], r[2], r[3]]));
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAA';

test('작업 기록 탭은 머리줄이 있고, 시각은 날짜로 적는다', () => {
  const app = loadAppsScript();
  app.get('teacherImportUnits')(JSON.stringify(sampleUnit()));
  const rows = app.rows('작업 기록');
  assert.deepEqual([...rows[0]], ['시각', '작업', '대상', '자세히']);
  assert.equal(Object.prototype.toString.call(rows[1][0]), '[object Date]');
});

test('단원 가져오기·추가·수정·순서·삭제가 남고, 없는 단원 삭제는 남지 않는다', () => {
  const app = loadAppsScript();
  app.get('teacherImportUnits')(JSON.stringify(sampleUnit()));
  const added = app.plain(app.get('teacherSaveUnit')({ title: '10단원 - 시장', vocabulary: [{ word: '시장', translations: { en: 'market' } }] })).unit;
  app.get('teacherSaveUnit')({ ...added, title: '10단원 - 큰 시장' });
  app.get('teacherMoveUnit')(added.id, -1);
  app.get('teacherMoveUnit')(added.id, -1); // 이미 맨 위라 움직이지 않는다
  app.get('teacherDeleteUnit')('u09-park');
  app.get('teacherDeleteUnit')('u09-park');
  assert.deepEqual(log(app), [
    ['단원 가져오기', '1개', '9단원 - 공원에서 산책했어요'],
    ['단원 추가', '10단원 - 시장', added.id],
    ['단원 수정', '10단원 - 큰 시장', added.id],
    ['단원 순서', '10단원 - 큰 시장', '위로'],
    ['단원 삭제', '9단원 - 공원에서 산책했어요', 'u09-park']
  ]);
});

test('검사를 통과하지 못한 저장은 남지 않는다', () => {
  const app = loadAppsScript();
  assert.throws(() => app.get('teacherSaveUnit')({ title: '' }));
  assert.throws(() => app.get('teacherImportUnits')('[{}]'));
  assert.deepEqual(log(app), []);
});

test('AI 설정은 바뀐 칸만 남기고, 키 값은 어디에도 적지 않는다', () => {
  const key = 'sk-ant-secret-1234567890';
  const app = loadAppsScript();
  const save = app.get('teacherSaveSettings');
  save({ provider: 'gemini', claudeModel: 'claude-opus-5-5', geminiModel: '', claudeKey: key, geminiKey: '' });
  // 화면은 저장할 때마다 모든 칸을 보낸다. 같은 값이면 남기지 않는다
  save({ provider: 'gemini', claudeModel: 'claude-opus-5-5', geminiModel: '', claudeKey: '', geminiKey: '' });
  save({ claudeKey: null });
  assert.deepEqual(log(app), [
    ['AI 설정', '', '사용 AI gemini, Claude 모델 claude-opus-5-5, Claude 키 바꿈'],
    ['AI 설정', '', 'Claude 키 지움']
  ]);
  assert.ok(!JSON.stringify(app.rows('작업 기록')).includes('secret'), '키가 작업 기록에 적혔다');
});

test('AI 설정 저장이 중간에 실패해도 이미 저장된 칸은 남긴다', () => {
  const app = loadAppsScript();
  assert.throws(() => app.get('teacherSaveSettings')({ provider: 'gemini', claudeModel: '잘못된 모델' }), /모델 이름/);
  assert.equal(app.env.props.get('AI_PROVIDER'), 'gemini');
  assert.deepEqual(log(app), [['AI 설정', '', '사용 AI gemini']]);
});

test('단원 공개·그림 교체·교재 저장도 남는다', () => {
  const app = loadAppsScript();
  app.get('teacherImportUnits')(JSON.stringify(sampleUnit()));
  app.get('teacherSaveAccess')('', null, 0);
  app.get('teacherSaveAccess')('민지', ['intro:1', 'u09-park'], 0);
  app.get('teacherSaveAccess')('민지', 'default', 1);
  app.get('teacherChangePicture')(24, PNG, 0);
  app.get('teacherChangePicture')(24, null, 1);
  app.get('teacherSaveMarkdown')('# 1과 인사\n안녕하세요', 'basic');
  assert.deepEqual(log(app).slice(1), [
    ['단원 공개', '모든 학생 기본값', '전체 공개'],
    ['단원 공개', '민지', '2개 단원'],
    ['단원 공개', '민지', '기본값 따름'],
    ['그림 교체', '24 아이', '입문 3과'],
    ['그림 되돌림', '24 아이', '입문 3과'],
    ['교재 저장', '1과 인사', 'basic']
  ]);
});

test('선생님이 넣은 글이 수식으로 읽히지 않게 적는다', () => {
  const app = loadAppsScript();
  app.get('teacherSaveUnit')({ title: '=HYPERLINK("x")', vocabulary: [{ word: '물', translations: { en: 'water' } }] });
  assert.equal(log(app)[0][1], '\'=HYPERLINK("x")');
});

test('선생님 계정이 아니면 작업 기록도 생기지 않는다', () => {
  const app = loadAppsScript({ visitor: 'student@example.com' });
  assert.throws(() => app.get('teacherSaveSettings')({ provider: 'gemini' }), /선생님 계정/);
  assert.equal(app.env.sheets.has('작업 기록'), false);
});
