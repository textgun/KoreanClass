import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {read,loadAppsScript,sampleUnit} from './helpers.mjs';

test('교재 원문은 교사만 저장·조회하며 학생 API에 노출하지 않는다',()=>{
  const app=loadAppsScript();
  const md='# 3월에 만나요\n## p. 1\n교사 전용 메모';
  const save=app.get('teacherSaveMarkdown');
  const row=save(md,'basic');
  save(md+' 수정','advanced');
  assert.equal(app.get('teacherListMarkdown')().length,2);
  assert.equal(app.get('teacherReadMarkdown')(row).markdown,md);
  assert.doesNotMatch(app.get('doGet')({parameter:{units:'1'}}).text,/교사 전용/);
  assert.throws(()=>save('x'.repeat(50000),'basic'),/한 칸/);
  const guest=loadAppsScript({visitor:''});
  for(const fn of ['teacherListMarkdown','teacherSaveMarkdown','teacherReadMarkdown'])
    assert.throws(()=>guest.get(fn)(md,'basic'),/선생님/);
});

function teacher() {
  const source=[...read('apps-script/Teacher.html').matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
  const env={AbortController,setInterval,clearInterval,requests:[],sample:sampleUnit()};
  vm.runInNewContext(source.replace('\nload();',`
    render=()=>{}; toast=()=>{}; call=async()=>({provider:S.ai.provider});
    fileToBase64=async()=> 'PDF';
    callClaude=callGemini=async(cfg,prompt,pdf,signal,onText,schema)=>{
      requests.push({prompt,pdf,schema});
      return pdf ? {markdown:'# 초안'} : sample;
    };
    globalThis.api={S,runAi,materialPrompt};
  `),env);
  return env;
}
for(const provider of ['claude','gemini']){
  test(provider+' PDF 분석 후에는 공개하지 않고 수정한 MD만 활동 생성에 사용한다',async()=>{
    const {api:{S,runAi},requests}=teacher();
    Object.assign(S.ai,{file:{size:120},provider,level:'intermediate'});
    await runAi('material');
    assert.equal(S.ai.markdown,'# 초안');
    assert.ok(!S.editor);
    assert.equal(requests[0].pdf,'PDF');
    assert.ok(requests[0].schema.properties.markdown);
    assert.match(requests[0].prompt,/중급/);
    S.ai.markdown='# 검토한 자료';
    await runAi('unit');
    assert.equal(requests[1].pdf,null);
    assert.match(requests[1].prompt,/검토한 자료/);
    assert.ok(requests[1].schema.properties.grammar);
    assert.equal(S.editor.unit.level,'intermediate');
    assert.equal(S.units.length,0);
  });
}
