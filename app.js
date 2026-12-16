import {categories,repeats,dateKey,parseDay,addDays,monday,minutes,clock,money,cents,occurs,onDay,layout,eventIcon,normalize,resolveCategory,categoryAppearance,eventAppearance,activityCatalog} from './core.js?v=26';
import {icon} from './icons.js?v=26';
import {defaultTemplates,validateTemplate,resolveTemplateOwner,reminderChoices,reminderLabel,parseReminder} from './templates.js?v=26';
import * as googleCalendar from './google.js?v=26';
import * as family from './family.js?v=26';

const $=(s,root=document)=>root.querySelector(s);
const app=$('#app'),modal=$('#modal');
const KEY='agenda.casa.web.v1';
const COLOR_KEY='agenda.casa.appearance.v1';
let appearancePreferences={colors:{},activityColors:true};
try{const saved=JSON.parse(localStorage.getItem(COLOR_KEY)||'null');if(saved&&typeof saved==='object'){appearancePreferences={colors:Object.fromEntries(Object.entries(saved.colors??{}).filter(([k,v])=>Object.hasOwn(categories,k)&&/^#[0-9a-f]{6}$/i.test(v))),activityColors:saved.activityColors!==false};}}catch{}
function saveAppearance(next){localStorage.setItem(COLOR_KEY,JSON.stringify(next));appearancePreferences=next;}
const DRAFT_KEY='agenda.casa.drafts.v1';
const TEMPLATE_KEY='agenda.casa.templates.v1';
let eventTemplates=defaultTemplates(),templatesError='';
try{const saved=localStorage.getItem(TEMPLATE_KEY);if(saved!==null){const list=JSON.parse(saved);if(!Array.isArray(list)||list.length>50)throw Error();eventTemplates=list.map(validateTemplate);if(new Set(eventTemplates.map(t=>t.id)).size!==eventTemplates.length)throw Error();}}catch{eventTemplates=[];templatesError='Non riesco a leggere i modelli salvati. Il salvataggio dei modelli è sospeso per conservarli.';}
function saveTemplates(list){if(templatesError)throw Error(templatesError);const next=list.map(validateTemplate);if(next.length>50)throw Error('Puoi salvare fino a 50 modelli.');localStorage.setItem(TEMPLATE_KEY,JSON.stringify(next));eventTemplates=next;}
const VIEW_KEY='agenda.casa.view.v1',CALENDAR_VIEWS=['week','month','agenda'];
function savedCalendarView(){try{const value=localStorage.getItem(VIEW_KEY);return CALENDAR_VIEWS.includes(value)?value:null;}catch{return null;}}
function deviceCalendarView(){return 'agenda';}
function preferredCalendarView(){return savedCalendarView()??deviceCalendarView();}
function rememberCalendarView(value){try{if(value==='auto')localStorage.removeItem(VIEW_KEY);else if(CALENDAR_VIEWS.includes(value))localStorage.setItem(VIEW_KEY,value);return true;}catch{toast('Non riesco a memorizzare la vista per la prossima apertura.');return false;}}
let activeDraft=null,gridTap=null,eventDrag=null,moveBusy=false,moveUndo=null,suppressDragClickUntil=0;
// Public browser client identifier. OAuth tokens and client secrets do not belong here.
const GOOGLE_CLIENT_ID='832418082364-7ssjmmsmv00hr4gjrpu7uqsp9brtojnf.apps.googleusercontent.com';
const emptyState=()=>({entries:[],notes:[],names:['Insieme','Luca','Michela'],clientId:GOOGLE_CLIENT_ID,calendarId:'',calendarName:'',defaultDuration:60,currentOwner:1});
let state,storageError='';
try{state=JSON.parse(localStorage.getItem(KEY)||'null')??emptyState();if(!Array.isArray(state.entries)||!Array.isArray(state.notes)||!Array.isArray(state.names))throw Error();}catch{state=emptyState();storageError='Non riesco a leggere i dati di questo browser. Il salvataggio locale è sospeso per proteggerli.';}
if(!state.clientId)state={...state,clientId:GOOGLE_CLIENT_ID};
state.names=state.names.map((name,i)=>name===`Persona ${i}`?['Insieme','Luca','Michela'][i]:name);
let view=preferredCalendarView(),selected=dateKey(),owner='all',category='all',query='',remote=[],syncing=false,lastRead='',syncError='',requestNumber=0,deadlinesDays=90,unpaidOnly=true;
let idleTimer,toastTimer,focusBeforeModal,centerTimeline=true;
let weekObserver,weekScrollTop,agendaScroll=null;
let autoSyncFailures=0,nextAutoSync=0;
let reconnecting=false,sessionStamp='',calendarSessionReady=false;
let shoppingDraft='',familyUndo=null;
let manualRefresh=false,refreshResult=null,refreshFeedbackTimer;
const APP_VERSION=26;
const SYNC_INTERVAL=5000;
const reduceMotion=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
const scrollBehavior=()=>reduceMotion()?'instant':'smooth';
function currentTimeTop(shell){const header=shell.querySelector('.week-header').offsetHeight;return Math.max(0,(new Date().getHours()*60+new Date().getMinutes())/60*64-(shell.clientHeight-header)/2);}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=(day,options)=>parseDay(day).toLocaleDateString('it-IT',options);
const today=()=>dateKey();
const ownerName=e=>state.names[e.owner]??state.names[0];
const cat=e=>categoryAppearance(e.category,appearancePreferences.colors);
const paint=e=>{const look=eventAppearance(e,appearancePreferences);return `--event-color:${look.color};--event-bg:${look.bg}`;};
const shared=()=>googleCalendar.connected()&&calendarSessionReady&&!!state.calendarId;
const needsReconnect=()=>!!state.calendarId&&!shared();
const sessionKey=()=>shared()?'active':state.calendarId?googleCalendar.sessionStatus()+'-paused':'none';
const defaultDuration=()=>Number.isInteger(state.defaultDuration)&&state.defaultDuration>=1&&state.defaultDuration<=1440?state.defaultDuration:60;
const defaultOwner=()=>[1,2].includes(state.currentOwner)?state.currentOwner:1;
async function rememberAccountOwner(calendars){
 const primary=calendars.find(c=>c.primary);if(!primary)return;
 const account=primary.id,known=state.accountOwners?.[account],hint=normalize(`${primary.summary??''} ${account.split('@')[0]}`).replace(/[^a-z]/g,'');
 const matches=[1,2].filter(i=>{const name=normalize(state.names[i]).split(/\s+/)[0];return name.length>=3&&hint.includes(name);});
 const currentOwner=[1,2].includes(known)?known:matches.length===1?matches[0]:await new Promise((resolve,reject)=>{
  openModal('Chi sta usando l’agenda?',`<p>Associa questo account a una persona. La scelta verrà ricordata su questo browser.</p>${[1,2].map(i=>`<button class="calendar-choice" data-account-owner="${i}">${icon('calendar')} ${esc(state.names[i])}</button>`).join('')}`,'calendar');
  const cancelled=()=>reject(Error('Scegli una persona per completare il collegamento.'));modal.addEventListener('close',cancelled,{once:true});
  modal.querySelectorAll('[data-account-owner]').forEach(button=>button.onclick=()=>{modal.removeEventListener('close',cancelled);resolve(Number(button.dataset.accountOwner));modal.close();});
 });
 commit({...state,currentAccount:account,currentOwner,accountOwners:{...state.accountOwners,[account]:currentOwner}});
 updateEventSession();
}
function readDrafts(){const drafts=JSON.parse(localStorage.getItem(DRAFT_KEY)||'{}');if(!drafts||typeof drafts!=='object'||Array.isArray(drafts))throw Error('Non riesco a leggere le bozze. I dati esistenti sono stati conservati.');return drafts;}
function draftList(){try{return Object.values(readDrafts()).filter(d=>d?.id&&d?.values&&d?.context).sort((a,b)=>b.savedAt-a.savedAt);}catch{return [];}}
function persistDraft(){if(!activeDraft?.dirty)return;try{const drafts=readDrafts();drafts[activeDraft.id]=activeDraft.capture();localStorage.setItem(DRAFT_KEY,JSON.stringify(drafts));activeDraft.failed=false;const status=$('#draft-status');if(status)status.textContent='Bozza salvata · puoi riprenderla dopo una ricarica.';}catch(e){if(!activeDraft.failed)toast('Bozza non salvata: '+e.message);activeDraft.failed=true;}}
function discardDraft(id){try{const drafts=readDrafts();delete drafts[id];localStorage.setItem(DRAFT_KEY,JSON.stringify(drafts));if(activeDraft?.id===id)activeDraft=null;return true;}catch(e){toast(e.message);return false;}}
function finishDraft(){if(activeDraft){discardDraft(activeDraft.id);activeDraft=null;}}
function newEvent(day=selected,start=540){if(draftList().length){recoverDrafts({day,start});return;}editEvent(null,day,start);}
function recoverDrafts(next=null){
 persistDraft();const drafts=draftList();
 if(!drafts.length){if(next)editEvent(null,next.day,next.start);return;}
 openModal('Le tue bozze',`<p>Le bozze sono salvate solo su questo browser. Riprenderle non crea né modifica un evento.</p><div class="draft-list">${drafts.map(d=>`<article><div><strong>${esc(d.values.title||'Impegno senza titolo')}</strong><p class="small muted">${esc(d.values.day)} · ${d.values.destination==='google'?'Google · '+esc(d.calendarName||'Calendario condiviso'):'Questo browser'}</p></div><div class="session-actions"><button class="soft" data-resume-draft="${esc(d.id)}">Riprendi</button><button class="danger" data-discard-draft="${esc(d.id)}">Scarta</button></div></article>`).join('')}</div>${next?'<div class="modal-actions"><button id="new-without-draft" class="primary">Crea un nuovo impegno</button></div>':''}`,'board');
 modal.querySelectorAll('[data-resume-draft]').forEach(button=>button.onclick=()=>{const d=drafts.find(x=>x.id===button.dataset.resumeDraft),c=d.context;let original=c.original;if(original&&!original.remote&&!c.duplicate){original=state.entries.find(e=>e.id===original.id);if(!original){toast('L’impegno originale non esiste più. La bozza resta disponibile.');return;}}editEvent(original,c.day,c.start,c.series,c.duplicate,d);});
 modal.querySelectorAll('[data-discard-draft]').forEach(button=>button.onclick=()=>{if(discardDraft(button.dataset.discardDraft)){if(draftList().length)recoverDrafts(next);else{if(next)editEvent(null,next.day,next.start);else{modal.close();render();}}}});
 if($('#new-without-draft'))$('#new-without-draft').onclick=()=>editEvent(null,next.day,next.start);
}
function bindGridCreation(track){
 track.onpointerdown=e=>{gridTap=e.isPrimary&&e.button===0&&e.target===track?{track,id:e.pointerId,x:e.clientX,y:e.clientY,at:performance.now(),top:track.parentElement.parentElement.scrollTop,left:track.parentElement.parentElement.scrollLeft}:null;};
 track.onpointermove=e=>{if(gridTap&&Math.hypot(e.clientX-gridTap.x,e.clientY-gridTap.y)>8)gridTap=null;};
 track.onpointercancel=()=>{gridTap=null;};
 track.onpointerup=e=>{const tap=gridTap;gridTap=null;if(!tap||tap.track!==track||tap.id!==e.pointerId||e.target!==track||performance.now()-tap.at>650)return;const shell=track.closest('.week-shell');if(Math.abs(shell.scrollTop-tap.top)>2||Math.abs(shell.scrollLeft-tap.left)>2)return;const minute=Math.floor((e.clientY-track.getBoundingClientRect().top)/64*4)*15;newEvent(track.dataset.track,Math.max(0,Math.min(minute,1425)));};
}
const presentationEntry=e=>({...e,category:resolveCategory(e.title,e.category,e.categorySource),categorySource:e.categorySource??(!e.category||e.category==='OTHER'||e.category==='LEISURE'||categories[e.category]?.legacy?'auto':'manual')});
const allEntries=()=>[...state.entries,...remote].map(presentationEntry);
const paid=(e,day)=>e.remote||e.repeat==='NONE'?!!e.paid:(e.paidDates??[]).includes(day);
const matches=e=>(owner==='all'||e.owner===0||String(e.owner)===owner)&&(category==='all'||e.category===category)&&(!query||normalize(e.title+' '+e.details).includes(normalize(query)));
const itemsFor=(day,filter=true)=>allEntries().filter(e=>occurs(e,day)&&(!filter||matches(e))).map(e=>onDay(e,day)).sort((a,b)=>a.start-b.start||a.title.localeCompare(b.title));
function commit(next){if(storageError)throw Error(storageError);try{localStorage.setItem(KEY,JSON.stringify(next));state=next;}catch{throw Error('Salvataggio locale non riuscito. Controlla lo spazio disponibile e le impostazioni del browser.');}}
function toast(message){$('#toast').textContent=message;$('#toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('visible'),5500);}
function actionButton(label,action,kind,css=''){return `<button type="button" class="${css}" data-action="${action}">${kind?icon(kind):''}<span>${esc(label)}</span></button>`;}
function navButton(label,target,kind){return `<button data-view="${target}" class="${view===target||(target==='week'&&view==='month')?'active':''}" ${view===target||(target==='week'&&view==='month')?'aria-current="page"':''}>${icon(kind)}${label}</button>`;}
function navigationDialog(){
 openModal('Agenda di casa',`<p class="drawer-intro">Un posto per organizzare il vostro tempo.</p><nav class="navigation" aria-label="Sezioni">${navButton('Agenda','agenda','board')}${navButton('Calendario','week','calendar')}${navButton('Bacheca','board','board')}${navButton('Spesa','shopping','cart')}${navButton('Scadenze','deadlines','flag')}</nav><div class="drawer-bottom"><span class="eyebrow">A modo vostro</span><button data-action="settings">${icon('settings')} Personalizza agenda</button><button data-action="iphone">${icon('link')} Collegamento iPhone</button><p class="small muted">${shared()?'Google collegato · '+esc(state.calendarName):needsReconnect()?'Google da ricollegare':'Note e impegni locali su questo browser'}</p></div>`,'calendar');
 modal.classList.add('navigation-drawer');$('#app-menu-toggle')?.setAttribute('aria-expanded','true');
}
function render(direction=0){
 if(eventDrag||moveBusy)return;
 sessionStamp=sessionKey();
 const focused=app.contains(document.activeElement)?document.activeElement:null;
 const focusId=focused?.id;
 const focusAttribute=['data-action','data-view','data-category','data-mobile-day'].find(name=>focused?.hasAttribute(name));
 const focusValue=focusAttribute?focused.getAttribute(focusAttribute):null;
 const selection=['search','text'].includes(focused?.type)?[focused.selectionStart,focused.selectionEnd]:null;
 const previousAgenda=$('.agenda-shell');if(previousAgenda&&!previousAgenda.hidden)agendaScroll={key:previousAgenda.dataset.agendaKey,top:previousAgenda.scrollTop};
 const previousShell=$('.week-shell');
 if(previousShell&&!previousShell.hidden)weekScrollTop=previousShell.scrollTop;
 weekObserver?.disconnect();
 const connected=shared();
 app.innerHTML=`<header class="topbar compact-topbar"><h1 class="app-section-title"><button id="app-menu-toggle" class="app-menu-toggle" aria-label="Apri menu principale" aria-haspopup="dialog" aria-controls="modal" aria-expanded="${modal.open&&modal.classList.contains('navigation-drawer')}"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg><span>${view==='board'?'Bacheca':view==='shopping'?'Spesa':view==='deadlines'?'Scadenze':view==='agenda'?'Agenda':'Calendario'}</span></button></h1><span class="compact-brand">Agenda di casa</span><div class="top-actions"><button aria-label="${connected?'Calendario Google: '+esc(state.calendarName):needsReconnect()?'Ricollega Google':'Collega Google'}" title="${connected?'Google collegato · '+esc(state.calendarName):needsReconnect()?'Ricollega Google':'Collega Google'}" class="google-state ${connected?'connected':needsReconnect()?'session-paused':''}" data-action="${needsReconnect()?'reconnect':'google'}">${icon('link')}</button><button class="icon-only ${manualRefresh?'is-refreshing':''}" ${manualRefresh?'disabled aria-busy="true"':''} data-action="refresh" aria-label="${['board','shopping'].includes(view)?'Aggiorna bacheca e spesa':'Aggiorna calendario'}" title="Aggiorna">${icon('refresh')}</button><button class="icon-only" data-action="settings" aria-label="Impostazioni" title="Impostazioni">${icon('settings')}</button></div></header>
 ${refreshResult?`<div class="refresh-feedback ${refreshResult.error?'refresh-failed':''}" role="status">${icon(refreshResult.error?'flag':'check')}<span>${esc(refreshResult.text)}</span></div>`:manualRefresh?'<div class="refresh-feedback" role="status">Aggiornamento in corso…</div>':''}
 ${storageError?`<p class="error" role="alert">${esc(storageError)}</p>`:''}
 ${view==='board'?boardHTML():view==='shopping'?shoppingHTML():view==='deadlines'?deadlinesHTML():calendarHTML()}
 ${['board','shopping'].includes(view)?`<footer class="footer"><span role="status">${family.familyReady()?'Spazio Famiglia · '+(family.familyState().pending?'modifiche in attesa':'dati condivisi'):'Note locali conservate su questo dispositivo'}</span><span>Privato · Luca e Michela</span></footer>`:`<footer class="footer ${needsReconnect()?'session-paused':''}"><span role="status">${connected?`Google collegato · ${esc(state.calendarName)}`:needsReconnect()?`${googleCalendar.sessionStatus()==='expired'?'Sessione Google scaduta':'Google da ricollegare'} · aggiornamenti in pausa`:'Google non collegato · dati su questo browser'}${state.entries.some(e=>e.id.startsWith('demo-'))?' · Dati dimostrativi':''}</span>${needsReconnect()?'<button class="session-reconnect" data-action="reconnect">Ricollega Google</button>':'<button data-action="iphone">Guida iPhone</button>'}</footer>`}`;
 bindActions(app);
 $('#app-menu-toggle').onclick=navigationDialog;
 if($('#date-picker-toggle'))$('#date-picker-toggle').onclick=()=>datePickerDialog();
 app.querySelectorAll('[data-action="reconnect"]').forEach(button=>{button.disabled=reconnecting;button.setAttribute('aria-busy',String(reconnecting));});
 const toolsToggle=$('#calendar-tools-toggle');
 if(toolsToggle){toolsToggle.onclick=calendarFiltersDialog;toolsToggle.setAttribute('aria-controls','modal');toolsToggle.setAttribute('aria-haspopup','dialog');toolsToggle.setAttribute('aria-expanded',String(modal.open&&!!$('#sheet-search')));}
 const clearFilters=$('#clear-calendar-filters');
 if(clearFilters)clearFilters.onclick=()=>{owner='all';category='all';query='';render();};
 app.querySelectorAll('[data-entry]').forEach(b=>b.onclick=()=>openEntry(b.dataset.entry,b.dataset.day));
 app.querySelectorAll('[data-month-day]').forEach(b=>b.onclick=()=>{selected=b.dataset.monthDay;view='week';centerTimeline=true;render();void refreshGoogle();});
 app.querySelectorAll('[data-track]').forEach(bindGridCreation);
 app.querySelectorAll('.event').forEach(bindEventDrag);
 if($('#owner-filter'))$('#owner-filter').onchange=e=>{owner=e.target.value;render();};
 if($('#category-filter'))$('#category-filter').onchange=e=>{category=e.target.value;render();};
 if($('#search'))$('#search').oninput=e=>{query=e.target.value;updateToolsIndicator();renderResults();};
 app.querySelectorAll('[data-category]').forEach(b=>b.onclick=()=>{category=category===b.dataset.category?'all':b.dataset.category;render();});
 app.querySelectorAll('[data-pay]').forEach(b=>b.onclick=()=>void togglePaid(b.dataset.pay,b.dataset.day));
 app.querySelectorAll('[data-note]').forEach(b=>b.onclick=()=>editNote(b.dataset.note));
 app.querySelectorAll('[data-done]').forEach(b=>b.onchange=()=>{try{commit({...state,notes:state.notes.map(n=>n.id===b.dataset.done?{...n,done:b.checked}:n)});render();}catch(e){b.checked=!b.checked;toast(e.message);}});
 bindFamilyUI();
 if($('#unpaid'))$('#unpaid').onchange=e=>{unpaidOnly=e.target.checked;render();};
 if($('#deadline-days'))$('#deadline-days').onchange=e=>{deadlinesDays=Number(e.target.value);render();void refreshGoogle();};
 const calendar=$('#calendar-content');
 if(direction&&calendar&&!reduceMotion())calendar.animate([{opacity:.55,transform:`translateX(${direction*12}px)`},{opacity:1,transform:'translateX(0)'}],{duration:190,easing:'cubic-bezier(.2,.7,.2,1)'});
 const weekShell=$('.week-shell');
 if(weekShell)requestAnimationFrame(()=>{
  const shell=weekShell;if(!shell.isConnected||shell.hidden)return;
  const mobile=()=>matchMedia('(max-width:650px)').matches;
  let targetDay=null,settleTimer;
  const align=()=>{const track=shell.querySelector(`[data-track="${selected}"]`);if(track&&mobile())shell.scrollLeft=track.offsetLeft-52;};
  const resize=()=>{if(shell.hidden||!shell.clientWidth)return;const width=Math.max(200,shell.clientWidth-52),oldWidth=shell.style.getPropertyValue('--day-width');if(oldWidth===width+'px')return;shell.style.setProperty('--day-width',width+'px');targetDay=null;align();};
  resize();
  shell.scrollTop=centerTimeline||weekScrollTop===undefined?currentTimeTop(shell):weekScrollTop;
  weekScrollTop=shell.scrollTop;
  const readDay=()=>{if(!shell.isConnected||shell.hidden||!mobile())return;const days=[...shell.querySelectorAll('[data-track]')],width=Number.parseFloat(shell.style.getPropertyValue('--day-width'));const day=days[Math.max(0,Math.min(6,Math.round(shell.scrollLeft/width)))];if(day){selected=day.dataset.track;updateMobileSelection();}};
  const settled=()=>{clearTimeout(settleTimer);targetDay=null;};
  shell.onscroll=()=>{weekScrollTop=shell.scrollTop;if(eventDrag?.active)readDay();clearTimeout(settleTimer);settleTimer=setTimeout(settled,140);};
  shell.addEventListener('scrollend',settled);
  shell.addEventListener('pointerdown',()=>{targetDay=null;},{passive:true});
  shell.addEventListener('wheel',()=>{targetDay=null;},{passive:true});
  const goToDay=day=>{selected=day;targetDay=day;updateMobileSelection();const track=shell.querySelector(`[data-track="${day}"]`);if(track)shell.scrollTo({left:track.offsetLeft-52,behavior:scrollBehavior()});};
  // Native vertical scrolling stays free; a deliberate sideways swipe changes one day.
  let daySwipe=null;
  shell.addEventListener('touchstart',ev=>{
   daySwipe=null;
   if(!mobile()||ev.touches.length!==1||ev.target.closest('.event-drag-handle,.event-resize-handle'))return;
   const t=ev.touches[0];daySwipe={id:t.identifier,x:t.clientX,y:t.clientY,day:selected,axis:null,maxY:0,top:shell.scrollTop};
  },{passive:true});
  shell.addEventListener('touchmove',ev=>{
   const s=daySwipe;if(!s)return;if(ev.touches.length!==1){daySwipe=null;return;}
   const t=ev.touches[0];if(t.identifier!==s.id)return;
   const dx=Math.abs(t.clientX-s.x),dy=Math.abs(t.clientY-s.y);s.maxY=Math.max(s.maxY,dy);
   if(Math.max(dx,dy)>=8)gridTap=null;
   // Vertical intent is permanent, even after an initially sideways movement.
   if(s.axis==='vertical')return;
   if(s.maxY>18||Math.abs(shell.scrollTop-s.top)>2){s.axis='vertical';return;}
   if(!s.axis){if(dy>=8)s.axis='vertical';else if(dx>=24&&dx>=dy*3)s.axis='horizontal';}
  },{passive:true});
  shell.addEventListener('touchend',ev=>{
   const s=daySwipe;daySwipe=null;if(!s||s.axis!=='horizontal'||ev.touches.length||eventDrag||moveBusy)return;
   const t=[...ev.changedTouches].find(t=>t.identifier===s.id);if(!t)return;
   const dx=t.clientX-s.x,dy=Math.max(s.maxY,Math.abs(t.clientY-s.y)),threshold=Math.max(96,Math.min(140,(shell.clientWidth-52)*.32));
   suppressDragClickUntil=performance.now()+500;
   if(dy>18||Math.abs(shell.scrollTop-s.top)>2||Math.abs(dx)<threshold||Math.abs(dx)<dy*3)return;
   const day=addDays(s.day,dx<0?1:-1);if(monday(day)===monday(s.day))goToDay(day);
  },{passive:true});
  shell.addEventListener('touchcancel',()=>{daySwipe=null;},{passive:true});
  app.querySelectorAll('[data-mobile-day]').forEach(button=>button.onclick=()=>goToDay(button.dataset.mobileDay));
  shell.onkeydown=e=>{if(e.target!==shell||!mobile()||!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();const day=addDays(selected,e.key==='ArrowRight'?1:-1);if(monday(day)===monday(selected))goToDay(day);};
  weekObserver=new ResizeObserver(resize);weekObserver.observe(shell);centerTimeline=false;
 });
 const agenda=$('.agenda-shell');if(agenda){agenda.scrollTop=agendaScroll?.key===agenda.dataset.agendaKey?agendaScroll.top:0;agenda.onscroll=()=>{agendaScroll={key:agenda.dataset.agendaKey,top:agenda.scrollTop};};}
 if(query)renderResults();
 const focusTarget=focusId?document.getElementById(focusId):focusAttribute?app.querySelector(`[${focusAttribute}="${CSS.escape(focusValue)}"]`):null;
 if(focusTarget){focusTarget.focus({preventScroll:true});if(selection)focusTarget.setSelectionRange(...selection);}
 updateNow();
 updateEventSession();
}
function calendarHTML(){
 const start=monday(selected),end=addDays(start,6);
 const activeTools=Number(owner!=='all')+Number(category!=='all')+Number(!!query.trim());
 const period=view==='month'||view==='agenda'?fmt(selected,{month:'long',year:'numeric'}):`${fmt(start,{day:'numeric'})}${parseDay(start).getMonth()!==parseDay(end).getMonth()?' '+fmt(start,{month:'short'}):''}–${fmt(end,{day:'numeric',month:'long',year:'numeric'})}`;
 return `<section class="toolbar calendar-toolbar"><div class="period"><div class="period-title"><h2><button id="date-picker-toggle" class="period-picker" aria-label="Scegli una data" aria-haspopup="dialog" aria-controls="modal" aria-expanded="${modal.open&&!!$('#date-picker')}"><span>${esc(period)}</span>${icon('next')}</button></h2><p>${fmt(today(),{weekday:'long',day:'numeric',month:'long'})} · insieme, ogni giorno</p></div><div class="date-nav"><button class="icon-only" data-action="previous" aria-label="Periodo precedente">${icon('back')}</button><button data-action="today" title="Vai a oggi e all’orario attuale">Oggi</button><button class="icon-only" data-action="next" aria-label="Periodo successivo">${icon('next')}</button>${view==='week'?`<button class="icon-only" data-action="now" aria-label="Centra sull’ora attuale" title="Centra sull’ora attuale">${icon('clock')}</button>`:''}</div></div><button id="calendar-tools-toggle" class="calendar-tools-toggle ${activeTools?'has-filters':''}" aria-controls="calendar-tools" aria-expanded="false">${icon('search')}<span>Cerca e filtra</span><span class="filter-count" ${activeTools?'':'hidden'} aria-label="${activeTools} criteri attivi">${activeTools}</span></button><div id="calendar-tools" class="calendar-tools"><div class="switch" aria-label="Vista calendario"><button class="${view==='agenda'?'active':''}" data-view="agenda">Agenda</button><button class="${view==='week'?'active':''}" data-view="week">Settimana</button><button class="${view==='month'?'active':''}" data-view="month">Mese</button></div><div class="filters"><select id="owner-filter" aria-label="Mostra impegni di"><option value="all">Tutti</option>${state.names.map((n,i)=>`<option value="${i}" ${owner===String(i)?'selected':''}>${esc(n)}</option>`).join('')}</select><select id="category-filter" aria-label="Categoria"><option value="all">Tutte le categorie</option>${Object.entries(categories).filter(([,c])=>!c.legacy).map(([k,c])=>`<option value="${k}" ${category===k?'selected':''}>${c.full}</option>`).join('')}</select></div><button id="clear-calendar-filters" class="tools-reset" ${activeTools?'':'hidden'}>Azzera filtri</button><div class="search-box">${icon('search')}<input id="search" type="search" placeholder="Cerca impegni" aria-label="Cerca impegni nel periodo" value="${esc(query)}"></div></div>${actionButton('Impegno','add','plus','primary')}</section>
 <section class="legend" aria-label="Categorie">${Object.entries(categories).filter(([k,c])=>k!=='OTHER'&&!c.legacy).map(([k,c])=>`<button data-category="${k}" class="${category===k?'chosen':''}" style="--color:${categoryAppearance(k,appearancePreferences.colors).color}" aria-pressed="${category===k}"><span class="dot"></span>${c.label}</button>`).join('')}<span class="status" id="sync-status">${esc(syncing?'Aggiornamento…':syncError||lastRead||'La tua settimana, a colpo d’occhio')}</span></section>
 ${!state.entries.length&&!remote.length?`<section class="welcome"><div><h3>Facciamo spazio ai vostri programmi.</h3><p>Aggiungi il primo impegno o collega il calendario Google condiviso.</p></div>${actionButton('Prova un esempio','demo','calendar','soft')}</section>`:''}
 ${view==='week'?mobileWeekHTML(start):''}<div id="search-results" class="content-scroll" ${query?'':'hidden'}></div><div id="calendar-content" tabindex="0" aria-label="${view==='month'?'Calendario mensile':view==='agenda'?'Agenda dei prossimi 30 giorni':'Agenda settimanale: scorri per esplorare gli orari'}" class="${view==='month'?'month-shell':view==='agenda'?'agenda-shell':'week-shell'}" ${view==='agenda'?`data-agenda-key="${esc([selected,owner,category,query].join('|'))}"`: ''} ${query?'hidden':''}>${view==='month'?monthHTML():view==='agenda'?agendaHTML():weekHTML(start)}</div>`;
}
function agendaHTML(){
 const end=addDays(selected,29);let count=0;
 const groups=Array.from({length:30},(_,i)=>{const day=addDays(selected,i),events=itemsFor(day).sort((a,b)=>Number(b.allDay)-Number(a.allDay)||a.start-b.start);count+=events.length;if(!events.length&&i)return '';
 return `<section class="agenda-day" data-agenda-day="${day}"><h3><span class="agenda-date ${day===today()?'is-today':''}">${parseDay(day).getDate()}</span><span>${fmt(day,{weekday:'long'})}<small>${fmt(day,{month:'long'})}${day===today()?' · Oggi':''}</small></span></h3><div class="agenda-events">${events.length?events.map(e=>`<button class="agenda-event" data-entry="${esc(e.id)}" data-day="${day}" style="${paint(e)}" aria-label="${esc(e.title)}, ${e.allDay?'tutto il giorno':clock(e.start)+'–'+clock(e.finish)}, ${esc(ownerName(e))}"><span class="agenda-time">${e.allDay?'Tutto il<br>giorno':`<strong>${clock(e.start)}</strong><small>${clock(e.finish)}</small>`}</span><span class="agenda-card">${icon(eventIcon(e.title,e.category))}<span><strong>${esc(e.title)}</strong><small>${esc(ownerName(e))} · ${esc(cat(e).label)}${e.location?' · '+esc(e.location):''}</small>${e.category==='PAYMENT'?`<small>${e.amountCents===null?'Importo non indicato':money(e.amountCents)}${paid(e,day)?' · Pagato':' · Da pagare'}</small>`:''}</span></span></button>`).join(''):'<p class="agenda-empty">Nessun impegno in questa giornata.</p>'}</div></section>`;
 }).join('');
 return `<div class="agenda-range">${fmt(selected,{day:'numeric',month:'short'})} – ${fmt(end,{day:'numeric',month:'short'})} · ${count} ${count===1?'impegno':'impegni'}</div><div class="agenda-list">${groups}</div><div class="agenda-more"><p class="small muted">${count?'Hai raggiunto la fine del periodo.':'Nessun impegno nei prossimi 30 giorni con questi filtri.'}</p><button class="soft" data-action="next">Successivi 30 giorni ${icon('next')}</button></div>`;
}
function datePickerDialog(month=selected.slice(0,7)+'-01',focusDay=null){
 const monthValue=month.slice(0,7),start=monday(month),active=focusDay??(selected.slice(0,7)===monthValue?selected:month),year=Number(month.slice(0,4));
 openModal('Vai a una data',`<div id="date-picker"><div class="picker-month"><button id="picker-previous" class="icon-only" aria-label="Mese precedente" ${year===1900&&month.endsWith('-01-01')?'disabled':''}>${icon('back')}</button><label class="field">Mese e anno<input id="picker-month" type="month" value="${monthValue}" min="1900-01" max="2100-12" required></label><button id="picker-next" class="icon-only" aria-label="Mese successivo" ${month==='2100-12-01'?'disabled':''}>${icon('next')}</button></div><div class="picker-grid" role="group" aria-label="${fmt(month,{month:'long',year:'numeric'})}">${['L','M','M','G','V','S','D'].map((label,i)=>`<span class="picker-weekday" aria-label="${['Lunedì','Martedì','Mercoledì','Giovedì','Venerdì','Sabato','Domenica'][i]}">${label}</span>`).join('')}${Array.from({length:42},(_,i)=>{const day=addDays(start,i);return `<button type="button" data-pick-day="${day}" tabindex="${day===active?'0':'-1'}" class="${day.slice(0,7)!==monthValue?'outside':''} ${day===selected?'selected':''} ${day===today()?'is-today':''}" aria-label="${fmt(day,{weekday:'long',day:'numeric',month:'long',year:'numeric'})}" aria-pressed="${day===selected}" ${day===today()?'aria-current="date"':''} ${day<'1900-01-01'||day>'2100-12-31'?'disabled':''}>${parseDay(day).getDate()}</button>`;}).join('')}</div><div class="picker-footer"><span>Seleziona un giorno per aprirlo.</span><button id="picker-today" class="soft">Oggi</button></div></div>`,'calendar');
 $('#date-picker-toggle')?.setAttribute('aria-expanded','true');
 const jump=day=>{selected=day;centerTimeline=true;modal.close();render();if(shared())void refreshGoogle();};
 const shift=direction=>{const d=parseDay(month);d.setMonth(d.getMonth()+direction);datePickerDialog(dateKey(d));$(direction<0?'#picker-previous':'#picker-next').focus();};
 $('#picker-previous').onclick=()=>shift(-1);$('#picker-next').onclick=()=>shift(1);$('#picker-today').onclick=()=>jump(today());
 $('#picker-month').onchange=ev=>{const value=ev.target.value;if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(value)||value<'1900-01'||value>'2100-12')return;datePickerDialog(value+'-01');$('#picker-month').focus();};
 modal.querySelectorAll('[data-pick-day]').forEach(button=>{button.onclick=()=>jump(button.dataset.pickDay);button.onkeydown=ev=>{const day=button.dataset.pickDay;let target;const offsets={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7};if(ev.key in offsets)target=addDays(day,offsets[ev.key]);else if(ev.key==='Home')target=monday(day);else if(ev.key==='End')target=addDays(monday(day),6);else if(ev.key==='PageUp'||ev.key==='PageDown'){const d=parseDay(day),n=d.getDate();d.setDate(1);d.setMonth(d.getMonth()+(ev.key==='PageDown'?1:-1));const last=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();d.setDate(Math.min(n,last));target=dateKey(d);}if(!target)return;ev.preventDefault();if(target<'1900-01-01'||target>'2100-12-31')return;if(target.slice(0,7)!==monthValue)datePickerDialog(target.slice(0,7)+'-01',target);else{modal.querySelectorAll('[data-pick-day]').forEach(b=>b.tabIndex=b.dataset.pickDay===target?0:-1);modal.querySelector(`[data-pick-day="${target}"]`).focus();}};});
 if(focusDay)modal.querySelector(`[data-pick-day="${focusDay}"]`)?.focus();
}
function updateToolsIndicator(){
 const count=Number(owner!=='all')+Number(category!=='all')+Number(!!query.trim()),toggle=$('#calendar-tools-toggle');
 if(!toggle)return;
 toggle.classList.toggle('has-filters',!!count);
 const badge=toggle.querySelector('.filter-count');badge.hidden=!count;badge.textContent=count;badge.setAttribute('aria-label',`${count} criteri attivi`);
 $('#clear-calendar-filters').hidden=!count;
}
function calendarFiltersDialog(){
 openModal('Cerca e filtra',`<div class="switch" aria-label="Vista calendario"><button data-view="agenda" class="${view==='agenda'?'active':''}">Agenda</button><button data-view="week" class="${view==='week'?'active':''}">Settimana</button><button data-view="month" class="${view==='month'?'active':''}">Mese</button></div><div class="form-row"><label class="field">Persona<select id="sheet-owner">${$('#owner-filter').innerHTML}</select></label><label class="field">Categoria<select id="sheet-category">${$('#category-filter').innerHTML}</select></label></div>${input('Cerca nel periodo','calendarSearch',query,'search','id="sheet-search" placeholder="Cerca impegni"')}<p class="small muted">Ricerca e filtri si applicano al periodo visualizzato.</p><div class="modal-actions"><button id="sheet-reset">Azzera filtri</button><button class="primary" data-action="close">Mostra calendario</button></div>`,'search');
 $('#sheet-owner').value=owner;$('#sheet-category').value=category;
 $('#sheet-owner').onchange=e=>{owner=e.target.value;render();};
 $('#sheet-category').onchange=e=>{category=e.target.value;render();};
 $('#sheet-search').oninput=e=>{query=e.target.value;render();};
 $('#sheet-reset').onclick=()=>{owner='all';category='all';query='';$('#sheet-owner').value='all';$('#sheet-category').value='all';$('#sheet-search').value='';render();};
 $('#calendar-tools-toggle')?.setAttribute('aria-expanded','true');
}
function weekHTML(start){
 const days=Array.from({length:7},(_,i)=>addDays(start,i));
 const allDayCount=Math.max(0,...days.map(d=>itemsFor(d).filter(e=>e.allDay).length));
 return `<div class="week-header"><div class="time-heading">${allDayCount?'Tutto il<br>giorno':'Ora'}</div>${days.map(d=>{
  const events=itemsFor(d);
  return `<div class="day-head ${d===today()?'today':''} ${parseDay(d).getDay()%6===0?'weekend':''}">
   <div class="day-caption"><span class="weekday">${d===today()?'Oggi · ':''}${fmt(d,{weekday:'short'})}</span>${events.length?`<span class="day-count">${events.length} ${events.length===1?'impegno':'impegni'}</span>`:''}</div>
   <span class="day-number">${parseDay(d).getDate()}</span>
   <div class="all-day-slot" style="min-height:${Math.max(18,allDayCount*32)}px">${events.filter(e=>e.allDay).map(e=>`<button class="all-day-event" style="${paint(e)}" data-entry="${esc(e.id)}" data-day="${d}" aria-label="${esc(e.title)}, tutto il giorno">${icon(eventIcon(e.title,e.category))}<span>${esc(e.title)}${e.category==='PAYMENT'&&paid(e,d)?' · Pagato':''}</span></button>`).join('')}</div>
  </div>`;
 }).join('')}</div>
 <div class="week-body"><div class="time-axis">${Array.from({length:23},(_,h)=>`<span class="hour-label" style="top:${(h+1)*64}px">${clock((h+1)*60)}</span>`).join('')}<span class="now-label"></span></div>${days.map(d=>`
  <div class="day-track ${d===today()?'today':''} ${parseDay(d).getDay()%6===0?'weekend':''}" data-track="${d}" aria-label="${esc(fmt(d,{weekday:'long',day:'numeric',month:'long'}))}">
   ${layout(itemsFor(d).filter(e=>!e.allDay)).map(e=>`<button class="event ${e.finish-e.start<35?'short':''} ${e.finish-e.start<=60?'compact':''} ${e.lanes>=3?'crowded':''}" data-entry="${esc(e.id)}" data-day="${d}" style="${paint(e)};top:${e.start/60*64}px;height:${Math.max(21,(e.finish-e.start)/60*64-3)}px;left:calc(${e.lane/e.lanes*100}% + 3px);width:calc(${100/e.lanes}% - 6px)" aria-label="${esc(e.title)}, ${clock(e.start)}–${clock(e.finish)}, ${esc(ownerName(e))}">
    ${icon(eventIcon(e.title,e.category))}${canMoveEvent(e)?'<span class="event-drag-handle" title="Trascina per spostare" aria-hidden="true"><svg viewBox="0 0 16 24"><path d="M5 6h0m6 0h0M5 12h0m6 0h0M5 18h0m6 0h0" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg></span><span class="event-resize-handle" title="Trascina per cambiare la durata" aria-hidden="true"></span>':''}<span class="event-copy"><span class="event-time">${e.lanes>=3?clock(e.start):clock(e.start)+'–'+clock(e.finish)}</span><span class="event-title">${esc(e.title)}</span><span class="event-owner">${esc(ownerName(e))}${e.remote?' · Google':''}</span></span>
   </button>`).join('')}${days.includes(today())?'<div class="now-line"></div>':''}
  </div>`).join('')}</div>`;
}
function mobileWeekHTML(start){return `<nav class="mobile-week" aria-label="Giorni della settimana">${Array.from({length:7},(_,i)=>{const day=addDays(start,i);return `<button data-mobile-day="${day}" aria-label="${esc(fmt(day,{weekday:'long',day:'numeric',month:'long'}))}" aria-pressed="${day===selected}" class="${day===today()?'is-today':''}"><span>${fmt(day,{weekday:'short'})}</span><strong>${parseDay(day).getDate()}</strong></button>`;}).join('')}</nav>`;}
function updateMobileSelection(){app.querySelectorAll('[data-mobile-day]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mobileDay===selected)));}
function monthHTML(){const d=parseDay(selected);d.setDate(1);const start=monday(dateKey(d));return `<div class="month-grid">${['Lun','Mar','Mer','Gio','Ven','Sab','Dom'].map(s=>`<div class="month-weekday">${s}</div>`).join('')}${Array.from({length:42},(_,i)=>{const day=addDays(start,i),items=itemsFor(day);return `<button class="month-day ${day===today()?'today':''} ${parseDay(day).getMonth()!==d.getMonth()?'outside':''}" data-month-day="${day}" aria-label="${esc(fmt(day,{weekday:'long',day:'numeric',month:'long'}))}, ${items.length} impegni"><span class="month-number">${parseDay(day).getDate()}</span>${items.slice(0,2).map(e=>`<span class="month-event" style="${paint(e)}">${icon(eventIcon(e.title,e.category))}<span>${esc(e.title)}</span></span>`).join('')}${items.length>2?`<span class="month-more">+${items.length-2} altri</span>`:''}</button>`;}).join('')}</div>`;}
function boardHTML(){return `<section class="toolbar"><div class="period-title period"><div><h2>Bacheca</h2><p>Pensieri, liste e cose da ricordare.</p></div></div>${actionButton('Nota','add-note','plus','primary')}</section><section class="content-scroll">${familyBanner()}${sharedNotesHTML()}<div class="local-notes-heading"><h3>Note su questo dispositivo</h3><p>Condividi soltanto quelle che vuoi mostrare anche all’altra persona.</p></div><div class="notes-grid">${state.notes.map(n=>`<article class="note-card ${n.done?'done':''}"><span class="avatar">${esc(state.names[n.owner]??state.names[0])}</span><h3>${esc(n.title)}</h3><p>${esc(n.details)}</p><div class="note-actions"><label><input type="checkbox" data-done="${esc(n.id)}" ${n.done?'checked':''}> Completata</label><button data-share-note="${esc(n.id)}" ${family.familyReady()?'':'disabled'}>Condividi</button><button data-note="${esc(n.id)}">${icon('board')} Modifica</button></div></article>`).join('')}</div>${!state.notes.length?`<div class="empty">${icon('board')}<h3>Qualcosa da annotare?</h3><p>Una lista, un’idea per il weekend o una cosa da fare insieme.</p>${actionButton('Scrivi la prima nota','add-note','plus','soft')}</div>`:''}</section>`;}
function deadlineItems(){const list=[];for(let i=0;i<deadlinesDays;i++){const day=addDays(today(),i);for(const e of itemsFor(day,false).filter(e=>e.category==='PAYMENT'||e.category==='DEADLINE'))if(!unpaidOnly||e.category==='PAYMENT'&&!paid(e,day))list.push({...e,occurrence:day});}return list;}
function deadlinesHTML(){const entries=deadlineItems(),payments=entries.filter(e=>e.category==='PAYMENT'&&!paid(e,e.occurrence)),total=payments.reduce((sum,e)=>sum+(e.amountCents??0),0),missing=payments.filter(e=>e.amountCents===null).length;return `<section class="toolbar"><div class="period-title period"><div><h2>Scadenze, senza pensieri.</h2><p>Pagamenti e appuntamenti da non dimenticare.</p></div></div><select id="deadline-days" aria-label="Periodo scadenze"><option value="30" ${deadlinesDays===30?'selected':''}>Prossimi 30 giorni</option><option value="90" ${deadlinesDays===90?'selected':''}>Prossimi 90 giorni</option></select><label class="check-label"><input id="unpaid" type="checkbox" ${unpaidOnly?'checked':''}> Solo da pagare</label>${actionButton('Scadenza','add-deadline','plus','primary')}</section><section class="content-scroll"><div class="deadline-list"><div class="amount-summary"><div><span class="small muted">Totale da pagare nel periodo</span><p class="small muted">${payments.length} ${payments.length===1?'pagamento':'pagamenti'}${missing?` · ${missing} senza importo`:''}</p></div><strong>${money(total)}</strong></div>${entries.map((e,i)=>`${!i||entries[i-1].occurrence!==e.occurrence?`<h3>${fmt(e.occurrence,{weekday:'long',day:'numeric',month:'long'})}</h3>`:''}<article class="deadline-row"><button class="subject" data-entry="${esc(e.id)}" data-day="${e.occurrence}"><span class="event-badge" style="${paint(e)}">${icon(eventIcon(e.title,e.category))}</span><span><strong>${esc(e.title)}</strong><p>${esc(ownerName(e))}${e.remote?' · Google':' · Locale'}</p></span></button><span class="amount ${paid(e,e.occurrence)?'paid':''}">${e.amountCents!==null?money(e.amountCents):'—'}</span>${e.category==='PAYMENT'?`<button class="soft" data-pay="${esc(e.id)}" data-day="${e.occurrence}">${icon(paid(e,e.occurrence)?'check':'card')}${paid(e,e.occurrence)?'Pagato · Annulla':'Segna pagato'}</button>`:''}</article>`).join('')}${!entries.length?'<div class="empty"><h3>Tutto in ordine.</h3><p>Nessuna scadenza corrisponde al periodo e al filtro selezionati.</p></div>':''}</div></section>`;}
function range(){if(!$('#screensaver').hidden)return [today(),addDays(today(),8)];if(view==='agenda')return [selected,addDays(selected,30)];if(view==='deadlines')return [today(),addDays(today(),deadlinesDays)];const d=parseDay(selected);if(view==='month')d.setDate(1);const start=monday(dateKey(d));return[start,addDays(start,view==='month'?42:7)];}
async function refreshManually(){
 if(manualRefresh)return;
 if(eventDrag||moveBusy){toast('Termina prima lo spostamento.');return;}
 const isFamily=['board','shopping'].includes(view),started=Date.now();
 clearTimeout(refreshFeedbackTimer);manualRefresh=true;refreshResult=null;lastRead='';render();
 const syncData=async()=>{
  if(isFamily){if(!family.familyReady())throw Error('Accedi allo spazio Famiglia per aggiornare i dati.');await family.refreshFamily();const info=family.familyState();if(info.phase!=='ready'||info.pending||info.conflicts.length)throw Error(info.error||(!navigator.onLine?'Sei offline. Le modifiche restano sul dispositivo.':info.conflicts.length?'Risolvi le modifiche in conflitto.':'Ci sono modifiche ancora in attesa.'));}
  else{if(!shared())throw Error('Ricollega Google per aggiornare gli impegni.');await refreshGoogle();if(syncError)throw Error(syncError);if(!shared())throw Error('Ricollega Google per aggiornare il calendario.');}
 };
 const [data,version]=await Promise.allSettled([syncData(),publishedAppVersion()]);
 const time=new Date().toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit',second:'2-digit'});
 const versionText=version.status==='fulfilled'?(version.value>APP_VERSION?'Nuova versione v'+version.value+' disponibile.':'App v'+APP_VERSION+' aggiornata.'):'Verifica versione non riuscita.';
 if(version.status==='fulfilled'&&version.value>APP_VERSION)showAppUpdate(version.value);
 refreshResult={text:(data.status==='fulfilled'?'Aggiornato alle '+time:'Aggiornamento non completato: '+data.reason.message)+' · '+versionText,error:data.status==='rejected'||version.status==='rejected'};
 if(data.status==='fulfilled')lastRead='Aggiornato alle '+time;
 await new Promise(r=>setTimeout(r,Math.max(0,500-(Date.now()-started))));manualRefresh=false;render();
 refreshFeedbackTimer=setTimeout(()=>{refreshResult=null;lastRead='';$('.refresh-feedback')?.remove();updateStatus();},5000);
}
async function refreshGoogle(){
 if(!shared()||eventDrag||moveBusy)return;
 const id=++requestNumber,[from,to]=range(),calendarId=state.calendarId;
 let changed=false;
 syncing=true;syncError='';updateStatus();
 try{const items=await googleCalendar.events(calendarId,from,to);if(id!==requestNumber||calendarId!==state.calendarId)return;changed=JSON.stringify(items)!==JSON.stringify(remote);remote=items;autoSyncFailures=0;nextAutoSync=Date.now()+SYNC_INTERVAL;}
 catch(e){if(id===requestNumber){const firstFailure=!autoSyncFailures;autoSyncFailures++;nextAutoSync=Date.now()+Math.min(300000,SYNC_INTERVAL*2**Math.min(autoSyncFailures,6))+Math.random()*1000;syncError=e.message;if(firstFailure)toast(e.message);}}
 finally{if(id===requestNumber){syncing=false;if(changed||!shared())render();else updateStatus();if(!$('#screensaver').hidden)showScreen();}}
}
function updateStatus(){if($('#sync-status'))$('#sync-status').textContent=syncing?'Aggiornamento…':syncError||lastRead||(shared()?'La tua settimana, a colpo d’occhio':'Calendario locale');}
function updateNow(){const now=new Date(),y=(now.getHours()*60+now.getMinutes())/60*64;document.querySelectorAll('.now-line').forEach(l=>l.style.top=y+'px');const label=$('.now-label');if(label){label.style.top=y+'px';label.textContent=clock(now.getHours()*60+now.getMinutes());label.hidden=!Array.from(document.querySelectorAll('[data-track]')).some(t=>t.dataset.track===today());}}
function renderResults(){const container=$('#search-results');if(!container)return;const shell=$('#calendar-content');if(!query&&shell?.hidden){render();$('#search')?.focus({preventScroll:true});return;}container.hidden=!query;$('#calendar-content').hidden=!!query;if(!query)return;const [from,to]=range(),results=[];for(let d=from;d<to;d=addDays(d,1))for(const e of itemsFor(d))results.push(e);container.innerHTML=results.length?results.map(e=>`<button class="search-result" data-entry="${esc(e.id)}" data-day="${e.occurrence}"><span class="event-badge" style="${paint(e)}">${icon(eventIcon(e.title,e.category))}</span><span>${esc(e.title)}<small>${fmt(e.occurrence,{weekday:'short',day:'numeric',month:'long'})} · ${e.allDay?'Tutto il giorno':clock(e.start)} · ${esc(ownerName(e))}</small></span></button>`).join(''):'<div class="empty">Nessun impegno trovato nel periodo visualizzato.</div>';container.querySelectorAll('[data-entry]').forEach(b=>b.onclick=()=>openEntry(b.dataset.entry,b.dataset.day));}
function openModal(title,body,kind='calendar'){
 persistDraft();activeDraft=null;$('#app-menu-toggle')?.setAttribute('aria-expanded','false');modal.classList.remove('navigation-drawer');modal.setAttribute('aria-labelledby','modal-title');
 if(!modal.open)focusBeforeModal=document.activeElement;
 modal.innerHTML=`<div class="modal-head">${icon(kind)}<h2 id="modal-title">${esc(title)}</h2><button class="icon-only" data-action="close" aria-label="Chiudi finestra">${icon('close')}</button></div><div class="modal-body">${body}</div>`;
 if(!modal.open)modal.showModal();bindActions(modal);modal.scrollTop=0;resetIdle();
}
modal.addEventListener('close',()=>{persistDraft();activeDraft=null;if(!$('#screensaver').hidden)$('#screensaver').focus({preventScroll:true});else if(focusBeforeModal?.isConnected)focusBeforeModal.focus({preventScroll:true});else if(focusBeforeModal?.id==='date-picker-toggle')$('#date-picker-toggle')?.focus({preventScroll:true});else if(focusBeforeModal?.id==='app-menu-toggle')$('#app-menu-toggle')?.focus({preventScroll:true});else $('#calendar-tools-toggle')?.focus({preventScroll:true});$('#date-picker-toggle')?.setAttribute('aria-expanded','false');$('#app-menu-toggle')?.setAttribute('aria-expanded','false');$('#calendar-tools-toggle')?.setAttribute('aria-expanded','false');resetIdle();if(shared()&&!syncing)void refreshGoogle();});
modal.addEventListener('keydown',ev=>{if(ev.key!=='Tab'||!modal.classList.contains('navigation-drawer'))return;const buttons=[...modal.querySelectorAll('button:not(:disabled)')],first=buttons[0],last=buttons.at(-1);if(ev.shiftKey&&document.activeElement===first){ev.preventDefault();last.focus();}else if(!ev.shiftKey&&document.activeElement===last){ev.preventDefault();first.focus();}});
modal.addEventListener('click',ev=>{if(ev.target!==modal||!modal.classList.contains('navigation-drawer'))return;const r=modal.getBoundingClientRect();if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)modal.close();});
function findEntry(id){return allEntries().find(e=>e.id===id);}
function openEntry(id,day){
 const e=findEntry(id);if(!e)return;const item=onDay(e,day);
 openModal('Il vostro impegno',`<span class="detail-tag" style="${paint(e)}">${icon(eventIcon(e.title,e.category))}${cat(e).full}</span><h3 class="detail-title">${esc(e.title)}</h3><div class="detail-time">${fmt(day,{weekday:'long',day:'numeric',month:'long',year:'numeric'})}<strong>${e.allDay?'Tutto il giorno':clock(item.start)+'–'+clock(item.finish)}</strong></div><p>${esc(ownerName(e))} · ${e.remote?'Calendario Google':'Solo questo browser'}${e.recurring||e.repeat!=='NONE'?' · Ricorrente':''}</p>${e.category==='PAYMENT'?`<p>${e.amountCents!==null?money(e.amountCents)+' · ':''}${paid(e,day)?'Pagato':'Da pagare'}</p>`:''}${e.reminder!==undefined?`<p class="detail-reminder">${icon('bell')} ${esc(reminderLabel(e.reminder))}${e.remote?' · account Google collegato':' · con app aperta'}</p>`:''}${e.details?`<div class="detail-note">${esc(e.details)}</div>`:''}${e.location?`<p class="detail-note">${esc(e.location)}<br><a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(e.location)}" target="_blank" rel="noopener noreferrer">Apri nelle mappe</a></p>`:''}${e.repeat!=='NONE'&&!e.remote?'<p class="form-hint">Modifica riguarda questa data. Per cambiare la ricorrenza scegli Modifica serie.</p>':''}<div class="modal-actions">${!e.remote&&e.repeat!=='NONE'?'<button id="edit-series">Modifica serie</button>':''}<button id="duplicate-event">Duplica</button><button id="edit-event" class="primary">Modifica</button></div>`,eventIcon(e.title,e.category));
 $('#edit-event').onclick=()=>editEvent(e,day);
 if($('#edit-series'))$('#edit-series').onclick=()=>editEvent(e,e.day,undefined,true);
 $('#duplicate-event').onclick=()=>editEvent({...e,id:null,remote:false,raw:undefined,repeat:'NONE',paid:false,paidDates:[],day:addDays(day,1),recurring:false},addDays(day,1),undefined,false,true);
}
function input(label,name,value,type='text',extra=''){return `<label class="field">${label}<input type="${type}" name="${name}" value="${esc(value)}" ${extra}></label>`;}
function editEvent(original=null,day=selected,start=540,series=false,duplicate=false,restored=null){
 const single=original&&!duplicate&&!original.remote&&original.repeat!=='NONE'&&!series;
 const e=duplicate?{...original,owner:defaultOwner()}:original??{title:'',details:'',location:'',day,time:clock(start??540),endMinute:Math.min((start??540)+defaultDuration(),1440),category:view==='deadlines'?'PAYMENT':'OTHER',reminder:15,owner:defaultOwner(),repeat:'NONE',amountCents:null,allDay:view==='deadlines'};
 const duration=e.allDay?60:Math.max(1,e.endMinute-minutes(e.time));
 const durations=[[15,'15 minuti'],[30,'30 minuti'],[45,'45 minuti'],[60,'1 ora'],[90,'1 ora e 30'],[120,'2 ore'],[180,'3 ore'],[240,'4 ore'],[480,'8 ore']];
 const customDuration=!durations.some(([value])=>value===duration);
 const isRemote=!!original?.remote;
 const immutableSpan=isRemote&&original.endDay>addDays(original.day,1);
 openModal(duplicate?'Duplica impegno':original?'Modifica impegno':'Nuovo impegno',`<form id="event-form">${!original&&!duplicate?quickTemplatesHTML():''}<label class="field">Titolo<span class="title-input"><span id="title-icon">${icon(eventIcon(e.title,e.category))}</span><input name="title" value="${esc(e.title)}" maxlength="180" required placeholder="Es. Dentista, spesa, revisione auto" autocomplete="off"></span></label>${input('Data','day',series?e.day:day,'date','required')}
 <label class="check-label"><input name="allDay" type="checkbox" ${e.allDay?'checked':''}> Tutto il giorno</label><div id="time-fields"><div class="form-row">${input('Inizio','time',e.time,'time','required')}<label class="field">Durata<select name="duration">${durations.map(([value,label])=>`<option value="${value}" ${value===duration?'selected':''}>${label}</option>`).join('')}<option value="custom" ${customDuration?'selected':''}>Personalizzata</option></select></label></div><div id="custom-duration" hidden>${input('Durata in minuti','durationMinutes',duration,'number','min="1" max="1440" step="1" required disabled')}</div><p id="duration-preview" class="small muted" aria-live="polite" style="margin-bottom:14px"></p></div>
 <div class="form-row"><label class="field">Categoria<select name="category"><option value="auto">Automatica dal titolo</option>${Object.entries(categories).filter(([k,c])=>!c.legacy||k===e.category).map(([k,c])=>`<option value="${k}" ${e.category===k?'selected':''}>${c.full}</option>`).join('')}</select></label><label class="field">Chi se ne occupa<select name="owner">${state.names.map((n,i)=>`<option value="${i}" ${e.owner===i?'selected':''}>${esc(n)}</option>`).join('')}</select></label></div>
 <div class="category-choice"><span id="category-preview" class="detail-tag"></span><button type="button" id="auto-category">Riconosci dal titolo</button></div><p id="category-hint" class="small muted" aria-live="polite"></p>
 ${reminderField(e.reminder??'default')}<p class="small muted reminder-help">Su Google l’avviso è per l’account collegato. Gli avvisi locali compaiono solo con l’app aperta.</p>
 <label class="field">Ripeti<select name="repeat" ${single||isRemote?'disabled':''}>${Object.entries(repeats).map(([k,label])=>`<option value="${k}" ${(!single&&e.repeat===k||single&&k==='NONE')?'selected':''}>${label}</option>`).join('')}</select></label>
 ${single||original?.recurring?'<p class="form-hint">La modifica riguarda solo questa occorrenza.</p>':''}${immutableSpan?'<p class="error">Questo evento dura più giorni. Aprilo in Google Calendar per modificarlo mantenendo l’intera durata.</p>':''}
 <div id="payment-fields">${input('Importo in euro (facoltativo)','amount',e.amountCents===null?'':(e.amountCents/100).toFixed(2).replace('.',','),'text','inputmode="decimal"')}<label class="check-label"><input name="paid" type="checkbox" ${original&&paid(original,day)?'checked':''}> Pagato</label></div>
 ${input('Luogo (facoltativo)','location',e.location??'')}<label class="field">Note<textarea name="details" rows="2">${esc(e.details)}</textarea></label>
 <label class="field">Salva in<select name="destination" ${original&&!duplicate?'disabled':''}><option value="local">Questo browser</option>${state.calendarId?`<option value="google" ${isRemote||!original?'selected':''}>Google · ${esc(state.calendarName)}</option>`:isRemote?'<option value="google" selected>Google · Ricollega per modificare</option>':''}</select></label><div id="event-session" class="form-hint" hidden><p>Google da ricollegare. La bozza resta qui; nessun evento viene salvato automaticamente.</p><div class="session-actions"><button type="button" class="soft" data-action="reconnect">Ricollega Google</button><button type="button" data-action="reconnect-account">Cambia account</button></div></div>
 <p class="small muted">${isRemote?'Le modifiche agli eventi Google saranno visibili sui dispositivi collegati.':'Gli eventi locali restano in questo browser. Non vengono caricati automaticamente su Google.'}</p><p id="draft-status" class="small muted" role="status">Le modifiche vengono conservate come bozza su questo browser.</p><p id="form-error" class="error" role="alert"></p><div class="modal-actions">${original&&!duplicate?'<button type="button" id="delete-event" class="danger">Elimina</button>':''}<button type="button" id="discard-event">Annulla</button><button class="primary" type="submit" ${immutableSpan?'disabled':''}>Salva</button></div></form>`,eventIcon(e.title,e.category));
 const form=$('#event-form');form.dataset.autoOwner=String((!original||duplicate)&&!restored);form.elements.owner.addEventListener('change',()=>form.dataset.autoOwner='false');let draftCalendarId=restored?.calendarId??state.calendarId;
 form.elements.destination.onchange=()=>{draftCalendarId=state.calendarId;updateEventSession();};updateEventSession();
 const readDuration=()=>Number(form.elements.duration.value==='custom'?form.elements.durationMinutes.value:form.elements.duration.value);
 const updateDuration=()=>{const allDay=form.elements.allDay.checked,custom=form.elements.duration.value==='custom';$('#time-fields').hidden=allDay;$('#custom-duration').hidden=!custom;form.elements.time.disabled=allDay;form.elements.duration.disabled=allDay;form.elements.durationMinutes.disabled=allDay||!custom;const length=readDuration(),end=minutes(form.elements.time.value)+length;$('#duration-preview').textContent=!Number.isInteger(length)||length<1?'Inserisci una durata in minuti.':end>1440?'La durata supera la giornata.':`Termina alle ${clock(end)}`;};
 let categoryManual=restored?(restored.context?.categoryManual??true):(e.categorySource==='manual'||!!original&&e.categorySource!=='auto'&&e.category!=='OTHER'||!original&&view==='deadlines');
 const refresh=()=>{if(!categoryManual)form.elements.category.value='auto';const c=categoryManual?form.elements.category.value:resolveCategory(form.elements.title.value,'OTHER','auto'),preview={title:form.elements.title.value,category:c,categorySource:categoryManual?'manual':'auto'},look=eventAppearance(preview,appearancePreferences);$('#category-preview').style.cssText=paint(preview);$('#category-preview').innerHTML=icon(eventIcon(preview.title,c))+esc(categories[c].full)+(look.activity&&look.activity.label!==categories[c].full?' · '+esc(look.activity.label):'');$('#category-hint').textContent=categoryManual?'Categoria scelta da te. Rimane fissa anche se cambi titolo.':'Categoria riconosciuta dal titolo. Puoi cambiarla quando vuoi.';$('#title-icon').innerHTML=icon(eventIcon(form.elements.title.value,c));$('#title-icon').style.color=look.color;const forced=c==='PAYMENT'||c==='DEADLINE';if(forced)form.elements.allDay.checked=true;form.elements.allDay.disabled=forced;$('#payment-fields').hidden=c!=='PAYMENT';updateDuration();};
 form.elements.time.oninput=updateDuration;form.elements.duration.onchange=updateDuration;form.elements.durationMinutes.oninput=updateDuration;
 form.elements.title.oninput=refresh;form.elements.category.onchange=()=>{categoryManual=form.elements.category.value!=='auto';refresh();};$('#auto-category').onclick=()=>{categoryManual=false;refresh();if(activeDraft){activeDraft.dirty=true;persistDraft();}};form.elements.allDay.onchange=refresh;
 const fields=['title','day','allDay','time','duration','durationMinutes','category','owner','reminder','repeat','amount','paid','location','details','destination'];
 if(restored){for(const name of fields){const field=form.elements[name];if(Object.hasOwn(restored.values,name)){if(field.type==='checkbox')field.checked=!!restored.values[name];else{if(name==='destination'&&restored.values[name]==='google'&&!Array.from(field.options).some(o=>o.value==='google'))field.add(new Option('Google · Ricollega per salvare','google'));field.value=restored.values[name];}}}}
 refresh();updateEventSession();
 const snapshot=original?{...original,raw:original.remote?{etag:original.raw?.etag}:undefined}:null;
 activeDraft={id:restored?.id??crypto.randomUUID(),dirty:!!restored,capture:()=>({id:activeDraft.id,savedAt:Date.now(),calendarId:draftCalendarId,calendarName:restored?.calendarName??state.calendarName,context:{original:snapshot,day,start,series,duplicate,categoryManual},values:Object.fromEntries(fields.map(name=>{const f=form.elements[name];return [name,f.type==='checkbox'?f.checked:f.value];}))})};
 const saveDraft=()=>{activeDraft.dirty=true;persistDraft();};form.addEventListener('input',saveDraft);form.addEventListener('change',saveDraft);bindQuickTemplates(form,()=>categoryManual,value=>categoryManual=value,refresh,saveDraft);
 $('#discard-event').onclick=()=>{if(!activeDraft||discardDraft(activeDraft.id))modal.close();};
 if($('#delete-event'))$('#delete-event').onclick=()=>{if(confirm(original.recurring||single?'Eliminare solo questo appuntamento della serie?':series&&original.repeat!=='NONE'?'Eliminare tutta la serie?':'Eliminare questo impegno?'))void deleteEntry(original,day,series);};
 form.onsubmit=async ev=>{
  ev.preventDefault();const error=$('#form-error');error.textContent='';const submit=$('button[type="submit"]',form);
  try{
   const f=form.elements,c=categoryManual?f.category.value:resolveCategory(f.title.value,'OTHER','auto'),allDay=f.allDay.checked;
   if(!f.title.value.trim())throw Error('Inserisci il titolo.');
   const length=readDuration(),endMinute=minutes(f.time.value)+length;
   if(!allDay&&(!Number.isInteger(length)||length<1||length>1440))throw Error('Inserisci una durata valida in minuti.');
   if(!allDay&&endMinute>1440)throw Error('La durata supera mezzanotte. Riduci la durata o scegli un altro orario di inizio.');
   const entry={id:original&&!duplicate?original.id:crypto.randomUUID(),title:f.title.value.trim(),details:f.details.value.trim(),location:f.location.value.trim(),day:f.day.value,time:allDay?'00:00':f.time.value,endMinute:allDay?1440:endMinute,allDay,category:c,categorySource:categoryManual?'manual':'auto',owner:Number(f.owner.value),reminder:parseReminder(f.reminder.value),repeat:single?'NONE':isRemote?'NONE':f.repeat.value,amountCents:c==='PAYMENT'?cents(f.amount.value.trim()):null,paid:c==='PAYMENT'&&f.paid.checked,skipped:original?.skipped??[],paidDates:original?.paidDates??[]};
   if(!entry.allDay){const conflicts=allEntries().filter(x=>x.id!==original?.id&&occurs(x,entry.day)&&!x.allDay).map(x=>onDay(x,entry.day)).filter(x=>x.start<entry.endMinute&&x.finish>minutes(entry.time));if(conflicts.length&&!confirm(`Si sovrappone a ${conflicts.map(x=>x.title).join(', ')}. Salvare comunque?`))return;}
   submit.disabled=true;
   if(f.destination.value==='google'){
    if(!shared())throw Error('Premi Ricollega Google, poi Salva. La bozza è ancora qui e non è stata salvata nel browser.');
    if(draftCalendarId!==state.calendarId)throw Error('Questa bozza appartiene a un altro calendario Google. Ricollega il calendario originale prima di salvare.');
    let previous=isRemote?original:null;
    if(restored&&isRemote){const current=await googleCalendar.api(`calendars/${encodeURIComponent(state.calendarId)}/events/${encodeURIComponent(original.id)}`);if(!original.raw?.etag||current.etag!==original.raw.etag)throw Error('L’evento originale è cambiato su Google. La bozza resta salvata: confrontala con l’evento aggiornato prima di modificarlo.');previous={...original,raw:current};}
    await googleCalendar.saveEvent(state.calendarId,entry,previous);finishDraft();
    modal.close();toast('Impegno salvato su Google.');await refreshGoogle();
   }else{
    let entries=state.entries;
    if(single){entries=entries.map(x=>x.id===original.id?{...x,skipped:[...(x.skipped??[]),day]}:x);entry.id=crypto.randomUUID();entry.skipped=[];entry.paidDates=[];}
    if(entry.repeat!=='NONE'&&!single)entry.paid=false;
    if(original&&!duplicate&&!single)entries=entries.map(x=>x.id===entry.id?entry:x);else entries=[...entries,entry];
    commit({...state,entries});finishDraft();modal.close();render();toast('Impegno salvato in questo browser.');
   }
  }catch(e){error.textContent=e.message;}finally{submit.disabled=false;}
 };
}
async function deleteEntry(e,day,series=false){try{if(e.remote){await googleCalendar.deleteEvent(state.calendarId,e);finishDraft();modal.close();await refreshGoogle();}else{commit({...state,entries:e.repeat!=='NONE'&&!series?state.entries.map(x=>x.id===e.id?{...x,skipped:[...(x.skipped??[]),day]}:x):state.entries.filter(x=>x.id!==e.id)});finishDraft();modal.close();render();}toast('Impegno eliminato.');}catch(error){toast(error.message);}}
async function togglePaid(id,day){const e=findEntry(id);if(!e)return;try{const next=!paid(e,day);if(e.remote){const raw={...e.raw,extendedProperties:{...e.raw.extendedProperties,shared:{...e.raw.extendedProperties?.shared,agendaPaid:String(next)}}};await googleCalendar.api(`calendars/${encodeURIComponent(state.calendarId)}/events/${encodeURIComponent(e.id)}`,{method:'PATCH',body:{extendedProperties:raw.extendedProperties},etag:e.raw.etag});await refreshGoogle();}else{commit({...state,entries:state.entries.map(x=>x.id!==id?x:x.repeat==='NONE'?{...x,paid:next}:{...x,paidDates:next?[...(x.paidDates??[]),day]:(x.paidDates??[]).filter(d=>d!==day)})});render();}toast(next?'Pagamento registrato.':'Pagamento ripristinato come da pagare.');}catch(error){toast(error.message);}}
function editNote(id){const n=state.notes.find(n=>n.id===id)??{title:'',details:'',owner:0};openModal(id?'Modifica nota':'Nuova nota',`<form id="note-form">${input('Titolo','title',n.title,'text','required maxlength="180"')}<label class="field">Dettagli<textarea name="details" rows="5">${esc(n.details)}</textarea></label><label class="field">Per chi<select name="owner">${state.names.map((name,i)=>`<option value="${i}" ${i===n.owner?'selected':''}>${esc(name)}</option>`).join('')}</select></label><p class="small muted">Questa nota resta sul browser che stai usando.</p><p id="note-error" class="error" role="alert"></p><div class="modal-actions">${id?'<button type="button" id="delete-note" class="danger">Elimina</button>':''}<button type="button" data-action="close">Annulla</button><button class="primary">Salva</button></div></form>`,'board');$('#note-form').onsubmit=ev=>{ev.preventDefault();try{const f=ev.target.elements;if(!f.title.value.trim())throw Error('Inserisci il titolo.');const note={id:id??crypto.randomUUID(),title:f.title.value.trim(),details:f.details.value.trim(),owner:Number(f.owner.value),done:n.done??false};commit({...state,notes:id?state.notes.map(x=>x.id===id?note:x):[...state.notes,note]});modal.close();render();}catch(e){$('#note-error').textContent=e.message;}};if($('#delete-note'))$('#delete-note').onclick=()=>{if(confirm('Eliminare questa nota?'))try{commit({...state,notes:state.notes.filter(n=>n.id!==id)});modal.close();render();}catch(e){toast(e.message);}};}
function updateEventSession(){
 const form=$('#event-form');if(!form)return;
 if(form.dataset.autoOwner==='true')form.elements.owner.value=String(defaultOwner());
 const warning=$('#event-session');if(!warning)return;
 warning.hidden=form.elements.destination.value!=='google'||shared();
 warning.querySelectorAll('button').forEach(button=>button.disabled=reconnecting);
 const head=modal.querySelector('.modal-head');let quick=head.querySelector('.session-reauth');
 if(!quick){quick=document.createElement('button');quick.type='button';quick.className='soft session-reauth';quick.textContent='Ricollega';quick.setAttribute('aria-label','Ricollega Google');quick.onclick=()=>void reconnectGoogle(quick);head.insertBefore(quick,head.querySelector('[data-action="close"]'));}
 quick.hidden=warning.hidden;quick.disabled=reconnecting;
}
async function finishGoogleSignIn(){
 const calendars=await googleCalendar.calendars();await rememberAccountOwner(calendars);
 if(!state.calendarId){await chooseCalendar(calendars);return;}
 const previous=calendars.find(c=>c.id===state.calendarId);
 if(!previous){calendarSessionReady=false;googleCalendar.disconnect('expired');render();throw Error('Questo account non può modificare il calendario precedente. Accedi con il tuo account abituale o usa Cambia account.');}
 commit({...state,calendarName:previous.summary});calendarSessionReady=true;autoSyncFailures=0;nextAutoSync=0;syncError='';
 if($('#google-form'))modal.close();
 render();await refreshGoogle();
}
async function reconnectGoogle(button,selectAccount=false){
 if(reconnecting)return;
 if(!globalThis.google?.accounts?.oauth2){
  button.disabled=true;
  try{await googleCalendar.prepareGoogle();toast('Google è pronto. Premi di nuovo Ricollega Google.');}catch(e){toast(e.message);}finally{if(button.isConnected)button.disabled=false;}
  return;
 }
 reconnecting=true;calendarSessionReady=false;button.disabled=true;
 try{
  // Start the popup synchronously from this click; never from an automatic timer.
  const authorization=googleCalendar.authorize(state.clientId,{selectAccount});
  await authorization;await finishGoogleSignIn();toast('Calendario ricollegato. Puoi continuare.');
 }catch(e){toast(e.message);if($('#form-error'))$('#form-error').textContent=e.message;}
 finally{reconnecting=false;render();}
}
function googleDialog(){
 openModal('Il calendario, ovunque',`<p>Gli stessi impegni, sul tablet e sui vostri iPhone. Accedi con il tuo account Google e scegli il calendario <strong>Famiglia</strong>.</p>${shared()?`<div class="form-hint">Collegato a ${esc(state.calendarName)}. ${esc(lastRead)}</div><button id="choose-calendar" class="soft">Scegli un altro calendario</button><button id="disconnect">Scollega da questo browser</button>`:'<div class="form-hint">Il collegamento è pronto. Google ti chiederà il consenso prima di consentire l’accesso agli eventi.</div>'}<form id="google-form"><p class="small muted">L’app richiede l’elenco dei calendari e la gestione degli eventi. Dopo l’accesso scegli il calendario da usare; gli impegni locali non vengono trasferiti automaticamente.</p><p id="google-error" class="error" role="alert"></p><div class="modal-actions"><button type="button" data-action="iphone">Istruzioni iPhone</button><button id="google-connect" class="primary" disabled>Preparazione…</button></div><details id="google-config"><summary>Configurazione avanzata</summary>${input('ID client Google','clientId',state.clientId??GOOGLE_CLIENT_ID,'text','required placeholder="…apps.googleusercontent.com"')}<p class="small muted">L’app è già configurata per il suo indirizzo web. Questo identificativo pubblico va cambiato solo se usi un altro progetto Google.</p><p class="small muted">Origine del sito:</p><code class="config-origin">${esc(location.origin)}</code></details></form><p class="small muted">La sessione Google va rinnovata quando scade. Nessuna password o token viene salvato nel browser.</p>`,'link');
 const error=$('#google-error'),connect=$('#google-connect');
 googleCalendar.prepareGoogle().then(()=>{connect.disabled=false;connect.textContent='Accedi con Google';}).catch(e=>{error.textContent=e.message;connect.textContent='Google non disponibile';});
 $('#google-form').onsubmit=ev=>{ev.preventDefault();const clientId=ev.target.elements.clientId.value.trim();if(!/^[a-zA-Z0-9._-]+\.apps\.googleusercontent\.com$/.test(clientId)){error.textContent='Controlla l’ID client Google.';return;}try{commit({...state,clientId});}catch(e){error.textContent=e.message;return;}connect.disabled=true;error.textContent='';googleCalendar.authorize(clientId).then(()=>finishGoogleSignIn()).catch(e=>{error.textContent=e.message;}).finally(()=>connect.disabled=false);};
 if($('#choose-calendar'))$('#choose-calendar').onclick=()=>void chooseCalendar();
 if($('#disconnect'))$('#disconnect').onclick=()=>{try{commit({...state,calendarId:'',calendarName:''});calendarSessionReady=false;googleCalendar.disconnect();remote=[];++requestNumber;syncing=false;lastRead='';syncError='';modal.close();render();toast('Google scollegato da questo browser.');}catch(e){toast(e.message);}};
}
async function chooseCalendar(knownCalendars){try{const calendars=knownCalendars??await googleCalendar.calendars();openModal('Scegli il calendario condiviso',`<p>Scegli Famiglia, dopo averlo condiviso con l’altro account con il permesso di modifica. Gli eventi locali non vengono trasferiti automaticamente.</p>${calendars.length?calendars.map(c=>`<button class="calendar-choice" data-calendar="${esc(c.id)}">${icon('calendar')}<div><strong>${esc(c.summary)}</strong><small>${esc(c.primary?'Calendario principale':c.id)}</small></div></button>`).join(''):'<p>Nessun calendario modificabile disponibile. Crea e condividi Famiglia da Google Calendar, poi riprova.</p>'}`,'link');modal.querySelectorAll('[data-calendar]').forEach(b=>b.onclick=()=>{try{const c=calendars.find(x=>x.id===b.dataset.calendar);commit({...state,calendarId:c.id,calendarName:c.summary});calendarSessionReady=true;remote=[];modal.close();render();void refreshGoogle();}catch(e){toast(e.message);}});}catch(e){toast(e.message);}}
function iphoneDialog(){openModal('Anche sui vostri iPhone',`<p>Potete continuare a usare l’app Calendario di Apple.</p><ol class="instruction-list"><li>Da Google Calendar sul web crea un calendario privato <strong>Famiglia</strong>. Condividilo con l’account Google dell’altra persona consentendo la modifica degli eventi.</li><li>Su ciascun iPhone apri <strong>Impostazioni → App → Calendario → Account Calendario → Aggiungi account → Google</strong> e abilita Calendari.</li><li>Nell’app Calendario verifica che Famiglia sia selezionato. Quando aggiungi un evento, salvalo in <strong>Famiglia</strong>.</li><li>In questa app collega Google e scegli lo stesso calendario. Crea un evento di prova, poi spostalo dall’iPhone e premi Aggiorna qui.</li></ol><p class="form-hint">Gli eventi iCloud già esistenti non vengono importati automaticamente. Note, disegni e promemoria locali dell’app Android restano sul tablet.</p><p class="small muted">Gli aggiornamenti dipendono dalla connessione e dai tempi di sincronizzazione dei dispositivi.</p><a href="https://support.google.com/calendar/answer/99358?co=GENIE.Platform%3DiOS&hl=it" target="_blank" rel="noopener noreferrer">Guida ufficiale Google per Calendario Apple</a><div class="modal-actions"><button data-action="close">Chiudi</button><button class="primary" data-action="google">Collega Google</button></div>`,'link');}

function appearanceSettingsHTML(){return `<div class="settings-item"><h3>Colori e attività</h3><p>Personalizza i colori su questo dispositivo. Un colore personalizzato vale per tutta la categoria.</p><details class="category-color-settings"><summary>Personalizza colori</summary><form id="appearance-form"><div class="category-colors">${Object.entries(categories).filter(([,c])=>!c.legacy).map(([k,c])=>`<label class="category-color-row">${icon(c.icon)}<span>${esc(c.full)}</span><input type="color" aria-label="Colore ${esc(c.full)}" data-category-color="${k}" value="${appearancePreferences.colors[k]??c.color}"><small data-color-value="${k}">${appearancePreferences.colors[k]??c.color}</small></label>`).join('')}</div><label class="check-label"><input id="activity-colors" type="checkbox" ${appearancePreferences.activityColors?'checked':''}> Colori specifici per le attività automatiche</label><p class="small muted">Cinema, teatro, nuoto e altre attività hanno icone e colori dedicati. I tuoi colori personalizzati hanno la precedenza. Gli sfondi si adattano al tema scuro.</p><div class="appearance-actions"><button class="soft">Salva colori</button><button type="button" id="reset-category-colors">Ripristina predefiniti</button></div></form></details><details class="activity-catalog"><summary>Attività riconosciute (${activityCatalog.length})</summary><p>Lascia “Automatica dal titolo”: per esempio “Cinema doomsday” viene riconosciuto come Cinema, nella categoria Tempo libero.</p><div>${activityCatalog.map(a=>`<article><span style="color:${a.color}">${icon(a.icon)}</span><span><strong>${esc(a.label)}</strong><small>${esc(a.keywords.slice(0,3).join(', '))}</small></span></article>`).join('')}</div></details></div>`;}
function bindAppearanceSettings(){const form=$('#appearance-form');if(!form)return;form.querySelectorAll('[data-category-color]').forEach(input=>input.oninput=()=>{form.querySelector('[data-color-value="'+input.dataset.categoryColor+'"]').textContent=input.value;input.dataset.changed='true';});form.onsubmit=e=>{e.preventDefault();try{const colors={...appearancePreferences.colors};form.querySelectorAll('[data-category-color]').forEach(input=>{if(input.dataset.changed==='true')colors[input.dataset.categoryColor]=input.value;});saveAppearance({colors,activityColors:$('#activity-colors').checked});render();toast('Colori salvati su questo dispositivo.');}catch(e){toast('Non riesco a salvare i colori: '+e.message);}};$('#reset-category-colors').onclick=()=>{try{saveAppearance({colors:{},activityColors:true});form.querySelectorAll('[data-category-color]').forEach(input=>{input.value=categories[input.dataset.categoryColor].color;delete input.dataset.changed;form.querySelector('[data-color-value="'+input.dataset.categoryColor+'"]').textContent=input.value;});$('#activity-colors').checked=true;render();toast('Colori predefiniti ripristinati.');}catch(e){toast(e.message);}};}


function reminderField(value){const choices=[...reminderChoices];if(value==='keep')choices.unshift(['keep','Avvisi già impostati su Google']);if(typeof value==='number'&&!choices.some(([key])=>key===value))choices.push([value,reminderLabel(value)]);return `<label class="field">Promemoria<select name="reminder">${choices.map(([key,label])=>`<option value="${key}" ${String(key)===String(value)?'selected':''}>${label}</option>`).join('')}</select></label>`;}
function quickTemplatesHTML(){const list=eventTemplates.filter(t=>t.enabled);if(!list.length)return '';return `<section class="quick-templates" aria-label="Modelli rapidi"><header><span class="eyebrow">Parti da un modello</span><small>Personalizzabili nelle impostazioni</small></header><div class="quick-template-list">${list.map(t=>{const c=t.category==='auto'?resolveCategory(t.title):t.category;return `<button type="button" data-event-template="${t.id}" aria-pressed="false" style="${paint({title:t.title,category:c,categorySource:t.category==='auto'?'auto':'manual'})}"><span class="template-icon">${icon(eventIcon(t.title,c))}</span><span><strong>${esc(t.title)}</strong><small>${t.duration} min · ${t.owner==='me'?'Io':esc(state.names[t.owner])}</small></span></button>`;}).join('')}</div><div id="template-applied" class="template-applied" role="status" hidden></div></section>`;}
function bindQuickTemplates(form,getManual,setManual,refresh,saveDraft){let before=null;const names=['title','duration','durationMinutes','owner','category','reminder','allDay'];form.querySelectorAll('[data-event-template]').forEach(button=>button.onclick=()=>{try{const t=eventTemplates.find(t=>t.id===button.dataset.eventTemplate);if(!t)return;before={values:Object.fromEntries(names.map(name=>[name,form.elements[name].type==='checkbox'?form.elements[name].checked:form.elements[name].value])),manual:getManual(),autoOwner:form.dataset.autoOwner};form.elements.title.value=t.title;const duration=form.elements.duration;duration.value=[...duration.options].some(o=>o.value===String(t.duration))?String(t.duration):'custom';form.elements.durationMinutes.value=String(t.duration);form.elements.owner.value=String(resolveTemplateOwner(t,defaultOwner()));form.dataset.autoOwner=String(t.owner==='me');setManual(t.category!=='auto');form.elements.category.value=t.category;setReminderSelect(form.elements.reminder,t.reminder);form.elements.allDay.checked=false;refresh();form.querySelectorAll('[data-event-template]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));const notice=$('#template-applied');notice.hidden=false;notice.innerHTML=`<span>${esc(t.title)} · ${t.duration} min · ${esc(state.names[Number(form.elements.owner.value)])} · ${esc(reminderLabel(t.reminder))}</span><button type="button" id="undo-event-template">Annulla modello</button>`;$('#undo-event-template').onclick=()=>{for(const [name,value] of Object.entries(before.values)){const field=form.elements[name];if(field.type==='checkbox')field.checked=value;else field.value=value;}setManual(before.manual);form.dataset.autoOwner=before.autoOwner;refresh();form.querySelectorAll('[data-event-template]').forEach(b=>b.setAttribute('aria-pressed','false'));notice.hidden=true;saveDraft();};saveDraft();}catch(e){toast(e.message);}});}
function setReminderSelect(select,value){if(![...select.options].some(o=>o.value===String(value)))select.add(new Option(reminderLabel(value),String(value)));select.value=String(value);}
function templatesDialog(){const row=t=>`<article class="template-manager-row"><span class="template-icon" style="${paint({title:t.title,category:t.category==='auto'?resolveCategory(t.title):t.category})}">${icon(eventIcon(t.title,t.category==='auto'?resolveCategory(t.title):t.category))}</span><div><strong>${esc(t.title)}</strong><small>${t.duration} min · ${t.owner==='me'?'Chi inserisce':esc(state.names[t.owner])} · ${esc(reminderLabel(t.reminder))}</small></div><button data-edit-template="${t.id}" aria-label="Modifica modello ${esc(t.title)}">${icon('board')}</button><button data-toggle-template="${t.id}" aria-label="${t.enabled?'Nascondi':'Riattiva'} modello ${esc(t.title)}">${icon(t.enabled?'close':'plus')}</button></article>`;openModal('Modelli rapidi',`<p>Un tocco per preparare l’impegno. “Chi inserisce” usa automaticamente Luca o Michela in base a chi sta creando l’evento.</p>${templatesError?`<p class="error">${esc(templatesError)}</p>`:''}<button class="primary" id="new-event-template" ${templatesError?'disabled':''}>${icon('plus')} Nuovo modello</button><div class="template-manager">${eventTemplates.filter(t=>t.enabled).map(row).join('')}</div>${eventTemplates.some(t=>!t.enabled)?`<details class="hidden-templates"><summary>Modelli nascosti</summary>${eventTemplates.filter(t=>!t.enabled).map(row).join('')}</details>`:''}<p class="small muted">I modelli nascosti possono essere riattivati. Modificare un modello non cambia gli impegni già salvati.</p>`,'calendar');$('#new-event-template').onclick=()=>editTemplate();modal.querySelectorAll('[data-edit-template]').forEach(b=>b.onclick=()=>editTemplate(b.dataset.editTemplate));modal.querySelectorAll('[data-toggle-template]').forEach(b=>b.onclick=()=>{try{saveTemplates(eventTemplates.map(t=>t.id===b.dataset.toggleTemplate?{...t,enabled:!t.enabled}:t));templatesDialog();}catch(e){toast(e.message);}});}
function editTemplate(id){const t=eventTemplates.find(t=>t.id===id)??{id:crypto.randomUUID(),title:'',duration:60,owner:'me',category:'auto',reminder:15,enabled:true};openModal(id?'Modifica modello':'Nuovo modello',`<form id="template-form">${input('Titolo dell’impegno','title',t.title,'text','required maxlength="180"')}${input('Durata in minuti','duration',t.duration,'number','required min="1" max="1440" step="1"')}<label class="field">Persona<select name="owner"><option value="me" ${t.owner==='me'?'selected':''}>Chi inserisce</option>${state.names.map((name,i)=>`<option value="${i}" ${t.owner===i?'selected':''}>${esc(name)}</option>`).join('')}</select></label>${reminderField(t.reminder)}<label class="field">Categoria<select name="category"><option value="auto">Automatica dal titolo</option>${Object.entries(categories).filter(([,c])=>!c.legacy).map(([k,c])=>`<option value="${k}" ${t.category===k?'selected':''}>${esc(c.full)}</option>`).join('')}</select></label><p class="small muted">Data e ora si scelgono nell’impegno. Su Google i promemoria si applicano all’account collegato.</p><p id="template-error" class="error" role="alert"></p><div class="modal-actions"><button type="button" id="cancel-template">Annulla</button><button class="primary">Salva modello</button></div></form>`,'calendar');$('#cancel-template').onclick=templatesDialog;$('#template-form').onsubmit=e=>{e.preventDefault();try{const f=e.target.elements,next=validateTemplate({...t,title:f.title.value,duration:Number(f.duration.value),owner:f.owner.value==='me'?'me':Number(f.owner.value),category:f.category.value,reminder:parseReminder(f.reminder.value)});saveTemplates(id?eventTemplates.map(x=>x.id===id?next:x):[...eventTemplates,next]);templatesDialog();toast('Modello salvato su questo dispositivo.');}catch(e){$('#template-error').textContent=e.message;}};}
const deliveredLocalReminders=new Set();
function checkLocalReminders(){const now=Date.now();for(const e of state.entries){const reminder=e.reminder??'none';if(reminder==='none'||reminder==='keep')continue;const minutesBefore=reminder==='default'?15:Number(reminder);if(!Number.isInteger(minutesBefore))continue;const eventDay=dateKey(new Date(now+minutesBefore*60000));if(!occurs(e,eventDay))continue;const start=new Date(eventDay+'T'+(e.allDay?'00:00':e.time)+':00').getTime(),due=start-minutesBefore*60000,key=e.id+':'+eventDay+':'+start+':'+minutesBefore;if(now>=due&&now-due<60000&&!deliveredLocalReminders.has(key)){deliveredLocalReminders.add(key);toast((minutesBefore?'Tra '+minutesBefore+' minuti: ':'Adesso: ')+e.title);}}}

function settingsDialog(){openModal('La vostra agenda',`<form id="names-form"><div class="form-row">${input('Prima persona','first',state.names[1],'text','required maxlength="40"')}${input('Seconda persona','second',state.names[2],'text','required maxlength="40"')}</div><button class="soft">Salva nomi</button><p class="small muted">I nomi personalizzati valgono per questo browser. Sugli altri dispositivi imposta gli stessi nomi nello stesso ordine.</p></form>${appearanceSettingsHTML()}<div class="settings-item"><h3>Modelli rapidi</h3><p>Prepara durata, persona e promemoria. I modelli restano su questo dispositivo; gli impegni creati possono essere salvati su Google.</p><button id="manage-event-templates">Gestisci modelli rapidi</button></div><div class="settings-item"><h3>Vista su questo dispositivo</h3><label class="field">Vista iniziale<select id="preferred-view"><option value="auto" ${!savedCalendarView()?'selected':''}>Automatica · ${deviceCalendarView()==='agenda'?'Agenda':'Settimana'}</option><option value="agenda" ${savedCalendarView()==='agenda'?'selected':''}>Agenda</option><option value="week" ${savedCalendarView()==='week'?'selected':''}>Settimana</option><option value="month" ${savedCalendarView()==='month'?'selected':''}>Mese</option></select></label><p>L’app ricorda l’ultima vista calendario scelta su questo browser. In automatico: Agenda su telefono, tablet e computer. La rotazione dello schermo non cambia la scelta.</p></div><div class="settings-item"><h3>I miei impegni</h3><label class="field">Chi usa questo dispositivo<select id="my-owner">${[1,2].map(i=>`<option value="${i}" ${defaultOwner()===i?'selected':''}>${esc(state.names[i])}</option>`).join('')}</select></label><p>I nuovi impegni sono assegnati a te. L’account Google riconosciuto seleziona la persona automaticamente; puoi correggerla qui. “Insieme” si sceglie solo nel singolo impegno.</p></div><div class="settings-item"><h3>Nuovi impegni</h3><form id="duration-settings">${input('Durata predefinita in minuti','defaultDuration',defaultDuration(),'number','required min="1" max="1440" step="1"')}<button class="soft">Salva durata</button></form><p>Si applica ai nuovi impegni su questo browser. Puoi cambiare la durata di ogni evento.</p><button id="open-drafts">Bozze salvate (${draftList().length})</button></div><div class="settings-item"><h3>Versione dell’app · v${APP_VERSION}</h3><p>Controlla se è disponibile una nuova versione dell’interfaccia. La freccia in alto aggiorna invece i dati.</p><button id="check-app-update">Verifica aggiornamenti dell’app</button></div><div class="settings-item"><h3>Installala sul dispositivo</h3><p>Su Android usa il menu del browser e scegli Installa app o Aggiungi a schermata Home. Su iPhone usa Condividi → Aggiungi alla schermata Home.</p></div><div class="settings-item"><h3>Schermo di casa</h3><p>Dopo due minuti compaiono orologio, impegni in corso, agende personali e programmi insieme. Dalle 22 alle 7 i toni si attenuano. Tocca per tornare alla settimana.</p><button id="show-screen">${icon('moon')} Mostra anteprima</button></div><div class="settings-item"><h3>I vostri dati</h3><p>Gli eventi Google sono condivisi. Bacheca condivisa e spesa usano lo spazio Famiglia. Le note locali restano su questo browser finché scegli di condividerle.</p>${actionButton('Collegamento iPhone','iphone','link')}${actionButton('Collegamento Google','google','calendar')}</div><div class="settings-item"><h3>Dimostrazione</h3><p>Aggiunge alcuni esempi locali per esplorare il calendario.</p>${actionButton('Carica esempi','demo','calendar')}<button id="clear-demo">Rimuovi solo gli esempi</button></div>`,'settings');bindAppearanceSettings();$('#manage-event-templates').onclick=templatesDialog;$('#check-app-update').onclick=checkAppUpdate;$('#names-form').onsubmit=ev=>{ev.preventDefault();try{const f=ev.target.elements;if(!f.first.value.trim()||!f.second.value.trim())return;commit({...state,names:['Insieme',f.first.value.trim(),f.second.value.trim()]});modal.close();render();toast('Nomi aggiornati.');}catch(e){toast(e.message);}};$('#my-owner').onchange=ev=>{try{const currentOwner=Number(ev.target.value);commit({...state,currentOwner,accountOwners:state.currentAccount?{...state.accountOwners,[state.currentAccount]:currentOwner}:state.accountOwners});toast('I nuovi impegni saranno assegnati a '+state.names[currentOwner]+'.');}catch(e){toast(e.message);}};$('#preferred-view').onchange=ev=>{const value=ev.target.value;if(rememberCalendarView(value)){if(CALENDAR_VIEWS.includes(view)){view=preferredCalendarView();query='';render();if(shared())void refreshGoogle();}toast('Vista iniziale aggiornata per questo browser.');}else ev.target.value=savedCalendarView()??'auto';};$('#duration-settings').onsubmit=ev=>{ev.preventDefault();const duration=Number(ev.target.elements.defaultDuration.value);if(!Number.isInteger(duration)||duration<1||duration>1440)return;try{commit({...state,defaultDuration:duration});toast('Durata predefinita aggiornata.');}catch(e){toast(e.message);}};$('#open-drafts').onclick=()=>{if(draftList().length)recoverDrafts();else toast('Nessuna bozza salvata.');};$('#show-screen').onclick=()=>{modal.close();showScreen();};$('#clear-demo').onclick=()=>{try{commit({...state,entries:state.entries.filter(e=>!e.id.startsWith('demo-')),notes:state.notes.filter(e=>!e.id.startsWith('demo-'))});modal.close();render();toast('Esempi rimossi.');}catch(e){toast(e.message);}};}
function loadDemo(){if(state.entries.some(e=>e.id.startsWith('demo-'))){toast('Gli esempi sono già presenti.');return;}const start=monday(today()),h=Math.max(8,Math.min(19,new Date().getHours())),titles=['Riordinare casa','Riunione in ufficio','Visita dal dentista','Cena con amici','Allenamento','Spesa settimanale','Compleanno di Giulia'],cats=['HOME','WORK','HEALTH','DINNER','SPORT','HOME','LEISURE'];const events=titles.map((title,i)=>({id:'demo-'+i,title,details:'Evento dimostrativo. Puoi modificarlo o eliminarlo.',location:'',owner:i%3,day:addDays(start,i),time:clock(h*60+(i%2)*30),endMinute:h*60+(i%2)*30+90,repeat:'NONE',allDay:false,category:cats[i],amountCents:null,paid:false}));events.push({id:'demo-payment',title:'Assicurazione auto',details:'Esempio di scadenza ricorrente.',location:'',owner:0,day:today(),time:'00:00',endMinute:1440,repeat:'YEARLY',allDay:true,category:'PAYMENT',amountCents:32000,paid:false});events.push({...events[2],id:'demo-overlap',title:'Ritiro esami',time:clock(h*60+45),endMinute:h*60+105});try{commit({...state,entries:[...state.entries,...events],notes:[...state.notes,{id:'demo-note',title:'Idee per il fine settimana',details:'Una gita fuori porta e un pranzo insieme.',owner:0,done:false}]});view='week';selected=today();centerTimeline=true;if(modal.open)modal.close();render();toast('Esempi locali caricati. Non vengono inviati a Google.');}catch(e){toast(e.message);}}
function bindActions(root){root.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{if(b.closest('.navigation-drawer'))modal.close();if(CALENDAR_VIEWS.includes(b.dataset.view))rememberCalendarView(b.dataset.view);if(view===b.dataset.view)return;view=b.dataset.view;query='';render(1);void refreshGoogle();});root.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>{const action=b.dataset.action;if(action==='close'){modal.close();return;}if(action==='add'){newEvent();return;}if(action==='add-deadline'){newEvent(today());return;}if(action==='add-note'){editNote();return;}if(action==='reconnect'||action==='reconnect-account'){void reconnectGoogle(b,action==='reconnect-account');return;}if(action==='google'){googleDialog();return;}if(action==='iphone'){iphoneDialog();return;}if(action==='settings'){settingsDialog();return;}if(action==='demo'){loadDemo();return;}if(action==='now'){const shell=$('.week-shell');if(shell)shell.scrollTo({top:currentTimeTop(shell),behavior:scrollBehavior()});return;}if(action==='refresh'){void refreshManually();return;}if(['previous','next','today'].includes(action)){if(action==='today')selected=today();else if(view==='month'){const d=parseDay(selected);d.setDate(1);d.setMonth(d.getMonth()+(action==='next'?1:-1));selected=dateKey(d);}else selected=addDays(selected,(action==='next'?1:-1)*(view==='agenda'?30:7));centerTimeline=action==='today';render(action==='previous'?-1:1);void refreshGoogle();}});}
function canMoveEvent(e){return !e.allDay&&(!e.remote||e.endDay===addDays(e.day,1))&&e.endMinute>minutes(e.time)&&e.endMinute-minutes(e.time)<=1440;}
function showMoveUndo(){
 let notice=$('#move-notice');if(!notice){notice=document.createElement('div');notice.id='move-notice';notice.setAttribute('role','status');notice.setAttribute('aria-live','polite');document.body.append(notice);}
 notice.hidden=!moveUndo;if(!moveUndo)return;
 notice.innerHTML=`<div><strong>${moveUndo.action==='resize'?'Durata aggiornata':'Impegno spostato'}</strong><span>${esc(moveUndo.title)} · ${fmt(moveUndo.day,{weekday:'short',day:'numeric',month:'short'})} · ${clock(moveUndo.start)}${moveUndo.action==='resize'?'–'+clock(moveUndo.end):''}</span></div><button id="undo-move" class="soft" ${moveBusy?'disabled':''}>${moveUndo.action==='resize'?'Annulla modifica':'Annulla spostamento'}</button><button id="dismiss-move" class="icon-only" aria-label="Chiudi avviso" ${moveBusy?'disabled':''}>${icon('close')}</button>`;
 $('#undo-move').onclick=()=>void undoMove();$('#dismiss-move').onclick=()=>{moveUndo=null;showMoveUndo();};
}
async function saveMove(e,fromDay,toDay,start,resizedEnd=null){
 if(moveBusy)return;const resizing=resizedEnd!==null,duration=e.endMinute-minutes(e.time),end=resizing?resizedEnd:start+duration,action=resizing?'resize':'move';
 if(!Number.isInteger(end)||end<=start||end>1440)return;
 if(resizing?end===e.endMinute:fromDay===toDay&&start===minutes(e.time))return;
 moveBusy=true;showMoveUndo();
 try{
  const moved={...e,day:toDay,time:clock(start),endMinute:end};
  if(e.remote){
   if(!shared())throw Error('Ricollega Google prima di modificare l’impegno. Nessuna modifica è stata salvata.');
   if(!e.raw?.etag)throw Error('Aggiorna il calendario prima di modificare questo evento.');
   const calendarId=state.calendarId,path=`calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(e.id)}`;
   const zone=Intl.DateTimeFormat().resolvedOptions().timeZone;
   const body={...(!resizing?{start:{dateTime:new Date(`${toDay}T${moved.time}:00`).toISOString(),timeZone:zone}}:{}),end:{dateTime:new Date(`${toDay}T${clock(moved.endMinute)}:00`).toISOString(),timeZone:zone}};
   const result=await googleCalendar.api(path,{method:'PATCH',body,etag:e.raw.etag});
   moveUndo={kind:'google',path,calendarId,etag:result.etag,before:{...(!resizing?{start:e.raw.start}:{}),end:e.raw.end},title:e.title,day:toDay,fromDay,start,end,action};
  }else{
   const current=state.entries.find(x=>x.id===e.id);if(!current||JSON.stringify(presentationEntry(current))!==JSON.stringify(e))throw Error('L’impegno è cambiato. Aggiorna il calendario e riprova.');
   const single=e.repeat!=='NONE';
   const localMoved={...current,day:toDay,time:clock(start),endMinute:end};
   const after=single?[{...current,skipped:[...(current.skipped??[]),fromDay]},{...localMoved,id:crypto.randomUUID(),repeat:'NONE',skipped:[],paidDates:[],paid:paid(current,fromDay)}]:[localMoved];
   commit({...state,entries:[...state.entries.filter(x=>x.id!==e.id),...after]});
   moveUndo={kind:'local',before:[current],after,title:e.title,day:toDay,fromDay,start,end,action};
  }
  selected=toDay;
 }catch(error){toast(error.message);}
 finally{moveBusy=false;render();showMoveUndo();if(shared())void refreshGoogle();resetIdle();}
}
async function undoMove(){
 const undo=moveUndo;if(!undo||moveBusy||eventDrag)return;moveBusy=true;showMoveUndo();
 try{
  if(undo.kind==='google'){
   if(!shared()||state.calendarId!==undo.calendarId)throw Error('Ricollega il calendario originale Google, poi riprova ad annullare.');
   if(!undo.etag)throw Error('Google non ha restituito la versione dell’evento. Usa Modifica per ripristinare l’orario.');
   await googleCalendar.api(undo.path,{method:'PATCH',body:undo.before,etag:undo.etag});
  }else{
   if(undo.after.some(e=>JSON.stringify(state.entries.find(x=>x.id===e.id))!==JSON.stringify(e)))throw Error('L’impegno è stato modificato dopo questa operazione. Annullamento interrotto per conservare le modifiche.');
   commit({...state,entries:[...state.entries.filter(x=>!undo.after.some(e=>e.id===x.id)),...undo.before]});
  }
  selected=undo.fromDay;moveUndo=null;toast(undo.action==='resize'?'Modifica della durata annullata.':'Spostamento annullato.');
 }catch(error){toast(error.message);}
 finally{moveBusy=false;render();showMoveUndo();if(shared())void refreshGoogle();resetIdle();}
}
function bindEventDrag(button){
 const entry=findEntry(button.dataset.entry);if(!entry||!canMoveEvent(entry))return;
 button.addEventListener('lostpointercapture',ev=>{if(ev.target===button&&eventDrag?.button===button&&!button.hasPointerCapture(ev.pointerId))endEventDrag();});
 button.classList.add('movable');button.title='Trascina per spostare · bordo inferiore per la durata';button.draggable=false;
 button.addEventListener('pointerdown',ev=>{
  if(moveBusy||eventDrag||!ev.isPrimary||ev.button!==0||modal.open)return;
  const mode=ev.target.closest('.event-resize-handle')?'resize':'move';
  if(ev.pointerType!=='mouse'&&!ev.target.closest('.event-drag-handle,.event-resize-handle'))return;
  const rect=button.getBoundingClientRect(),shell=button.closest('.week-shell');
  eventDrag={button,entry,mode,resizeOffset:ev.clientY-(button.parentElement.getBoundingClientRect().top+entry.endMinute/60*64),fromDay:button.dataset.day,id:ev.pointerId,x:ev.clientX,y:ev.clientY,originX:ev.clientX,originY:ev.clientY,offset:ev.clientY-rect.top,shell,active:false,target:null,edgeAt:0};
  gridTap=null;resetIdle();
 });
}
function drawEventDrag(){
 const d=eventDrag;if(!d?.active)return;
 const shellRect=d.shell.getBoundingClientRect(),header=d.shell.querySelector('.week-header').getBoundingClientRect(),tracks=[...d.shell.querySelectorAll('[data-track]')];
 const track=tracks.find(t=>{const r=t.getBoundingClientRect();return (d.mode!=='resize'||t.dataset.track===d.fromDay)&&d.x>=Math.max(r.left,shellRect.left+52)&&d.x<Math.min(r.right,shellRect.right);});
 const valid=track&&d.y>=header.bottom&&d.y<shellRect.bottom&&d.x<shellRect.right;
 d.target=null;
 if(valid){
  const resizing=d.mode==='resize',length=d.entry.endMinute-minutes(d.entry.time),y=d.y-track.getBoundingClientRect().top-(resizing?d.resizeOffset:d.offset);
  const start=resizing?minutes(d.entry.time):Math.max(0,Math.min(Math.round(y/64*60/15)*15,Math.floor((1440-length)/15)*15));
  const end=resizing?Math.max(Math.min(start+15,1440),Math.min(1440,Math.round(y/64*60/15)*15)):start+length;
  d.target={day:track.dataset.track,start,end};track.append(d.ghost);d.ghost.style.top=start/60*64+'px';d.ghost.style.height=Math.max(25,(end-start)/60*64-3)+'px';d.ghost.hidden=false;
  d.ghost.innerHTML=`<strong>${clock(start)}–${clock(end)}${resizing?' · '+(end-start)+' min':''}</strong><span>${esc(d.entry.title)}</span>`;
  d.tip.textContent=`${fmt(d.target.day,{weekday:'short',day:'numeric',month:'short'})} · ${clock(start)}–${clock(end)} · ${resizing?'Rilascia per cambiare la durata':'Rilascia per spostare'}`;
 }else{d.ghost.hidden=true;d.tip.textContent=d.mode==='resize'?'Torna sul giorno originale · Esc per annullare':'Torna sulla griglia per spostare · Esc per annullare';}
}
function dragFrame(){
 const d=eventDrag;if(!d?.active)return;
 const r=d.shell.getBoundingClientRect(),header=d.shell.querySelector('.week-header').getBoundingClientRect();
 if(d.y>header.bottom&&d.y<header.bottom+36)d.shell.scrollTop-=8;
 else if(d.y>r.bottom-36&&d.y<r.bottom+20)d.shell.scrollTop+=8;
 const edge=d.mode==='resize'?0:d.x<r.left+76?-1:d.x>r.right-22?1:0;
 if(edge!==d.edge){d.edge=edge;d.edgeAt=performance.now();}
 if(edge&&performance.now()-d.edgeAt>600)d.shell.scrollLeft+=edge*8;
 drawEventDrag();d.frame=requestAnimationFrame(dragFrame);
}
function endEventDrag(){
 const d=eventDrag;if(!d)return;cancelAnimationFrame(d.frame);d.ghost?.remove();d.tip?.remove();d.button.classList.remove('drag-source');d.shell.classList.remove('dragging-events');
 eventDrag=null;if(d.button.hasPointerCapture(d.id))d.button.releasePointerCapture(d.id);if(d.active)suppressDragClickUntil=performance.now()+500;resetIdle();return d;
}
document.addEventListener('pointermove',ev=>{
 const d=eventDrag;if(!d||d.id!==ev.pointerId)return;d.x=ev.clientX;d.y=ev.clientY;
 if(!d.active&&(d.mode==='resize'?Math.abs(d.y-d.originY):Math.hypot(d.x-d.originX,d.y-d.originY))>6){
  d.active=true;gridTap=null;d.button.setPointerCapture(d.id);d.button.classList.add('drag-source');d.shell.classList.add('dragging-events');
  d.ghost=document.createElement('div');d.ghost.className='drag-preview'+(d.mode==='resize'?' resize-preview':'');d.ghost.setAttribute('aria-hidden','true');d.ghost.style.cssText=paint(d.entry);d.shell.querySelector('[data-track]').append(d.ghost);
  d.tip=document.createElement('div');d.tip.id='drag-tip';d.tip.setAttribute('role','status');document.body.append(d.tip);dragFrame();
 }
 if(d.active){ev.preventDefault();drawEventDrag();}
},{passive:false});
document.addEventListener('pointerup',ev=>{const d=eventDrag;if(!d||d.id!==ev.pointerId)return;if(d.active){ev.preventDefault();drawEventDrag();}const ended=endEventDrag();if(ended.active&&ended.target)void saveMove(ended.entry,ended.fromDay,ended.target.day,ended.target.start,ended.mode==='resize'?ended.target.end:null);});
document.addEventListener('pointercancel',ev=>{if(eventDrag?.id===ev.pointerId)endEventDrag();});
document.addEventListener('pointerdown',ev=>{if(!ev.isPrimary)endEventDrag();},true);
document.addEventListener('keydown',ev=>{if(ev.key==='Escape'&&eventDrag){ev.preventDefault();endEventDrag();}},true);
document.addEventListener('click',ev=>{if(performance.now()<suppressDragClickUntil&&ev.target.closest('.event,.day-track')){ev.preventDefault();ev.stopImmediatePropagation();}},true);
window.addEventListener('blur',endEventDrag);
function resetIdle(){clearTimeout(idleTimer);if($('#screensaver').hidden&&!modal.open&&!eventDrag&&!moveBusy&&!document.hidden)idleTimer=setTimeout(showScreen,120000);}
function screenWhen(e){const day=e.occurrence===today()?'Oggi':e.occurrence===addDays(today(),1)?'Domani':fmt(e.occurrence,{weekday:'short',day:'numeric'});return `${day} · ${e.allDay?'Tutto il giorno':clock(e.start)+'–'+clock(e.finish)}`;}
function screenEvent(e,extra=''){return `<article class="screen-event ${extra}" style="${paint(e)}"><span class="screen-event-icon">${icon(eventIcon(e.title,e.category))}</span><div><span class="screen-event-time">${screenWhen(e)}</span><h3>${esc(e.title)}</h3><span class="screen-event-owner">${esc(ownerName(e))}${e.location?' · '+esc(e.location):''}</span></div></article>`;}
function showScreen(){
 if(modal.open||document.hidden||eventDrag||moveBusy)return;
 const screen=$('#screensaver'),entering=screen.hidden,now=new Date(),minute=now.getHours()*60+now.getMinutes(),events=[];
 for(let i=0;i<8;i++){const day=addDays(today(),i);events.push(...itemsFor(day,false).filter(e=>(i>0||e.allDay||e.finish>minute)&&!(e.category==='PAYMENT'&&paid(e,day))));}
 events.sort((a,b)=>a.occurrence.localeCompare(b.occurrence)||Number(b.allDay)-Number(a.allDay)||a.start-b.start||a.title.localeCompare(b.title));
 const active=events.filter(e=>!e.allDay&&e.occurrence===today()&&e.start<=minute&&e.finish>minute),next=events.find(e=>!e.allDay&&(e.occurrence>today()||e.start>minute));
 const countdown=next?Math.ceil((new Date(`${next.occurrence}T${clock(next.start)}:00`)-now)/60000):0;
 const until=next?.occurrence===today()?countdown<60?`Tra ${countdown} min`:`Tra ${Math.floor(countdown/60)} h${countdown%60?' '+countdown%60+' min':''}`:next?screenWhen(next).split(' · ')[0]:'';
 const together=events.filter(e=>e.owner===0).slice(0,2),due=events.filter(e=>['PAYMENT','DEADLINE'].includes(e.category)).slice(0,2);
 const person=i=>{const list=events.filter(e=>e.owner===i).slice(0,2);return `<section class="screen-person" data-screen-owner="${i}"><header><span class="screen-avatar">${esc(state.names[i]?.slice(0,1).toUpperCase())}</span><h2>${esc(state.names[i])}</h2><span class="screen-person-label">La tua agenda</span></header><div class="screen-person-events">${list.length?list.map(e=>screenEvent(e)).join(''):'<p class="screen-empty">Spazio per quello che ti va.<span>Nessun impegno nei prossimi giorni.</span></p>'}</div></section>`;};
 screen.className=now.getHours()>=22||now.getHours()<7?'night':'';
 const drift=[[0,0],[4,-3],[-4,3],[3,4]][now.getMinutes()%4];screen.style.setProperty('--screen-drift-x',drift[0]+'px');screen.style.setProperty('--screen-drift-y',drift[1]+'px');
 const status=shared()?syncError?'Aggiornamenti in pausa':syncing?'Aggiornamento…':'Google collegato':state.calendarId?'Google da ricollegare':'Agenda locale';
 screen.innerHTML=`<div class="screen-layout"><header class="screen-top"><span class="screen-brand">${icon('calendar')} Agenda di casa</span><span class="screen-connection ${!shared()&&state.calendarId||syncError?'paused':''}"><i></i>${status}</span></header><div class="screen-hero"><section class="screen-clock"><span class="screen-greeting">${now.getHours()<12?'Buongiorno':now.getHours()<18?'Buon pomeriggio':'Buonasera'}, casa.</span><div class="screen-time">${clock(minute)}</div><div class="screen-date">${fmt(today(),{weekday:'long',day:'numeric',month:'long'})}</div></section><section class="screen-focus"><div class="screen-now"><div class="screen-section-heading"><span class="screen-live-dot"></span><span>Adesso</span>${active.length?`<small>${active.length} in corso</small>`:''}</div>${active.length?active.slice(0,2).map(e=>screenEvent(e,'is-current')).join(''):'<div class="screen-breath"><span>Un momento di calma.</span><p>Nessun impegno in corso.</p></div>'}${active.length>2?`<p class="screen-overflow">+ ${active.length-2} altri impegni in corso</p>`:''}</div><div class="screen-up-next"><div class="screen-section-heading"><span>A seguire</span>${next?`<small>${until}</small>`:''}</div>${next?screenEvent(next):'<p class="screen-free">Il prossimo momento è tutto da scrivere.</p>'}</div></section></div><div class="screen-people">${person(1)}${person(2)}</div>${together.length?`<section class="screen-together"><div class="screen-together-label">${icon('home')}<span>Insieme</span></div><div class="screen-together-events">${together.map(e=>screenEvent(e)).join('')}</div></section>`:''}<footer class="screen-bottom">${due.length?`<div class="screen-deadlines">${icon('flag')}<span>Da ricordare</span>${due.map(e=>`<span class="screen-deadline" style="${paint(e)}">${esc(e.title)} <small>· ${e.occurrence===today()?'oggi':fmt(e.occurrence,{day:'numeric',month:'short'})}</small></span>`).join('')}</div>`:'<span class="screen-bottom-note">Il vostro tempo, nello stesso posto.</span>'}<span class="screen-hint">${icon('next')} Tocca per aprire la settimana</span></footer></div>`;
 screen.hidden=false;
 if(entering){if(!reduceMotion())screen.animate([{opacity:0},{opacity:1}],{duration:380,easing:'ease-out'});clearTimeout(idleTimer);screen.focus({preventScroll:true});if(shared())void refreshGoogle();}
}
function closeScreen(){if($('#screensaver').hidden)return;$('#screensaver').hidden=true;view='week';selected=today();query='';centerTimeline=true;render();void refreshGoogle();resetIdle();}
$('#screensaver').onclick=closeScreen;$('#screensaver').onkeydown=e=>{if(['Enter',' ','Escape'].includes(e.key)){e.preventDefault();closeScreen();}};
['pointerdown','keydown','wheel','touchstart'].forEach(event=>document.addEventListener(event,resetIdle,{passive:true}));
window.addEventListener('pagehide',persistDraft);
document.addEventListener('pointerdown',e=>{if(!e.isPrimary)gridTap=null;},true);
document.addEventListener('visibilitychange',()=>{if(document.hidden){persistDraft();endEventDrag();}resetIdle();if(!document.hidden){updateNow();if(shared())void refreshGoogle();}});
setInterval(()=>{updateNow();if(!$('#screensaver').hidden)showScreen();},60000);
setInterval(()=>{if(!document.hidden)checkLocalReminders();if(!document.hidden&&sessionStamp!==sessionKey())render();if(!document.hidden&&navigator.onLine&&!modal.open&&!eventDrag&&!moveBusy&&!syncing&&shared()&&Date.now()>=nextAutoSync)void refreshGoogle();},1000);
window.addEventListener('online',()=>{nextAutoSync=0;if(!document.hidden&&!syncing&&shared())void refreshGoogle();});
void family.startFamily(info=>{if(!googleCalendar.connected()&&[1,2].includes(info.owner)&&state.currentOwner!==info.owner){try{commit({...state,currentOwner:info.owner});}catch{}}if(['board','shopping'].includes(view))render();});
render();resetIdle();if(draftList().length)recoverDrafts();if(state.calendarId)void googleCalendar.prepareGoogle().catch(()=>{});
let swRegistration;
async function publishedAppVersion(){
 if(!navigator.onLine)throw Error('Sei offline.');
 if(swRegistration)void swRegistration.update().catch(()=>{});
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
 try{const response=await fetch('./index.html?check='+Date.now(),{cache:'no-store',signal:controller.signal});if(!response.ok)throw Error('Verifica non disponibile. Riprova.');const version=Number((await response.text()).match(/app\.js\?v=(\d+)/)?.[1]);if(!version)throw Error('Versione non riconosciuta. Riprova.');return version;}finally{clearTimeout(timer);}
}
function showAppUpdate(version,worker=swRegistration?.waiting){
 if(version<=APP_VERSION||document.querySelector('#app-update-banner'))return;
 const banner=document.createElement('aside');banner.id='app-update-banner';banner.className='app-update-banner';banner.setAttribute('aria-label','Aggiornamento app');banner.innerHTML='<span>Nuova versione v'+version+' disponibile</span><button>Apri la nuova versione</button>';document.body.append(banner);
 banner.querySelector('button').onclick=()=>{if(modal.open||shoppingDraft.trim()){toast('Salva o chiudi ciò che stai scrivendo, poi riapri la nuova versione.');return;}(swRegistration?.waiting??worker)?.postMessage({type:'ACTIVATE_UPDATE'});location.replace('./?v='+version);};
}
async function offerAppUpdate(worker){if(!worker)return;try{showAppUpdate(await publishedAppVersion(),worker);}catch{}}

async function checkAppUpdate(){
 const b=$('#check-app-update');b.disabled=true;b.textContent='Verifica in corso…';
 try{if(!navigator.onLine)throw Error('Collegati a Internet per verificare.');const version=await publishedAppVersion();if(version>APP_VERSION){b.textContent='Apri versione '+version;b.disabled=false;b.onclick=()=>{if(shoppingDraft.trim()){toast('Completa prima il prodotto che stai scrivendo.');return;}location.replace('./?v='+version);};}else{b.textContent='App aggiornata · v'+APP_VERSION;b.disabled=false;}}
 catch(e){b.disabled=false;b.textContent='Riprova verifica aggiornamenti';toast(e.message);}
}
if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(reg=>{swRegistration=reg;if(reg.waiting)offerAppUpdate(reg.waiting);reg.addEventListener('updatefound',()=>{const worker=reg.installing;worker?.addEventListener('statechange',()=>{if(worker.state==='installed'&&navigator.serviceWorker.controller)offerAppUpdate(worker);});});void reg.update().catch(()=>{});}).catch(()=>{});

// Keep the app at its intended scale without disabling native timeline scrolling.
for(const name of ['gesturestart','gesturechange'])document.addEventListener(name,e=>e.preventDefault(),{passive:false});
for(const name of ['touchstart','touchmove'])document.addEventListener(name,e=>{if(e.touches.length>1)e.preventDefault();},{passive:false});
document.addEventListener('wheel',e=>{if(e.ctrlKey||e.metaKey)e.preventDefault();},{passive:false});
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&['+','-','=','0'].includes(e.key))e.preventDefault();});

function familyBanner(quiet=false){
 const info=family.familyState(),ready=family.familyReady(),labels={loading:'Connessione allo spazio Famiglia…',signedout:'Bacheca e spesa, insieme.',ready:'Tutto aggiornato',syncing:'Sincronizzazione…',offline:'Offline · modifiche salvate su questo dispositivo',reconnecting:'Ricollegamento in corso…',error:'Sincronizzazione in pausa'};
 return `${quiet&&ready?((info.error||info.pending||info.phase!=='ready')?`<p class="small muted" role="status">${esc(info.error||labels[info.phase]||'Modifiche in attesa')}${info.pending?' · '+info.pending+' modifiche in attesa':''}</p>`:''):`<div class="family-banner ${ready?'connected':''}"><span class="family-symbol">${icon('home')}</span><div><strong>${labels[info.phase]??'Spazio Famiglia'}</strong><p>${ready?`${esc(state.names[info.owner]??'Famiglia')} · ${info.pending?info.pending+' modifiche in attesa':'Spazio privato condiviso'}${info.error?' · '+esc(info.error):''}`:esc(info.error||'Accedi con Google per condividere note e lista della spesa tra i vostri dispositivi.')}</p></div><div class="family-banner-actions">${ready?'<button data-family-refresh aria-label="Aggiorna bacheca e spesa">'+icon('refresh')+'</button><button data-family-logout>Esci</button>':'<button class="soft" data-family-login>Accedi con Google</button>'}</div></div>`}${info.conflicts.length?`<button class="family-conflict" data-family-conflicts>${icon('flag')} ${info.conflicts.length} ${info.conflicts.length===1?'modifica da confrontare':'modifiche da confrontare'} · Risolvi</button>`:''}${familyUndo?'<div class="family-undo" role="status">Voce rimossa <button data-family-undo>Annulla rimozione</button><button data-family-dismiss aria-label="Chiudi avviso rimozione">'+icon('close')+'</button></div>':''}`;
}
function sharedNotesHTML(){const notes=family.familyItems().filter(n=>n.kind==='note'&&!n.deleted);return `<section class="shared-notes"><header class="shared-heading"><div><span class="eyebrow">Spazio Famiglia</span><h3>La vostra bacheca</h3></div><button class="soft" data-family-new="note" ${family.familyReady()?'':'disabled'}>${icon('plus')} Nota condivisa</button></header><div class="notes-grid">${notes.map(n=>`<article class="note-card ${n.done?'done':''}"><span class="avatar">${esc(state.names[n.owner]??state.names[0])}</span>${n.pending?'<span class="pending-dot" title="Modifica in attesa">In attesa</span>':''}<h3>${esc(n.title)}</h3><p>${esc(n.details)}</p><div class="note-actions"><label><input type="checkbox" data-family-done="${n.id}" ${n.done?'checked':''} ${n.conflict?'disabled':''}> Completata</label><button data-family-edit="${n.id}">${icon('board')} Modifica</button></div></article>`).join('')}</div>${family.familyReady()&&!notes.length?'<p class="family-empty">Le idee di casa, nello stesso posto. Aggiungi la prima nota condivisa.</p>':''}</section>`;}
function shoppingHTML(){
 const products=family.familyItems().filter(n=>n.kind==='shopping'),favorites=products.filter(n=>n.favorite).sort((a,b)=>a.title.localeCompare(b.title,'it')),all=products.filter(n=>!n.deleted),todo=all.filter(n=>!n.done),done=all.filter(n=>n.done),groups=[...new Set(todo.map(n=>n.section||'Da comprare'))].sort();
 const row=n=>`<article class="shopping-row ${n.done?'bought':''}"><label><input type="checkbox" data-family-done="${n.id}" ${n.done?'checked':''} ${n.conflict?'disabled':''}><span><strong>${esc(n.title)}</strong>${n.details?`<small>${esc(n.details)}</small>`:''}${n.pending?'<small class="pending-dot">In attesa</small>':''}</span></label><button class="favorite-toggle ${n.favorite?'selected':''}" data-family-favorite="${n.id}" aria-pressed="${!!n.favorite}" aria-label="${n.favorite?'Togli':'Salva'} ${esc(n.title)} ${n.favorite?'dai':'nei'} preferiti" ${n.conflict?'disabled':''}>${icon('star')}</button><button data-family-edit="${n.id}" aria-label="Modifica ${esc(n.title)}">${icon('board')}</button><button data-family-remove="${n.id}" aria-label="Rimuovi ${esc(n.title)}">${icon('trash')}</button></article>`;
 return `<section class="toolbar"><div class="period-title period"><div><h2>La spesa di casa</h2><p>Una lista, due persone. Tutto quello che serve.</p></div></div><span class="shopping-count">${todo.length} da comprare</span></section><section class="content-scroll shopping-shell">${familyBanner(true)}<form id="shopping-quick" class="shopping-quick"><label class="field">Cosa manca?<input id="shopping-title" name="title" type="text" placeholder="Latte, pane, caffè…" value="${esc(shoppingDraft)}" maxlength="180" required ${family.familyReady()?'':'disabled'}></label><button class="primary" ${family.familyReady()?'':'disabled'}>${icon('plus')} Aggiungi</button></form><section class="shopping-favorites" aria-label="Prodotti preferiti"><header><span class="eyebrow">${icon('star')} I vostri preferiti</span><small>${favorites.length?'Un tocco per aggiungerli':'Salva i prodotti che comprate spesso'}</small></header>${favorites.length?`<div class="favorite-products">${favorites.map(n=>{const inList=!n.deleted&&!n.done;return `<div class="favorite-product"><button data-favorite-add="${n.id}" ${inList||n.conflict?'disabled':''} aria-label="${inList?'Già in lista:':'Aggiungi dai preferiti:'} ${esc(n.title)}">${icon(inList?'check':'plus')}<span>${esc(n.title)}</span></button><button data-family-favorite="${n.id}" aria-label="Togli ${esc(n.title)} dai preferiti" ${n.conflict?'disabled':''}>${icon('close')}</button></div>`;}).join('')}</div>`:'<p>Tocca la stella accanto a un prodotto. Lo ritroverete qui, anche dopo averlo acquistato.</p>'}</section><div class="shopping-list">${groups.map(group=>`<section class="shopping-group"><h3>${esc(group)}</h3>${todo.filter(n=>(n.section||'Da comprare')===group).map(row).join('')}</section>`).join('')}${family.familyReady()&&!todo.length?`<div class="empty">${icon('cart')}<h3>${done.length?'Tutto preso.':'La lista è pronta per voi.'}</h3><p>${done.length?'Potete aggiungere quello che manca.':'Aggiungi un prodotto: comparirà anche sugli altri dispositivi collegati.'}</p></div>`:''}${done.length?`<details class="shopping-completed"><summary>Acquistati (${done.length})</summary>${done.map(row).join('')}</details>`:''}</div></section>`;
}
function editFamilyItem(id,kind='note'){
 const item=family.familyItems().find(n=>n.id===id)??{kind,title:'',details:'',owner:kind==='note'?(family.familyState().owner??defaultOwner()):0,section:''};
 if(!family.familyReady()){toast('Accedi allo spazio Famiglia.');return;}
 openModal(id?'Modifica '+(item.kind==='note'?'nota condivisa':'prodotto'):item.kind==='note'?'Nuova nota condivisa':'Nuovo prodotto',`<form id="family-item-form">${input('Titolo','title',item.title,'text','required maxlength="180"')}<label class="field">${item.kind==='note'?'Dettagli':'Quantità o nota'}<textarea name="details" maxlength="10000" rows="3">${esc(item.details)}</textarea></label>${item.kind==='shopping'?input('Reparto o negozio','section',item.section??'','text','maxlength="60" placeholder="Frutta, dispensa, farmacia…"'):''}<label class="field">Per chi<select name="owner">${state.names.map((name,i)=>`<option value="${i}" ${item.owner===i?'selected':''}>${esc(name)}</option>`).join('')}</select></label><p class="small muted">Condiviso nello spazio Famiglia. Senza connessione, la modifica resta in attesa su questo dispositivo.</p><p id="family-form-error" class="error" role="alert"></p><div class="modal-actions">${id?'<button type="button" class="danger" id="family-delete">Rimuovi</button>':''}<button type="button" data-action="close">Annulla</button><button class="primary">Salva</button></div></form>`,item.kind==='shopping'?'cart':'board');
 const form=$('#family-item-form');form.onsubmit=ev=>{ev.preventDefault();try{const f=form.elements;family.changeFamily(id??crypto.randomUUID(),{kind:item.kind,title:f.title.value.trim(),details:f.details.value.trim(),owner:Number(f.owner.value),section:f.section?.value.trim()??''});modal.close();render();toast('Salvato nello spazio Famiglia.');}catch(e){$('#family-form-error').textContent=e.message;}};if($('#family-delete'))$('#family-delete').onclick=()=>{try{removeFamily(id);modal.close();}catch(e){$('#family-form-error').textContent=e.message;}};
}
function removeFamily(id){family.changeFamily(id,{deleted:true});familyUndo=id;render();}
function familyConflicts(){const info=family.familyState();openModal('Confronta le modifiche',`<p>La stessa voce è stata modificata su due dispositivi. Scegli quale versione conservare.</p>${info.conflicts.map(c=>`<article class="family-conflict-card"><h3>${esc(c.local?.title??'Voce')}</h3><div><strong>La tua versione</strong><p>${esc(c.local?.details||c.local?.title||'')} · ${c.local?.deleted?'Rimossa':c.local?.done?'Completata':'Da fare'}</p><strong>Versione condivisa</strong><p>${esc(c.remote?.title??'Non presente')}${c.remote?.details?' · '+esc(c.remote.details):''} · ${c.remote?.deleted?'Rimossa':c.remote?.done?'Completata':'Da fare'}</p></div><div class="modal-actions"><button data-family-resolve="remote" data-id="${c.id}">Usa versione condivisa</button><button class="soft" data-family-resolve="local" data-id="${c.id}">Mantieni la mia versione</button></div></article>`).join('')}`,'board');modal.querySelectorAll('[data-family-resolve]').forEach(b=>b.onclick=()=>{try{family.resolveFamily(b.dataset.id,b.dataset.familyResolve);if(family.familyState().conflicts.length)familyConflicts();else modal.close();render();}catch(e){toast(e.message);}});}
function bindFamilyUI(){
 app.querySelectorAll('[data-family-login]').forEach(b=>b.onclick=familyLoginDialog);
 app.querySelectorAll('[data-family-logout]').forEach(b=>b.onclick=()=>{const info=family.familyState();if(info.pending&&!confirm('Ci sono modifiche in attesa: resteranno su questo dispositivo per il prossimo accesso con lo stesso account. Uscire?'))return;familyUndo=null;void family.disconnectFamily().catch(e=>toast(e.message));});
 app.querySelectorAll('[data-family-refresh]').forEach(b=>b.onclick=()=>void refreshManually());
 app.querySelectorAll('[data-family-new]').forEach(b=>b.onclick=()=>editFamilyItem(null,b.dataset.familyNew));
 app.querySelectorAll('[data-family-edit]').forEach(b=>b.onclick=()=>editFamilyItem(b.dataset.familyEdit));
 app.querySelectorAll('[data-family-favorite]').forEach(b=>b.onclick=()=>{try{const item=family.familyItems().find(n=>n.id===b.dataset.familyFavorite);family.changeFamily(item.id,{favorite:!item.favorite});toast(item.favorite?'Prodotto tolto dai preferiti.':'Prodotto salvato nei vostri preferiti.');}catch(e){toast(e.message);}});
 app.querySelectorAll('[data-favorite-add]').forEach(b=>b.onclick=()=>{try{const item=family.familyItems().find(n=>n.id===b.dataset.favoriteAdd);if(!item||(!item.done&&!item.deleted))return;const duplicate=family.familyItems().some(n=>n.kind==='shopping'&&!n.done&&!n.deleted&&n.id!==item.id&&n.title.trim().toLocaleLowerCase('it')===item.title.trim().toLocaleLowerCase('it'));if(duplicate){toast('Questo prodotto è già nella lista.');return;}family.changeFamily(item.id,{done:false,deleted:false});toast(item.title+' aggiunto alla lista.');}catch(e){toast(e.message);}});
 app.querySelectorAll('[data-family-done]').forEach(b=>b.onchange=()=>{try{family.changeFamily(b.dataset.familyDone,{done:b.checked});}catch(e){b.checked=!b.checked;toast(e.message);}});
 app.querySelectorAll('[data-family-remove]').forEach(b=>b.onclick=()=>{try{removeFamily(b.dataset.familyRemove);}catch(e){toast(e.message);}});
 app.querySelectorAll('[data-family-conflicts]').forEach(b=>b.onclick=familyConflicts);
 app.querySelectorAll('[data-family-undo]').forEach(b=>b.onclick=()=>{try{family.changeFamily(familyUndo,{deleted:false});familyUndo=null;render();}catch(e){toast(e.message);}});
 app.querySelectorAll('[data-family-dismiss]').forEach(b=>b.onclick=()=>{familyUndo=null;render();});
 app.querySelectorAll('[data-share-note]').forEach(b=>b.onclick=()=>{try{const n=state.notes.find(n=>n.id===b.dataset.shareNote);if(!n||!confirm('Condividere questa nota con l’altra persona? La copia locale viene conservata.'))return;const key='agenda.casa.family.imports.v1',imports=JSON.parse(localStorage.getItem(key)||'{}'),id=imports[n.id]??crypto.randomUUID();localStorage.setItem(key,JSON.stringify({...imports,[n.id]:id}));if(family.familyItems().some(x=>x.id===id)){toast('Questa nota è già stata condivisa.');return;}family.changeFamily(id,{kind:'note',title:n.title,details:n.details,owner:n.owner,done:!!n.done});toast('Nota condivisa. Copia locale conservata.');}catch(e){toast(e.message);}});
 const quick=$('#shopping-quick');if(quick){$('#shopping-title').oninput=e=>shoppingDraft=e.target.value;quick.onsubmit=e=>{e.preventDefault();try{family.changeFamily(crypto.randomUUID(),{kind:'shopping',title:shoppingDraft.trim(),owner:0,done:false});shoppingDraft='';render();$('#shopping-title')?.focus();}catch(error){toast(error.message);}};}
}
async function familyLoginDialog(){
 openModal('Accedi allo spazio Famiglia','<p>Usa il tuo account Google per aprire bacheca e spesa condivise. L’accesso rimane memorizzato su questo dispositivo; puoi uscire dallo spazio Famiglia in qualsiasi momento.</p><div id="family-google-button" style="min-height:44px"></div><p id="family-login-error" class="error" role="alert"></p>','home');
 try{
  await googleCalendar.prepareGoogle();if(!$('#family-google-button'))return;
  const nonce=crypto.randomUUID()+crypto.randomUUID(),hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(nonce)),hashedNonce=[...new Uint8Array(hash)].map(x=>x.toString(16).padStart(2,'0')).join('');
  google.accounts.id.initialize({client_id:GOOGLE_CLIENT_ID,nonce:hashedNonce,auto_select:false,callback:async response=>{try{await family.connectFamily(response.credential,nonce);if($('#family-google-button'))modal.close();render();toast('Spazio Famiglia collegato.');}catch(e){if($('#family-login-error'))$('#family-login-error').textContent=e.message;else toast(e.message);}}});
  google.accounts.id.renderButton($('#family-google-button'),{theme:'filled_black',size:'large',text:'signin_with',shape:'pill',width:Math.max(200,Math.min(320,innerWidth-80)),locale:'it'});
 }catch(e){if($('#family-login-error'))$('#family-login-error').textContent=e.message;}
}

