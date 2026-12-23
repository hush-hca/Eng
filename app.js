import {TOPICS, WORDS, normalize} from './content.js';
import {loadState,saveState,dateKey,allCards,due,grade,record,makeSession,stats,fullSentence,suggestTarget,offlineDraft,createPersonal,isDuplicate,removePersonal,blankSentence} from './engine.js';
const app=document.querySelector('#app'), toastEl=document.querySelector('#toast');
let state=loadState(), page='home', showAll=false, topicFilter='all', listMode='personal', search='', limit=40, dialog=null;
let collect={kind:'word',text:'',meaning:'',target:'',pos:'verb',draft:null,error:'',busy:false,variant:0}, session=null, toastTimer=null, aiAvailable=false;
const e=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const action=(name,extra='')=>'data-action="'+name+'" '+extra;
const button=(text,act,cls='',extra='')=>'<button type="button" class="button '+cls+'" '+action(act,extra)+'>'+text+'</button>';
const topicInfo=id=>TOPICS.find(t=>t.id===id)||{name:'내 수집 단어',icon:'＋',color:'#d8ebdf'};
const topicName=id=>topicInfo(id).name;
function persist(){if(!saveState(state))toast('기기 저장 공간에 기록을 저장하지 못했어요.')}
function toast(message){clearTimeout(toastTimer);toastEl.className='toast';toastEl.textContent=message;toastTimer=setTimeout(()=>{toastEl.textContent='';toastEl.className=''},3000)}
function go(p){page=p;dialog=null;showAll=false;render();window.scrollTo({top:0,behavior:'instant'})}
function speak(text){if(!('speechSynthesis'in window)){toast('이 기기에서 음성 재생을 지원하지 않아요.');return}const utter=new SpeechSynthesisUtterance(text);utter.lang='en-US';utter.rate=.88;window.speechSynthesis.cancel();window.speechSynthesis.speak(utter)}
function nav(){return '<nav class="nav" aria-label="하단 메뉴">'+[['home','⌂','홈'],['learn','▦','학습'],['collect','＋','수집'],['library','▤','단어장'],['stats','▥','통계']].map(([p,i,n])=>'<button type="button" '+action('nav','data-page="'+p+'"')+' class="'+(page===p?'active':'')+'" '+(page===p?'aria-current="page"':'')+'><span class="nav-icon '+(p==='collect'?'collect-icon':'')+'">'+i+'</span>'+n+'</button>').join('')+'</nav>'}
function header(){return '<header class="header"><div class="brand" aria-label="brief">brief<em>.</em></div><div class="header-right"><span class="pill">✦ <span class="number">'+stats(state).streak+'</span>일 연속</span><button class="icon-btn" '+action('settings')+' aria-label="학습 설정">⚙</button></div></header>'}
function pageHead(title,description){return '<div class="page-head"><h1>'+title+'</h1><p>'+description+'</p></div>'}
function topicRows(items){return '<div class="topic-list">'+items.map(t=>{
 const words=WORDS.filter(w=>w.topic===t.id), learned=words.filter(w=>state.progress[w.id]).length;
 return '<button type="button" '+action('topic','data-id="'+t.id+'"')+' class="topic"><span class="topic-icon" style="background:'+t.color+'">'+t.icon+'</span><div class="flex"><h3>'+t.name+'</h3><p>'+learned+' / '+words.length+'개 학습 · '+t.en+'</p></div><span class="arrow">›</span></button>';
 }).join('')+'</div>'}
function home(){
 const today=state.daily[dateKey()]?.attempts||0, pct=Math.min(100,Math.round(today/state.goal*100)), ready=due(state).length, my=state.library.length;
 return '<div class="label">'+new Intl.DateTimeFormat('ko-KR',{month:'long',day:'numeric',weekday:'long'}).format(new Date())+'</div><h1 style="margin-top:8px">오늘의 영어,<br>업무에 바로 쓰세요.</h1><div class="hero"><div class="hero-top"><div><div class="label">TODAY’S LEARNING</div><h2>하루 '+state.goal+'문제</h2><p>비즈니스 어휘와 내 단어를 함께</p></div><div class="ring" style="--pct:'+pct+'%"><div class="ring-inner">'+pct+'<span>% 완료</span></div></div></div><div class="progress"><i style="width:'+pct+'%"></i></div><div class="hero-foot"><span>'+today+'문제 완료</span><span>목표 '+state.goal+'개</span></div>'+button('오늘 학습 시작 <span>→</span>','start','lime','data-mode="mixed"')+'</div><div class="section"><div class="section-title"><h2>나의 학습</h2></div><div class="action-grid"><button class="action-card" '+action('start','data-mode="review"')+'><span class="mini-icon gold">↻</span><b>복습하기</b><p><strong>'+ready+'</strong>개 복습 대기</p></button><button class="action-card" '+action('nav','data-page="collect"')+'><span class="mini-icon">＋</span><b>표현 수집</b><p>내가 모은 표현 '+my+'개</p></button></div></div><div class="section"><div class="section-title"><h2>업무 분야별 학습</h2><button class="text-btn" '+action('nav','data-page="learn"')+'>전체 '+TOPICS.length+'개 ›</button></div>'+topicRows(TOPICS.slice(0,4))+'</div>';
}
function learn(){
 return pageHead('비즈니스 영어','실제 업무에 필요한 12개 분야, '+WORDS.length+'개의 핵심 표현.')+'<div class="card"><div class="row"><span class="topic-icon">✦</span><div class="flex"><h3>오늘의 맞춤 학습</h3><p class="small muted">복습 · 수집 표현 · 신규 단어</p></div></div><div style="margin-top:16px">'+button('맞춤 퀴즈 시작','start','','data-mode="mixed"')+'</div></div><div class="section-title" style="margin-top:25px"><h2>전체 커리큘럼</h2><span class="tag">'+WORDS.length+'개 표현</span></div>'+topicRows(TOPICS)
}
function clozeHtml(cloze){return e(cloze).replace(/\{([^}]+)\}/g,'<span class="blank-highlight">$1</span>')}
function collectPage(){
 const c=collect, sent=c.kind==='sentence';
 return pageHead('표현 수집','오늘 발견한 영어를 내일의 퀴즈로.')+'<div class="tabs" role="group" aria-label="수집 종류"><button '+action('kind','data-kind="word"')+' class="'+(!sent?'active':'')+'">단어 · 표현</button><button '+action('kind','data-kind="sentence"')+' class="'+(sent?'active':'')+'">문장</button></div><form id="collect-form" class="card form-card"><div class="field"><label for="capture-text">'+(sent?'영어 원문':'영어 단어 또는 표현')+'</label>'+(sent?'<textarea id="capture-text" name="text" maxlength="600" placeholder="We need to reconcile the invoices." required>'+e(c.text)+'</textarea>':'<input id="capture-text" name="text" maxlength="90" placeholder="예: mitigate, follow up" value="'+e(c.text)+'" required autocapitalize="none" autocomplete="off">')+'</div>'+(sent?'<div class="field"><label for="capture-target">빈칸으로 출제할 표현 <span class="muted">(선택)</span></label><input id="capture-target" name="target" placeholder="비워두면 자동 선택" maxlength="90" value="'+e(c.target)+'" autocapitalize="none"><small>원문의 단어를 그대로 입력하세요.</small></div>':'<div class="field"><label for="capture-pos">품사 <span class="muted">(새 단어일 때)</span></label><select id="capture-pos" name="pos">'+[['verb','동사'],['noun','명사'],['adjective','형용사'],['adverb','부사'],['phrase','기타 표현']].map(([v,l])=>'<option value="'+v+'" '+(c.pos===v?'selected':'')+'>'+l+'</option>').join('')+'</select></div>')+'<div class="field"><label for="capture-meaning">'+(sent?'한국어 문장 뜻':'한국어 뜻')+' <span class="muted">(선택)</span></label><input id="capture-meaning" name="meaning" maxlength="300" placeholder="'+(sent?'예: 청구서를 대조해야 합니다.':'예: 완화하다')+'" value="'+e(c.meaning)+'"><small>'+ (aiAvailable?'AI가 문맥과 한국어 뜻을 바탕으로 퀴즈를 생성해요.':sent?'뜻을 추가하면 한국어 힌트와 함께 출제돼요.':'기본 어휘에 없는 새 단어는 뜻을 입력해 주세요.')+'</small></div>'+(c.error?'<p class="error" role="alert">'+e(c.error)+'</p>':'')+'<button class="button" type="submit" '+(c.busy?'disabled':'')+'>'+ (c.busy?'문제 만드는 중…':'퀴즈 만들기 →')+'</button></form>'+ (c.draft?'<div class="card result-card"><div class="row between"><h3>퀴즈 미리보기</h3><span class="tag">'+({ai:'AI 생성',curated:'기본 예문',template:'자동 예문',original:'수집 원문'}[c.draft.method]||'퀴즈')+'</span></div><p class="body muted" style="margin-top:12px">'+e(c.draft.korean)+'</p><p class="example">'+clozeHtml(c.draft.cloze)+'</p><p class="small">정답 <b>'+e(c.draft.answer)+'</b> · '+e(c.draft.meaning)+'</p><div class="form-actions">'+button('다시 만들기','regenerate','outline')+button('나만의 퀴즈에 추가','save-card')+'</div></div>':'')+'<div class="info">✓ 수집한 퀴즈는 개인 단어장에 저장되며 맞춤 학습과 복습에 함께 출제됩니다.</div><div class="section-title" style="margin-top:24px"><h2>최근 수집</h2><button class="text-btn" '+action('personal-list')+'>전체 보기 ›</button></div>'+(state.library.length?state.library.slice(0,3).map(wordRow).join(''):'<div class="empty"><div class="big-icon">＋</div><h3>첫 영어 표현을 모아 보세요</h3><p class="small">메일, 미팅, 기사에서 발견한 표현을 놓치지 마세요.</p></div>')
}
function wordRow(c){
 const p=state.progress[c.id];const status=!p?'미학습':p.box>=4?'숙달':p.due<=Date.now()?'복습 대기':'학습 중';
 return '<div class="word-card"><button type="button" class="icon-btn sound" '+action('say','data-id="'+e(c.id)+'"')+' aria-label="'+e(c.word)+' 발음 재생">◖))</button><button class="word-main" '+action('detail','data-id="'+e(c.id)+'"')+'><b>'+e(c.word)+'</b><p>'+e(c.meaning)+' · '+e(c.source==='personal'?(c.kind==='sentence'?'수집 문장':'수집 단어'):topicName(c.topic))+'</p></button><span class="tag">'+status+'</span></div>'
}
function listCards(){
 const q=normalize(search);let cards=listMode==='personal'?state.library:listMode==='review'?due(state):WORDS;
 return cards.filter(c=>(topicFilter==='all'||c.topic===topicFilter)&&(!q||normalize(c.word+' '+c.meaning+' '+c.korean+' '+fullSentence(c)).includes(q)))
}
function library(){
 const cards=listCards();
 return pageHead('내 단어장','수집한 표현, 기본 어휘, 복습할 단어를 한곳에.')+'<div class="tabs">'+[['personal','내 수집 '+state.library.length],['core','기본 어휘'],['review','복습 '+due(state).length]].map(([m,t])=>'<button '+action('list-mode','data-mode="'+m+'"')+' class="'+(m===listMode?'active':'')+'">'+t+'</button>').join('')+'</div><input type="search" class="search" id="word-search" aria-label="단어 검색" placeholder="⌕  영어 단어, 한국어 뜻 검색" value="'+e(search)+'"><div class="chips">'+[{id:'all',name:'전체'},...TOPICS].map(t=>'<button class="chip '+(t.id===topicFilter?'active':'')+'" '+action('filter','data-id="'+t.id+'"')+'>'+e(t.name)+'</button>').join('')+'</div><div class="section-title"><span class="small muted" id="list-count">'+cards.length+'개 표현</span><button class="text-btn" '+action('start','data-mode="'+(listMode==='personal'?'personal':listMode==='review'?'review':'core')+'"')+'>퀴즈 시작 ›</button></div><div id="word-results">'+listHTML(cards)+'</div>'
}
function listHTML(cards){return cards.length?cards.slice(0,limit).map(wordRow).join('')+(cards.length>limit?button('더 보기 ('+(cards.length-limit)+'개)','more','outline'):''):'<div class="empty"><div class="big-icon">▤</div><h3>표현이 없어요</h3><p class="small">검색어나 필터를 바꾸거나 영어 표현을 수집하세요.</p>'+button('표현 수집','nav','secondary','data-page="collect"')+'</div>'}
function statPage(){
 const s=stats(state), today=state.daily[dateKey()]?.attempts||0;
 let days=Array.from({length:7},(_,i)=>{let d=new Date();d.setDate(d.getDate()-6+i);return {name:new Intl.DateTimeFormat('ko-KR',{weekday:'short'}).format(d),n:state.daily[dateKey(d)]?.attempts||0}});const max=Math.max(state.goal,...days.map(d=>d.n),1);
 return pageHead('학습 통계','작은 매일의 학습이 큰 실력의 차이를 만듭니다.')+'<div class="stat-grid">'+[['오늘 학습',today+'문제','오늘 목표 '+state.goal+'개'],['연속 학습',s.streak+'일','일일 학습 기준'],['누적 학습',s.learned+'개','한 번 이상 푼 표현'],['정답률',s.accuracy+'%','전체 '+s.attempts+'문제']].map(([l,n,d])=>'<div class="stat"><p class="small muted">'+l+'</p><strong>'+n+'</strong><p class="small muted">'+d+'</p></div>').join('')+'</div><div class="section card"><div class="section-title"><h2>최근 7일</h2><span class="small muted">문제 수</span></div><div class="week-chart">'+days.map((d,i)=>'<div class="bar-group"><span>'+d.n+'</span><div class="bar-track"><div class="bar '+(i===6?'today':'')+'" style="height:'+Math.max(d.n/max*100,0)+'%"></div></div><span>'+d.name+'</span></div>').join('')+'</div></div><div class="section card"><div class="section-title"><h2>숙련도</h2><span class="tag">'+s.mastered+'개 숙달</span></div><div class="progress"><i style="width:'+(s.learned?s.mastered/s.learned*100:0)+'%"></i></div><p class="small muted" style="margin-top:9px">간격 복습을 거쳐 숙련된 표현 · '+s.learned+'개 학습 중</p></div><div class="section card"><h2>일일 목표</h2><p class="small muted" style="margin:7px 0 14px">내 일정에 맞춰 문제 수를 정하세요.</p><div class="goal-select">'+[10,20,30].map(n=>'<button '+action('goal','data-goal="'+n+'"')+' class="'+(state.goal===n?'active':'')+'">'+n+'개</button>').join('')+'</div></div>'
}
function quiz(){
 const q=session, card=q.cards[q.i], answered=q.answered, correct=q.correct, hinted=q.hinted, [before,after='']=card.cloze.split('{'+card.answer+'}'), pct=Math.round(q.i/q.cards.length*100);
 const topic=card.source==='personal'?'내 수집 표현':topicName(card.topic);
 return '<div class="quiz-head"><button class="icon-btn" '+action('quit')+' aria-label="학습 종료">×</button><div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="'+q.cards.length+'" aria-valuenow="'+q.i+'"><i style="width:'+pct+'%"></i></div><span class="count">'+(q.i+1)+' / '+q.cards.length+'</span></div><div class="quiz-meta"><span class="tag">'+e(topic)+'</span><button class="text-btn" '+action('skip')+' '+(answered?'disabled':'')+'>건너뛰기 ›</button></div><div class="quiz-card"><div class="label">한국어 뜻</div><div class="quiz-korean">'+e(card.korean)+'</div><div class="divider"></div><div class="label" style="margin-bottom:8px">빈칸에 알맞은 영어 표현</div><form id="answer-form"><div class="quiz-english">'+e(before)+'<input id="answer" class="answer '+(answered?(correct?'correct':'wrong'):'')+'" type="text" maxlength="120" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="done" placeholder="정답 입력하기" aria-label="빈칸 정답" value="'+e(q.input)+'" '+(answered?'disabled':'')+'>'+e(after)+'</div></form></div>'+(!answered?'<div class="hint-row">'+button(q.hintOpen?'힌트 닫기':'◈ 힌트 보기','hint','outline')+button('◖)) 듣기','hear','outline')+'</div>'+(q.hintOpen?'<div class="hint"><b>힌트</b><br>'+e(card.meaning)+'<br>첫 글자: <strong>'+e(card.answer.charAt(0))+'</strong> · '+card.answer.replace(/\s/g,'').length+'글자</div>':''):'<div class="feedback '+(correct?'':'bad')+'" role="status"><div class="row between"><div class="status">'+(correct?'✓ 정답이에요!':'다시 한번 기억해요')+'</div><button class="icon-btn" '+action('hear')+' aria-label="정답 발음 듣기">◖))</button></div><div class="def"><strong>'+e(card.answer)+'</strong> — '+e(card.meaning)+'</div><p class="sentence">'+e(fullSentence(card))+'</p><p class="small muted" style="margin-top:8px">'+(correct?'다음 복습 일정에 반영했어요.':'복습 목록에 추가했어요.')+'</p></div>')+'<div class="quiz-actions">'+(answered?button(q.i===q.cards.length-1?'학습 결과 보기 →':'다음 문제 →','next'):button('정답 확인','check','','id="check-button" '+(!q.input.trim()?'disabled':'')))+'</div>'
}
function complete(){
 const q=session, total=q.results.length, correct=q.results.filter(r=>r.correct).length, wrong=total-correct;
 return '<div class="quiz-head"><button class="icon-btn" '+action('finish')+' aria-label="닫기">×</button><div class="flex"></div></div><div class="complete"><div class="complete-logo">✓</div><h1>학습 완료!</h1><p>오늘도 업무에서 쓰는 영어에 한 걸음 더 가까워졌어요.</p><div class="card"><div class="stat-grid"><div><div class="label">학습한 문제</div><h2 style="font-size:33px;margin-top:5px">'+total+'</h2></div><div><div class="label">정답률</div><h2 style="font-size:33px;margin-top:5px">'+(total?Math.round(correct/total*100):0)+'%</h2></div></div></div>'+ (wrong?button('오답 '+wrong+'개 다시 학습','retry','secondary'):'')+button('계속 학습','start','','data-mode="mixed"')+button('홈으로','finish','outline')+'</div>'
}
function modal(){
 if(!dialog)return '';
 if(dialog.type==='detail'){
  const c=allCards(state).find(x=>x.id===dialog.id);if(!c){dialog=null;return ''}
  return '<div class="modal" role="dialog" aria-modal="true" aria-label="단어 상세"><div class="modal-card"><div class="row between"><span class="tag">'+e(c.source==='personal'?'내 수집':topicName(c.topic))+'</span><button class="icon-btn" '+action('close')+' aria-label="닫기">×</button></div><h1 style="margin-top:16px">'+e(c.word)+'</h1><p class="body muted">'+e(c.meaning)+'</p><div class="detail-example">'+clozeHtml(c.cloze)+'</div><div class="detail muted">'+e(c.korean)+'</div>'+button('◖)) 예문 듣기','say-sentence','outline','data-id="'+e(c.id)+'"')+button('이 표현 학습하기','single','','data-id="'+e(c.id)+'"')+(c.source==='personal'?button('수집한 표현 삭제','delete','danger','data-id="'+e(c.id)+'"'):'')+'</div></div>'
 }
 if(dialog.type==='quit')return '<div class="modal" role="dialog" aria-modal="true" aria-label="학습 종료 확인"><div class="modal-card"><h2>학습을 종료할까요?</h2><p class="body muted" style="margin:10px 0">지금까지 푼 문제의 학습 기록은 저장됩니다.</p>'+button('계속 학습','close')+button('홈으로 돌아가기','finish','outline')+'</div></div>';
 return '<div class="modal" role="dialog" aria-modal="true" aria-label="학습 설정"><div class="modal-card"><div class="row between"><h2>학습 설정</h2><button class="icon-btn" '+action('close')+' aria-label="닫기">×</button></div><p class="label" style="margin:20px 0 9px">일일 목표</p><div class="goal-select">'+[10,20,30].map(n=>'<button '+action('goal','data-goal="'+n+'"')+' class="'+(state.goal===n?'active':'')+'">'+n+'문제</button>').join('')+'</div><div class="info">학습 기록은 이 기기의 브라우저에 저장됩니다. '+(aiAvailable?'AI 예문 생성 서버가 연결되어 있습니다. AI 생성 요청 시 입력한 표현이 서버를 통해 모델로 전달됩니다.':'현재 오프라인 학습 모드입니다. AI 서버가 연결되면 더 다양한 예문을 생성할 수 있습니다.')+'</div>'+button('닫기','close','outline')+'</div></div>';
}
function render(){
 let isQuiz=page==='quiz'||page==='complete', content=isQuiz?(page==='quiz'?quiz():complete()):({home,learn,collect:collectPage,library,stats:statPage}[page]||home)();
 app.innerHTML='<main class="shell '+(isQuiz?'quiz-shell':'')+'">'+(isQuiz?'':header())+content+'</main>'+(isQuiz?'':nav())+modal();
}
function start(mode='mixed',topic=null){
 const cards=makeSession(state,{mode,topic,size:Math.min(state.goal,20)});
 if(!cards.length){toast(mode==='review'?'지금 복습할 표현이 없어요.':'먼저 영어 표현을 수집해 주세요.');return}
 setSession(cards)
}
function setSession(cards){session={cards,i:0,input:'',hinted:false,hintOpen:false,answered:false,correct:false,results:[]};go('quiz')}
function answer(skip=false){
 if(!session||session.answered||(!skip&&!session.input.trim()))return;
 const c=session.cards[session.i],correct=!skip&&grade(c,session.input);
 session.answered=true;session.correct=correct;session.results.push({id:c.id,correct});
 record(state,c,correct,session.hinted);persist();render();
}
function next(){
 if(!session?.answered)return;
 if(session.i===session.cards.length-1){go('complete');return}
 Object.assign(session,{i:session.i+1,input:'',hinted:false,hintOpen:false,answered:false,correct:false});render();window.scrollTo({top:0,behavior:'instant'})
}
const newCapture=kind=>({kind,text:'',meaning:'',target:'',pos:'verb',draft:null,error:'',busy:false,variant:0});
async function generate(){
 if(collect.busy)return;
 const c=collect;c.busy=true;c.error='';c.draft=null;const signature=JSON.stringify([c.kind,c.text,c.meaning,c.target,c.pos]);render();
 try{
  if(aiAvailable){
   const r=await fetch('./api/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:c.kind,text:c.text,meaning:c.meaning,target:c.target,pos:c.pos,variant:c.variant})});
   const out=await r.json();if(!r.ok)throw new Error(out.error||'AI 예문을 만들지 못했습니다.');c.draft=out;
  }else c.draft=offlineDraft(c);
 }catch(err){c.error=err.message||'문제 생성에 실패했습니다.'}
 finally{c.busy=false;if(signature!==JSON.stringify([c.kind,c.text,c.meaning,c.target,c.pos])){c.draft=null;c.error='입력값이 변경되었어요. 다시 퀴즈를 만들어 주세요.'}if(page==='collect'&&collect===c)render()}
}
app.addEventListener('input',ev=>{
 const el=ev.target;
 if(el.id==='answer'&&session){session.input=el.value;const btn=document.querySelector('#check-button');if(btn)btn.disabled=!el.value.trim()}
 if(page==='collect'&&el.name&&el.closest('#collect-form')){collect[el.name]=el.value;collect.draft=null;collect.error='';document.querySelector('.result-card')?.remove();document.querySelector('#collect-form .error')?.remove()}
 if(el.id==='word-search'){search=el.value;limit=40;const cards=listCards();document.querySelector('#word-results').innerHTML=listHTML(cards);document.querySelector('#list-count').textContent=cards.length+'개 표현'}
});
app.addEventListener('change',ev=>{if(ev.target.name==='pos'&&page==='collect')collect.pos=ev.target.value});
app.addEventListener('submit',ev=>{ev.preventDefault();if(ev.target.id==='answer-form')answer();if(ev.target.id==='collect-form')generate()});
app.addEventListener('click',ev=>{
 const b=ev.target.closest('[data-action]');if(!b||b.disabled){if(ev.target.classList.contains('modal')){dialog=null;render()}return}
 const {action:a,page:p,mode,kind,id,goal}=b.dataset;
 switch(a){
 case 'nav': if(p==='library'){listMode='personal';topicFilter='all';search='';limit=40}go(p);break;
 case 'start':start(mode||'mixed',page==='library'&&topicFilter!=='all'?topicFilter:null);break;
 case 'topic':start('mixed',id);break;
 case 'settings':dialog={type:'settings'};render();break;
 case 'close':dialog=null;render();break;
 case 'goal':state.goal=Number(goal);persist();render();toast('일일 학습 목표가 변경됐어요.');break;
 case 'kind':if(!collect.busy&&kind!==collect.kind){collect=newCapture(kind);render()}break;
 case 'regenerate':collect.variant++;generate();break;
 case 'save-card':try{const c=createPersonal(collect.draft,collect.kind,collect.text);if(isDuplicate(state,c)){toast('이미 수집한 표현이에요.');return}state.library.unshift(c);persist();collect=newCapture(collect.kind);render();toast('내 퀴즈에 추가했습니다.')}catch(err){toast(err.message)}break;
 case 'personal-list':listMode='personal';topicFilter='all';search='';limit=40;go('library');break;
 case 'list-mode':listMode=mode;topicFilter='all';search='';limit=40;render();break;
 case 'filter':topicFilter=id;limit=40;render();break;
 case 'more':limit+=40;render();break;
 case 'say':{const c=allCards(state).find(x=>x.id===id);if(c)speak(c.word);break}
 case 'say-sentence':{const c=allCards(state).find(x=>x.id===id);if(c)speak(fullSentence(c));break}
 case 'detail':dialog={type:'detail',id};render();break;
 case 'single':{const c=allCards(state).find(x=>x.id===id);if(c)setSession([c]);break}
 case 'delete':if(window.confirm('수집한 표현을 삭제할까요?')){removePersonal(state,id);persist();dialog=null;render();toast('삭제했습니다.')}break;
 case 'hint':session.hinted=true;session.hintOpen=!session.hintOpen;render();break;
 case 'hear':if(session){if(!session.answered)session.hinted=true;speak(fullSentence(session.cards[session.i]))}break;
 case 'skip':answer(true);break;
 case 'check':answer();break;
 case 'next':next();break;
 case 'quit':dialog={type:'quit'};render();break;
 case 'finish':session=null;go('home');break;
 case 'retry':{const ids=session.results.filter(r=>!r.correct).map(r=>r.id),cards=session.cards.filter(c=>ids.includes(c.id));if(cards.length)setSession(cards);break}
 }
});
document.addEventListener('keydown',ev=>{if(ev.key==='Escape'&&dialog){dialog=null;render()}});
render();
if(location.protocol==='http:'||location.protocol==='https:'){
 fetch('./api/status',{cache:'no-store'}).then(r=>r.ok&&r.headers.get('content-type')?.includes('application/json')?r.json():null).then(d=>{if(d?.ai===true){aiAvailable=true;if(page==='collect'&&!collect.text)render()}}).catch(()=>{});
 if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
}
