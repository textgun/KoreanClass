// content/units.js를 고친 뒤 학생 화면이 깨지지 않는지 검사하는 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './helpers.mjs';

const { get } = loadApp();
const UNITS = get('UNITS');
const LEVEL_CODES = get('LEVELS').map(l => l.code);
const HANGUL = /[가-힣]/;

test('단원이 하나 이상 있고 id가 겹치지 않는다', () => {
  assert.ok(Array.isArray(UNITS) && UNITS.length > 0);
  const ids = UNITS.map(u => u.id);
  assert.equal(new Set(ids).size, ids.length, `겹치는 id: ${ids}`);
  ids.forEach(id => assert.ok(typeof id === 'string' || typeof id === 'number', `id 형식: ${id}`));
});

for (const u of UNITS) {
  test(`단원 '${u.title}'의 모양이 맞다`, () => {
    assert.ok(typeof u.title === 'string' && u.title.trim(), 'title이 비었다');
    if (u.level !== undefined) assert.ok(LEVEL_CODES.includes(u.level), `모르는 level: ${u.level}`);
    assert.ok(Array.isArray(u.vocabulary), 'vocabulary가 배열이 아니다');
    assert.ok(Array.isArray(u.grammar), 'grammar가 배열이 아니다');

    u.vocabulary.forEach((v, i) => {
      assert.ok(v.word && typeof v.word === 'string', `vocabulary[${i}].word`);
      assert.ok(v.translations && v.translations.en, `vocabulary[${i}](${v.word})에 영어 뜻이 없다`);
      for (const [lang, s] of Object.entries(v.translations)) {
        if (lang !== 'ko') assert.ok(!HANGUL.test(s), `${v.word}의 ${lang} 뜻에 한글이 섞였다: ${s}`);
      }
    });

    u.grammar.forEach((g, i) => {
      assert.ok(g.pattern, `grammar[${i}].pattern`);
      (g.examples || []).forEach((ex, j) => {
        assert.ok(ex.ko && typeof ex.ko === 'string', `grammar[${i}].examples[${j}].ko`);
        assert.ok(ex.en, `grammar[${i}].examples[${j}].en (힌트로 쓰인다)`);
      });
    });

    (u.quizzes || []).forEach((q, i) => {
      assert.ok(q.question, `quizzes[${i}].question`);
      assert.ok(Array.isArray(q.options) && q.options.length >= 2, `quizzes[${i}].options`);
      assert.ok(Number.isInteger(q.correct) && q.correct >= 0 && q.correct < q.options.length,
        `quizzes[${i}].correct(${q.correct})가 보기 범위 밖이다`);
    });
  });
}
