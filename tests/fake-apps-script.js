// Apps Script의 SpreadsheetApp·Session·PropertiesService 등을 메모리로 흉내 내는 가짜. 테스트와 선생님 화면 미리보기가 같이 쓴다
// node에서는 vm 컨텍스트에, 브라우저에서는 <script>로 올린다. 그래서 import/export 없이 전역 함수 하나만 둔다

function makeFakeAppsScript(opts) {
  opts = opts || {};
  const sheets = new Map();

  function makeSheet(name) {
    const rows = [];
    const isEmpty = (r) => !r || r.every((v) => v === '' || v == null);
    const sheet = {
      _rows: rows,
      getName: () => name,
      // 실제 시트처럼 끝쪽의 빈 줄은 세지 않는다
      getLastRow: () => { let n = rows.length; while (n > 0 && isEmpty(rows[n - 1])) n--; return n; },
      appendRow: (r) => { rows.length = sheet.getLastRow(); rows.push(r.slice()); },
      setFrozenRows() {},
      getRange: (a, col, nr, nc) => (typeof a === 'string' ? columnRange() : range(a, col, nr || 1, nc || 1))
    };
    // 'A:A'로 id를 찾는 데만 쓴다
    function columnRange() {
      return {
        createTextFinder: (s) => ({
          matchEntireCell: () => ({ findNext: () => (rows.some((r) => String(r[0]) === String(s)) ? {} : null) })
        })
      };
    }
    function range(r0, c0, nr, nc) {
      return {
        getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => {
          const row = rows[r0 - 1 + i];
          const v = row ? row[c0 - 1 + j] : undefined;
          return v === undefined ? '' : v;
        })),
        setValues: (vals) => {
          if (vals.length !== nr || vals.some((r) => r.length !== nc)) throw new Error('범위 크기와 값의 크기가 다릅니다');
          vals.forEach((rv, i) => {
            const ri = r0 - 1 + i;
            while (rows.length <= ri) rows.push([]);
            rv.forEach((v, j) => { rows[ri][c0 - 1 + j] = v; });
          });
        },
        clearContent: () => {
          for (let i = 0; i < nr; i++) {
            const row = rows[r0 - 1 + i];
            if (row) for (let j = 0; j < nc; j++) row[c0 - 1 + j] = '';
          }
        }
      };
    }
    return sheet;
  }

  const spreadsheet = {
    getSheetByName: (n) => sheets.get(n) || null,
    insertSheet: (n) => { const s = makeSheet(n); sheets.set(n, s); return s; }
  };
  const props = new Map(Object.entries(opts.properties || {}));
  const env = {
    sheets,
    props,
    // admin 프로젝트(Admin.gs)가 공유받아 여는 시트. { 시트 id: { name, sheets } }. sheets는 다른 가짜의 env.sheets를 그대로 쓴다
    spreadsheets: opts.spreadsheets || {},
    owner: 'owner' in opts ? opts.owner : 'teacher@example.com',
    visitor: 'visitor' in opts ? opts.visitor : 'teacher@example.com'
  };
  env.services = {
    SpreadsheetApp: {
      getActiveSpreadsheet: () => spreadsheet,
      // 공유받지 않은 시트는 실제처럼 열다가 실패한다
      openById: (id) => {
        const s = env.spreadsheets[id];
        if (!s) throw new Error('You do not have permission to access the requested document.');
        return { getName: () => s.name, getSheetByName: (n) => s.sheets.get(n) || null };
      }
    },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (s) => {
        const o = { text: s, mime: 'text/plain', setMimeType: (m) => { o.mime = m; return o; } };
        return o;
      }
    },
    HtmlService: {
      createHtmlOutputFromFile: (file) => {
        const o = { file, title: '', setTitle: (t) => { o.title = t; return o; }, addMetaTag: () => o };
        return o;
      }
    },
    Session: {
      getEffectiveUser: () => ({ getEmail: () => env.owner }),
      getActiveUser: () => ({ getEmail: () => env.visitor })
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (props.has(k) ? props.get(k) : null),
        setProperty: (k, v) => { props.set(k, String(v)); },
        deleteProperty: (k) => { props.delete(k); }
      })
    }
  };
  return env;
}
