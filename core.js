import {findActivity} from './activities.js?v=27';
export {activityCatalog} from './activities.js?v=27';
export const categories={
 DINNER:{label:'Cena',full:'Cena',icon:'food',color:'#ffb79b',bg:'#63392f'},
 HEALTH:{label:'Salute',full:'Salute',icon:'health',color:'#c8adff',bg:'#463264'},
 SPORT:{label:'Sport',full:'Sport',icon:'fitness',color:'#90cef8',bg:'#214b68'},
 HOME:{label:'Faccende di casa',full:'Faccende di casa',icon:'home',color:'#90e0b0',bg:'#25543b'},
 WORK:{label:'Lavoro',full:'Lavoro',icon:'work',color:'#b4bfff',bg:'#303c69'},
 AUTO:{label:'Auto e manutenzione',full:'Auto e manutenzione',icon:'car',color:'#ffb25f',bg:'#593a1e'},
 LEISURE:{label:'Tempo libero',full:'Tempo libero',icon:'star',color:'#f2a6ca',bg:'#4c2942'},
 TUTORING:{label:'Ripetizioni',full:'Ripetizioni',icon:'tutoring',color:'#f5a9da',bg:'#49263f'},
 PAYMENT:{label:'Pagamenti',full:'Pagamenti',icon:'card',color:'#f1d58a',bg:'#40371f'},
 DEADLINE:{label:'Scadenze',full:'Scadenze',icon:'flag',color:'#9bdce3',bg:'#203c41'},
 OTHER:{label:'Altro',full:'Altro',icon:'other',color:'#d2cadf',bg:'#34303f'},
 OUT:{label:'Fuori casa',full:'Impegni esterni · precedente',icon:'out',color:'#adc6ff',bg:'#233450',legacy:true},
};
export const repeatRules={NONE:'',WEEKLY:'FREQ=WEEKLY',MONTHLY:'FREQ=MONTHLY',YEARLY:'FREQ=YEARLY',BIENNIAL:'FREQ=YEARLY;INTERVAL=2'};
export const repeats={NONE:'Mai',WEEKLY:'Ogni settimana',MONTHLY:'Ogni mese',YEARLY:'Ogni anno',BIENNIAL:'Ogni due anni'};
export const normalize=s=>String(s??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const categoryRules=[
 ['TUTORING',/\b(?:ripetizioni|ripetizione|tutoraggio|aiuto compiti|lezion[ei] privat[ae])\b/],
 ['HEALTH',/\b(?:dentista|odontoiatra|pulizia denti|medico|medica|visita|visite|esami|analisi|ospedale|fisioterapia|terapia|vaccino|controllo medico)\b/],
 ['SPORT',/\b(?:sport|palestra|allenamento|fitness|yoga|pilates|corsa|correre|nuoto|piscina|tennis|calcio|padel|bicicletta|bici|calcetto|trekking)\b/],
 ['DINNER',/\b(?:cena|cene|ristorante|pizzeria|pizza)\b/],
 ['HOME',/\b(?:pulizia|pulizie|pulire|riordinare|riordino|bucato|lavatrice|stirare|lavastoviglie|rifiuti|spesa|supermercato|idraulico|elettricista|caldaia|faccende)\b/],
 ['AUTO',/\b(?:auto|automobile|macchina|revisione|tagliando|gommista|meccanico|officina|pneumatici|carrozziere|cambio gomme|autolavaggio|bollo|rca|manutenzione|riparazione|riparare)\b/],
 ['WORK',/\b(?:lavoro|ufficio|riunione|riunioni|meeting|call|colloquio|conferenza|smart working|turno|trasferta|cliente|clienti)\b/]
];
export function resolveCategory(title,saved='OTHER',source){
 const known=Object.hasOwn(categories,saved);
 if(known&&!(saved==='LEISURE'&&!source)&&source!=='auto'&&!categories[saved].legacy&&(saved!=='OTHER'||source==='manual'))return saved;
 const text=normalize(title).replace(/[^\p{L}\p{N}]+/gu,' ');
 return categoryRules.find(([,rule])=>rule.test(text))?.[0]??findActivity(title)?.category??(/\btempo libero\b/.test(text)?'LEISURE':null)??(known&&categories[saved].legacy?saved:'OTHER');
}
const rules=[
 ['tutoring','ripetizioni|ripetizione|tutor|tutoraggio|aiuto compiti|lezione privata|lezioni private'],
 ['tooth','dentista|dentisti|dentale|dentali|odontoiatra|pulizia denti'],
 ['car','auto|automobile|macchina|gommista|pneumatici|carrozziere|meccanico|tagliando|revisione|officina|cambio gomme|autolavaggio|benzina|bollo|rca|parcheggio'],
 ['pet','veterinario|veterinaria|cane|cani|gatto|gatti|toelettatura'],
 ['cake','compleanno|compleanni|anniversario|anniversari|torta'],
 ['cart','spesa|supermercato|alimentari|shopping|mercato'],
 ['fitness','palestra|allenamento|fitness|yoga|pilates|corsa|nuoto|piscina|tennis|calcio|padel|bicicletta'],
 ['health','medico|medica|visita|visite|esami|analisi|farmacia|ospedale|fisioterapia|terapia|vaccino'],
 ['plane','volo|voli|aeroporto|aereo|viaggio|viaggi|vacanza|vacanze|partenza'],
 ['food','cena|cene|pranzo|pranzi|colazione|ristorante|pizzeria|pizza|aperitivo|cucinare'],
 ['clean','pulizia|pulizie|pulire|riordinare|riordino|bucato|lavatrice|stirare|lavastoviglie|rifiuti'],
 ['tools','idraulico|elettricista|manutenzione|riparazione|riparare|caldaia|montaggio'],
 ['book','corso|corsi|lezione|lezioni|studio|studiare|biblioteca|universita|esame'],
 ['work','lavoro|ufficio|riunione|riunioni|meeting|call|colloquio|conferenza'],
 ['bill','bolletta|bollette|fattura|fatture|affitto|mutuo|tari|imu|f24|utenze'],
 ['card','pagamento|pagamenti|pagare|assicurazione|rata|abbonamento|rinnovo']
].map(([icon,words])=>({icon,regex:new RegExp(`\\b(?:${words})\\b`)}));
export function eventIcon(title,category='OTHER'){return findActivity(title)?.icon??rules.find(r=>r.regex.test(normalize(title).replace(/[^\p{L}\p{N}]+/gu,' ')))?.icon??categories[category]?.icon??'other';}
export function dateKey(d=new Date()){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
export const parseDay=s=>new Date(`${s}T12:00:00`);
export function addDays(s,n){const d=parseDay(s);d.setDate(d.getDate()+n);return dateKey(d);}
export function monday(s){const d=parseDay(s);return addDays(s,-((d.getDay()+6)%7));}
export const minutes=s=>{const [h,m]=s.split(':').map(Number);return h*60+m;};
export const clock=m=>`${String(Math.floor(m/60)).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`;
export const money=c=>new Intl.NumberFormat('it-IT',{style:'currency',currency:'EUR'}).format(c/100);
export function cents(value){if(value==='')return null;if(!/^\d{1,9}([,.]\d{1,2})?$/.test(value))throw Error('Inserisci un importo valido, ad esempio 120,50.');const [eu,cent='']=value.replace(',','.').split('.');return Number(eu)*100+Number(cent.padEnd(2,'0'));}
export function occurs(e,day){
 if(!e.day||day<e.day||(e.skipped??[]).includes(day))return false;
 if(e.remote){return day>=e.day&&day<(e.endDay??addDays(e.day,1));}
 if(day===e.day)return true;
 const a=parseDay(e.day),b=parseDay(day);
 switch(e.repeat){case 'WEEKLY':return a.getDay()===b.getDay();case 'MONTHLY':return a.getDate()===b.getDate();case 'YEARLY':return e.day.slice(5)===day.slice(5);case 'BIENNIAL':return e.day.slice(5)===day.slice(5)&&(b.getFullYear()-a.getFullYear())%2===0;default:return false;}
}
export function onDay(e,day){return {...e,occurrence:day,start:e.remote&&day>e.day?0:minutes(e.time),finish:e.durationUnspecified?Math.min(minutes(e.time)+1,1440):e.remote&&day<addDays(e.endDay,-1)?1440:e.endMinute};}
export function layout(events){
 const sorted=events.slice().sort((a,b)=>a.start-b.start||a.finish-b.finish);const result=[];
 let group=[],end=-1;
 const flush=()=>{const lanes=[];for(const e of group){let lane=lanes.findIndex(x=>x<=e.start);if(lane<0)lane=lanes.length;lanes[lane]=e.finish;result.push({...e,lane});}const count=lanes.length;for(let i=result.length-group.length;i<result.length;i++)result[i].lanes=count;group=[];};
 for(const e of sorted){if(group.length&&e.start>=end)flush();group.push(e);end=Math.max(group.length===1?-1:end,e.finish);}if(group.length)flush();return result;
}
export function fromGoogle(g){
 const shared=g.extendedProperties?.shared??{};const start=g.start.dateTime?new Date(g.start.dateTime):null;const end=g.end.dateTime?new Date(g.end.dateTime):null;
 const categorySource=shared.agendaCategorySource??(shared.agendaCategory&&shared.agendaCategory!=='OTHER'&&Object.hasOwn(categories,shared.agendaCategory)&&!categories[shared.agendaCategory].legacy&&shared.agendaCategory!=='LEISURE'?'manual':'auto');
 const day=g.start.date??dateKey(start);let endDay=g.end.date??dateKey(end);
 let endMinute=end?end.getHours()*60+end.getMinutes():1440;
 if(end&&endMinute>0)endDay=addDays(endDay,1);
 if(endDay<=day)endDay=addDays(day,1);
 return {id:g.id,title:g.summary||'Senza titolo',details:g.description||'',location:g.location||'',day,endDay,time:start?clock(start.getHours()*60+start.getMinutes()):'00:00',endMinute:endMinute||1440,durationUnspecified:g.endTimeUnspecified===true||shared.agendaDurationUnspecified==='true',allDay:!!g.start.date,category:resolveCategory(g.summary,shared.agendaCategory,categorySource),categorySource,owner:['0','1','2'].includes(shared.agendaOwner)?Number(shared.agendaOwner):0,amountCents:shared.agendaAmount&&/^\d+$/.test(shared.agendaAmount)?Number(shared.agendaAmount):null,paid:shared.agendaPaid==='true',repeat:'NONE',reminder:reminderFromGoogle(g.reminders),remote:true,recurring:!!g.recurringEventId,raw:g};
}
export function toGoogle(e,previous=null){
 const start=e.allDay?{date:e.day}:{dateTime:new Date(`${e.day}T${e.time}:00`).toISOString(),timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone};
 const compatibilityEnd=e.durationUnspecified?Math.min(minutes(e.time)+1,1440):e.endMinute;
 const end=e.allDay?{date:addDays(e.day,1)}:{dateTime:new Date(`${e.day}T${clock(compatibilityEnd)}:00`).toISOString(),timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone};
 const body={summary:e.title,description:e.details,location:e.location,start,end,extendedProperties:{shared:{...(previous?.extendedProperties?.shared??{}),agendaCategory:e.category,agendaCategorySource:e.categorySource==='auto'?'auto':'manual',agendaOwner:String(e.owner),agendaAmount:e.amountCents===null?'':String(e.amountCents),agendaPaid:String(!!e.paid),agendaDurationUnspecified:String(!!e.durationUnspecified)}}};
 if(Object.hasOwn(e,'durationUnspecified')||previous?.endTimeUnspecified)body.endTimeUnspecified=!!e.durationUnspecified&&!e.allDay;
 if(Object.hasOwn(e,'reminder')){const reminders=reminderToGoogle(e.reminder);if(reminders)body.reminders=reminders;}
 if(!previous&&repeatRules[e.repeat])body.recurrence=[`RRULE:${repeatRules[e.repeat]}`];return body;
}

export function categoryAppearance(category,colors={}){
 const base=categories[category]??categories.OTHER,custom=Object.hasOwn(colors,category)&&/^#[0-9a-f]{6}$/i.test(colors[category])?colors[category].toLowerCase():null;
 if(!custom)return {...base};
 const rgb=[1,3,5].map(i=>parseInt(custom.slice(i,i+2),16)),dark=[23,20,31];
 const hex=values=>'#'+values.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');
 const bg=hex(rgb.map((v,i)=>v*.25+dark[i]*.75));
 // Keep accents legible against a dark card, including a dark chosen swatch.
 const luminance=(rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722)/255;
 const color=luminance<.52?hex(rgb.map(v=>v*.45+255*.55)):custom;
 return {...base,color,bg,selectedColor:custom};
}
export function eventAppearance(event,preferences={}){
 const category=resolveCategory(event.title,event.category,event.categorySource),base=categoryAppearance(category,preferences.colors),activity=findActivity(event.title);
 if(category==='DINNER'&&activity?.id==='birthday'&&preferences.activityColors!==false){const original=base.selectedColor??base.color,rose='#f3adbb',tint='#'+[1,3,5].map(i=>Math.round(parseInt(original.slice(i,i+2),16)*.65+parseInt(rose.slice(i,i+2),16)*.35).toString(16).padStart(2,'0')).join('');return {...categoryAppearance(category,{[category]:tint}),activity};}
 if(Object.hasOwn(preferences.colors??{},category)||event.categorySource==='manual'||preferences.activityColors===false||activity?.category!==category)return {...base,activity:null};
 if(activity.color===categories[category].color)return {...base,activity};
 return {...categoryAppearance(category,{[category]:activity.color}),activity};
}

export const validReminder=value=>value==='default'||value==='none'||value==='keep'||Number.isInteger(value)&&value>=0&&value<=40320;
export function reminderFromGoogle(reminders){if(!reminders)return 'keep';if(reminders.useDefault)return 'default';const list=reminders.overrides??[];if(!list.length)return 'none';if(list.length===1&&list[0].method==='popup'&&validReminder(list[0].minutes))return list[0].minutes;return 'keep';}
export function reminderToGoogle(value){if(!validReminder(value))throw Error('Promemoria non valido.');if(value==='keep')return null;if(value==='default')return {useDefault:true};return {useDefault:false,overrides:value==='none'?[]:[{method:'popup',minutes:value}]};}
