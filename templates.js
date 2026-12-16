import {categories,validReminder} from './core.js?v=26';
export const reminderChoices=[['default','Come da calendario'],['none','Nessuno'],[0,'All’inizio'],[5,'5 minuti prima'],[10,'10 minuti prima'],[15,'15 minuti prima'],[30,'30 minuti prima'],[60,'1 ora prima'],[120,'2 ore prima'],[1440,'1 giorno prima'],[2880,'2 giorni prima'],[10080,'1 settimana prima']];
export function reminderLabel(value){return reminderChoices.find(([key])=>String(key)===String(value))?.[1]??(value==='keep'?'Avvisi già impostati su Google':`${value} minuti prima`);}
export function parseReminder(value){if(['default','none','keep'].includes(value))return value;const n=typeof value==='number'?value:typeof value==='string'&&/^\d+$/.test(value)?Number(value):NaN;if(!validReminder(n))throw Error('Promemoria non valido.');return n;}
export function defaultTemplates(){return [['lesson','Ripetizioni',60,15],['gym','Palestra',60,30],['dinner','Cena',90,60],['cinema','Cinema',150,60],['visit','Visita',45,60],['shopping','Spesa',45,15]].map(([id,title,duration,reminder])=>({id:'model-'+id,title,duration,reminder,owner:'me',category:'auto',enabled:true}));}
export function validateTemplate(value){
 if(!value||typeof value.id!=='string'||!value.id||value.id.length>80||typeof value.title!=='string'||!value.title.trim()||value.title.trim().length>180)throw Error('Inserisci un titolo di massimo 180 caratteri.');
 if(!Number.isInteger(value.duration)||value.duration<1||value.duration>1440)throw Error('La durata deve essere tra 1 e 1440 minuti.');
 if(!['me',0,1,2].includes(value.owner))throw Error('Scegli una persona valida.');
 if(value.category!=='auto'&&(!Object.hasOwn(categories,value.category)||categories[value.category].legacy))throw Error('Scegli una categoria valida.');
 const reminder=parseReminder(value.reminder);if(reminder==='keep')throw Error('Scegli il promemoria del modello.');
 return {id:value.id,title:value.title.trim(),duration:value.duration,reminder,owner:value.owner,category:value.category,enabled:value.enabled!==false};
}
export function resolveTemplateOwner(template,currentOwner){return template.owner==='me'?currentOwner:template.owner;}
