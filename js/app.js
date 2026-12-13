// 앱 시작. 이 기기의 기록을 읽고, 단원 파일을 확인하고, 못 보낸 결과를 보낸다

(function init() {
  loadLocal();
  if (typeof UNITS === 'undefined' || !Array.isArray(UNITS)) {
    state.loadError = '단원 파일(content/units.js)을 읽지 못했어요. 파일에 쉼표·따옴표가 빠진 곳이 있는지 확인하세요.';
  }
  render();
  flushOutbox();
  window.addEventListener('online', flushOutbox);
})();
