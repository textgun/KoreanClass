// 이 기기 저장과 결과 전송(보낼 상자·재전송)을 검사하는 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp, fakeLocalStorage, sampleUnit } from './helpers.mjs';

const URL_ = 'https://script.example.test/exec';

function finishedGame(get) {
  const unit = sampleUnit();
  return { activity: 'quiz', unit, score: 120, correct: 8, wrong: 2, finalPercent: 80, maxCombo: 5 };
}
const outbox = (ls) => JSON.parse(ls.getItem('kc_outbox_v1') || '[]');

test('결과에는 학생 이름·단원·활동·점수가 담긴다', () => {
  const { get } = loadApp();
  get('saveName')('민지');
  const r = get('makeResult')(finishedGame(get));
  assert.equal(r.student, '민지');
  assert.equal(r.unitId, 'u09-park');
  assert.equal(r.activityName, '4지선다 퀴즈');
  assert.equal(r.percent, 80);
  assert.ok(r.id && !Number.isNaN(Date.parse(r.studiedAt)));
});

test('시트 주소가 비어 있으면 보내지 않고 상자에 모아 둔다', async () => {
  const { get, localStorage } = loadApp();
  get('saveName')('민지');
  get('recordResult')(finishedGame(get));
  await get('flushOutbox')();
  assert.equal(outbox(localStorage).length, 1);
});

test('시트 주소가 있으면 POST no-cors로 보내고 상자에서 뺀다', async () => {
  const calls = [];
  const { get, localStorage } = loadApp({ resultsUrl: URL_, fetch: async (url, opts) => { calls.push({ url, opts }); return {}; } });
  get('saveName')('민지');
  get('queueResult')(get('makeResult')(finishedGame(get)));
  await get('flushOutbox')();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, URL_);
  assert.equal(calls[0].opts.method, 'POST');
  assert.equal(calls[0].opts.mode, 'no-cors');
  assert.equal(typeof calls[0].opts.body, 'string');
  assert.equal(JSON.parse(calls[0].opts.body).student, '민지');
  assert.equal(outbox(localStorage).length, 0);
});

test('전송이 실패하면 상자에 남고 다음 시도에 보낸다', async () => {
  let online = false;
  const sent = [];
  const { get, localStorage } = loadApp({
    resultsUrl: URL_,
    fetch: async (url, opts) => { if (!online) throw new TypeError('Failed to fetch'); sent.push(JSON.parse(opts.body)); return {}; }
  });
  get('saveName')('민지');
  get('queueResult')(get('makeResult')(finishedGame(get)));
  get('queueResult')(get('makeResult')(finishedGame(get)));
  await get('flushOutbox')();
  assert.equal(outbox(localStorage).length, 2);

  online = true;
  await get('flushOutbox')();
  assert.equal(sent.length, 2);
  assert.equal(outbox(localStorage).length, 0);
});

test('보내는 도중에 들어온 결과도 같은 차례에 보낸다', async () => {
  const sent = [];
  let app;
  app = loadApp({
    resultsUrl: URL_,
    fetch: async (url, opts) => {
      sent.push(JSON.parse(opts.body).id);
      if (sent.length === 1) app.get('queueResult')(app.get('makeResult')(finishedGame(app.get)));
      return {};
    }
  });
  app.get('saveName')('민지');
  app.get('queueResult')(app.get('makeResult')(finishedGame(app.get)));
  await app.get('flushOutbox')();
  assert.equal(sent.length, 2);
  assert.equal(outbox(app.localStorage).length, 0);
});

test('상자는 최근 결과만 남긴다', () => {
  const { get, localStorage } = loadApp();
  const max = get('OUTBOX_MAX');
  for (let i = 0; i < max + 5; i++) get('queueResult')({ id: 'r' + i });
  const box = outbox(localStorage);
  assert.equal(box.length, max);
  assert.equal(box[0].id, 'r5');
});

test('저장된 기록이 깨져 있으면 처음 상태로 시작한다', () => {
  const ls = fakeLocalStorage({ kc_stats_v1: '{깨짐', kc_student_name: '민지', kc_language: 'vi' });
  const { get } = loadApp({ localStorage: ls });
  get('loadLocal')();
  const state = get('state');
  assert.equal(state.currentStudent, '민지');
  assert.equal(state.language, 'vi');
  assert.equal(state.stats.xp, 0);
  assert.deepEqual({ ...state.stats.bestScores }, {});
});

/* ---------- 단원 받기 ---------- */

const unitsReply = (units) => async (url) => ({ url, json: async () => ({ units }) });

test('시트에서 받은 단원을 쓰고 이 기기에 남긴다', async () => {
  const urls = [];
  const { get, localStorage } = loadApp({ resultsUrl: URL_, fetch: async (url) => { urls.push(url); return { json: async () => ({ units: [sampleUnit()] }) }; } });
  get('loadLocal')();
  assert.equal(await get('loadUnits')(), true);
  assert.deepEqual(urls, [URL_ + '?units=1']);
  assert.equal(get('state').units[0].id, 'u09-park');
  assert.equal(JSON.parse(localStorage.getItem('kc_units_v1'))[0].id, 'u09-park');
  assert.equal(get('state').unitsLoading, false);
});

test('같은 단원이 다시 오면 화면을 다시 그리지 않는다', async () => {
  const ls = fakeLocalStorage({ kc_units_v1: JSON.stringify([sampleUnit()]) });
  const { get } = loadApp({ resultsUrl: URL_, localStorage: ls, fetch: unitsReply([sampleUnit()]) });
  get('loadLocal')();
  assert.equal(await get('loadUnits')(), false);
});

test('못 받으면 남겨 둔 단원으로 공부하고 오류를 띄우지 않는다', async () => {
  const ls = fakeLocalStorage({ kc_units_v1: JSON.stringify([sampleUnit()]) });
  const { get } = loadApp({ resultsUrl: URL_, localStorage: ls, fetch: async () => { throw new TypeError('Failed to fetch'); } });
  get('loadLocal')();
  assert.equal(get('state').units.length, 1, '열자마자 남겨 둔 단원이 보인다');
  assert.equal(await get('loadUnits')(), false);
  assert.equal(get('state').units.length, 1);
  assert.equal(get('state').loadError, null);
});

test('남겨 둔 단원도 없이 못 받으면 오류를 띄운다', async () => {
  const { get } = loadApp({ resultsUrl: URL_, fetch: async () => { throw new TypeError('Failed to fetch'); } });
  get('loadLocal')();
  assert.equal(await get('loadUnits')(), true);
  assert.equal(get('state').loadError, 'loadErrorOffline');
});

test('응답에 단원 목록이 없으면 가진 단원을 버리지 않는다', async () => {
  const ls = fakeLocalStorage({ kc_units_v1: JSON.stringify([sampleUnit()]) });
  const { get } = loadApp({ resultsUrl: URL_, localStorage: ls, fetch: async () => ({ json: async () => ({ error: 'x' }) }) });
  get('loadLocal')();
  await get('loadUnits')();
  assert.equal(get('state').units.length, 1);
});

test('선생님이 단원을 다 지우면 이 기기의 단원도 비운다', async () => {
  const ls = fakeLocalStorage({ kc_units_v1: JSON.stringify([sampleUnit()]) });
  const { get, localStorage } = loadApp({ resultsUrl: URL_, localStorage: ls, fetch: unitsReply([]) });
  get('loadLocal')();
  assert.equal(await get('loadUnits')(), true);
  assert.equal(get('state').units.length, 0);
  assert.equal(localStorage.getItem('kc_units_v1'), '[]');
});

test('시트 주소가 비어 있으면 단원을 받으러 가지 않는다', async () => {
  const { get } = loadApp();
  assert.equal(await get('loadUnits')(), false);
});
