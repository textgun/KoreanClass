// 브라우저용 스크립트를 node:vm에 올려 테스트하는 도우미. 외부 패키지 없이 쓴다
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
export const read = (path) => readFileSync(new URL(path, root), 'utf8');

export function fakeLocalStorage(initial = {}) {
  const m = new Map(Object.entries(initial));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    _map: m
  };
}

// index.html과 같은 순서로 올린다. app.js는 화면을 그리므로 뺀다.
// config.js의 RESULTS_URL·TEACHERS는 실제 시트 주소라 테스트마다 resultsUrl(기본 '')·teachers(기본 {})로 바꿔 끼운다.
// 그래야 테스트가 진짜 시트로 보내지 않는다. search는 학생 링크의 ? 뒤다 (예: '?t=b')
export function loadApp({ resultsUrl = '', teachers = {}, search = '', fetch, localStorage = fakeLocalStorage() } = {}) {
  let config = read('js/config.js');
  const line = /^const RESULTS_URL = '[^']*';$/m;
  if (!line.test(config)) throw new Error('config.js에서 RESULTS_URL 줄을 찾지 못했습니다');
  config = config.replace(line, `const RESULTS_URL = ${JSON.stringify(resultsUrl)};`);
  const list = /^const TEACHERS = \{[\s\S]*?^\};$/m;
  if (!list.test(config)) throw new Error('config.js에서 TEACHERS를 찾지 못했습니다');
  config = config.replace(list, `const TEACHERS = ${JSON.stringify(teachers)};`);
  const ctx = vm.createContext({
    console: { warn() {}, log: console.log, error: console.error },
    localStorage, URLSearchParams, location: { search },
    fetch: fetch || (async () => { throw new Error('fetch가 불렸습니다'); }),
    setTimeout, clearTimeout, setInterval, clearInterval
  });
  for (const src of [config, read('js/i18n.js'), read('js/utils.js'), read('js/storage.js'), read('js/router.js'), read('js/primer-data.js'), read('js/primer.js'), read('js/views.js')]) {
    vm.runInContext(src, ctx);
  }
  // 최상위 const·let은 전역 객체에 붙지 않는다. 같은 컨텍스트에서 이름으로 꺼낸다
  const get = (expr) => vm.runInContext(expr, ctx);
  return { ctx, get, localStorage };
}

// 테스트 기준 단원(9단원). 시트로 옮기기 전 content/units.js에 있던 것이다
export const sampleUnit = () => JSON.parse(read('tests/fixtures/sample-unit.json'));

// apps-script/Code.gs를 가짜 Apps Script(tests/fake-apps-script.js) 위에 올린다. opts.file로 Admin.gs를 올릴 수도 있다.
// opts.owner / opts.visitor로 스크립트 주인과 방문자 이메일을 정한다. 익명 방문자는 ''
export function loadAppsScript(opts = {}) {
  const ctx = vm.createContext({});
  vm.runInContext(read('tests/fake-apps-script.js'), ctx);
  const env = vm.runInContext('makeFakeAppsScript', ctx)(opts);
  Object.assign(ctx, env.services);
  vm.runInContext(read(opts.file || 'apps-script/Code.gs'), ctx);
  const get = (expr) => vm.runInContext(expr, ctx);
  // vm 안에서 만든 값은 프로토타입이 달라 deepEqual이 실패한다. JSON으로 한 번 풀어 바깥 값으로 바꾼다
  const plain = (v) => JSON.parse(JSON.stringify(v));
  const rows = (name) => (env.sheets.get(name) ? env.sheets.get(name)._rows : []);
  return { env, get, plain, rows };
}
