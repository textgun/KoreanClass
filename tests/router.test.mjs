// 화면을 바꿀 때 맨 위로 올리고, 단원 목록으로 돌아오면 누르던 자리로 되돌리는지 보는 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './helpers.mjs';

function scrollApp() {
  const { ctx, get } = loadApp();
  const scrolls = [];
  const win = { scrollY: 0, scrollTo(x, y) { scrolls.push(y); this.scrollY = y; } };
  const page = () => ({ innerHTML: '', appendChild() {} });
  Object.assign(ctx, { window: win, document: { querySelector: page }, renderTopbar: page, renderNamePage: page,
    renderStudent: page, renderStudentUnit: page, renderStudentActivity: page, renderStudentResult: page });
  const state = get('state');
  state.currentStudent = '민수';
  const go = (view, y) => { if (y != null) win.scrollY = y; state.view = view; ctx.render(); };
  return { ctx, state, scrolls, go, page };
}

test('단원·활동·결과 화면은 맨 위부터 보이고, 목록으로 돌아오면 누르던 자리로 간다', () => {
  const { scrolls, go } = scrollApp();
  go('student');                      // 처음 열 때는 건드리지 않는다
  assert.deepEqual(scrolls, []);
  go('student-unit', 1800);           // 목록 아래쪽에서 단원을 누른다
  assert.deepEqual(scrolls, [0]);
  go('student-unit', 300);            // 같은 화면을 다시 그릴 때는 그대로 둔다
  assert.deepEqual(scrolls, [0]);
  go('student-activity', 500);
  go('student-result', 700);
  go('student-unit', 400);
  assert.deepEqual(scrolls, [0, 0, 0, 0]);
  go('student');
  assert.deepEqual(scrolls, [0, 0, 0, 0, 1800]);
});

test('그리는 중에 목록으로 되돌아가면(없어진 단원) 목록 자리를 그대로 둔다', () => {
  const { ctx, state, scrolls, go, page } = scrollApp();
  go('student', 900);
  ctx.renderStudentUnit = () => { state.view = 'student'; ctx.render(); return page(); };
  go('student-unit');
  assert.deepEqual(scrolls, []);
  ctx.renderStudentUnit = page;
  go('student-unit', 900);
  go('student');
  assert.deepEqual(scrolls, [0, 900]);
});
