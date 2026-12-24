// 학생 링크의 ?t=코드가 그 선생님 시트로만 이어지는지, 모르는 코드를 막는지 검사하는 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { loadApp, loadAppsScript, fakeLocalStorage, read, sampleUnit } from './helpers.mjs';

const ADMIN = 'https://script.example.test/admin/exec';
const B = 'https://script.example.test/b/exec';
const C = 'https://script.example.test/c/exec';

// 어느 주소로 무엇을 보냈는지 적어 두는 앱. online이 false면 전송이 실패한다
function linkApp(search, localStorage = fakeLocalStorage(), online = true) {
  const calls = [];
  const app = loadApp({
    resultsUrl: ADMIN, teachers: { b: B, c: C }, search, localStorage,
    fetch: async (url, opts) => {
      if (!online) throw new TypeError('Failed to fetch');
      calls.push({ url, body: opts && opts.body ? JSON.parse(opts.body) : null });
      return { json: async () => ({ units: [sampleUnit()], introIds: [] }) };
    }
  });
  app.get('loadLocal')();
  const finish = (id) => app.get('queueResult')({ id });
  return { ...app, calls, finish };
}

test('?t가 없으면 지금처럼 admin 시트를 쓰고 저장 이름도 그대로다', async () => {
  const { get, calls, finish, localStorage } = linkApp('');
  await get('loadUnits')();
  finish('r1');
  assert.equal(JSON.parse(localStorage.getItem('kc_outbox_v1')).length, 1);
  await get('flushOutbox')();
  assert.deepEqual(calls.map((c) => c.url), [ADMIN + '?units=1', ADMIN]);
  assert.ok(localStorage.getItem('kc_units_v1'));
});

test('등록된 코드면 단원도 결과도 그 선생님 시트로만 간다', async () => {
  const { get, calls, finish } = linkApp('?t=b');
  await get('loadUnits')();
  get('saveName')('민지');
  await get('loadUnits')();
  finish('r1');
  await get('flushOutbox')();
  assert.deepEqual(calls.map((c) => c.url), [B + '?units=1', B, B]);
  assert.equal(calls[1].body.action, 'studentUnits');
  assert.equal(calls[2].body.id, 'r1');
});

test('한 기기에서 링크를 바꿔 열어도 못 보낸 결과는 원래 선생님에게 간다', async () => {
  const ls = fakeLocalStorage();
  linkApp('', ls, false).finish('admin-1');
  linkApp('?t=b', ls, false).finish('b-1');

  const c = linkApp('?t=c', ls);
  await c.get('flushOutbox')();
  assert.deepEqual(c.calls, [], '다른 선생님의 결과를 보냈다');

  const b = linkApp('?t=b', ls);
  await b.get('flushOutbox')();
  assert.deepEqual(b.calls.map((x) => [x.url, x.body.id]), [[B, 'b-1']]);

  const admin = linkApp('', ls);
  await admin.get('flushOutbox')();
  assert.deepEqual(admin.calls.map((x) => [x.url, x.body.id]), [[ADMIN, 'admin-1']]);
});

test('인터넷이 끊겨도 다른 선생님에게서 받아 둔 단원은 보이지 않는다', async () => {
  const ls = fakeLocalStorage({ kc_student_name: '민지' });
  await linkApp('?t=b', ls).get('loadUnits')();
  const same = linkApp('?t=b', ls, false);
  await same.get('loadUnits')();
  assert.equal(same.get('state').units.length, 1);
  const other = linkApp('?t=c', ls, false);
  await other.get('loadUnits')();
  assert.equal(other.get('state').units.length, 0);
});

test('등록 안 된 코드는 아무 데도 보내지 않고 안내 화면만 보인다', async () => {
  for (const search of ['?t=zzz', '?t=', '?t=constructor', '?t=B']) {
    const { ctx, get, calls } = linkApp(search, fakeLocalStorage({ kc_student_name: '민지' }));
    await get('loadUnits')();
    await get('flushOutbox')();
    assert.deepEqual(calls, [], search);
    const shown = [];
    const page = (name) => () => { shown.push(name); return {}; };
    Object.assign(ctx, { window: { scrollY: 0, scrollTo() {} }, document: { querySelector: () => ({ appendChild() {} }) },
      renderTopbar: page('topbar'), renderStudent: page('student'), renderNamePage: page('name'), renderBadLinkPage: page('bad-link') });
    ctx.render();
    assert.deepEqual(shown, ['topbar', 'bad-link'], search);
  }
});

test('안내 화면 문구가 모든 언어에 있다', () => {
  const { get } = loadApp();
  for (const l of get('LANGS')) {
    for (const key of ['badLinkTitle', 'badLinkHelp']) assert.ok(get('STRINGS')[l.code][key], `${l.code} ${key}`);
  }
});

// 선생님을 늘릴 때 손으로 고치는 곳이라 실제 config.js를 본다
test('config.js에 등록한 코드와 주소의 모양이 맞고, 주소가 겹치지 않는다', () => {
  const ctx = vm.createContext({});
  vm.runInContext(read('js/config.js'), ctx);
  const teachers = Object.entries(vm.runInContext('TEACHERS', ctx));
  for (const [code, url] of teachers) {
    assert.match(code, /^[a-z0-9-]{1,20}$/);
    assert.match(url, /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/, code);
  }
  const urls = [vm.runInContext('RESULTS_URL', ctx), ...teachers.map(([, url]) => url)];
  assert.equal(new Set(urls).size, urls.length);
});

/* ---------- 선생님 페이지 ---------- */

test('선생님이 적은 학생 링크 코드가 저장되고 작업 기록에 남는다. 비우면 기본 주소로 돌아간다', () => {
  const app = loadAppsScript();
  const save = (v) => app.get('teacherSaveStudentCode')(v).studentCode;
  assert.equal(app.get('teacherLoad')().settings.studentCode, '');
  assert.equal(save(' b '), 'b');
  assert.equal(save('b'), 'b'); // 같은 값이면 기록하지 않는다
  assert.equal(app.get('teacherLoad')().settings.studentCode, 'b');
  assert.equal(save(''), '');
  assert.deepEqual(app.plain(app.rows('작업 기록').slice(1).map((r) => [r[1], r[2]])), [['학생 링크', 'b'], ['학생 링크', '기본 주소']]);
});

test('학생 링크 코드 모양이 이상하거나 선생님 계정이 아니면 저장하지 않는다', () => {
  const app = loadAppsScript();
  for (const bad of ['김선생', 'a b', 'A', 'x&y=1', 'a'.repeat(21)]) assert.throws(() => app.get('teacherSaveStudentCode')(bad), /코드에는/, bad);
  assert.equal(app.env.props.has('STUDENT_CODE'), false);
  assert.throws(() => loadAppsScript({ visitor: '' }).get('teacherSaveStudentCode')('b'), /선생님 계정/);
});
