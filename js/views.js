// 학생 화면: 단원 목록·단원·활동 9종·결과. KoreanLearning의 views-student.js에서 옮겼다

// 단원은 시트에서 받아 state.units에 둔다 (storage.js의 loadUnits)
function allUnits() {
  const intro = state.introIds ? PRIMER.filter(u => state.introIds.includes(u.id)) : PRIMER;
  return [...intro, ...(state.units || [])];
}

// 단원 화면에 보이는 활동 목록(보이는 순서). 단원 화면과 진도 계산이 모두 이 목록을 써야 숫자가 맞는다
function getUnitActivities(unit) {
  const acts = [];
  if (unit.level === 'intro') {
    acts.push('blocks', 'parts');
    if (unit.vocabulary.length) acts.push('picture');
  }
  if (unit.vocabulary.length > 0) {
    acts.push('flashcard');
    if (unit.vocabulary.length >= 4) acts.push('quiz', 'matching', 'linematch');
    else if (unit.level === 'intro') acts.push('matching');
    acts.push('dictation');
  }
  if (fillBlankCandidates(unit).length) acts.push('fillblank');
  if (unit.grammar.length > 0) acts.push('sentorder');
  if (oxCandidates(unit).wrong.length) acts.push('oxquiz');
  if ((unit.quizzes || []).length > 0) acts.push('pdfquiz');
  return acts;
}

function calcUnitProgress(bestScores, unit) {
  const acts = getUnitActivities(unit);
  if (acts.length === 0) return null;
  const done = acts.filter(act => (bestScores[`${unit.id}_${act}`] || 0) > 0).length;
  return { done, total: acts.length, pct: Math.round(done / acts.length * 100) };
}

function addXP(amount) {
  state.stats.xp += amount;
  const newLevel = Math.floor(state.stats.xp / 100) + 1;
  if (newLevel > state.stats.level) {
    state.stats.level = newLevel;
    toast(t('levelUp', { n: newLevel }), 'accent');
  }
}
// 게임 중에 얻은 XP는 모아 두었다가 결과 화면으로 갈 때 준다. 중간에 나가면 "저장되지 않습니다"대로 버린다
function earnXP(amount) { state.game.xp += amount; }
function checkBadges(ctx) {
  const newBadges = [];
  const has = b => state.stats.badges.includes(b);
  if (ctx.perfectScore && !has('perfect')) newBadges.push({ id: 'perfect', name: t('badge_perfect') });
  if (ctx.streak >= 10 && !has('combo10')) newBadges.push({ id: 'combo10', name: t('badge_combo10') });
  if (state.stats.xp >= 500 && !has('xp500')) newBadges.push({ id: 'xp500', name: t('badge_xp500') });
  if (state.stats.level >= 5 && !has('level5')) newBadges.push({ id: 'level5', name: t('badge_level5') });
  newBadges.forEach(b => state.stats.badges.push(b.id));
  return newBadges;
}
function recordBestScore(unitId, activity, score) {
  const key = `${unitId}_${activity}`;
  if (!state.stats.bestScores[key] || score > state.stats.bestScores[key]) state.stats.bestScores[key] = score;
}
function getBestScore(unitId, activity) { return state.stats.bestScores[`${unitId}_${activity}`] || 0; }
function calcStars(percent) { return percent >= 90 ? 3 : percent >= 70 ? 2 : percent >= 50 ? 1 : 0; }

function renderStudent() {
  const root = el('div');
  if (state.loadError) root.appendChild(renderLoadErrorBanner());

  const lang = getLangInfo();
  const head = el('div', { class: 'page-head' });
  head.appendChild(el('p', { class: 'eyebrow' }, t('chooseUnit')));
  head.appendChild(el('h1', {}, [t('greeting', { name: state.currentStudent }) + ' ', el('span', { class: 'underline' }, t('whichUnit'))]));
  head.appendChild(el('p', { class: 'text-muted' }, t('currentLang', { lang: lang.name, code: lang.code.toUpperCase() })));
  root.appendChild(head);

  const panel = el('div', { class: 'panel' });
  const visibleUnits = allUnits();
  if (RESULTS_URL && !state.unitsLoading) {
    head.appendChild(el('button', {class:'btn btn-ghost btn-sm',onClick:refreshStudentUnits}, '↻ ' + t('refreshUnits')));
  }
  if (visibleUnits.length === 0) {
    panel.appendChild(el('p', { class: 'text-muted', style: 'text-align:center; padding:20px' },
      state.unitsLoading ? t('loadingUnits') : state.loadError ? '' : t('waitingForUnits')));
  } else {
    // 난이도별로 묶어 보여준다. 번호는 난이도 안에서 다시 1부터 센다
    groupUnitsByLevel(visibleUnits).forEach((g, gi) => {
      const levelHead = el('div', { class: 'level-head', style: gi === 0 ? 'margin-top:0' : '' });
      levelHead.appendChild(el('span', { class: 'level-pill', style: `color:${g.level.color}; background:${g.level.color}14; border-color:${g.level.color}55` }, [
        el('i', { 'data-lucide': g.level.icon, style: `width:16px; height:16px; color:${g.level.color};` }),
        t('level_' + g.level.code)
      ]));
      levelHead.appendChild(el('div', { style: `flex:1; height:1px; background:${g.level.color}33` }));
      const intro = g.level.code === 'intro';
      const section = intro ? el('details', {class:'primer-list'}) : panel;
      if (intro) {
        section.open = state.primerOpen ?? !state.units.length;
        section.ontoggle = () => { if (section.isConnected) state.primerOpen = section.open; };
        levelHead.appendChild(el('span',{class:'text-muted'}, PRIMER_NAME + ' · ' + PRIMER.length));
        section.appendChild(el('summary',{},levelHead));
        panel.appendChild(section);
      } else panel.appendChild(levelHead);

      const grid = el('div', { class: 'unit-grid' });
      g.units.forEach((u, i) => {
        const tile = el('div', { class: 'unit-tile', onClick: () => { state.currentUnitId = u.id; state.view = 'student-unit'; render(); }});
        // 번호는 단원 화면과 같게 제목 앞 "9단원"에서 읽는다. 번호 없는 제목은 난이도 안 순서
        const parts = splitUnitTitle(u.title);
        tile.appendChild(el('div', { class: 'num', style: `color:${g.level.color}; background:${g.level.color}1a` }, String(parts.num ?? i + 1)));
        tile.appendChild(el('div', { class: 'title' }, parts.name));
        tile.appendChild(el('div', { class: 'progress' }, u.level === 'intro' ? 'p. ' + u.pages : t('unitCounts', { v: u.vocabulary.length, g: u.grammar.length, q: (u.quizzes || []).length })));
        // 학생 진도. 최고 점수가 있는 활동 수로 센다
        const p = calcUnitProgress(state.stats.bestScores, u);
        if (p) {
          const complete = p.done === p.total;
          tile.appendChild(el('div', { class: 'unit-progress' + (complete ? ' complete' : '') }, [
            el('div', { class: 'unit-progress-track' }, [
              el('div', { class: 'unit-progress-fill', style: `width:${p.pct}%; background:${g.level.color}` })
            ]),
            el('span', { class: 'unit-progress-text' }, complete ? t('allDone') : t('activitiesDone', { done: p.done, total: p.total }))
          ]));
        }
        tile.appendChild(el('span', { class: 'tile-arrow', 'aria-hidden': 'true' }, '→'));
        grid.appendChild(tile);
      });
      section.appendChild(grid);
    });
  }
  root.appendChild(panel);
  return root;
}

// 단원 파일을 못 읽었을 때 이유를 화면에 붙여 둔다. 그냥 두면 '단원이 없다'로만 보인다
function renderLoadErrorBanner() {
  const box = el('div', { class: 'panel', style: 'border-left:4px solid var(--danger); background:var(--red-soft)' });
  const heading = el('h3', { style: 'color:var(--red); display:flex; align-items:center; gap:8px; margin:0 0 8px' });
  heading.appendChild(el('i', { 'data-lucide': 'alert-triangle', style: 'width:18px; height:18px; color:var(--red);' }));
  heading.appendChild(document.createTextNode(t('loadErrorTitle')));
  box.appendChild(heading);
  box.appendChild(el('p', { style: 'color:var(--red); font-size:0.9rem; line-height:1.6; margin:0' }, t(state.loadError)));
  return box;
}

function renderStudentUnit() {
  const unit = allUnits().find(u => u.id === state.currentUnitId);
  if (!unit) { state.view = 'student'; render(); return el('div'); }
  if (!unit.quizzes) unit.quizzes = [];
  const root = el('div');

  const head = el('div', { class: 'page-head' });
  head.appendChild(el('button', { class: 'back-btn', onClick: () => { state.view = 'student'; render(); }}, t('backToUnits')));
  const parts = splitUnitTitle(unit.title);
  head.appendChild(el('p', { class: 'eyebrow', style: 'margin-top:14px' }, parts.num != null ? t('unitNumber', { n: parts.num }) : t('todaysUnit')));
  head.appendChild(el('h1', {}, parts.name));
  const descEl = el('p', { class: 'text-muted' });
  descEl.appendChild(document.createTextNode(t('unitDesc') + ' '));
  descEl.appendChild(el('i', { 'data-lucide': 'trophy', style: 'width:15px; height:15px; color:var(--gold);' }));
  head.appendChild(descEl);
  root.appendChild(head);

  if (unit.level === 'intro') root.appendChild(primerGuide(unit));
  // 문법 설명 패널 (활동 목록보다 먼저 표시).
  // 펼쳐 두면 휴대폰에서 활동 카드가 화면 두 장 아래로 밀려나서 패턴 이름만 보이게 접어 둔다
  if (unit.grammar.length > 0) {
    const grPanel = el('details', { class: 'panel student-grammar-panel' });
    grPanel.appendChild(el('summary', {}, [
      el('div', {}, [
        el('p', { class: 'eyebrow' }, t('grammarNote')),
        el('h3', {}, t('todaysGrammar')),
        el('div', { class: 'grammar-chips' }, unit.grammar.map(g => el('span', { class: 'grammar-chip' }, grammarPatternHead(g.pattern))))
      ]),
      el('span', { class: 'grammar-toggle' }, [
        el('span', { class: 'when-closed' }, t('showExplanation')),
        el('span', { class: 'when-open' }, t('hide')),
        el('i', { 'data-lucide': 'chevron-down', style: 'width:16px; height:16px; color:currentColor;' })
      ])
    ]));

    // 패턴 뒤 괄호 설명("(장소)")은 한국어뿐이라 떼고, 뜻은 학생 언어로 된 설명(explanation)이 맡는다
    unit.grammar.forEach(g => {
      const card = el('div', { class: 'student-grammar-card' });
      card.appendChild(el('div', { class: 'student-grammar-pattern' }, grammarPatternHead(g.pattern)));
      const expl = getTranslation(g.explanation);
      if (expl) card.appendChild(el('div', { class: 'student-grammar-explanation' }, expl));
      if (g.examples && g.examples.length > 0) {
        const exList = el('div', { class: 'student-grammar-examples' });
        g.examples.forEach(ex => {
          const item = el('div', { class: 'student-grammar-example' });
          item.appendChild(el('div', { class: 'ko' }, ex.ko));
          const trans = getTranslation(ex);
          if (trans) item.appendChild(el('div', { class: 'trans' }, trans));
          exList.appendChild(item);
        });
        card.appendChild(exList);
      }
      grPanel.appendChild(card);
    });
    root.appendChild(grPanel);
  }

  const panel = el('div', { class: 'panel' });
  panel.appendChild(el('p', { class: 'eyebrow' }, t('letsPlay')));
  const section = (icon, title) => el('h3', { class: 'activity-section' }, [
    el('i', { 'data-lucide': icon, style: 'width:18px; height:18px; color:var(--primary);' }), title
  ]);

  // 보여 줄 활동은 진도 계산과 같은 목록(getUnitActivities)에서 꺼낸다
  const acts = getUnitActivities(unit);
  [['intro', 'blocks', t('level_intro')], ['vocab', 'book', t('secVocab')], ['grammar', 'book-open', t('secGrammar')], ['pdfquiz', 'file-text', t('secWorksheet')]].forEach(([type, icon, title]) => {
    const list = acts.filter(act => ACTIVITIES[act].type === type);
    if (list.length === 0) return;
    panel.appendChild(section(icon, title));
    const grid = el('div', { class: 'activity-grid' });
    list.forEach(act => grid.appendChild(makeActivityTile(act, unit.id, type)));
    panel.appendChild(grid);
  });

  root.appendChild(panel);
  return root;
}

// 활동 카드. 랜딩의 기능 카드처럼 색 아이콘·이름·설명을 두고 최고 점수는 칩으로 붙인다
function makeActivityTile(act, unitId, cls) {
  const a = ACTIVITIES[act];
  const best = getBestScore(unitId, act);
  return el('div', { class: `activity-tile ${cls}`, onClick: () => startActivity(act) }, [
    el('span', { class: 'act-icon' }, [el('i', { 'data-lucide': a.icon })]),
    el('div', { class: 'name' }, t('act_' + act)),
    el('div', { class: 'act-desc' }, t('actDesc_' + act)),
    best > 0 ? el('div', { class: 'best' }, t('bestScore', { n: best })) : null
  ]);
}

function startActivity(activity) {
  if (!allUnits().some(u => u.id === state.currentUnitId)) { goStudentHome(); return; }
  state.currentActivity = activity;
  state.view = 'student-activity';
  state.stats.streak = 0;
  initGame(activity);
  render();
}

/* =========================================================
   GAMES GAMEPLAY ENGINE
   ========================================================= */
function initGame(activity) {
  const unit = allUnits().find(u => u.id === state.currentUnitId);
  state.game = { activity, unit, score: 0, combo: 0, maxCombo: 0, correct: 0, wrong: 0, index: 0, total: 0, xp: 0 };
  const g = state.game;

  if (ACTIVITIES[activity].type === 'intro') {
    g.questions = primerQuestions(unit, activity);
    g.total = g.questions.length;
  } else if (activity === 'flashcard') {
    g.cards = shuffle(unit.vocabulary);
    g.total = g.cards.length;
    g.flipped = false;
  } else if (activity === 'quiz') {
    g.questions = generateQuizQuestions(unit.vocabulary);
    g.total = g.questions.length;
    g.timeLeft = 10;
  } else if (activity === 'matching') {
    // 단원 단어 중 6개를 그때그때 고른다. 앞 6개로 고정하면 뒤 단어는 짝 맞추기에 나오지 않는다
    g.pairs = shuffle(unit.vocabulary).slice(0, 6);
    g.matched = new Set();
    g.selected = [];
    g.total = g.pairs.length;
  } else if (activity === 'linematch') {
    const vocab = shuffle(unit.vocabulary.slice()).slice(0, Math.min(6, unit.vocabulary.length));
    g.vocab = vocab;
    g.leftItems  = shuffle(vocab.map(v => ({ id: v.word, text: v.word })));
    g.rightItems = shuffle(vocab.map(v => ({ id: v.word, text: getTranslation(v.translations) })));
    g.connections = [];   // { id, leftEl, rightEl, lineEl }
    g.selectedLeft  = null;
    g.selectedRight = null;
    g.total = vocab.length;
    g.wrong = 0;
  } else if (activity === 'dictation') {
    g.cards = shuffle(unit.vocabulary.slice());
    g.total = g.cards.length;
    g.answer = '';
    g.revealed = false;
  } else if (activity === 'fillblank') {
    g.questions = generateFillBlankQuestions(unit);
    g.total = g.questions.length;
  } else if (activity === 'sentorder') {
    g.questions = generateSentenceOrderQuestions(unit);
    g.total = g.questions.length;
    g.initialized = false;
  } else if (activity === 'oxquiz') {
    g.questions = generateOXQuestions(unit);
    g.total = g.questions.length;
  } else if (activity === 'pdfquiz') {
    g.questions = shuffle((unit.quizzes || []).slice());
    g.total = g.questions.length;
  }
}

function generateQuizQuestions(vocab) {
  return shuffle(vocab).slice(0, Math.min(10, vocab.length)).map(v => {
    const wrongs = shuffle(vocab.filter(x => x.word !== v.word)).slice(0, 3);
    return { target: v, options: shuffle([v, ...wrongs]) };
  });
}

// "~에서 (장소)"에서 띄어 쓴 괄호 설명을 뗀 패턴. "-아/어(요)"처럼 붙여 쓴 괄호는 패턴의 일부라 남긴다.
// AI 초안이 닫는 괄호를 빠뜨린 "~ 주세요 (요청하다"도 뗀다
function grammarPatternHead(pattern) {
  return String(pattern || '').replace(/\s+\([^)]*\)?\s*$/, '').trim();
}

function patternForms(pattern) {
  return grammarPatternHead(pattern).split('/')
    // "~ 주세요", "N 주세요", "N도", "V-고 싶어요"처럼 앞에 붙은 ~·-와 품사 자리표(N·V·A)는 뗀다
    .map(s => s.trim().replace(/^(?:[A-Z]+\s*)?[~-]?\s*/, '')).filter(Boolean);
}
const isPastPattern = forms => forms.some(f => ['었', '았', '였'].includes(f));

// 과거형은 읽었어요·좋았어요처럼 어미 앞에 오거나 만났어요·했어요처럼 축약된다. 그 글자의 자리(없으면 -1)
function pastSyllableIdx(word) {
  return [...word].findLastIndex(ch => {
    const code = ch.charCodeAt(0) - 0xac00;
    // 받침 ㅆ과 모음 ㅏ, ㅐ, ㅓ, ㅕ, ㅘ, ㅙ, ㅝ, ㅞ (있어요 등 제외)
    return code >= 0 && code < 11172 && code % 28 === 20 &&
      [0, 1, 4, 6, 9, 10, 14, 15].includes(Math.floor(code / 28) % 21);
  });
}

function findPatternBlankIdx(words, pattern) {
  const forms = patternForms(pattern);
  if (isPastPattern(forms)) return words.findLastIndex(w => pastSyllableIdx(w) >= 0);
  for (const form of forms) {
    const parts = form.split(/\s+/);
    const idx = words.findIndex((word, i) => word.endsWith(parts[0]) &&
      parts.slice(1).every((part, j) => words[i + j + 1] === part));
    if (idx >= 0) return idx;
  }
  return -1;
}

// 정답과 같은 조사·어미가 붙은 낱말인지 본다. 꼴이 다른 낱말을 보기로 두면 꼴만 보고 정답을 고른다.
// 과거형은 ㅆ 글자 뒤(읽었어요의 '어요')가 같아야 하고, 다른 문법은 패턴의 꼴(을/를이면 둘 중 하나)로 끝나야 한다
function sameEnding(answer, pattern) {
  const forms = patternForms(pattern);
  if (isPastPattern(forms)) {
    const tail = w => { const i = pastSyllableIdx(w); return i < 0 ? null : [...w].slice(i + 1).join(''); };
    const want = tail(answer);
    return w => tail(w) === want;
  }
  const ends = forms.map(f => f.split(/\s+/)[0]);
  return w => ends.some(end => w.endsWith(end));
}

function fillBlankCandidates(unit) {
  // 보기는 예문에 실제로 쓰인 낱말에서만 고른다. 어휘 기본형(자전거를 타다·영화관)은 조사나 어미가 없어 오답이 티 난다
  const pool = new Set();
  const candidates = [];
  for (const g of unit.grammar) {
    for (const example of g.examples || []) {
      const tokens = example.ko.trim().split(/\s+/);
      const words = tokens.map(w => w.replace(/[.,!?]+$/, ''));
      for (const w of words) if (w) pool.add(w);
      if (words.length < 2) continue;
      const idx = findPatternBlankIdx(words, g.pattern);
      if (idx < 0) continue;
      const answer = words[idx];
      if (words.indexOf(answer) !== words.lastIndexOf(answer)) continue;
      tokens[idx] = '___' + tokens[idx].slice(answer.length);
      candidates.push({ display: tokens.join(' '), answer, example, excluded: new Set(words), fits: sameEnding(answer, g.pattern) });
    }
  }
  return candidates.map(({ excluded, fits, ...q }) => ({
    ...q, distractors: [...pool].filter(w => !excluded.has(w) && fits(w))
  })).filter(q => q.distractors.length > 0);
}

function generateFillBlankQuestions(unit) {
  return shuffle(fillBlankCandidates(unit)).slice(0, 8).map(({ distractors, ...q }) => ({
    ...q, options: shuffle([q.answer, ...shuffle(distractors).slice(0, 3)])
  }));
}

// 문장 끝 부호를 떼고 낱말만 남긴다. 부호가 붙은 낱말이 있으면 마지막 자리가 보인다 (OX와 같은 이유)
function splitSentenceEnd(sentence) {
  const s = String(sentence || '').trim();
  const end = s.match(/[.?!]+$/)?.[0] || '';
  return { body: s.slice(0, s.length - end.length).trim().split(/\s+/).join(' '), end };
}

function generateSentenceOrderQuestions(unit) {
  const qs = [];
  unit.grammar.forEach(g => {
    (g.examples || []).forEach(ex => {
      const { body, end } = splitSentenceEnd(ex.ko);
      const words = body.split(' ');
      // 선생님이 넣은 다른 맞는 어순(ex.orders)도 정답으로 받는다
      const answers = [body, ...(ex.orders || []).map(o => splitSentenceEnd(o).body)];
      if (words.length >= 3) qs.push({ words, end, answers, original: ex.ko.trim(), example: ex });
    });
  });
  return shuffle(qs).slice(0, Math.min(6, qs.length));
}

// 구버전 단원에서는 목적격 조사만 받침 규칙에 어긋나게 바꾼다.
function legacyOXError(ko) {
  return ko.replace(/([가-힣])([을를])(?=\s)/g, (word, last, particle) => {
    const hasFinal = (last.charCodeAt(0) - 0xac00) % 28 !== 0;
    if (particle !== (hasFinal ? '을' : '를')) return word;
    return last + (hasFinal ? '를' : '을');
  });
}

function oxCandidates(unit) {
  const examples = unit.grammar.flatMap(g => g.examples || []);
  const key = s => s.replace(/[\s.!?,]/g, '');
  const originals = new Set(examples.map(ex => key(ex.ko)));
  const wrong = [];
  for (const example of examples) {
    const sentence = example.oxWrong || legacyOXError(example.ko);
    if (originals.has(key(sentence))) continue;
    wrong.push({ sentence, example, correct: false });
  }
  return { examples, wrong };
}

function generateOXQuestions(unit) {
  const { examples, wrong } = oxCandidates(unit);
  const count = Math.min(4, wrong.length);
  const positives = shuffle(examples).slice(0, 8 - count)
    .map(example => ({ sentence: example.ko, example, correct: true }));
  return shuffle([...positives, ...shuffle(wrong).slice(0, count)]);
}

function renderStudentActivity() {
  const root = el('div');
  const gh = el('div', { class: 'game-header' });
  gh.appendChild(el('button', { class: 'back-btn', onClick: exitGame }, t('quit')));
  gh.appendChild(el('span', { class: 'game-title' }, t('act_' + state.currentActivity)));
  const progress = el('div', { class: 'game-progress' });
  progress.appendChild(el('div', { class: 'game-progress-bar', style: `width:${gameProgressPct(state.game)}%` }));
  gh.appendChild(progress);
  gh.appendChild(el('div', { class: 'game-info' }, gameInfoText(state.game)));
  if (state.game.combo >= 3) gh.appendChild(el('div', { class: 'combo-display' }, `🔥 ${state.game.combo}x`));
  if (state.currentStudent) {
    gh.appendChild(el('div', { class: 'game-student' }, `🧑‍🎓 ${state.currentStudent}`));
  }
  root.appendChild(gh);

  const map = {
    blocks: renderPrimerGame, parts: renderPrimerGame, picture: renderPrimerGame,
    flashcard: renderFlashcardGame, quiz: renderQuizGame, matching: renderMatchingGame,
    linematch: renderLineMatchGame, dictation: renderDictationGame,
    fillblank: renderFillBlankGame, sentorder: renderSentenceOrderGame, oxquiz: renderOXGame,
    pdfquiz: renderPdfQuizGame
  };
  if (map[state.currentActivity]) root.appendChild(map[state.currentActivity]());
  return root;
}

function gameProgressPct(g) { return g.total ? Math.min(100, (g.index / g.total) * 100) : 0; }
function gameInfoText(g) { return t('progressScore', { i: g.index, total: g.total, score: g.score }); }

// 선잇기는 화면을 다시 그리면 그어 둔 선이 사라져서, 게임 바의 진행 막대와 점수만 고친다
function refreshGameHeader() {
  const g = state.game;
  const bar = $('.game-progress-bar');
  if (bar) bar.style.width = gameProgressPct(g) + '%';
  const info = $('.game-info');
  if (info) info.textContent = gameInfoText(g);
}

// 종료 확인 중 만료된 작업은 취소를 눌렀을 때만 원래 게임에서 이어간다.
function scheduleGameTask(g, task, delay) {
  const run = () => {
    if (state.game !== g || g.finished) return;
    if (g.confirmingExit) (g.deferredTasks ||= []).push(run);
    else task();
  };
  setTimeout(run, delay);
}

async function exitGame() {
  const g = state.game;
  if (!g || g.confirmingExit) return;
  g.confirmingExit = true;
  const ok = await showConfirm(t('quitTitle'), t('quitMsg'), true);
  g.confirmingExit = false;
  const deferred = g.deferredTasks || [];
  g.deferredTasks = [];
  if (state.game !== g || g.finished) return;
  if (!ok) {
    deferred.forEach(run => run());
    return;
  }
  clearInterval(g.timerInt);
  state.view = 'student-unit';
  state.game = null;
  state.stats.streak = 0;
  saveStats();
  render();
}

/* ---------- Flashcard ---------- */
function renderFlashcardGame() {
  const g = state.game;
  const card = g.cards[g.index];
  if (!card) { showResult(); return el('div'); }
  const root = el('div');
  const area = el('div', { class: 'fc-area' + (g.flipped ? ' flipped' : '') });
  const inner = el('div', { class: 'fc-inner' });
  const front = el('div', { class: 'fc-face' });
  front.appendChild(card.image ? primerImage(card) : el('div', { class: 'fc-emoji' }, card.emoji));
  front.appendChild(el('div', { class: 'fc-word' }, card.word));
  front.appendChild(el('div', { class: 'fc-roman' }, card.romanization || ''));
  
  const back = el('div', { class: 'fc-face fc-back' });
  back.appendChild(el('div', { class: 'fc-meaning' }, getTranslation(card.translations)));
  back.appendChild(el('div', { class: 'fc-roman', style: 'margin-top:14px' }, `${card.word} · ${card.romanization || ''}`));
  inner.append(front, back);
  area.appendChild(inner);
  area.onclick = () => { g.flipped = !g.flipped; render(); };
  root.appendChild(area);

  const ctrl = el('div', { class: 'fc-controls' });
  
  const flipBtn = el('button', { class: 'btn btn-primary', style: 'display:inline-flex; align-items:center; justify-content:center; gap:6px', onClick: () => { g.flipped = !g.flipped; render(); } });
  flipBtn.appendChild(el('i', { 'data-lucide': 'refresh-cw', style: 'width:15px; height:15px; color:#fff;' }));
  flipBtn.appendChild(document.createTextNode(t('flip')));
  ctrl.appendChild(flipBtn);
  
  const wrongBtn = el('button', { class: 'btn btn-danger', style: 'display:inline-flex; align-items:center; justify-content:center; gap:6px', onClick: () => { g.wrong++; g.combo = 0; nextFC(); } });
  wrongBtn.appendChild(el('i', { 'data-lucide': 'x', style: 'width:15px; height:15px; color:#fff;' }));
  wrongBtn.appendChild(document.createTextNode(t('dontKnow')));
  ctrl.appendChild(wrongBtn);
  
  const rightBtn = el('button', { class: 'btn btn-success', style: 'display:inline-flex; align-items:center; justify-content:center; gap:6px', onClick: () => { g.correct++; g.combo++; g.maxCombo = Math.max(g.maxCombo, g.combo); g.score += 10 + g.combo * 2; earnXP(5); state.stats.streak++; nextFC(); } });
  rightBtn.appendChild(el('i', { 'data-lucide': 'check', style: 'width:15px; height:15px; color:#fff;' }));
  rightBtn.appendChild(document.createTextNode(t('know')));
  ctrl.appendChild(rightBtn);
  
  root.appendChild(ctrl);
  return root;
}
function nextFC() {
  state.game.index++;
  state.game.flipped = false;
  if (state.game.index >= state.game.total) showResult(); else render();
}

/* ---------- Quiz ---------- */
function renderQuizGame() {
  const g = state.game;
  const q = g.questions[g.index];
  if (!q) { showResult(); return el('div'); }
  const root = el('div');
  const tbar = el('div', { class: 'quiz-timer-bar' });
  tbar.innerHTML = '<div class="quiz-timer-fill" id="qtfill" style="width:100%"></div>';
  root.appendChild(tbar);

  const qbox = el('div', { class: 'quiz-question' });
  qbox.appendChild(q.target.image ? primerImage(q.target) : el('div', { class: 'quiz-emoji' }, q.target.emoji));
  qbox.appendChild(el('div', { class: 'quiz-word' }, q.target.word));
  qbox.appendChild(el('div', { class: 'quiz-prompt' }, q.target.romanization || ''));
  root.appendChild(qbox);

  const opts = el('div', { class: 'quiz-options', id: 'quizopts' });
  q.options.forEach(opt => {
    opts.appendChild(el('button', { class: 'quiz-option', onClick: () => answerQuiz(opt, q) }, getTranslation(opt.translations)));
  });
  root.appendChild(opts);
  startQuizTimer();
  return root;
}
function startQuizTimer() {
  const g = state.game;
  if (g.timerInt) clearInterval(g.timerInt);
  g.timeLeft = 10;
  g.timerInt = setInterval(() => {
    if (state.game !== g) { clearInterval(g.timerInt); return; }
    if (g.confirmingExit) return;
    g.timeLeft -= 0.1;
    const fill = $('#qtfill');
    if (fill) fill.style.width = (g.timeLeft / 10 * 100) + '%';
    if (g.timeLeft <= 0) { clearInterval(g.timerInt); answerQuiz(null, g.questions[g.index]); }
  }, 100);
}
function answerQuiz(selected, q) {
  const g = state.game;
  clearInterval(g.timerInt);
  const correct = selected && selected.word === q.target.word;
  document.querySelectorAll('#quizopts .quiz-option').forEach(b => {
    b.disabled = true;
    if (b.textContent === getTranslation(q.target.translations)) b.classList.add('correct');
    if (selected && b.textContent === getTranslation(selected.translations) && !correct) b.classList.add('wrong');
  });
  if (correct) {
    const points = 10 + Math.round(g.timeLeft * 2) + g.combo * 3;
    g.score += points; g.correct++; g.combo++; g.maxCombo = Math.max(g.maxCombo, g.combo);
    earnXP(10); state.stats.streak++;
    toast(t('plusPoints', { n: points }), 'success');
  } else {
    g.wrong++; g.combo = 0; state.stats.streak = 0;
    toast(t('missed'), 'danger');
  }
  scheduleGameTask(g, () => {
    if (state.game !== g) return;
    g.index++;
    if (g.index >= g.total) showResult(); else render();
  }, 1400);
}

/* ---------- Matching ---------- */
function renderMatchingGame() {
  const g = state.game;
  const root = el('div');
  if (!g.cards) {
    const cards = [];
    g.pairs.forEach((v, i) => {
      cards.push({ id: 'ko_' + i, pair: i, text: v.word, type: 'ko', emoji: v.emoji });
      cards.push({ id: 'tr_' + i, pair: i, text: getTranslation(v.translations), type: 'tr', image: v.image });
    });
    g.cards = shuffle(cards);
  }
  const grid = el('div', { class: 'match-grid' });
  g.cards.forEach(c => {
    const isMatched = g.matched.has(c.pair);
    const isSelected = g.selected.includes(c);
    const cls = 'match-card' + (isMatched ? ' matched' : '') + (isSelected ? ' selected' : '');
    const tile = el('div', { class: cls, onClick: () => selectMatchCard(c) });
    // 교재 문자열은 텍스트 노드로만 넣는다. innerHTML에 넣으면 저장된 단원에 섞인 HTML이 실행된다
    if (c.image) {
      tile.appendChild(primerImage(c, c.text));
    } else if (c.type === 'ko') {
      tile.appendChild(el('div', {}, [
        el('div', { style: 'font-size:1.4rem' }, c.emoji || ''),
        el('div', { style: 'margin-top:4px' }, c.text)
      ]));
    } else {
      tile.textContent = c.text;
    }
    grid.appendChild(tile);
  });
  root.appendChild(grid);
  root.appendChild(el('p', { class: 'text-muted', style: 'text-align:center; margin-top:14px' }, t('pairsDone', { done: g.matched.size, total: g.pairs.length })));
  return root;
}
function selectMatchCard(c) {
  const g = state.game;
  if (g.matched.has(c.pair) || g.selected.includes(c) || g.selected.length >= 2) return;

  g.selected.push(c);
  if (g.selected.length === 2) {
    const [a, b] = g.selected;
    if (a.pair === b.pair && a.type !== b.type) {
      g.matched.add(a.pair);
      g.index = g.matched.size;
      const points = 20 + g.combo * 5;
      g.score += points; g.combo++; g.correct++; g.maxCombo = Math.max(g.maxCombo, g.combo);
      earnXP(15); state.stats.streak++;
      g.selected = [];
      toast(t('matched', { n: points }), 'success');
      render();
      if (g.matched.size === g.pairs.length) scheduleGameTask(g, showResult, 600);
    } else {
      g.wrong++; g.combo = 0; state.stats.streak = 0;
      document.querySelectorAll('.match-card.selected').forEach(el => el.classList.add('wrong'));
      scheduleGameTask(g, () => { g.selected = []; render(); }, 700);
    }
  } else render();
}

/* ---------- 발음 (브라우저 음성) ---------- */
// 비공식 구글 번역 주소는 막히거나 바뀌어도 알 수 없어 쓰지 않는다.
// 한국어 음성이 없는 기기에서는 이유를 한 번만 알려 준다
let koreanVoiceWarned = false;
function warnNoKoreanVoice() {
  if (koreanVoiceWarned) return;
  koreanVoiceWarned = true;
  toast(t('noKoreanVoice'), 'danger');
}
function speakKorean(word) {
  const synth = window.speechSynthesis;
  if (!synth || typeof SpeechSynthesisUtterance === 'undefined') { warnNoKoreanVoice(); return; }
  const voices = synth.getVoices();
  const ko = voices.find(v => /^ko/i.test(v.lang));
  // 음성 목록을 아직 못 받았으면(빈 목록) 언어만 정해 두고 브라우저에 맡긴다
  if (voices.length && !ko) { warnNoKoreanVoice(); return; }
  synth.cancel();
  const utt = new SpeechSynthesisUtterance(word);
  utt.lang = 'ko-KR';
  utt.rate = 0.85;
  if (ko) utt.voice = ko;
  utt.onerror = (e) => {
    if (['language-unavailable', 'voice-unavailable', 'synthesis-unavailable'].includes(e.error)) warnNoKoreanVoice();
  };
  synth.speak(utt);
}

/* ---------- SVG 선잇기 ---------- */
function renderLineMatchGame() {
  const g = state.game;
  const root = el('div');

  if (g.connections.length === g.total) { showResult(); return el('div'); }

  // wrap: flex row로 두 컬럼을 나란히 배치, SVG는 absolute로 그 위에 덮음
  const wrap = el('div', { style: 'position:relative; display:flex; flex-direction:row; gap:0; align-items:flex-start' });
  wrap.id = 'lm-wrap';

  // SVG 오버레이
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.id = 'lm-svg';
  svg.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:1';
  wrap.appendChild(svg);

  const leftCol  = el('div', { style: 'flex:1;z-index:2;display:flex;flex-direction:column;gap:10px;position:relative' });
  const rightCol = el('div', { style: 'flex:1;z-index:2;display:flex;flex-direction:column;gap:10px;position:relative' });

  const ITEM_MIN_H = '52px'; // 좌우 높이 통일
  const makeItem = (item, side) => {
    const alreadyMatched = g.connections.some(c => c.id === item.id);
    const div = el('div', {
      class: 'lm-item' + (alreadyMatched ? ' lm-matched' : ''),
      style: `cursor:${alreadyMatched ? 'default' : 'pointer'};min-height:${ITEM_MIN_H};justify-content:${side === 'left' ? 'space-between' : 'flex-start'}`,
      onClick: () => {
        if (alreadyMatched) return;
        if (side === 'left') {
          document.querySelectorAll('.lm-item.lm-selected-left').forEach(e => e.classList.remove('lm-selected-left'));
          div.classList.toggle('lm-selected-left');
          g.selectedLeft = div.classList.contains('lm-selected-left') ? item : null;
        } else {
          document.querySelectorAll('.lm-item.lm-selected-right').forEach(e => e.classList.remove('lm-selected-right'));
          div.classList.toggle('lm-selected-right');
          g.selectedRight = div.classList.contains('lm-selected-right') ? item : null;
        }
        tryLineMatch(g);
      }
    });
    div.dataset.id  = item.id;
    div.dataset.side = side;

    if (side === 'left') {
      div.appendChild(document.createTextNode(item.text));
      const dot = el('span', { class: 'lm-dot lm-dot-right' });
      div.appendChild(dot);
    } else {
      const dot = el('span', { class: 'lm-dot lm-dot-left' });
      div.appendChild(dot);
      div.appendChild(document.createTextNode(item.text));
    }
    return div;
  };

  g.leftItems.forEach(item  => leftCol.appendChild(makeItem(item, 'left')));
  g.rightItems.forEach(item => rightCol.appendChild(makeItem(item, 'right')));

  wrap.appendChild(leftCol);
  wrap.appendChild(rightCol);
  root.appendChild(wrap);

  // 기존 연결선 복원
  scheduleGameTask(g, () => {
    g.connections.forEach(conn => drawSVGLine(conn.leftEl, conn.rightEl, true));
  }, 50);

  root.appendChild(el('p', { class: 'text-muted', id: 'lm-progress', style: 'text-align:center;margin-top:12px' },
    t('doneCount', { done: g.connections.length, total: g.total })));
  return root;
}

function tryLineMatch(g) {
  if (!g.selectedLeft || !g.selectedRight) return;
  const lEl = document.querySelector(`.lm-item[data-id="${g.selectedLeft.id}"][data-side="left"]`);
  const rEl = document.querySelector(`.lm-item[data-id="${g.selectedRight.id}"][data-side="right"]`);
  if (!lEl || !rEl) return;

  if (g.selectedLeft.id === g.selectedRight.id) {
    // 정답
    lEl.classList.remove('lm-selected-left'); lEl.classList.add('lm-matched');
    rEl.classList.remove('lm-selected-right'); rEl.classList.add('lm-matched');
    const line = drawSVGLine(lEl, rEl, true);
    g.connections.push({ id: g.selectedLeft.id, leftEl: lEl, rightEl: rEl, lineEl: line });
    g.index = g.connections.length;
    const points = 20 + g.combo * 5;
    g.score += points; g.combo++; g.maxCombo = Math.max(g.maxCombo, g.combo); g.correct++;
    earnXP(15); state.stats.streak++;
    const vocab = g.vocab.find(v => v.word === g.selectedLeft.id);
    if (vocab) speakKorean(vocab.word);
    toast(t('connected', { n: points }), 'success');
  } else {
    // 오답
    lEl.classList.add('lm-wrong'); rEl.classList.add('lm-wrong');
    const tmpLine = drawSVGLine(lEl, rEl, false);
    g.wrong++; g.combo = 0; state.stats.streak = 0;
    toast(t('notMatch'), 'danger');
    scheduleGameTask(g, () => {
      lEl.classList.remove('lm-wrong', 'lm-selected-left');
      rEl.classList.remove('lm-wrong', 'lm-selected-right');
      if (tmpLine) tmpLine.remove();
    }, 600);
  }
  g.selectedLeft = null; g.selectedRight = null;
  const prog = $('#lm-progress');
  if (prog) prog.textContent = t('doneCount', { done: g.connections.length, total: g.total });
  refreshGameHeader();
  if (g.connections.length === g.total) scheduleGameTask(g, showResult, 700);
  if (window.lucide) window.lucide.createIcons();
}

function drawSVGLine(leftEl, rightEl, isPermanent) {
  const svg  = document.getElementById('lm-svg');
  const wrap = document.getElementById('lm-wrap');
  if (!svg || !wrap) return null;
  const wr   = wrap.getBoundingClientRect();
  const lDot = leftEl.querySelector('.lm-dot-right');
  const rDot = rightEl.querySelector('.lm-dot-left');
  if (!lDot || !rDot) return null;
  const lr = lDot.getBoundingClientRect();
  const rr = rDot.getBoundingClientRect();
  const x1 = lr.left + lr.width / 2 - wr.left;
  const y1 = lr.top  + lr.height / 2 - wr.top;
  const x2 = rr.left + rr.width / 2 - wr.left;
  const y2 = rr.top  + rr.height / 2 - wr.top;
  const ns   = 'http://www.w3.org/2000/svg';
  const line = document.createElementNS(ns, 'line');
  line.setAttribute('x1', x1); line.setAttribute('y1', y1);
  line.setAttribute('x2', x2); line.setAttribute('y2', y2);
  line.setAttribute('stroke', isPermanent ? '#3f8065' : '#d9a514');
  line.setAttribute('stroke-width', isPermanent ? '3' : '2');
  if (!isPermanent) line.setAttribute('stroke-dasharray', '5');
  line.setAttribute('stroke-linecap', 'round');
  svg.appendChild(line);
  return line;
}

/* ---------- 받아쓰기 ---------- */
function renderDictationGame() {
  const g = state.game;
  const card = g.cards[g.index];
  if (!card) { showResult(); return el('div'); }

  const root = el('div');

  // 발음 버튼
  const audioBox = el('div', { class: 'quiz-question' });
  const speakBtn = el('button', { class: 'btn btn-primary btn-lg speak-btn', onClick: () => speakKorean(card.word) }, t('listen'));
  audioBox.appendChild(speakBtn);
  audioBox.appendChild(el('p', { class: 'quiz-prompt' }, t('dictationPrompt')));

  // 뜻 힌트
  if (card.image) audioBox.appendChild(primerImage(card));
  const hint = getTranslation(card.translations);
  if (hint) audioBox.appendChild(el('div', { class: 'quiz-hint' }, `💡 ${hint}`));
  root.appendChild(audioBox);

  // 입력창
  const inputRow = el('div', { style: 'display:flex; gap:8px' });
  const inputEl = el('input', { type: 'text', id: 'dictation-input', placeholder: t('typeKorean'), style: 'flex:1; font-size:1.1rem; padding:12px 14px; border:2px solid var(--line-strong); border-radius:var(--radius-md); font-family:inherit' });
  inputEl.autocomplete = 'off';
  // 제출한 답은 채점 뒤에도 입력칸에 남겨 정답과 견줘 볼 수 있게 한다
  inputEl.value = g.answer || '';

  if (g.revealed) {
    inputEl.style.borderColor = g.lastCorrect ? 'var(--green)' : 'var(--danger)';
    inputEl.disabled = true;
  }

  const submitBtn = el('button', { class: 'btn btn-primary', style: 'padding:12px 18px; font-size:1rem', onClick: () => checkDictation(g, card, inputEl) }, t('submit'));
  inputRow.append(inputEl, submitBtn);
  root.appendChild(inputRow);

  inputEl.addEventListener('keydown', e => { if (e.key === 'Enter') submitBtn.click(); });

  // 정답/오답 후 다음 버튼
  if (g.revealed) {
    const ans = el('div', { style: `margin-top:14px; padding:12px; border-radius:10px; background:${g.lastCorrect ? 'var(--green-soft)' : 'var(--red-soft)'}; text-align:center; font-weight:600` },
      g.lastCorrect ? t('correctMark') : t('answerWas', { a: card.word }));
    root.appendChild(ans);
    const nextBtn = el('button', { class: 'btn btn-primary btn-block', style: 'margin-top:12px', onClick: () => {
      g.index++; g.revealed = false; g.answer = '';
      if (g.index >= g.total) showResult(); else render();
    }}, t('next'));
    root.appendChild(nextBtn);
  }

  // 자동 발음
  if (!g.revealed) scheduleGameTask(g, () => speakKorean(card.word), 300);

  return root;
}

function checkDictation(g, card, inputEl) {
  if (g.revealed) return;
  const userText = (inputEl.value || '').trim();
  if (!userText) { toast(t('enterAnswer'), 'danger'); return; }
  const sanitize = t => t.replace(/[.,?!]/g, '').replace(/\s/g, '');
  const correct = sanitize(userText) === sanitize(card.word);
  g.answer = userText;
  g.revealed = true;
  g.lastCorrect = correct;
  if (correct) {
    const points = 20 + g.combo * 3;
    g.score += points; g.combo++; g.maxCombo = Math.max(g.maxCombo, g.combo); g.correct++;
    earnXP(12); state.stats.streak++;
    toast(t('correctPlus', { n: points }), 'success');
  } else {
    g.wrong++; g.combo = 0; state.stats.streak = 0;
    toast(t('wrongAnswer', { a: card.word }), 'danger');
  }
  render();
}

/* ---------- Fill in blank (MULTIPLE CHOICE - no typing!) ---------- */
function renderFillBlankGame() {
  const g = state.game;
  const q = g.questions[g.index];
  if (!q) { showResult(); return el('div'); }
  const root = el('div');
  const sentence = el('div', { class: 'quiz-question' });
  const sentenceDiv = el('div', { class: 'quiz-sentence' });
  q.display.split('___').forEach((part, i, arr) => {
    sentenceDiv.appendChild(document.createTextNode(part));
    if (i < arr.length - 1) sentenceDiv.appendChild(el('span', { class: 'quiz-blank' }, '___'));
  });
  sentence.appendChild(sentenceDiv);
  sentence.appendChild(el('div', { class: 'quiz-hint' }, `💡 ${getTranslation(q.example)}`));
  root.appendChild(sentence);

  const opts = el('div', { class: 'quiz-options', id: 'fbopts' });
  q.options.forEach(opt => {
    opts.appendChild(el('button', { class: 'quiz-option', style: 'text-align:center', onClick: () => answerFillBlank(opt, q) }, opt));
  });
  root.appendChild(opts);
  return root;
}
function answerFillBlank(selected, q) {
  const g = state.game;
  const correct = selected === q.answer;
  document.querySelectorAll('#fbopts .quiz-option').forEach(b => {
    b.disabled = true;
    if (b.textContent === q.answer) b.classList.add('correct');
    if (b.textContent === selected && !correct) b.classList.add('wrong');
  });
  if (correct) {
    const points = 15 + g.combo * 3;
    g.score += points; g.correct++; g.combo++; g.maxCombo = Math.max(g.maxCombo, g.combo);
    earnXP(12); state.stats.streak++;
    toast(t('correctPlus', { n: points }), 'success');
  } else {
    g.wrong++; g.combo = 0; state.stats.streak = 0;
    toast(t('wrongAnswer', { a: q.answer }), 'danger');
  }
  scheduleGameTask(g, () => { g.index++; if (g.index >= g.total) showResult(); else render(); }, 1500);
}

/* ---------- Sentence order ---------- */
function renderSentenceOrderGame() {
  const g = state.game;
  const q = g.questions[g.index];
  if (!q) { showResult(); return el('div'); }
  if (!g.initialized) { g.bank = shuffle(q.words.map((w, i) => ({ w, i }))); g.placed = []; g.initialized = true; }
  const root = el('div');
  root.appendChild(el('p', { class: 'quiz-hint so-hint' }, '💡 ' + getTranslation(q.example)));

  const target = el('div', { class: 'so-target' });
  if (g.placed.length === 0) target.appendChild(el('span', { class: 'text-muted' }, t('soInstruction')));
  g.placed.forEach((p, i) => target.appendChild(el('div', { class: 'so-word', onClick: () => { if (g.answering) return; g.placed.splice(i, 1); render(); }}, p.w)));
  // 낱말을 다 놓으면 떼어 둔 문장 끝 부호를 붙여 완성 문장으로 보여 준다
  if (q.end && g.placed.length === q.words.length) target.appendChild(el('span', { class: 'so-end' }, q.end));
  root.appendChild(target);

  const bank = el('div', { class: 'so-bank' });
  g.bank.forEach(b => {
    const used = g.placed.includes(b);
    bank.appendChild(el('div', { class: 'so-word' + (used ? ' used' : ''), onClick: () => { if (!used && !g.answering) { g.placed.push(b); render(); }}}, b.w));
  });
  root.appendChild(bank);
  
  const submitBtn = el('button', { class: 'btn btn-primary btn-block btn-lg', style: 'margin-top:14px; display:flex; align-items:center; justify-content:center; gap:6px;', onClick: () => submitSO(q) });
  submitBtn.appendChild(el('i', { 'data-lucide': 'check', style: 'width:18px; height:18px; color:#fff;' }));
  submitBtn.appendChild(document.createTextNode(t('submit')));
  root.appendChild(submitBtn);
  
  return root;
}
function lockAnswer(g, q) {
  if (!g || !q || g.questions[g.index] !== q || g.answering) return false;
  g.answering = true;
  return true;
}

function submitSO(q = state.game?.questions[state.game.index]) {
  const g = state.game;
  if (!lockAnswer(g, q)) return;
  const made = g.placed.map(p => p.w).join(' ');
  const correct = q.answers.includes(made);
  if (correct) {
    const points = 25 + g.combo * 5;
    g.score += points; g.correct++; g.combo++; g.maxCombo = Math.max(g.maxCombo, g.combo);
    earnXP(18); state.stats.streak++;
    toast(t('perfectPlus', { n: points }), 'success');
  } else {
    g.wrong++; g.combo = 0; state.stats.streak = 0;
    toast(t('wrongAnswer', { a: q.original }), 'danger');
  }
  scheduleGameTask(g, () => { g.answering = false; g.index++; g.initialized = false; if (g.index >= g.total) showResult(); else render(); }, 1800);
}

/* ---------- OX ---------- */
function renderOXGame() {
  const g = state.game;
  const q = g.questions[g.index];
  if (!q) { showResult(); return el('div'); }
  const root = el('div');
  const box = el('div', { class: 'ox-sentence' });
  box.appendChild(el('div', {}, q.sentence));
  box.appendChild(el('div', { class: 'text-muted', style: 'margin-top:10px; font-size:0.95rem' }, t('hint', { h: getTranslation(q.example) })));
  root.appendChild(box);
  
  const btns = el('div', { class: 'ox-buttons', id: 'oxbtns' });

  const oBtn = el('button', { class: 'ox-btn o', 'aria-label': t('oxSayO'), style: 'display:flex; align-items:center; justify-content:center;', onClick: () => answerOX(true, q) });
  oBtn.appendChild(el('i', { 'data-lucide': 'check', style: 'width:48px; height:48px; color:#fff;' }));
  btns.appendChild(oBtn);
  
  const xBtn = el('button', { class: 'ox-btn x', 'aria-label': t('oxSayX'), style: 'display:flex; align-items:center; justify-content:center;', onClick: () => answerOX(false, q) });
  xBtn.appendChild(el('i', { 'data-lucide': 'x', style: 'width:48px; height:48px; color:#fff;' }));
  btns.appendChild(xBtn);
  
  root.appendChild(btns);
  return root;
}
function answerOX(userAns, q) {
  const g = state.game;
  if (!lockAnswer(g, q)) return;
  const correct = userAns === q.correct;
  // 4지선다처럼 정답 버튼은 표시하고, 틀리게 누른 버튼은 오답으로, 나머지는 흐리게 둔다
  const btns = $('#oxbtns');
  if (btns) {
    btns.classList.add('answered');
    btns.querySelectorAll('.ox-btn').forEach(b => {
      const isO = b.classList.contains('o');
      b.disabled = true;
      if (isO === q.correct) b.classList.add('correct');
      else if (isO === userAns) b.classList.add('wrong');
    });
  }
  if (correct) {
    const points = 12 + g.combo * 3;
    g.score += points; g.correct++; g.combo++; g.maxCombo = Math.max(g.maxCombo, g.combo);
    earnXP(8); state.stats.streak++;
    toast(t('correctPlus', { n: points }), 'success');
  } else {
    g.wrong++; g.combo = 0; state.stats.streak = 0;
    toast(q.correct ? t('answerO') : t('answerX'), 'danger');
  }
  if (!q.correct && btns?.after) {
    const reason = getTranslation(q.example.oxReason);
    const feedback = el('div', { class: 'panel' }, '✓ ' + q.example.ko);
    if (reason) feedback.appendChild(el('p', {}, reason));
    btns.after(feedback);
    const next = el('button', { class: 'btn btn-primary btn-block', onClick: () => {
      if (state.game !== g || g.questions[g.index] !== q) return;
      g.answering = false;
      if (++g.index >= g.total) showResult(); else render();
    } }, t('next'));
    feedback.appendChild(next);
    return;
  }
  scheduleGameTask(g, () => { g.answering = false; g.index++; if (g.index >= g.total) showResult(); else render(); }, 1300);
}

/* ---------- PDF Quiz (multiple choice from PDF) ---------- */
function renderPdfQuizGame() {
  const g = state.game;
  const q = g.questions[g.index];
  if (!q) { showResult(); return el('div'); }
  const root = el('div');

  const sentence = el('div', { class: 'quiz-question' });
  const pdfSentDiv = el('div', { class: 'quiz-sentence' });
  q.question.split(/_+/).forEach((part, i, arr) => {
    pdfSentDiv.appendChild(document.createTextNode(part));
    if (i < arr.length - 1) pdfSentDiv.appendChild(el('span', { class: 'quiz-blank' }, '___'));
  });
  sentence.appendChild(pdfSentDiv);
  const hint = getTranslation(q.hint, '');
  if (hint) sentence.appendChild(el('div', { class: 'quiz-hint' }, `💡 ${hint}`));
  root.appendChild(sentence);

  const opts = el('div', { class: 'quiz-options', id: 'pdfopts' });
  q.options.forEach((opt, i) => {
    opts.appendChild(el('button', { class: 'quiz-option', style: 'text-align:center; font-size:1.15rem', onClick: () => answerPdfQuiz(i, q) }, opt));
  });
  root.appendChild(opts);
  return root;
}
function answerPdfQuiz(idx, q) {
  const g = state.game;
  const correct = idx === q.correct;
  document.querySelectorAll('#pdfopts .quiz-option').forEach((b, i) => {
    b.disabled = true;
    if (i === q.correct) b.classList.add('correct');
    if (i === idx && !correct) b.classList.add('wrong');
  });
  if (correct) {
    const points = 20 + g.combo * 4;
    g.score += points; g.correct++; g.combo++; g.maxCombo = Math.max(g.maxCombo, g.combo);
    earnXP(15); state.stats.streak++;
    toast(t('correctPlus', { n: points }), 'success');
  } else {
    g.wrong++; g.combo = 0; state.stats.streak = 0;
    toast(t('wrongAnswer', { a: q.options[q.correct] }), 'danger');
  }
  scheduleGameTask(g, () => { g.index++; if (g.index >= g.total) showResult(); else render(); }, 1700);
}

/* =========================================================
   RESULT SCREEN
   ========================================================= */
function showResult() {
  const g = state.game;
  if (!g || g.finished) return;
  g.finished = true;
  const total = g.correct + g.wrong;
  const percent = total > 0 ? Math.round((g.correct / total) * 100) : 0;
  const stars = calcStars(percent);
  recordBestScore(g.unit.id, g.activity, g.score);
  addXP(g.xp);
  const newBadges = checkBadges({ perfectScore: percent === 100, streak: g.maxCombo });
  g.finalStars = stars; g.finalPercent = percent; g.newBadges = newBadges;
  saveStats();
  recordResult(g);
  state.view = 'student-result';
  render();
}

function renderStudentResult() {
  const g = state.game;
  const root = el('div');
  const card = el('div', { class: 'result-card' });
  
  card.appendChild(el('p', { class: 'eyebrow', style: 'justify-content:center' }, t('yourResult')));
  const iconWrapper = el('div', { class: 'result-icon' });
  let iconName = 'frown';
  let iconColor = 'var(--muted)';
  if (g.finalStars >= 3) { iconName = 'trophy'; iconColor = 'var(--gold)'; }
  else if (g.finalStars >= 2) { iconName = 'award'; iconColor = 'var(--sky-ink)'; }
  else if (g.finalStars >= 1) { iconName = 'medal'; iconColor = 'var(--green)'; }
  
  iconWrapper.appendChild(el('i', { 'data-lucide': iconName, style: `width:64px; height:64px; color:${iconColor};` }));
  card.appendChild(iconWrapper);

  const title = t('res' + Math.min(3, g.finalStars));
  card.appendChild(el('div', { class: 'title' }, [el('span', { class: 'underline' }, title)]));
  card.appendChild(el('div', { class: 'text-muted' }, t('activityDone', { name: t('act_' + g.activity) })));

  const stars = el('div', { class: 'stars', style: 'display:flex; justify-content:center; gap:8px; margin: 14px 0;' });
  for (let i = 0; i < 3; i++) {
    const isFilled = i < g.finalStars;
    stars.appendChild(el('i', {
      'data-lucide': 'star',
      class: isFilled ? 'filled' : 'empty',
      style: `width:32px; height:32px; ${isFilled ? 'fill:var(--accent); color:var(--accent);' : 'fill:transparent; color:var(--line-strong);'}`
    }));
  }
  card.appendChild(stars);

  const stats = el('div', { class: 'result-stats' });
  [[t('score'), g.score], [t('accuracy'), g.finalPercent + '%'], [t('maxCombo'), g.maxCombo + 'x']].forEach(([l, v]) => {
    const s = el('div', { class: 'result-stat' });
    s.innerHTML = `<div class="val">${v}</div><div class="lbl">${l}</div>`;
    stats.appendChild(s);
  });
  card.appendChild(stats);

  (g.newBadges || []).forEach(b => {
    const badgeDiv = el('div', { class: 'badge-earned', style: 'display:flex; align-items:center; justify-content:center; gap:6px; margin: 14px 0;' });
    badgeDiv.appendChild(el('i', { 'data-lucide': 'award', style: 'width:18px; height:18px; color:var(--accent-ink);' }));
    badgeDiv.appendChild(document.createTextNode(b.name));
    card.appendChild(badgeDiv);
  });

  const actions = el('div', { class: 'result-actions' });
  
  const toUnitBtn = el('button', { class: 'btn btn-ghost', style: 'flex:1; display:inline-flex; align-items:center; justify-content:center; gap:6px', onClick: () => { state.view = 'student-unit'; render(); } });
  toUnitBtn.appendChild(el('i', { 'data-lucide': 'book', style: 'width:15px; height:15px;' }));
  toUnitBtn.appendChild(document.createTextNode(t('toUnit')));
  actions.appendChild(toUnitBtn);
  
  const retryBtn = el('button', { class: 'btn btn-primary', style: 'flex:1; display:inline-flex; align-items:center; justify-content:center; gap:6px', onClick: () => startActivity(g.activity) });
  retryBtn.appendChild(el('i', { 'data-lucide': 'refresh-cw', style: 'width:15px; height:15px; color:#fff;' }));
  retryBtn.appendChild(document.createTextNode(t('retry')));
  actions.appendChild(retryBtn);
  
  card.appendChild(actions);
  root.appendChild(card);
  return root;
}
