import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadApp,loadAppsScript,sampleUnit,fakeLocalStorage} from './helpers.mjs';

function classroom(){
  const app=loadAppsScript();
  const unit=sampleUnit();
  app.get('teacherImportUnits')(JSON.stringify(unit));
  const query=student=>JSON.parse(app.get('doPost')({postData:{contents:JSON.stringify({action:'studentUnits',student})}}).text);
  return {app,query,unit,save:app.get('teacherSaveAccess')};
}

test('기존 학생은 전체 공개, 입문과 시트 단원 선택, 모두 닫기와 기본값 복귀',()=>{
  const {app,query,save,unit}=classroom();
  const catalog=app.plain(app.get('teacherAccess')()).catalog;
  const primer=loadApp().get('PRIMER');
  assert.deepEqual(catalog.slice(0,20).map(u=>u.id),Array.from(primer,u=>u.id));
  assert.deepEqual(catalog.slice(0,20).map(u=>u.title),Array.from(primer,u=>u.title.replace('단원 - ','과 · ')));
  assert.equal(query('민지').introIds.length,20);
  save('민지',['intro:3',unit.id],0);
  save('수진',[],0);
  assert.deepEqual(query('민지').introIds,['intro:3']);
  assert.equal(query('민지').units[0].id,unit.id);
  assert.deepEqual(query('수진').units,[]);
  assert.deepEqual(query('수진').introIds,[]);
  save('',['intro:1'],0);
  assert.deepEqual(query('새 학생').introIds,['intro:1']);
  assert.deepEqual(query('민지').introIds,['intro:3']);
  save('민지','default',1);
  assert.deepEqual(query('민지').introIds,['intro:1']);
  assert.equal(query('민지').units.length,0);
  save('수진',null,1);
  assert.equal(query('수진').introIds.length,20);
  assert.equal(query('수진').units.length,1);
  assert.equal(app.rows('결과').length,0);
  assert.doesNotMatch(JSON.stringify(query('수진')),/민지|수진|rules|revision/);
});

test('비소유자·없는 단원·다른 창의 변경 덮어쓰기를 차단한다',()=>{
  const guest=loadAppsScript({visitor:''});
  assert.throws(()=>guest.get('teacherAccess')(),/선생님/);
  assert.throws(()=>guest.get('teacherSaveAccess')('민지',[],0),/선생님/);
  const {save,query}=classroom();
  assert.throws(()=>save('수진',['intro:21'],0),/단원/);
  save('민지',['intro:7'],0);
  assert.throws(()=>save('민지',null,0),/다른 창/);
  assert.deepEqual(query('민지').introIds,['intro:7']);
});

test('새로 추가한 단원은 전체 공개와 선택 공개를 구분한다',()=>{
  const {save,query,app,unit}=classroom();
  save('A',[unit.id],0);
  app.get('teacherSaveUnit')({...unit,id:'lesson2'});
  assert.equal(query('A').units.length,1);
  assert.equal(query('B').units.length,2);
  app.get('teacherDeleteUnit')(unit.id);
  assert.equal(query('A').units.length,0);
});

test('학생 이름 변경 시 느린 이전 요청과 다른 학생의 오프라인 캐시를 무시한다',async()=>{
  const {query,save}=classroom();
  save('A',['intro:4'],0);
  save('B',['intro:8'],0);
  const localStorage=fakeLocalStorage();
  const resultsUrl='https://example.test/exec';
  let finish;
  const {ctx,get}=loadApp({resultsUrl,localStorage,fetch:async(url,opts)=>{
    assert.equal(url,resultsUrl);
    assert.equal(opts.method,'POST');
    const {student}=JSON.parse(opts.body);
    if(student==='A')await new Promise(resolve=>{finish=resolve;});
    return {json:async()=>query(student)};
  }});
  ctx.saveName('A');
  const slow=ctx.loadUnits();
  ctx.saveName('B');
  await ctx.loadUnits();
  finish();await slow;
  assert.deepEqual(Array.from(ctx.allUnits(),u=>u.id),['intro:8']);
  assert.equal(get('state').unitsLoading,false);
  const offline=loadApp({localStorage,resultsUrl,fetch:async()=>{throw Error('offline');}});
  offline.ctx.loadLocal();
  await offline.ctx.loadUnits();
  assert.equal(offline.ctx.allUnits()[0].id,'intro:8');
  offline.ctx.render=()=>{};
  offline.ctx.saveName('C');
  offline.ctx.refreshStudentUnits();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(offline.ctx.allUnits().length,0);
});
