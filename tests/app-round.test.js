import test from 'node:test';
import assert from 'node:assert/strict';
import {WORDS} from '../content.js';

test('app event wiring: all questions must be corrected before the completion screen',async()=>{
 const handlers={},memory=new Map();
 const root={innerHTML:'',addEventListener(name,fn){handlers[name]=fn}};
 const toast={textContent:'',className:''},check={disabled:true};
 globalThis.document={querySelector(sel){return sel==='#app'?root:sel==='#toast'?toast:sel==='#check-button'?check:null},addEventListener(){}};
 globalThis.window={scrollTo(){}};
 globalThis.location={protocol:'file:'};
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)}});
 const oldRandom=Math.random;Math.random=()=>.5;
 try{
   await import('../app.js');
   const click=(action,data={})=>handlers.click({target:{closest:()=>({dataset:{action,...data},disabled:false})}});
   const type=value=>handlers.input({target:{id:'answer',value}});
   const answer=value=>{type(value);click('check')};
   click('start',{mode:'mixed'});
   assert.match(root.innerHTML,/0 \/ 20 정답/);
   for(let i=0;i<20;i++){
     if(i===0)answer('wrong');
     else if(i===1)click('skip');
     else answer(WORDS[i].answer);
     assert.doesNotMatch(root.innerHTML,/학습 완료!/);
     assert.doesNotMatch(root.innerHTML,/학습 결과 보기/);
     click('next');
   }
   assert.match(root.innerHTML,/18 \/ 20 정답/);
   assert.match(root.innerHTML,/오답 복습/);
   answer('wrong');click('next');
   assert.match(root.innerHTML,/18 \/ 20 정답/);
   answer(WORDS[1].answer);click('next');
   assert.match(root.innerHTML,/19 \/ 20 정답/);
   answer(WORDS[0].answer);
   assert.match(root.innerHTML,/20 \/ 20 정답/);
   assert.match(root.innerHTML,/학습 결과 보기/);
   click('next');
   assert.match(root.innerHTML,/학습 완료!/);
   assert.match(root.innerHTML,/이번 회차의 20문제를 모두 맞혔어요/);
   assert.match(root.innerHTML,/90%/);
   assert.match(root.innerHTML,/>23<\/h2>/);
   assert.match(root.innerHTML,/오답 복습 횟수/);
   assert.match(root.innerHTML,/>3<\/h2>/);
   click('finish');assert.match(root.innerHTML,/20문제 정답<\/span>/);
   const saved=JSON.parse(memory.get('brief-english-v1'));
   assert.equal(saved.history.length,23);
   assert.equal(saved.history.filter(x=>x.correct).length,20);
 }finally{Math.random=oldRandom;delete globalThis.document;delete globalThis.window;delete globalThis.location;delete globalThis.localStorage}
});
