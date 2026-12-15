import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {read} from './helpers.mjs';

const src=[...read('apps-script/Teacher.html').matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
function setup(provider){
  const node=()=>({
    children:[],appendChild(c){this.children.push(c)},addEventListener(k,v){this[k]=v},
    setAttribute(){},remove(){},showModal(){this.open=true},close(){this.open=false}
  });
  const env={provider,AbortController,setTimeout,clearTimeout,document:{body:node(),createElement:node,createTextNode:String}};
  vm.runInNewContext(src.replace('\nload();',`
    S.settings={provider,[provider+'Key']:'masked'};
    S.editor=globalThis.ed={};
    render=toast=()=>{};
    call=async(name,p)=>({provider:p});
    callClaude=async()=>({word:{vi:'sữa'}});
    callGemini=async()=>({word:{vi:'sữa tươi'}});
    Object.assign(globalThis,{translationPlan,applyTranslations,translationButton});
  `),env);
  return env;
}

test('문법 설명, 예문, OX 해설의 빈칸만 요청하고 잘못된 응답은 건너뛴다',()=>{
  const api=setup('gemini');
  const ex={ko:'물을 마셔요.',en:'I drink water.',oxWrong:'물를 마셔요.',oxReason:{}};
  const g={pattern:'을/를',explanation:{},examples:[ex,{ko:''}]};
  const {fields,schema}=api.translationPlan(g);
  assert.equal(fields.length,23);
  assert.equal(schema.properties.example0.properties.en,undefined);
  assert.equal(schema.properties.example1,undefined);
  assert.equal(api.applyTranslations(fields,{pattern:{en:'Object marker'},example0:{en:'overwrite',vi:'Tôi uống nước.',zh:'물',hi:1},reason0:{en:'Use 을 after a consonant.'}}),3);
  assert.equal(ex.en,'I drink water.');
  assert.equal(ex.vi,'Tôi uống nước.');
  assert.equal(ex.zh,undefined);
  assert.equal(ex.oxReason.en,'Use 을 after a consonant.');
});

for(const provider of ['claude','gemini']) test(provider+' 단어 번역 버튼은 기존 뜻을 보존하고 중복 실행을 막는다',async()=>{
  const api=setup(provider);
  const word={word:'우유',translations:{en:'milk'}};
  const [button]=api.translationButton(word).children;
  const pending=button.click();
  await button.click();
  await pending;
  assert.equal(api.document.body.children.length,1);
  assert.equal(word.translations.vi,provider==='gemini'?'sữa tươi':'sữa');
  assert.equal(word.translations.en,'milk');
  assert.equal(api.ed.dirty,true);
  assert.equal(api.ed.translating,false);
});

test('빈 단어, 키 미등록, 번역 완료 시 API 요청 생략',async()=>{
  const api=setup(null);
  for(const word of [{word:''},{word:'집',translations:{}},{word:'집',romanization:'jip',translations:Object.fromEntries('en zh ja th es vi ne hi'.split(' ').map(k=>[k,'x']))}]){
    const [button,status]=api.translationButton(word).children;
    await button.click();
    assert.ok(status.textContent);
  }
  assert.equal(api.document.body.children.length,0);
});

test('뜻이 모두 있어도 발음만 요청하며 수동 입력과 번역을 보존한다',()=>{
  const api=setup('gemini');
  const item={word:'국물',translations:Object.fromEntries('en zh ja th es vi ne hi'.split(' ').map(k=>[k,'x']))};
  const plan=api.translationPlan(item);
  assert.equal(plan.fields.length,1);
  assert.equal(plan.schema.required[0],'pronunciation');
  const fill=romanization=>api.applyTranslations(plan.fields,{pronunciation:{romanization}});
  for(const invalid of ['국물','a'.repeat(81),'','[gung-mul]']) assert.equal(fill(invalid),0);
  assert.equal(fill('gung-mul'),1);
  assert.equal(item.romanization,'gung-mul');
  assert.equal(fill('guk-mul'),0);
  assert.equal(api.translationPlan(item).fields.length,0);
  assert.equal(item.translations.en,'x');
});

test('새 단어는 발음과 8개 언어를 함께 요청한다',()=>{
  const api=setup('claude');
  const item={word:'공원',translations:{}};
  const {fields}=api.translationPlan(item);
  assert.equal(fields.length,9);
  assert.equal(api.applyTranslations(fields,{pronunciation:{romanization:'gong-won'},word:{en:'park'}}),2);
  assert.equal(item.romanization,'gong-won');
  assert.equal(item.translations.en,'park');
});
