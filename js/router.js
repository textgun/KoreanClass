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

function render() {
  const app = $('#app');
  app.innerHTML = '';

  // 이름이 없으면 이름 입력 말고 갈 곳이 없다. 결과를 누구 것으로 보낼지 모르기 때문이다
  const v = state.currentStudent ? state.view : 'name';

  const map = {
    'name': renderNamePage,
    'student': renderStudent, 'student-unit': renderStudentUnit,
    'student-activity': renderStudentActivity, 'student-result': renderStudentResult
  };
  // 게임 중에는 상단바를 빼고 게임 바만 둔다. 휴대폰에서 문제가 잘리지 않고 종료 버튼도 하나만 남는다
  if (v !== 'student-activity') app.appendChild(renderTopbar());
  if (map[v]) app.appendChild(map[v]());

  if (window.lucide) window.lucide.createIcons();
}

function renderTopbar() {
  const bar = el('div', { class: 'topbar' });
  bar.appendChild(el('div', { class: 'logo' }, [el('span', { class: 'brand-icon', 'aria-hidden': 'true' }, 'ㅁ'), '말이음', el('span', { class: 'brand-sub' }, '한국어 수업')]));
  const statsRow = el('div', { class: 'stats-row' });

  if (state.currentStudent) {
    // 단원 화면에는 "← 단원 목록"이 있어 홈 버튼을 또 두지 않는다
    if (state.view !== 'student' && state.view !== 'student-unit') {
      statsRow.appendChild(el('button', { class: 'btn btn-ghost btn-sm', onClick: goStudentHome, title: '단원 목록' }, [
        el('i', { 'data-lucide': 'home', style: 'width:16px; height:16px; display:block;' })
      ]));
    }
    const lang = getLangInfo();
    // 국기 이모지는 윈도우에서 'US' 같은 글자로 보여 지구본 아이콘과 언어 코드를 쓴다
    statsRow.appendChild(el('div', { class: 'stat-chip lang', onClick: showLangModal }, [
      el('i', { 'data-lucide': 'globe', style: 'margin-right:4px; width:14px; height:14px; vertical-align:middle;' }),
      lang.code.toUpperCase()
    ]));
    // 이름을 잘못 적었으면 눌러서 고친다
    statsRow.appendChild(el('div', { class: 'stat-chip user', title: '이름 바꾸기', onClick: () => { state.view = 'name'; render(); } }, [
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

// 처음 열 때와 상단 이름을 눌렀을 때 쓴다. 학습 기록은 이 기기에 그대로 남는다
function renderNamePage() {
  const root = el('div');
  const panel = el('div', { class: 'panel', style: 'max-width:440px; margin:40px auto 0' });
  panel.appendChild(el('p', { class: 'eyebrow' }, 'WELCOME'));
  panel.appendChild(el('h2', {}, '이름을 알려 주세요'));
  panel.appendChild(el('p', { class: 'text-muted', style: 'margin-bottom:16px; line-height:1.6' }, 'What is your name? 선생님이 이 이름으로 학습 기록을 봐요.'));

  const input = el('input', { type: 'text', maxlength: String(NAME_MAX), placeholder: '이름 / Name', autocomplete: 'off' });
  input.value = state.currentStudent || '';
  panel.appendChild(input);

  const submit = () => {
    const name = input.value.trim();
    if (!name) { toast('이름을 입력하세요 · Enter your name', 'danger'); input.focus(); return; }
    saveName(name);
    state.view = 'student';
    render();
  };
  input.onkeydown = (e) => { if (e.key === 'Enter') submit(); };

  const btns = el('div', { style: 'display:flex; gap:10px; margin-top:14px' });
  if (state.currentStudent) {
    btns.appendChild(el('button', { class: 'btn btn-ghost', style: 'flex:1', onClick: () => { state.view = 'student'; render(); } }, '취소'));
  }
  btns.appendChild(el('button', { class: 'btn btn-primary', style: 'flex:1', onClick: submit }, state.currentStudent ? '저장' : '시작하기 · Start'));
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
    el('h3', {}, '언어 선택 (Choose Language)'),
    el('button', { class: 'modal-close', 'aria-label': '닫기', title: '닫기', onClick: close }, [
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
