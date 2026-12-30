import {WORDS, normalize} from './content.js';
export const DAY = 86400000;
const INTERVALS = [0,1,3,7,14,30,60];
const KEY = 'brief-english-v1';
export const dateKey = (d = new Date()) => [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
export function freshState(){return {version:1,goal:20,library:[],progress:{},daily:{},history:[],audio:true}}
export function loadState(storage=globalThis.localStorage){
  try { const s=JSON.parse(storage.getItem(KEY)); return s?.version===1 && Array.isArray(s.library) && s.progress && s.daily && Array.isArray(s.history) ? {...freshState(),...s}:freshState(); }
  catch {return freshState()}
}
export function saveState(s,storage=globalThis.localStorage){ try { storage.setItem(KEY,JSON.stringify(s)); return true } catch {return false} }
export const allCards = s => [...s.library,...WORDS];
export const due = (s,now=Date.now())=>allCards(s).filter(c=>s.progress[c.id] && s.progress[c.id].due<=now);
export function grade(card,answer){return [card.answer,...(card.accept||[])].some(a=>normalize(a)===normalize(answer))}
export function record(s, card, correct, hinted=false, now=Date.now()){
  const old=s.progress[card.id]||{attempts:0,correct:0,box:0};
  const box=correct ? Math.min(INTERVALS.length-1,Math.max(1,old.box+(hinted?0:1))) : 0;
  const key=dateKey(new Date(now)), day=s.daily[key]||{attempts:0,correct:0};
  s.progress[card.id]={attempts:old.attempts+1,correct:old.correct+Number(correct),box,due:now+INTERVALS[box]*DAY,lastCorrect:correct,lastAt:now};
  s.daily[key]={attempts:day.attempts+1,correct:day.correct+Number(correct)};
  s.history.push({id:card.id,correct,hinted,at:now});
  return s;
}
const shuffle=(a,rng)=>a.map(x=>({x,r:rng()})).sort((a,b)=>a.r-b.r).map(o=>o.x);
export function makeSession(s,{mode='mixed',topic=null,size=10,now=Date.now(),rng=Math.random}={}){
  let pool=allCards(s).filter(c=>!topic||c.topic===topic);
  if(mode==='review') pool=pool.filter(c=>s.progress[c.id]&&s.progress[c.id].due<=now);
  if(mode==='personal') pool=pool.filter(c=>c.source==='personal');
  if(mode==='core') pool=pool.filter(c=>c.source==='core');
  const overdue=pool.filter(c=>s.progress[c.id]&&s.progress[c.id].due<=now).sort((a,b)=>s.progress[a.id].due-s.progress[b.id].due);
  const personal=shuffle(pool.filter(c=>c.source==='personal'&& !s.progress[c.id]),rng);
  const core=shuffle(pool.filter(c=>c.source==='core'&&!s.progress[c.id]),rng);
  const learned=pool.filter(c=>s.progress[c.id]&&s.progress[c.id].due>now).sort((a,b)=>s.progress[a.id].due-s.progress[b.id].due);
  const ordered=[], seen=new Set();
  const add=(c)=>{if(c&&!seen.has(c.id)&&ordered.length<size){seen.add(c.id);ordered.push(c)}};
  if(mode==='mixed'&& !topic){
    // Keep personal material represented even with a large core review backlog.
    const preferred=[...overdue.filter(c=>c.source==='personal'),...personal];
    preferred.slice(0,Math.ceil(size*.3)).forEach(add);
  }
  overdue.forEach(add);
  personal.forEach(add);core.forEach(add);
  if(ordered.length===0 && mode!=='review') learned.forEach(add);
  return ordered;
}
// A round is a queue of unresolved cards, not a fixed number of attempts.
export function createQuizRound(cards){
  const unique=[...new Map(cards.map(c=>[c.id,c])).values()];
  return {total:unique.length,queue:unique.map(card=>({card,retry:false})),solved:0,
    results:[],input:'',hinted:false,hintOpen:false,answered:false,correct:false};
}
export function submitQuizRound(round,{input=round.input,skip=false}={}){
  if(round.answered||!round.queue.length||(!skip&&!input.trim()))return null;
  const {card,retry}=round.queue[0],correct=!skip&&grade(card,input);
  const result={id:card.id,correct,retry,skipped:skip,hinted:round.hinted};
  round.input=input;round.answered=true;round.correct=correct;
  if(correct)round.solved++;
  round.results.push(result);
  return result;
}
export function advanceQuizRound(round){
  if(!round.queue.length)return 'complete';
  if(!round.answered)return 'waiting';
  const current=round.queue.shift();
  // Put a missed (or postponed) card at the back, including repeated misses.
  if(!round.correct)round.queue.push({...current,retry:true});
  Object.assign(round,{input:'',hinted:false,hintOpen:false,answered:false,correct:false});
  return round.queue.length?'next':'complete';
}
export function quizRoundSummary(round){
  const {total,solved,results}=round,firstPassCorrect=results.filter(r=>!r.retry&&r.correct).length;
  return {total,solved,attempts:results.length,reviewAttempts:results.filter(r=>r.retry).length,
    firstPassCorrect,firstPassAccuracy:total?Math.round(firstPassCorrect/total*100):0,
    wrongAttempts:results.filter(r=>!r.correct).length};
}
export function streak(s,now=new Date()){
  let cursor=new Date(now);cursor.setHours(12,0,0,0);
  if(!s.daily[dateKey(cursor)]?.attempts)cursor.setDate(cursor.getDate()-1);
  let n=0;while(s.daily[dateKey(cursor)]?.attempts){n++;cursor.setDate(cursor.getDate()-1)} return n;
}
export function stats(s){
  const attempts=s.history.length, correct=s.history.filter(h=>h.correct).length;
  return {attempts,correct,accuracy:attempts?Math.round(correct/attempts*100):0,learned:Object.keys(s.progress).length,mastered:Object.values(s.progress).filter(p=>p.box>=4).length,due:due(s).length,streak:streak(s)};
}
export const fullSentence = card => card.cloze.replace(/\{([^}]+)\}/g,'$1');
const escRe = x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
export function blankSentence(sentence, target){
  if(!target.trim()||/[{}]/.test(sentence+target))return null;
  const re=new RegExp('(^|[^A-Za-z0-9])('+escRe(target.trim())+')(?=$|[^A-Za-z0-9])','i');
  const found=sentence.match(re); if(!found)return null;
  const answer=found[2], index=found.index+found[1].length;
  return {cloze:sentence.slice(0,index)+'{'+answer+'}'+sentence.slice(index+answer.length),answer};
}
const STOP=new Set('a an the this that these those to of with as on in at and or but for from by is are was were be been being do does did have has had we i you they he she it our your their my its not can could would should will may might must if so than then very more most just please need want about all some any there here how what when where why which who'.split(' '));
export function suggestTarget(text){
  const known=[...WORDS].sort((a,b)=>b.word.length-a.word.length).find(c=>blankSentence(text,c.word));
  if(known)return blankSentence(text,known.word).answer;
  const tokens=text.match(/[A-Za-z]+(?:[-'][A-Za-z]+)*/g)||[];
  return tokens.filter(t=>!STOP.has(t.toLowerCase())).sort((a,b)=>b.length-a.length)[0]||tokens[0]||'';
}
const coreFor = word=>WORDS.find(c=>normalize(c.word)===normalize(word));
const templates={
  verb:[['We need to {X} before the next meeting.','다음 회의 전에 해당 행동({M})을 해야 합니다.'],['Could you {X} before we proceed?','진행하기 전에 해당 행동({M})을 해 주시겠어요?']],
  noun:[['We discussed the topic of {X} during the meeting.','회의 중 {M} 관련 주제를 논의했습니다.'],['The report provides more information about {X}.','보고서는 {M}에 대해 더 많은 정보를 제공합니다.']],
  adjective:[['The proposal must be {X} to gain approval.','제안서는 승인받으려면 {M} 상태여야 합니다.'],['We want the outcome to be {X}.','우리는 결과가 {M} 상태이기를 바랍니다.']],
  adverb:[['We need to respond {X} to the request.','요청에 {M} 방식으로 응답해야 합니다.'],['Please review the proposal {X}.','제안서를 {M} 방식으로 검토해 주세요.']],
  phrase:[['The expression “{X}” came up during the meeting.','회의에서 해당 표현({M})이 나왔습니다.']]
};
export function offlineDraft({kind,text,meaning='',target='',pos='phrase',variant=0}){
  text=text.trim(); meaning=meaning.trim();
  if(!/[A-Za-z]/.test(text)||/[{}]/.test(text))throw new Error('영어 표현을 입력해 주세요. 중괄호는 사용할 수 없어요.');
  if(kind==='sentence'){
    target=target.trim()||suggestTarget(text);const blank=blankSentence(text,target);
    if(!blank)throw new Error('빈칸으로 만들 표현이 원문에 포함되어 있어야 해요.');
    const known=coreFor(blank.answer); return {...blank,word:blank.answer,meaning:known?.meaning||'수집한 문장의 표현',korean:meaning||'수집한 원문을 떠올려 빈칸을 채워 보세요.',topic:known?.topic||'personal',method:'original'};
  }
  const known=coreFor(text);
  if(known)return {...known,meaning:meaning||known.meaning,method:'curated'};
  if(!meaning)throw new Error('기본 단어에 없는 표현이에요. 한국어 뜻을 적거나 AI 서버를 연결해 주세요.');
  const options=templates[pos]||templates.phrase;const [en,ko]=options[variant%options.length];
  return {word:text,answer:text,cloze:en.replace('X',()=>text),meaning,korean:ko.replace('{M}',()=>meaning),topic:known?.topic||'personal',method:'template'};
}
export function createPersonal(draft,kind,original,now=Date.now()){
  if(!draft||!draft.answer||!draft.cloze||!draft.cloze.includes('{'+draft.answer+'}'))throw new Error('유효한 퀴즈를 먼저 만들어 주세요.');
  return {...draft,id:'personal-'+now+'-'+Math.random().toString(36).slice(2,8),kind,source:'personal',original:original.trim(),level:'My English',created:now};
}
export function isDuplicate(s,card){return s.library.some(c=>c.kind===card.kind && normalize(c.original)===normalize(card.original)&&normalize(c.answer)===normalize(card.answer))}
export function removePersonal(s,id){s.library=s.library.filter(c=>c.id!==id);delete s.progress[id];return s}
