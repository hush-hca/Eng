import test from 'node:test';
import assert from 'node:assert/strict';
import {WORDS} from '../content.js';
import {createQuizRound,submitQuizRound,advanceQuizRound,quizRoundSummary,freshState,record,due,DAY} from '../engine.js';

test('20 selected questions: incorrect items are queued in order and must all be solved',()=>{
 const round=createQuizRound(WORDS.slice(0,20));
 const wrong=[0,4,8,12,19];
 for(let i=0;i<20;i++){
   assert.equal(round.queue[0].card.id,WORDS[i].id);
   assert.equal(round.queue[0].retry,false);
   const result=submitQuizRound(round,{input:wrong.includes(i)?'wrong':round.queue[0].card.answer});
   assert.equal(result.correct,!wrong.includes(i));
   assert.equal(advanceQuizRound(round),'next');
 }
 assert.equal(round.solved,15);
 assert.equal(round.total,20);
 assert.deepEqual(round.queue.map(x=>x.card.id),wrong.map(i=>WORDS[i].id));
 assert.ok(round.queue.every(x=>x.retry));
 for(let i=0;i<wrong.length;i++){
   assert.equal(round.queue[0].card.id,WORDS[wrong[i]].id);
   submitQuizRound(round,{input:round.queue[0].card.answer});
   assert.equal(advanceQuizRound(round),i===wrong.length-1?'complete':'next');
 }
 assert.deepEqual(quizRoundSummary(round),{total:20,solved:20,attempts:25,reviewAttempts:5,firstPassCorrect:15,firstPassAccuracy:75,wrongAttempts:5});
});

test('repeated failures and skips never finish a round, even on the last question',()=>{
 const round=createQuizRound(WORDS.slice(0,2));
 submitQuizRound(round,{input:WORDS[0].answer});
 assert.equal(advanceQuizRound(round),'next');
 for(let n=0;n<50;n++){
   const result=submitQuizRound(round,n%2?{skip:true}:{input:'wrong'});
   assert.equal(result.correct,false);
   assert.equal(round.solved,1);
   assert.equal(advanceQuizRound(round),'next');
   assert.equal(round.queue.length,1);
   assert.equal(round.queue[0].card.id,WORDS[1].id);
 }
 submitQuizRound(round,{input:WORDS[1].answer});
 assert.equal(advanceQuizRound(round),'complete');
 assert.equal(quizRoundSummary(round).attempts,52);
 assert.equal(quizRoundSummary(round).solved,2);
});
test('single card: blank input and double submission cannot progress or inflate results',()=>{
 const round=createQuizRound([WORDS[0],WORDS[0]]);
 assert.equal(round.total,1);
 assert.equal(advanceQuizRound(round),'waiting');
 assert.equal(submitQuizRound(round,{input:'  '}),null);
 assert.equal(submitQuizRound(round,{skip:true}).correct,false);
 assert.equal(submitQuizRound(round,{input:WORDS[0].answer}),null);
 assert.equal(advanceQuizRound(round),'next');
 assert.equal(submitQuizRound(round,{input:WORDS[0].answer.toUpperCase()}).correct,true);
 assert.equal(advanceQuizRound(round),'complete');
 assert.equal(quizRoundSummary(round).attempts,2);
 assert.equal(quizRoundSummary(round).firstPassAccuracy,0);
 assert.equal(submitQuizRound(round,{input:WORDS[0].answer}),null);
});
test('same-session correction updates existing review schedule; no immediate review after a correct retry',()=>{
 const s=freshState(), card=WORDS[0], now=Date.now(), round=createQuizRound([card]);
 let result=submitQuizRound(round,{input:'wrong'});record(s,card,result.correct,result.hinted,now);
 assert.equal(due(s,now).length,1);assert.equal(advanceQuizRound(round),'next');
 result=submitQuizRound(round,{input:card.answer});record(s,card,result.correct,result.hinted,now+100);
 assert.equal(advanceQuizRound(round),'complete');assert.equal(due(s,now+100).length,0);
 assert.equal(s.progress[card.id].attempts,2);assert.equal(s.progress[card.id].due,now+100+DAY);
});
test('perfect round completes at exactly the initial question count',()=>{
 const round=createQuizRound(WORDS.slice(0,20));
 for(let i=0;i<20;i++){submitQuizRound(round,{input:round.queue[0].card.answer});assert.equal(advanceQuizRound(round),i===19?'complete':'next')}
 assert.equal(quizRoundSummary(round).attempts,20);assert.equal(quizRoundSummary(round).firstPassAccuracy,100);
});
