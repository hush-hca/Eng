import test from 'node:test';
import assert from 'node:assert/strict';
import {WORDS,TOPICS} from '../content.js';
import {freshState,grade,record,due,makeSession,offlineDraft,blankSentence,createPersonal,saveState,loadState,streak,dateKey,DAY,fullSentence,isDuplicate,removePersonal} from '../engine.js';
test('240 unique curated cards with twelve evenly represented categories',()=>{
 assert.equal(WORDS.length,240);assert.equal(new Set(WORDS.map(c=>c.id)).size,240);
 for(const t of TOPICS)assert.equal(WORDS.filter(c=>c.topic===t.id).length,20);
 for(const c of WORDS){assert.ok(c.word&&c.meaning&&c.korean&&c.answer);assert.equal(c.cloze.match(/\{[^}]+\}/g)?.length,1);assert.ok(fullSentence(c).includes(c.answer));assert.ok(grade(c,c.answer.toUpperCase()+' '))}
});
test('captured sentence preserves exact original and finds phrase',()=>{
 const text='Could you follow up on this issue?';const c=offlineDraft({kind:'sentence',text,target:'follow up',meaning:'이 문제에 대해 후속 조치해 주시겠어요?'});
 assert.equal(c.answer,'follow up');assert.equal(fullSentence(c),text);assert.equal(blankSentence('We need a renewal','new'),null)
});
test('new words generate valid preview; unknown meaning required',()=>{
 const draft=offlineDraft({kind:'word',text:'escalate',meaning:'상위 담당자에게 전달하다',pos:'verb'});
 assert.equal(draft.answer,'escalate');assert.ok(fullSentence(draft).includes('escalate'));assert.throws(()=>offlineDraft({kind:'word',text:'escalate'}));
 const curated=offlineDraft({kind:'word',text:'reconcile'});assert.equal(curated.method,'curated');assert.ok(curated.korean)
});
test('personal card prioritized, wrong answers due now, correct at interval, delete clears review',()=>{
 const s=freshState(), now=Date.now(),draft=offlineDraft({kind:'word',text:'escalate',meaning:'상위 담당자에게 전달하다',pos:'verb'});
 const personal=createPersonal(draft,'word','escalate',now);s.library.unshift(personal);
 assert.ok(isDuplicate(s,personal));const cards=makeSession(s,{size:10,now,rng:()=>.5});assert.equal(cards.length,10);assert.equal(cards[0].id,personal.id);assert.equal(new Set(cards.map(c=>c.id)).size,10);
 record(s,personal,false,false,now);assert.equal(due(s,now)[0].id,personal.id);
 record(s,personal,true,false,now);assert.equal(due(s,now).length,0);assert.equal(due(s,now+DAY)[0].id,personal.id);assert.equal(s.daily[dateKey(new Date(now))].attempts,2);
 removePersonal(s,personal.id);assert.equal(s.library.length,0);assert.equal(due(s,now+DAY).length,0)
});
test('storage roundtrip, streak, and safe fallback',()=>{
 const s=freshState(), now=new Date(2026,11,23,12).getTime();record(s,WORDS[0],true,false,now-DAY);record(s,WORDS[1],true,false,now);
 assert.equal(streak(s,new Date(now)),2);let value;const storage={setItem(k,v){value=v},getItem(){return value}};assert.ok(saveState(s,storage));assert.deepEqual(loadState(storage),s);value='broken';assert.deepEqual(loadState(storage),freshState())
});
test('all modes respect category, personal/review mode and session uniqueness',()=>{
 const s=freshState(), now=Date.now();assert.equal(makeSession(s,{mode:'review',now}).length,0);assert.equal(makeSession(s,{mode:'personal',now}).length,0);assert.ok(makeSession(s,{topic:'tech',size:20}).every(c=>c.topic==='tech'));
 record(s,WORDS[0],false,false,now);assert.deepEqual(makeSession(s,{mode:'review',now}).map(c=>c.id),[WORDS[0].id]);
});
