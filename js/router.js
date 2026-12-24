// 화면 상태와 화면 전환, 상단바, 이름 입력 화면, 언어 선택 창

let state = {
  view: 'student',
  language: 'en',
  currentStudent: null,      // 학생이 처음 열 때 입력한 이름. 결과와 함께 시트로 간다
  currentUnitId: null,
  currentActivity: null,
  units: [],                 // 시트에서 받은 단원. 마지막으로 받은 것이 이 기기에 남아 있다
  unitsLoading: false,
  loadError: null,           // 단원을 못 받은 이유 (단원 목록 위 배너)
  stats: defaultStats(),
  game: null
};

// 마지막으로 그린 화면과 단원 목록을 떠날 때의 스크롤 위치. 화면이 바뀔 때만 스크롤을 옮긴다
let shownView = null;
let listScrollY = 0;

// 링크가 잘못됐으면 안내 말고 갈 곳이 없다. 결과를 어느 선생님에게 보낼지 모르기 때문이다.
// 이름이 없으면 이름 입력 말고 갈 곳이 없다. 결과를 누구 것으로 보낼지 모르기 때문이다
function currentView() { return BAD_LINK ? 'bad-link' : state.currentStudent ? state.view : 'name'; }

function render() {
  const app = $('#app');
  const v = currentView();
  // 목록을 지우기 전에 위치를 적어 둔다. 지우고 나면 페이지가 짧아져 위치가 0으로 줄어든다
  if (shownView === 'student' && v !== 'student') listScrollY = window.scrollY;
  app.innerHTML = '';

  const map = {
    'bad-link': renderBadLinkPage,
    'name': renderNamePage,
    'student': renderStudent, 'student-unit': renderStudentUnit,
    'student-activity': renderStudentActivity, 'student-result': renderStudentResult
  };
  // 게임 중에는 상단바를 빼고 게임 바만 둔다. 휴대폰에서 문제가 잘리지 않고 종료 버튼도 하나만 남는다
  if (v !== 'student-activity') app.appendChild(renderTopbar());
  if (map[v]) app.appendChild(map[v]());

  // 단원·활동·결과 화면은 맨 위부터 보이고, 목록으로 돌아오면 누르던 자리로 간다.
  // 같은 화면을 다시 그릴 때(게임 진행, 언어 바꾸기)와 처음 열 때는 그대로 둔다.
  // 그리는 중에 화면이 바뀌어 render가 한 번 더 불렸을 수 있어(없어진 단원) 지금 화면을 다시 읽는다
  const now = currentView();
  if (shownView !== null && now !== shownView) {
    if (now === 'student') window.scrollTo(0, listScrollY);
    else if (['student-unit', 'student-activity', 'student-result'].includes(now)) window.scrollTo(0, 0);
  }
  shownView = now;

  if (window.lucide) window.lucide.createIcons();
}

function renderTopbar() {
  const bar = el('div', { class: 'topbar' });
  bar.appendChild(el('div', { class: 'logo' }, [el('span', { class: 'brand-icon', 'aria-hidden': 'true' }, 'ㅁ'), '말이음', el('span', { class: 'brand-sub' }, BRAND_SUB)]));
  const statsRow = el('div', { class: 'stats-row' });

  // 단원 화면에는 "← 단원 목록"이 있어 홈 버튼을 또 두지 않는다
  if (state.currentStudent && state.view !== 'student' && state.view !== 'student-unit') {
    statsRow.appendChild(el('button', { class: 'btn btn-ghost btn-sm', onClick: goStudentHome, title: t('unitList') }, [
      el('i', { 'data-lucide': 'home', style: 'width:16px; height:16px; display:block;' })
    ]));
  }
  // 언어는 이름을 넣기 전에도 고를 수 있어야 이름 화면부터 자기 언어로 읽는다.
  // 국기 이모지는 윈도우에서 'US' 같은 글자로 보여 지구본 아이콘과 언어 코드를 쓴다
  statsRow.appendChild(el('div', { class: 'stat-chip lang', onClick: showLangModal }, [
    el('i', { 'data-lucide': 'globe', style: 'margin-right:4px; width:14px; height:14px; vertical-align:middle;' }),
    getLangInfo().code.toUpperCase()
  ]));

  if (state.currentStudent) {
    // 이름을 잘못 적었으면 눌러서 고친다
    statsRow.appendChild(el('div', { class: 'stat-chip user', title: t('changeName'), onClick: () => { state.view = 'name'; render(); } }, [
      el('i', { 'data-lucide': 'user', style: 'margin-right:4px; width:14px; height:14px; vertical-align:middle;' }),
      state.currentStudent
    ]));
    statsRow.appendChild(el('div', { class: 'stat-chip level' }, `⭐ Lv.${state.stats.level}`));
    statsRow.appendChild(el('div', { class: 'stat-chip xp' }, `✨${state.stats.xp}`));
    if (state.stats.streak > 0) statsRow.appendChild(el('div', { class: 'stat-chip streak' }, `🔥 ${state.stats.streak}`));
  }

  bar.appendChild(statsRow);
  return bar;
}

function goStudentHome() {
  state.view = 'student';
  state.currentUnitId = null;
  state.currentActivity = null;
  state.game = null;
  render();
}

// 등록 안 된 코드로 열었을 때. 아무 데도 보내지 않으므로 활동을 시작하지 못하게 한다
function renderBadLinkPage() {
  return el('div', { class: 'panel', style: 'max-width:440px; margin:40px auto 0' }, [
    el('h2', {}, t('badLinkTitle')),
    el('p', { class: 'text-muted', style: 'line-height:1.6; margin:0' }, t('badLinkHelp'))
  ]);
}

// 처음 열 때와 상단 이름을 눌렀을 때 쓴다. 학습 기록은 이 기기에 그대로 남는다
function renderNamePage() {
  const root = el('div');
  const panel = el('div', { class: 'panel', style: 'max-width:440px; margin:40px auto 0' });
  panel.appendChild(el('p', { class: 'eyebrow' }, t('welcome')));
  panel.appendChild(el('h2', {}, t('namePrompt')));
  panel.appendChild(el('p', { class: 'text-muted', style: 'margin-bottom:16px; line-height:1.6' }, t('nameHelp')));

  const input = el('input', { type: 'text', maxlength: String(NAME_MAX), placeholder: t('namePlaceholder'), autocomplete: 'off' });
  input.value = state.currentStudent || '';
  panel.appendChild(input);

  const submit = () => {
    const name = input.value.trim();
    if (!name) { toast(t('nameRequired'), 'danger'); input.focus(); return; }
    saveName(name);
    state.currentUnitId = null;
    state.game = null;
    state.view = 'student';
    refreshStudentUnits();
  };
  input.onkeydown = (e) => { if (e.key === 'Enter') submit(); };

  const btns = el('div', { style: 'display:flex; gap:10px; margin-top:14px' });
  if (state.currentStudent) {
    btns.appendChild(el('button', { class: 'btn btn-ghost', style: 'flex:1', onClick: () => { state.view = 'student'; render(); } }, t('cancel')));
  }
  btns.appendChild(el('button', { class: 'btn btn-primary', style: 'flex:1', onClick: submit }, state.currentStudent ? t('save') : t('start')));
  panel.appendChild(btns);

  root.appendChild(panel);
  setTimeout(() => input.focus(), 50);
  return root;
}

function showLangModal() {
  const root = $('#modal-root');
  root.innerHTML = '';
  const backdrop = el('div', { class: 'modal-backdrop', onClick: (e) => { if (e.target === backdrop) root.innerHTML = ''; }});
  const modal = el('div', { class: 'modal' });
  const close = () => { root.innerHTML = ''; };
  modal.appendChild(el('div', { class: 'modal-head' }, [
    el('h3', {}, t('chooseLanguage')),
    el('button', { class: 'modal-close', 'aria-label': t('close'), title: t('close'), onClick: close }, [
      el('i', { 'data-lucide': 'x', style: 'width:18px; height:18px;' })
    ])
  ]));
  const grid = el('div', { class: 'lang-grid' });
  LANGS.forEach(l => {
    grid.appendChild(el('div', {
      class: 'lang-tile' + (state.language === l.code ? ' active' : ''),
      onClick: () => {
        saveLanguage(l.code);
        close();
        render();
      }
    }, [el('span', { class: 'lang-code' }, l.code.toUpperCase()), el('div', { class: 'name' }, l.name)]));
  });
  modal.appendChild(grid);
  backdrop.appendChild(modal);
  root.appendChild(backdrop);
  if (window.lucide) window.lucide.createIcons();
}
