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
// resultsUrl을 주면 config.js의 RESULTS_URL을 바꿔 끼운다
export function loadApp({ resultsUrl = '', fetch, localStorage = fakeLocalStorage() } = {}) {
  let config = read('js/config.js');
  if (resultsUrl) {
    const line = "const RESULTS_URL = '';";
    if (!config.includes(line)) throw new Error('config.js에서 RESULTS_URL 줄을 찾지 못했습니다');
    config = config.replace(line, `const RESULTS_URL = ${JSON.stringify(resultsUrl)};`);
  }
  const ctx = vm.createContext({
    console: { warn() {}, log: console.log, error: console.error },
    localStorage,
    fetch: fetch || (async () => { throw new Error('fetch가 불렸습니다'); }),
    setTimeout, clearTimeout, setInterval, clearInterval
  });
  for (const src of [read('content/units.js'), config, read('js/utils.js'), read('js/storage.js'), read('js/router.js'), read('js/views.js')]) {
    vm.runInContext(src, ctx);
  }
  // 최상위 const·let은 전역 객체에 붙지 않는다. 같은 컨텍스트에서 이름으로 꺼낸다
  const get = (expr) => vm.runInContext(expr, ctx);
  return { ctx, get, localStorage };
}
