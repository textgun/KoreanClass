import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { loadApp, loadAppsScript, sampleUnit, read } from './helpers.mjs';

const picture = id => 'data:image/webp;base64,' + readFileSync(new URL('../assets/hangul/'+id+'.webp',import.meta.url)).toString('base64');
const image = picture(208);
const unitsAPI = app => JSON.parse(app.get('doGet')({parameter:{units:'1'}}).text);

test('그림 자료실의 101개 번호와 단어, 과가 고정 교재와 같다',()=>{
  const app=loadAppsScript();
  const list=app.plain(app.get('teacherGallery')().cards);
  const book=loadApp().get('PRIMER').flatMap(u=>u.vocabulary.map(v=>[v.image,v.word,u.number]));
  assert.deepEqual(list,JSON.parse(JSON.stringify(book)));
  assert.equal(new Set(list.map(c=>c[0])).size,101);
});

test('교체와 원본 복원은 같은 단어의 다른 그림을 변경하지 않으며 이전 편집은 덮어쓰지 못한다',()=>{
  const app=loadAppsScript();
  const update=app.get('teacherChangePicture');
  assert.equal(update(32,image,0),1);
  assert.equal(update(174,picture(28),0),1);
  assert.equal(unitsAPI(app).pictures[32],image);
  assert.throws(()=>update(32,null,0),/다른 창/);
  assert.equal(update(32,null,1),2);
  assert.equal(unitsAPI(app).pictures[32],undefined);
  assert.equal(unitsAPI(app).pictures[174],picture(28));
  assert.equal(app.get('teacherGallery')().revisions[32],2);
  assert.equal(update(32,image,2),3);
  assert.equal(app.rows('입문 그림 교체').length,3);
});

test('비소유자, 외부 URL, SVG, 과대 파일과 모르는 그림 번호는 거부한다',()=>{
  for (const visitor of ['', 'another@example.com']) {
    const app=loadAppsScript({visitor});
    assert.throws(()=>app.get('teacherGallery')(),/선생님/);
    assert.throws(()=>app.get('teacherChangePicture')(32,image,0),/선생님/);
  }
  const app=loadAppsScript();
  for(const bad of ['https://example.org/test.png','data:image/svg+xml;base64,PHN2Zz4=',image+'A'.repeat(48000),'',undefined])
    assert.throws(()=>app.get('teacherChangePicture')(32,bad,0),/형식/);
  assert.throws(()=>app.get('teacherChangePicture')(999,image,0),/등록/);
});

test('단어 검색·과 선택·교체한 그림 필터를 함께 적용한다',()=>{
  const src=[...read('apps-script/Teacher.html').matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
  const env={};
  vm.runInNewContext(src.replace('\nload();','\nglobalThis.matches=galleryMatches;'),env);
  const f={query:' 우유 ',lesson:'',changed:false,data:{pictures:{32:image}}};
  const list=loadAppsScript().get('teacherGallery')().cards;
  const selected=()=>list.filter(c=>env.matches(c,f)).map(c=>c[0]).join();
  assert.equal(selected(),'32,174');
  f.lesson='9';assert.equal(selected(),'174');
  f.changed=true;assert.equal(selected(),'');
  f.lesson='';assert.equal(selected(),'32');
  f.query='32';assert.equal(selected(),'32');
});

test('학생 화면에서 단원 갱신 시 열려 있는 이미지까지 교체하고 오류 시 원본으로 돌아간다',async()=>{
  const app=loadAppsScript();
  const update=app.get('teacherChangePicture');
  update(32,image,0);
  const {get,ctx}=loadApp({resultsUrl:'https://example.test',fetch:async()=>({json:async()=>unitsAPI(app)})});
  const img={dataset:{picture:'32'}};
  ctx.document={querySelectorAll:()=>[img]};
  await ctx.loadUnits();
  assert.equal(img.src,image);
  img.onerror();
  assert.equal(img.src,'assets/hangul/32.webp');
  update(32,null,1);
  await ctx.loadUnits();
  assert.equal(get('state').pictures[32],undefined);
  assert.equal(img.src,'assets/hangul/32.webp');
});

test('교체 미리보기 취소·저장 오류·재시도·원본 복원 흐름', async()=>{
  const src=[...read('apps-script/Teacher.html').matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
  const node=tag=>({
    tag,children:[],append(...children){this.children.push(...children);},
    appendChild(child){this.append(child);},setAttribute(k,v){this[k]=v;},
    addEventListener(k,v){this['on'+k]=v;},showModal(){this.open=true;},close(){this.open=false;this.onclose();},remove(){}
  });
  const body=node('body');
  const app=loadAppsScript();
  const env={document:{body,createElement:node,createTextNode:s=>({textContent:s})},image,
    data:app.get('teacherGallery')(),fail:false,
    rpc:(name,...args)=>app.get(name)(...args)};
  vm.runInNewContext(src.replace('\nload();',`
    gallery.data=data;
    toast=()=>{};
    preparePicture=async()=>image;
    call=async(name,...args)=>{if(globalThis.fail)throw Error('저장 실패');return rpc(name,...args);};
    globalThis.open=()=>editPicture(data.cards.find(c=>c[0]===32),()=>{});
  `),env);
  function open(){
    env.open();
    const dialog=body.children.at(-1);
    const [,,actions,status,,buttons]=dialog.children;
    const file=actions.children[0].children[0];
    file.files=[{}];
    return {dialog,file,status,restore:actions.children[1],cancel:buttons.children[0],save:buttons.children[1]};
  }
  const first=open();
  await first.file.onchange();
  first.cancel.onclick();
  assert.deepEqual(unitsAPI(app).pictures,{});
  const second=open();
  await second.file.onchange();
  env.fail=true;
  await second.save.onclick();
  assert.equal(second.dialog.open,true);
  assert.equal(second.status.textContent,'저장 실패');
  assert.deepEqual(unitsAPI(app).pictures,{});
  env.fail=false;
  await second.save.onclick();
  assert.equal(unitsAPI(app).pictures[32],image);
  const third=open();
  third.restore.onclick();
  assert.equal(unitsAPI(app).pictures[32],image);
  await third.save.onclick();
  assert.deepEqual(unitsAPI(app).pictures,{});
});

test('공개 단원에 연결한 그림만 입문 과정과 별도로 전달하고 해제 후에는 제외한다',()=>{
  const app=loadAppsScript();
  const unit=sampleUnit();
  const save=app.get('teacherSaveUnit');
  const query=()=>JSON.parse(app.get('doPost')({postData:{contents:JSON.stringify({action:'studentUnits',student:'A'})}}).text);
  const v=unit.vocabulary[0];
  for (const bad of [999,image,'https://example.org/image']) {
    v.image=bad;
    assert.throws(()=>save(unit),/그림 자료실/);
  }
  v.image=32;
  save(unit);
  app.get('teacherSaveAccess')('A',[unit.id],0);
  app.get('teacherChangePicture')(32,image,0);
  app.get('teacherChangePicture')(174,picture(28),0);
  const result=query();
  assert.deepEqual(result.introIds,[]);
  assert.deepEqual(result.pictures,{32:image});
  assert.equal(result.units[0].vocabulary[0].image,32);
  delete v.image;
  save(unit);
  assert.deepEqual(query().pictures,{});
  assert.equal(query().units[0].vocabulary[0].image,undefined);
  assert.equal(app.get('teacherGallery')().pictures[32],image);
});

test('단어 그림 선택창에서 같은 단어 우선 표시, 취소, 선택, 변경, 해제',async()=>{
  const src=[...read('apps-script/Teacher.html').matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
  const node=tag=>({
    tag,children:[],append(...children){this.children.push(...children);},
    replaceChildren(...children){this.children=children;},querySelector(){return {focus(){}};},
    appendChild(child){this.append(child);},setAttribute(k,v){this[k]=v;},
    addEventListener(k,v){this['on'+k]=v;},showModal(){this.open=true;},close(){this.open=false;this.onclose();},remove(){}
  });
  const body=node('body');
  const data=loadAppsScript().get('teacherGallery')();
  data.pictures[32]=image;
  const v={word:'우유',emoji:'🥛'};
  const env={document:{body,createElement:node,createTextNode:s=>({textContent:s})},data,v};
  vm.runInNewContext(src.replace('\nload();',`
    S.editor=globalThis.editor={dirty:false};
    call=async()=>data;
    globalThis.row=wordPicture(v);
  `),env);
  const open=async()=>{
    await env.row.children[v.image?1:0].onclick();
    return body.children.at(-1).children.at(-1).children.at(-1).children;
  };
  const tiles=await open();
  assert.equal(tiles.length,101);
  body.children.at(-1).close();
  assert.equal(env.editor.dirty,false);
  (await open())[0].onclick();
  assert.equal(v.image,32);
  assert.equal(env.editor.dirty,true);
  assert.equal(env.row.children[0].children.at(-1).src,image);
  (await open())[1].onclick();
  assert.equal(v.image,174);
  env.row.children.at(-1).onclick();
  assert.deepEqual(v,{word:'우유',emoji:'🥛'});
});
