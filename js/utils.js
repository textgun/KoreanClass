// DOM 만들기·섞기·알림·확인 창·번역 고르기 같은 공통 도구

function $(s) { return document.querySelector(s); }
function el(tag, props = {}, children = []) {
  const e = document.createElement(tag);
  Object.entries(props).forEach(([k, v]) => {
    if (k === 'class') e.className = v;
    else if (k === 'onClick') e.onclick = v;
    else if (k === 'html') e.innerHTML = v;
    else e.setAttribute(k, v);
  });
  (Array.isArray(children) ? children : [children]).forEach(c => {
    if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  });
  return e;
}
function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function toast(msg, type = '') {
  const t = $('#toast');
  t.textContent = msg;
  t.className = 'show ' + type;
  setTimeout(() => t.className = '', 2200);
}
function getLangInfo() { return LANGS.find(l => l.code === state.language) || LANGS[0]; }

// 화면 문구 (js/i18n.js). {name} 같은 자리에 vars 값을 넣는다.
// 고른 언어에 없는 문구는 영어로, 영어에도 없으면 키를 그대로 보여 준다
function t(key, vars = {}) {
  const s = (STRINGS[state.language] || {})[key] ?? STRINGS.en[key] ?? key;
  return s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

// level이 없거나 아는 값이 아니면 기초로 본다.
// 모르는 값을 그냥 두면 어느 그룹에도 안 들어가 단원이 화면에서 사라진다
function groupUnitsByLevel(units) {
  const codes = LEVELS.map(l => l.code);
  const levelOf = u => (codes.includes(u.level) ? u.level : DEFAULT_LEVEL);
  return LEVELS
    .map(lv => ({ level: lv, units: units.filter(u => levelOf(u) === lv.code) }))
    .filter(g => g.units.length > 0);
}
// "9단원 - 공원에서 산책했어요"를 번호 9와 이름 "공원에서 산책했어요"로 나눈다.
// 단원 목록과 단원 화면이 같은 번호를 쓰게 한다. 번호가 없으면 num은 null
function splitUnitTitle(title) {
  const m = String(title).match(/^\s*(\d+)\s*단원(?:\s*[-–:.]\s*|\s+|$)(.*)$/);
  return m ? { num: Number(m[1]), name: m[2].trim() || String(title).trim() } : { num: null, name: String(title) };
}
function getTranslation(obj, fallback = '') {
  if (!obj) return fallback;
  return obj[state.language] || obj.en || obj.ko || fallback;
}

function showConfirm(title, message, danger = false) {
  return new Promise(resolve => {
    const root = $('#modal-root');
    root.innerHTML = '';
    const backdrop = el('div', { class: 'modal-backdrop' });
    backdrop.onclick = (e) => { if (e.target === backdrop) { root.innerHTML = ''; resolve(false); } };
    const modal = el('div', { class: 'modal' });
    modal.appendChild(el('h3', { style: 'margin-bottom:10px' }, title));
    const msg = el('div', { style: 'white-space:pre-line; margin-bottom:18px; color:var(--muted); line-height:1.6' });
    msg.textContent = message;
    modal.appendChild(msg);
    const btns = el('div', { style: 'display:flex; gap:10px; justify-content:flex-end' });
    btns.appendChild(el('button', { class: 'btn btn-ghost', onClick: () => { root.innerHTML = ''; resolve(false); }}, t('cancel')));
    btns.appendChild(el('button', { class: danger ? 'btn btn-danger' : 'btn btn-primary', onClick: () => { root.innerHTML = ''; resolve(true); }}, t('ok')));
    modal.appendChild(btns);
    backdrop.appendChild(modal);
    root.appendChild(backdrop);
  });
}
