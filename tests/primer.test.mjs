import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadApp, sampleUnit } from './helpers.mjs';
const {get,ctx} = loadApp();
const units = get('PRIMER');

test('입문 20과는 시트와 분리되며 원본 그림 101장과 8개 언어 뜻을 제공한다',()=>{
  const state = get('state');
  state.units = [sampleUnit()];
  assert.equal(ctx.allUnits().length,21);
  assert.equal(state.units.length,1);
  const cards = units.flatMap(u=>u.vocabulary);
  assert.equal(cards.length,101);
  for(const c of cards){
    const bytes = readFileSync(new URL('../assets/hangul/'+c.image+'.webp',import.meta.url));
    assert.equal(bytes.toString('ascii',8,12),'WEBP');
    for(const l of get('LANGS')) assert.ok(c.translations[l.code]);
  }
});
test('모음·받침·겹받침을 분해하고 각 활동의 보기에 정답을 한 번만 넣는다',()=>{
  for(const [ch,s] of Object.entries({과:'ㄱㅘ',꽃:'ㄲㅗㅊ',읽:'ㅇㅣㄺ',값:'ㄱㅏㅄ'}))
    assert.equal(ctx.splitBlock(ch).join(''),s);
  for(const u of units) for(const act of ctx.getUnitActivities(u)){
    if(get('ACTIVITIES')[act].type !== 'intro') continue;
    const qs = ctx.primerQuestions(u,act);
    assert.ok(qs.length);
    for(const q of qs){
      assert.ok(q.options.length>=3);
      assert.equal(q.options.length,new Set(q.options).size);
      assert.ok(q.options.includes(q.answer));
    }
  }
});

test('입문 목록·교재 화면과 세 활동을 그리며 연속 탭과 결과 중복 전송을 막는다',()=>{
  const {ctx,get} = loadApp();
  const state = get('state');
  const jobs = [];
  let recorded = 0;
  const node = () => ({
    children:[], style:{}, classList:{add(){}},
    setAttribute(k,v){ this[k]=v; },
    appendChild(child){ this.children.push(child); if(typeof child==='string') this.textContent=child; },
    append(...children){ children.forEach(c=>this.appendChild(c)); }
  });
  Object.assign(ctx,{document:{createElement:node,createTextNode:s=>s},render(){},toast(){},speakKorean(){},
    setTimeout:fn=>jobs.push(fn),recordResult(){recorded++;}});
  for(const lang of get('LANGS')){
    state.language=lang.code;
    ctx.renderStudent();
    for (const u of get('PRIMER')) {
      state.currentUnitId=u.id;
      ctx.renderStudentUnit();
    }
  }
  state.currentUnitId=get('PRIMER')[10].id;
  for (const activity of ['blocks','parts','picture']) {
    ctx.startActivity(activity);
    const g=state.game;
    while(!g.finished){
      const root=ctx.renderPrimerGame();
      const correct=root.children.at(-1).children.find(b=>b.textContent===g.questions[g.index].answer);
      correct.onclick();correct.onclick();
      assert.equal(jobs.length,1);
      jobs.shift()();
    }
    assert.equal(g.correct,g.total);
    assert.equal(g.score,g.total*10);
    assert.equal(g.finalPercent,100);
    assert.equal(state.stats.bestScores[g.unit.id+'_'+activity],g.score);
  }
  assert.equal(recorded,3);
});

test('13과 글자 조합은 자모 조합표에서 내서 모음 정답이 여러 가지이고, 정답이 한 가지뿐인 과가 없다',()=>{
  const table = get('PRIMER_TABLE');
  assert.equal(table.length,140);
  const u13 = units.find(u=>u.number===13);
  const vowels = new Set();
  for(let i=0;i<5;i++) for(const q of ctx.primerQuestions(u13,'blocks')){
    assert.ok(table.includes(q.item));
    vowels.add(q.answer);
  }
  assert.ok(vowels.size>=4,[...vowels].join());
  assert.ok([...vowels].every(v=>'ㅏㅑㅓㅕㅗㅛㅜㅠㅡㅣ'.includes(v)));
  for(const u of units){
    const answers = new Set();
    for(let i=0;i<5;i++) ctx.primerQuestions(u,'blocks').forEach(q=>answers.add(q.answer));
    assert.ok(answers.size>=2,u.title);
  }
});

test('받침 있는 글자가 없는 과는 범례에 받침을 보이지 않는다',()=>{
  const {ctx,get} = loadApp();
  const node = () => ({
    children:[], style:{}, classList:{add(){}},
    setAttribute(k,v){ this[k]=v; },
    appendChild(child){ this.children.push(child); if(typeof child==='string') this.textContent=child; },
    append(...children){ children.forEach(c=>this.appendChild(c)); }
  });
  Object.assign(ctx,{document:{createElement:node,createTextNode:s=>s}});
  const t = get('t');
  for(const u of get('PRIMER')){
    const key = ctx.primerGuide(u).children.find(c=>c.className==='primer-key');
    const labels = key.children.map(c=>c.textContent);
    // 12과(꿈)와 14과부터는 받침 있는 글자가 있다
    const finals = u.number===12 || u.number>=14;
    assert.deepEqual(labels,[t('firstSound'),t('vowelSound'),...(finals?[t('finalSound')]:[])],u.title);
  }
});
