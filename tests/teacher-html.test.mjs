// apps-script/Teacher.html·Admin.html이 Apps Script(HtmlService)를 거쳐도 깨지지 않는지 검사하는 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { read } from './helpers.mjs';

for (const file of ['Teacher.html', 'Admin.html']) {
  const html = read('apps-script/' + file);
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);

  // HtmlService는 내보낼 때 스크립트의 // 주석을 지우는데, 백틱 문자열을 몰라서
  // 백틱 안의 // 부터 줄 끝까지 잘라 낸다. 그러면 화면 전체가 문법 오류로 비어 버린다 (2026-12-13 실제로 겪음)
  test(`${file}: 백틱 문자열 안에 // 가 없다`, () => {
    for (const js of scripts) {
      for (const m of js.matchAll(/`[^`]*`/g)) {
        assert.ok(!m[0].includes('//'), `백틱 문자열 안의 // : ${m[0].slice(0, 80)}`);
      }
    }
  });

  test(`${file}: 스크립트가 문법 오류 없이 읽힌다`, () => {
    assert.ok(scripts.length >= 2);
    for (const js of scripts) assert.doesNotThrow(() => new Function(js));
  });
}
