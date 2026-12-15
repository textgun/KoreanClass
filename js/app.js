// 앱 시작. 이 기기의 기록과 단원을 읽어 바로 그리고, 시트에서 새 단원을 받고, 못 보낸 결과를 보낸다

(function init() {
  loadLocal();
  const units = state.currentStudent ? loadUnits() : Promise.resolve(false);
  render();
  units.then(needsRender => {
    // 단원 목록을 보고 있을 때만 다시 그린다. 활동 중에 그리면 하던 게임이, 이름 입력 중에 그리면 적던 이름이 사라진다
    if (needsRender && state.currentStudent && state.view === 'student') render();
  });
  flushOutbox();
  window.addEventListener('online', flushOutbox);
})();
