// 활동 목록·진도 계산·문제 만들기를 9단원으로 검사하는 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp, sampleUnit } from './helpers.mjs';

const { get } = loadApp();
const unit = sampleUnit();
const fn = (name) => get(name);

test('어휘·문법·학습지 문제가 다 있으면 활동 9개가 보인다', () => {
  assert.deepEqual([...fn('getUnitActivities')(unit)],
    ['flashcard', 'quiz', 'matching', 'linematch', 'dictation', 'fillblank', 'sentorder', 'oxquiz', 'pdfquiz']);
});

test('단어가 4개 미만이면 보기 4개가 필요한 활동은 빠진다', () => {
  const small = { id: 'x', vocabulary: unit.vocabulary.slice(0, 3), grammar: [], quizzes: [] };
  assert.deepEqual([...fn('getUnitActivities')(small)], ['flashcard', 'dictation']);
});

test('진도는 최고 점수가 있는 활동 수로 센다', () => {
  const p = fn('calcUnitProgress')({ [`${unit.id}_flashcard`]: 50, [`${unit.id}_quiz`]: 0 }, unit);
  assert.deepEqual({ ...p }, { done: 1, total: 9, pct: 11 });
});

test('4지선다 보기에 정답이 들어 있고 보기가 겹치지 않는다', () => {
  const qs = fn('generateQuizQuestions')(unit.vocabulary);
  assert.ok(qs.length > 0);
  for (const q of qs) {
    assert.equal(q.options.length, 4);
    assert.ok(q.options.some(o => o.word === q.target.word));
    assert.equal(new Set(q.options.map(o => o.word)).size, 4);
  }
});

test('빈칸 채우기 보기에 정답이 있다', () => {
  const qs = fn('generateFillBlankQuestions')(unit);
  assert.ok(qs.length > 0);
  for (const q of qs) {
    assert.ok(q.display.includes('___'));
    assert.ok(q.options.includes(q.answer));
  }
});

test('문장 순서 문제의 단어를 이으면 원래 문장이 된다', () => {
  const qs = fn('generateSentenceOrderQuestions')(unit);
  assert.ok(qs.length > 0);
  for (const q of qs) assert.equal(q.words.join(' '), q.original);
});

test('OX 문제의 X 문장은 원래 예문과 다르다', () => {
  const examples = new Set(unit.grammar.flatMap(g => g.examples.map(e => e.ko)));
  const qs = fn('generateOXQuestions')(unit);
  assert.ok(qs.length > 0);
  for (const q of qs) assert.equal(examples.has(q.sentence), q.correct);
});

for (const activity of ['oxquiz', 'sentorder']) {
  test(activity + ' 연속 제출은 한 문제만 진행하고 결과는 한 번만 기록한다', () => {
    const { ctx, get } = loadApp();
    const pending = [];
    let sent = 0;
    Object.assign(ctx, { toast() {}, render() {}, recordResult() { sent++; },
      setTimeout(fn) { pending.push(fn); } });
    const state = get('state');
    state.units = [unit];
    state.currentUnitId = unit.id;
    get('initGame')(activity);
    const g = state.game;
    if (g.questions.length === 1) g.questions.push({ ...g.questions[0] });
    g.total = 2;
    for (let i = 0; i < 2; i++) {
      const q = g.questions[i];
      g.placed = q.words?.map(w => ({ w }));
      const submit = () => activity === 'oxquiz' ? ctx.answerOX(q.correct, q) : ctx.submitSO(q);
      submit(); submit();
      assert.equal(g.correct, i + 1);
      assert.equal(pending.length, 1);
      pending.shift()();
      assert.equal(g.index, i + 1);
    }
    ctx.showResult();
    assert.equal(sent, 1);
  });
}

test('4지선다 종료 창에서 정지, 취소하면 이어서 진행, 종료하면 타이머 해제', async () => {
  const { ctx, get } = loadApp();
  let tick, close, cleared;
  Object.assign(ctx, { render() {}, $: () => null,
    setInterval(fn) { tick = fn; return 42; },
    clearInterval(id) { cleared = id; },
    showConfirm: () => new Promise(resolve => { close = resolve; }) });
  const state = get('state');
  const g = state.game = { activity: 'quiz', wrong: 0 };
  ctx.startQuizTimer();
  tick();
  const left = g.timeLeft;
  const cancel = ctx.exitGame();
  for (let i = 0; i < 120; i++) tick();
  assert.equal(g.timeLeft, left);
  assert.equal(g.wrong, 0);
  close(false);
  await cancel;
  tick();
  assert.equal(g.timeLeft, left - 0.1);
  const exit = ctx.exitGame();
  close(true);
  await exit;
  assert.equal(cleared, 42);
  assert.equal(state.game, null);
});

test('문법 활동 세 종류 모두 선택 언어를 쓰고 번역이 없으면 영어를 쓴다', () => {
  const { get } = loadApp();
  const u = sampleUnit();
  for (const g of u.grammar) for (const ex of g.examples) ex.vi = '베트남어';
  for (const name of ['generateFillBlankQuestions', 'generateSentenceOrderQuestions', 'generateOXQuestions']) {
    const qs = get(name)(u);
    assert.ok(qs.length);
    for (const q of qs) {
      get('state').language = 'vi';
      assert.equal(get('getTranslation')(q.example), '베트남어');
      get('state').language = 'ne';
      assert.equal(get('getTranslation')(q.example), q.example.en);
    }
  }
});
