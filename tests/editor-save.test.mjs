import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {read} from './helpers.mjs';

test('첫 입력 시 저장 안내, 중복 제출 방지, 오류 후 재시도와 완료',async()=>{
  const src=[...read('apps-script/Teacher.html').matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
  const node=()=>({children:[],appendChild(c){this.children.push(c)},addEventListener(k,v){this[k]=v},setAttribute(){}});
  const env={document:{createElement:node,createTextNode:String},calls:0};
  vm.runInNewContext(src.replace('\nload();',`
    S.editor={unit:{},dirty:false};
    render=()=>{if(S.editor) globalThis.bar=editorSaveBar(S.editor)};
    toast=()=>{};
    call=async()=>{if(++globalThis.calls===1)throw Error('오류');return {units:[]}};
    globalThis.input=field(S.editor.unit,'title',{});
    globalThis.state=S;
    render();
  `),env);
  const button=()=>env.bar.children[0].children.at(-1).children.at(-1);
  assert.equal(button().disabled,true);
  env.input.input({target:{value:'기초'}});
  assert.equal(env.bar.className,'savebar pending');
  assert.equal(button().disabled,false);
  assert.equal(button().textContent,'변경사항 저장');
  const pending=button().click();
  assert.equal(button().disabled,true);
  await button().click();
  await pending;
  assert.equal(env.calls,1);
  assert.equal(env.state.editor.unit.title,'기초');
  assert.equal(button().textContent,'다시 저장');
  await button().click();
  assert.equal(env.state.editor,null);
});

test('다른 어순 칸은 한 줄에 한 문장씩 orders 배열로 두고 빈 줄은 버린다',()=>{
  const src=[...read('apps-script/Teacher.html').matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
  const node=()=>({children:[],appendChild(c){this.children.push(c)},addEventListener(k,v){this[k]=v},setAttribute(){}});
  const env={document:{createElement:node,createTextNode:String}};
  vm.runInNewContext(src.replace('\nload();',`
    S.editor={unit:{},dirty:false};
    globalThis.ex={ko:'도서관에서 책을 읽었어요.',orders:['책을 도서관에서 읽었어요.']};
    globalThis.box=ordersField(ex);
    globalThis.state=S;
  `),env);
  assert.equal(env.box.value,'책을 도서관에서 읽었어요.');
  env.box.input({target:{value:' 책을 도서관에서 읽었어요.\n\n도서관에서 읽었어요 책을 \n'}});
  assert.deepEqual([...env.ex.orders],['책을 도서관에서 읽었어요.','도서관에서 읽었어요 책을']);
  assert.equal(env.state.editor.dirty,true);
});
