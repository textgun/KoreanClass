// apps-script/Code.gs를 가짜 SpreadsheetApp 위에서 돌려 시트에 적히는 내용을 검사하는 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { read } from './helpers.mjs';

// vm 안에서 만든 배열은 Array 프로토타입이 달라 deepEqual이 실패한다. 비교할 때 [...]로 펼친다
function makeSheetEnv() {
  const rows = [];
  const sheet = {
    getLastRow: () => rows.length,
    appendRow: (r) => rows.push(r),
    setFrozenRows() {},
    getRange: () => ({
      createTextFinder: (s) => ({
        matchEntireCell: () => ({ findNext: () => (rows.some(r => r[0] === s) ? {} : null) })
      })
    })
  };
  const ctx = vm.createContext({
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: () => null, insertSheet: () => sheet }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: { createTextOutput: (s) => ({ text: s }) }
  });
  vm.runInContext(read('apps-script/Code.gs'), ctx);
  const post = (body) => vm.runInContext('doPost', ctx)({ postData: { contents: typeof body === 'string' ? body : JSON.stringify(body) } }).text;
  return { rows, post, get: (e) => vm.runInContext(e, ctx) };
}

const sample = {
  id: 'abc-1', studiedAt: '2026-12-13T09:00:00.000Z', student: '민지', unitId: 'u09-park',
  unitTitle: '9단원 - 공원에서 산책했어요', activity: 'quiz', activityName: '4지선다 퀴즈',
  score: 120, correct: 8, wrong: 2, percent: 80, maxCombo: 5, language: 'en'
};

test('첫 결과가 오면 머리줄을 만들고 한 줄을 적는다', () => {
  const env = makeSheetEnv();
  assert.equal(env.post(sample), 'ok');
  assert.equal(env.rows.length, 2);
  assert.deepEqual([...env.rows[0]], [...env.get('HEADERS')]);
  const r = env.rows[1];
  assert.equal(r.length, env.get('HEADERS').length);
  assert.equal(r[0], 'abc-1');
  assert.equal(r[1].toISOString(), sample.studiedAt);
  assert.deepEqual([...r.slice(3)], ['민지', sample.unitTitle, '4지선다 퀴즈', 120, 8, 2, 80, 5, 'en']);
});

test('같은 id가 다시 오면 적지 않는다', () => {
  const env = makeSheetEnv();
  env.post(sample);
  assert.equal(env.post(sample), 'duplicate');
  assert.equal(env.rows.length, 2);
});

test('수식으로 시작하는 글은 글자로 남긴다', () => {
  const env = makeSheetEnv();
  env.post({ ...sample, id: 'x1', student: '=HYPERLINK("http://evil")', unitTitle: '+1' });
  const r = env.rows[1];
  assert.equal(r[3], `'=HYPERLINK("http://evil")`);
  assert.equal(r[4], "'+1");
});

test('형식이 틀리거나 이름·id가 없으면 거절한다', () => {
  const env = makeSheetEnv();
  assert.equal(env.post('not json'), 'invalid');
  assert.equal(env.post({ ...sample, student: '  ' }), 'invalid');
  assert.equal(env.post({ ...sample, id: '' }), 'invalid');
  assert.equal(env.rows.length, 0);
});

test('숫자는 정수로 맞추고 범위를 넘으면 자른다', () => {
  const env = makeSheetEnv();
  env.post({ ...sample, score: '12.6', correct: -3, wrong: 'abc', percent: 1e12, studiedAt: 'bad' });
  const r = env.rows[1];
  assert.equal(r[1], '');
  assert.deepEqual([...r.slice(6, 10)], [13, 0, 0, 1000000]);
});
