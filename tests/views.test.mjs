// 활동 목록·진도 계산·문제 만들기를 9단원으로 검사하는 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp, sampleUnit, read } from './helpers.mjs';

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

test('문장 순서 문제의 단어를 잇고 끝 부호를 붙이면 원래 문장이 된다', () => {
  const qs = fn('generateSentenceOrderQuestions')(unit);
  assert.ok(qs.length > 0);
  for (const q of qs) assert.equal(q.words.join(' ') + q.end, q.original);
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
      setTimeout(fn) { pending.push(fn); }, document: { querySelector: () => null } });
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

test('9단원 과거형과 장소 조사를 비우고 문장에 남은 단어는 보기에서 뺀다', () => {
  const qs = fn('generateFillBlankQuestions')(unit);
  assert.deepEqual(qs.map(q => q.answer).sort().join(), ['집에서','회사에서','공원에서','읽었어요','좋았어요','만났어요'].sort().join());
  for (const q of qs) {
    assert.equal(q.display.replace('___', q.answer), q.example.ko);
    // 장소 조사는 다른 예문의 '~에서' 낱말이 3개, 과거형은 다른 과거형 낱말이 2개라 보기가 4개·3개다
    assert.equal(new Set(q.options).size, q.answer.endsWith('에서') ? 4 : 3);
    assert.equal(q.options.length, new Set(q.options).size);
    const visible = q.display.replace(/[.,!?]/g, '').split(' ');
    assert.ok(q.options.every(w => !visible.includes(w)));
  }
});

test('문법 위치를 찾지 못하면 임의로 비우거나 빈 활동을 열지 않는다', () => {
  const u = { vocabulary: [], grammar: [{ pattern: '-었/았', examples: [{ ko: '집에 책이 있어요.' }] }] };
  assert.equal(fn('generateFillBlankQuestions')(u).length, 0);
  assert.ok(!fn('getUnitActivities')(u).includes('fillblank'));
});

test('문법 패턴 앞의 ~·-와 품사 자리표(N·V)를 떼고 그 문법이 붙은 낱말을 비운다', () => {
  const find = fn('findPatternBlankIdx');
  const words = ['커피', '한', '잔', '주세요'];
  assert.equal(find(words, '~ 주세요 (요청)'), 3);
  assert.equal(find(words, 'N 주세요 (부탁)'), 3);
  assert.equal(find(['케이크도', '주세요'], 'N도 (추가)'), 0);
  assert.equal(find(['빵을', '먹고', '싶어요'], 'V-고 싶어요 (바람)'), 1);
  assert.equal(find(['집에서', '쉬어요'], '~에서 (장소)'), 0);
});

// 게임 함수가 부르는 화면 도구를 가짜로 바꿔 끼운다. 알림 문구는 toasts에 모인다
function gameApp() {
  const app = loadApp();
  const toasts = [];
  const fakeEl = () => ({ classList: { add() {}, remove() {} }, style: {}, textContent: '', querySelectorAll: () => [] });
  Object.assign(app.ctx, { render() {}, toast(m) { toasts.push(m); }, window: {},
    document: { querySelector: fakeEl, querySelectorAll: () => [], getElementById: () => null } });
  const state = app.get('state');
  state.units = [sampleUnit()];
  state.currentUnitId = state.units[0].id;
  return { ...app, state, toasts, lastPoints: () => Number(toasts.at(-1).match(/\+(\d+)/)[1]) };
}

test('짝 맞추기는 단원 단어 중 6개를 그때그때 고른다', () => {
  const { get, state } = gameApp();
  const firstSix = new Set(unit.vocabulary.slice(0, 6).map(v => v.word));
  let sawOther = false;
  for (let i = 0; i < 40 && !sawOther; i++) {
    get('initGame')('matching');
    assert.equal(state.game.pairs.length, 6);
    sawOther = state.game.pairs.some(v => !firstSix.has(v.word));
  }
  assert.ok(sawOther);
});

test('짝 맞추기·선잇기는 맞힐 때마다 진행 수가 오르고, 점수 알림이 실제로 더한 점수와 같다', () => {
  const { ctx, get, state, lastPoints } = gameApp();
  get('initGame')('matching');
  let g = state.game;
  for (let i = 0; i < 3; i++) {
    const before = g.score;
    ctx.selectMatchCard({ pair: i, type: 'ko' });
    ctx.selectMatchCard({ pair: i, type: 'tr' });
    assert.equal(g.index, i + 1);
    assert.equal(lastPoints(), g.score - before);
  }
  get('initGame')('linematch');
  g = state.game;
  for (let i = 0; i < 3; i++) {
    const before = g.score;
    g.selectedLeft = { id: g.vocab[i].word };
    g.selectedRight = { id: g.vocab[i].word };
    ctx.tryLineMatch(g);
    assert.equal(g.index, i + 1);
    assert.equal(lastPoints(), g.score - before);
  }
});

test('OX 틀린 문장은 끝 부호가 문장 끝에 그대로 있어 부호 자리로 답이 보이지 않는다', () => {
  for (let i = 0; i < 20; i++) {
    for (const q of fn('generateOXQuestions')(unit)) {
      const end = q.example.ko.match(/[.?!]*$/)[0];
      assert.ok(q.sentence.endsWith(end));
      assert.doesNotMatch(q.sentence.slice(0, q.sentence.length - end.length), /[.?!]/);
    }
  }
});

test('게임 중 얻은 XP는 결과 화면에서 받고, 중간에 나가면 받지 않는다', async () => {
  const { ctx, get, state } = gameApp();
  const pending = [];
  Object.assign(ctx, { setTimeout(fn) { pending.push(fn); }, recordResult() {}, saveStats() {},
    showConfirm: async () => true });
  const play = () => {
    get('initGame')('oxquiz');
    const g = state.game;
    const q = g.questions[0];
    ctx.answerOX(q.correct, q);
    pending.shift()();
    return g;
  };
  const start = state.stats.xp;
  play();
  assert.equal(state.stats.xp, start);
  await ctx.exitGame();
  assert.equal(state.stats.xp, start);

  const g = play();
  g.total = g.index;
  ctx.showResult();
  assert.ok(g.xp > 0);
  assert.equal(state.stats.xp, start + g.xp);
});

test('발음은 브라우저 한국어 음성으로만 내고, 한국어 음성이 없으면 한 번만 알린다', () => {
  assert.doesNotMatch(read('js/views.js'), /translate\.google/);
  const { ctx, get, toasts } = gameApp();
  const spoken = [];
  let voices = [{ lang: 'en-US' }];
  ctx.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  ctx.window = { speechSynthesis: { getVoices: () => voices, cancel() {}, speak: (u) => spoken.push(u) } };
  ctx.speakKorean('공원');
  ctx.speakKorean('공원');
  assert.equal(spoken.length, 0);
  assert.equal(toasts.length, 1);
  voices = [{ lang: 'en-US' }, { lang: 'ko-KR', name: 'ko' }];
  ctx.speakKorean('공원');
  assert.equal(spoken.length, 1);
  assert.equal(spoken[0].lang, 'ko-KR');
  assert.equal(spoken[0].voice.name, 'ko');
});

test('받아쓰기는 제출한 답을 기억해 채점 뒤에도 보여 준다', () => {
  const { ctx, get, state } = gameApp();
  get('initGame')('dictation');
  const g = state.game;
  ctx.checkDictation(g, g.cards[0], { value: ' 틀린 답 ' });
  assert.equal(g.answer, '틀린 답');
  assert.equal(g.revealed, true);
});

test('단원 번호는 제목 앞 "9단원"에서 읽고, 화면에는 번호를 뗀 이름을 쓴다', () => {
  const split = (t) => JSON.parse(JSON.stringify(fn('splitUnitTitle')(t)));
  assert.deepEqual(split('9단원 - 공원에서 산책했어요'), { num: 9, name: '공원에서 산책했어요' });
  assert.deepEqual(split('10단원 카페에서 주문해요'), { num: 10, name: '카페에서 주문해요' });
  for (const title of ['3월에 만나요', '10시부터 공부해요', '2026년 계획']) {
    assert.deepEqual(split(title), { num: null, name: title });
  }
  assert.deepEqual(split('9단원'), { num: 9, name: '9단원' });
  assert.deepEqual(split('카페에서 주문해요'), { num: null, name: '카페에서 주문해요' });
});

test('학생 화면에 국기 이모지와 개발 용어가 없고, 활동 설명이 이름을 되풀이하지 않는다', () => {
  for (const f of ['js/config.js', 'js/i18n.js', 'js/router.js', 'js/views.js']) assert.doesNotMatch(read(f), /[\u{1F1E6}-\u{1F1FF}]/u, f);
  for (const [lang, s] of Object.entries(fn('STRINGS'))) {
    for (const act of Object.keys(fn('ACTIVITIES'))) {
      const name = s['act_' + act], desc = s['actDesc_' + act];
      assert.doesNotMatch(name, /SVG/, lang + ' ' + act);
      const plain = (x) => x.toLowerCase().replace(/\s/g, '');
      assert.ok(!plain(desc).includes(plain(name)), lang + ' ' + act);
    }
  }
  assert.doesNotMatch(fn('ACTIVITIES').linematch.name, /SVG/);
});

test('모든 언어에 영어와 같은 문구가 다 있고, {자리}도 같다', () => {
  const S = fn('STRINGS');
  const slots = (x) => (x.match(/\{\w+\}/g) || []).sort().join();
  assert.deepEqual([...Object.keys(S)].sort(), [...fn('LANGS').map(l => l.code)].sort());
  for (const [lang, s] of Object.entries(S)) {
    assert.deepEqual([...Object.keys(s)].sort(), [...Object.keys(S.en)].sort(), lang);
    for (const k of Object.keys(S.en)) {
      assert.equal(slots(s[k]), slots(S.en[k]), lang + ' ' + k);
      assert.doesNotMatch(s[k], /[가-힣]/, lang + ' ' + k);
    }
  }
});

test('화면 문구는 고른 언어로, 없으면 영어로 나오고 {자리}에 값이 들어간다', () => {
  const { get } = loadApp();
  get('state').language = 'vi';
  assert.equal(get('t')('unitNumber', { n: 9 }), 'Bài 9');
  get('STRINGS').vi.unitNumber = undefined;
  assert.equal(get('t')('unitNumber', { n: 9 }), 'Unit 9');
  assert.equal(get('t')('없는키'), '없는키');
});

test('학생 화면 코드에 한국어로 박힌 화면 문구가 남아 있지 않다', () => {
  // 주석, 개발자용 console 기록과 콘솔로만 가는 오류, 브랜드 이름(말이음·ㅁ), 과거형을 찾는 글자(었·았·였), 제목의 '9단원'을 읽는 정규식은 빼고 본다
  for (const f of ['js/utils.js', 'js/storage.js', 'js/router.js', 'js/views.js']) {
    read(f).split('\n').forEach((line, i) => {
      if (/console\.(warn|error|log)\(|throw new Error\(/.test(line)) return;
      const code = line.replace(/^\s*\/\/.*$/, '').replace(/\s\/\/\s.*$/, '').replace(/^\s*\/?\*.*$/, '');
      const left = code.replace(/'말이음'|'ㅁ'|\['었', '았', '였'\]|단원\(\?:|\[가-힣\]|\[을를\]|'[을를]'/g, '');
      assert.doesNotMatch(left, /[가-힣]/, `${f}:${i + 1} ${line.trim()}`);
    });
  }
});

test('이전 활동의 마지막 채점이 새 퀴즈를 종료하거나 시트에 기록하지 않는다', async () => {
  const { ctx, state } = gameApp();
  const jobs = [];
  let sent = 0;
  Object.assign(ctx, { setTimeout: fn => jobs.push(fn), showConfirm: async () => true,
    recordResult() { sent++; } });
  for (const activity of ['fillblank', 'pdfquiz', 'matching', 'linematch']) {
    ctx.startActivity(activity);
    const g = state.game;
    g.index = g.total - 1;
    const q = g.questions?.[g.index];
    if (activity === 'fillblank') ctx.answerFillBlank(q.answer, q);
    if (activity === 'pdfquiz') ctx.answerPdfQuiz(q.correct, q);
    if (activity === 'matching') {
      g.pairs = g.pairs.slice(0, 1);
      ctx.selectMatchCard({ pair: 0, type: 'ko' });
      ctx.selectMatchCard({ pair: 0, type: 'tr' });
    }
    if (activity === 'linematch') {
      g.total = 1;
      g.selectedLeft = g.selectedRight = { id: g.vocab[0].word };
      ctx.tryLineMatch(g);
    }
    assert.ok(jobs.length);
    await ctx.exitGame();
    ctx.startActivity('quiz');
    jobs.splice(0).forEach(fn => fn());
    assert.equal(state.view, 'student-activity');
    assert.equal(state.game.index, 0);
    assert.equal(sent, 0);
  }
});

test('종료 확인 중 만료된 채점은 취소 시 한 번만 이어진다', async () => {
  const { ctx, state } = gameApp();
  let run, close;
  Object.assign(ctx, { setTimeout: fn => { run = fn; },
    showConfirm: () => new Promise(resolve => { close = resolve; }) });
  ctx.startActivity('fillblank');
  const q = state.game.questions[0];
  ctx.answerFillBlank(q.answer, q);
  const exit = ctx.exitGame();
  run();
  assert.equal(state.game.index, 0);
  close(false);
  await exit;
  assert.equal(state.game.index, 1);
});

test('OX는 어순을 바꾸지 않고 교사 오답 또는 목적격 조사 오류만 출제한다', () => {
  const u = sampleUnit();
  const ex = u.grammar[0].examples[0];
  ex.oxWrong = '집에서 청소하요.';
  const qs = fn('generateOXQuestions')(u);
  const errors = qs.filter(q => !q.correct).map(q => q.sentence);
  assert.equal(errors.length, 3);
  assert.ok(errors.includes(ex.oxWrong));
  assert.ok(errors.includes('도서관에서 책를 읽었어요.'));
  assert.ok(errors.includes('친구을 만났어요.'));
});

test('마지막 짝과 연결을 맞히면 결과 전 진행률이 100%로 그려진다', () => {
  for (const activity of ['matching', 'linematch']) {
    const { ctx, state } = gameApp();
    const bar = { style: {} };
    ctx.$ = selector => selector === '.game-progress-bar' ? bar : null;
    ctx.render = () => { bar.style.width = ctx.gameProgressPct(state.game) + '%'; };
    ctx.setTimeout = () => assert.equal(bar.style.width, '100%');
    ctx.initGame(activity);
    const g = state.game;
    g.total = 1;
    if (activity === 'matching') {
      g.pairs.length = 1;
      ctx.selectMatchCard({ pair: 0, type: 'ko' });
      ctx.selectMatchCard({ pair: 0, type: 'tr' });
    } else {
      g.selectedLeft = g.selectedRight = { id: g.vocab[0].word };
      ctx.tryLineMatch(g);
    }
    assert.equal(bar.style.width, '100%');
  }
});

test('OX 오답의 바른 문장과 선택 언어 해설을 읽고 다음을 누르면 한 번만 진행한다', () => {
  const { ctx, state } = gameApp();
  state.language = 'vi';
  ctx.initGame('oxquiz');
  const g = state.game;
  const q = { correct: false, example: { ko: '책을 읽어요.', oxReason: { vi: 'Dùng 을.', en: 'Use 을.' } } };
  g.questions[0] = q;
  let panel;
  const buttons = ctx.document.querySelector();
  buttons.after = node => { panel = node; };
  ctx.$ = () => buttons;
  ctx.el = (tag, props, text) => ({ props, text, children: [], appendChild(node) { this.children.push(node); } });
  ctx.answerOX(false, q);
  assert.equal(g.index, 0);
  assert.equal(panel.text, '✓ 책을 읽어요.');
  assert.equal(panel.children[0].text, 'Dùng 을.');
  const next = panel.children[1].props.onClick;
  next(); next();
  assert.equal(g.index, 1);
});

test('빈칸 보기에 어휘 기본형이 없고, 오답도 정답과 같은 조사·어미가 붙은 낱말이다', () => {
  const vocab = new Set(unit.vocabulary.map(v => v.word));
  for (let i = 0; i < 10; i++) for (const q of fn('generateFillBlankQuestions')(unit)) {
    assert.ok(q.options.every(o => !vocab.has(o)), q.options.join());
    const wrong = q.options.filter(o => o !== q.answer);
    if (q.answer.endsWith('에서')) assert.ok(wrong.every(o => o.endsWith('에서')), wrong.join());
    else assert.ok(wrong.every(o => /[었았났]어요$/.test(o)), wrong.join());
  }
  // 을/를처럼 꼴이 둘인 조사는 같은 조사로 본다. 조사가 없는 서술어(읽어요·먹어요)는 보기에 나오지 않는다
  const u = { vocabulary: [{ word: '사과' }], grammar: [{ pattern: 'N을/를 (목적)',
    examples: ['책을 읽어요.', '사과를 먹어요.', '물을 마셔요.'].map(ko => ({ ko })) }] };
  const qs = fn('generateFillBlankQuestions')(u);
  assert.equal(qs.length, 3);
  for (const q of qs) assert.deepEqual([...q.options].sort(), ['물을', '사과를', '책을']);
});

// 화면 함수가 만든 요소를 들여다보는 가짜 DOM. 태그·속성·자식 글자만 기억한다
function domApp() {
  const app = loadApp();
  const node = tag => ({
    tag, className: '', children: [], attrs: {}, style: {}, classList: { add() {}, remove() {} },
    setAttribute(k, v) { this.attrs[k] = v; },
    appendChild(c) { this.children.push(c); return c; },
    append(...cs) { cs.forEach(c => this.appendChild(c)); },
    addEventListener() {},
    get textContent() { return this.children.map(c => typeof c === 'string' ? c : c.textContent).join(''); }
  });
  Object.assign(app.ctx, { render() {}, toast() {}, window: {}, setTimeout() {},
    document: { createElement: node, createTextNode: s => s, querySelector: () => null, querySelectorAll: () => [] } });
  const state = app.get('state');
  state.units = [sampleUnit()];
  state.currentUnitId = state.units[0].id;
  return { ...app, state };
}
const findAll = (n, pred, out = []) => {
  if (n && typeof n === 'object') { if (pred(n)) out.push(n); (n.children || []).forEach(c => findAll(c, pred, out)); }
  return out;
};

test('문장 순서 낱말에는 끝 부호가 없고, 낱말을 다 놓으면 문장 끝에 부호가 붙는다', () => {
  const { ctx, state } = domApp();
  ctx.initGame('sentorder');
  const g = state.game;
  const q = g.questions[0];
  assert.ok(q.words.every(w => !/[.?!]$/.test(w)), q.words.join(' '));
  const marks = () => findAll(ctx.renderSentenceOrderGame(), n => n.className === 'so-end');
  assert.equal(marks().length, 0);
  g.placed = g.bank.slice(0, -1);
  assert.equal(marks().length, 0);
  g.placed = g.bank.slice();
  assert.deepEqual(marks().map(n => n.textContent), ['.']);
});

test('문장 순서는 원래 어순과 선생님이 넣은 다른 어순을 맞게 치고, 그 밖의 어순은 틀리게 친다', () => {
  const { ctx, state } = domApp();
  const ex = state.units[0].grammar[1].examples[0];
  assert.equal(ex.ko, '도서관에서 책을 읽었어요.');
  ex.orders = ['책을 도서관에서 읽었어요.'];
  const judge = (order) => {
    ctx.initGame('sentorder');
    const g = state.game;
    const q = g.questions.find(q => q.example === ex);
    g.placed = order.split(' ').map(w => ({ w }));
    ctx.submitSO(q);
    return g.correct === 1;
  };
  assert.equal(judge('도서관에서 책을 읽었어요'), true);
  assert.equal(judge('책을 도서관에서 읽었어요'), true);
  assert.equal(judge('읽었어요 책을 도서관에서'), false);
  assert.equal(judge('도서관에서 책을'), false);
});

test('문법 칩과 문법 카드 제목에는 괄호 설명을 뗀 패턴만 보이고, 설명은 고른 언어로 보인다', () => {
  const head = fn('grammarPatternHead');
  assert.equal(head('~에서 (장소)'), '~에서');
  assert.equal(head('-었/았 (과거형)'), '-었/았');
  assert.equal(head('~ 주세요 (요청하다'), '~ 주세요');
  assert.equal(head('-아/어(요)'), '-아/어(요)');
  assert.equal(head('-(으)세요'), '-(으)세요');
  const { ctx, state } = domApp();
  state.language = 'vi';
  const root = ctx.renderStudentUnit();
  const texts = cls => findAll(root, n => n.className === cls).map(n => n.textContent);
  assert.deepEqual(texts('grammar-chip'), ['~에서', '-었/았']);
  assert.deepEqual(texts('student-grammar-pattern'), ['~에서', '-었/았']);
  assert.deepEqual(texts('student-grammar-explanation'), unit.grammar.map(g => g.explanation.vi));
});

test('OX 버튼 두 개에 고른 언어로 이름이 붙는다', () => {
  for (const lang of ['en', 'vi', 'hi']) {
    const { ctx, get, state } = domApp();
    state.language = lang;
    ctx.initGame('oxquiz');
    const buttons = findAll(ctx.renderOXGame(), n => n.tag === 'button');
    const S = get('STRINGS')[lang];
    assert.deepEqual(buttons.map(b => b.attrs['aria-label']), [S.oxSayO, S.oxSayX]);
    assert.ok(S.oxSayO.startsWith('O') && S.oxSayX.startsWith('X'));
  }
});
