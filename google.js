import {fromGoogle,toGoogle} from './core.js?v=22';
let token='',expires=0,loading,reason='none';
export const connected=()=>!!token&&Date.now()<expires;
export const sessionStatus=()=>connected()?'active':token?'expired':reason;
export function prepareGoogle(){
 if(globalThis.google?.accounts?.oauth2)return Promise.resolve();
 if(loading)return loading;
 loading=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';s.async=true;s.onload=resolve;s.onerror=()=>{loading=null;s.remove();reject(Error('Google non è raggiungibile. Controlla la connessione.'));};document.head.append(s);});return loading;
}
const scopes='https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.calendarlist.readonly';
export function authorize(clientId,{selectAccount=true}={}){
 return new Promise((resolve,reject)=>{
  if(!globalThis.google?.accounts?.oauth2){reject(Error('Accesso Google in preparazione. Riprova tra un momento.'));return;}
  const client=google.accounts.oauth2.initTokenClient({client_id:clientId,scope:scopes,callback:r=>{
   if(r.error){reject(Error('Accesso Google non completato.'));return;}
   if(!google.accounts.oauth2.hasGrantedAllScopes(r,...scopes.split(' '))){reject(Error('Consenti la lettura dei calendari e la gestione degli eventi per proseguire.'));return;}
   token=r.access_token;expires=Date.now()+Number(r.expires_in)*1000-30000;reason='active';resolve();
  },error_callback:()=>reject(Error('Accesso annullato o finestra bloccata. Riprova dal pulsante Collega.'))});
  client.requestAccessToken({prompt:selectAccount?'select_account':''});
 });
}
export function disconnect(why='signedout'){token='';expires=0;reason=why;}
export async function api(path,{method='GET',body,etag}={}){
 if(!connected()){disconnect('expired');throw Error('Accedi di nuovo a Google per aggiornare il calendario.');}
 const headers={Authorization:`Bearer ${token}`};if(body)headers['Content-Type']='application/json';if(etag)headers['If-Match']=etag;
 const r=await fetch('https://www.googleapis.com/calendar/v3/'+path,{method,headers,body:body?JSON.stringify(body):undefined,cache:'no-store'});
 if(r.status===401){disconnect('expired');throw Error('La sessione Google è scaduta. Ricollega il calendario.');}
 if(r.status===412)throw Error('Questo evento è stato modificato da un altro dispositivo. Aggiorna il calendario prima di riprovare.');
 if(!r.ok){const data=await r.json().catch(()=>({}));throw Error(r.status===403?'Google non ha consentito questa operazione. Controlla i permessi del calendario.':r.status===404?'Evento o calendario non più disponibile. Aggiorna e riprova.':`Google non ha completato la richiesta (${r.status}). ${data.error?.status??''}`);}
 return r.status===204?null:r.json();
}
export async function calendars(){let pageToken,items=[];do{const q=new URLSearchParams({minAccessRole:'writer',maxResults:'250'});if(pageToken)q.set('pageToken',pageToken);const r=await api('users/me/calendarList?'+q);items.push(...r.items??[]);pageToken=r.nextPageToken;}while(pageToken);return items;}
export async function events(calendarId,from,to){let pageToken,items=[];do{const q=new URLSearchParams({singleEvents:'true',orderBy:'startTime',maxResults:'2500',timeMin:new Date(from+'T00:00:00').toISOString(),timeMax:new Date(to+'T00:00:00').toISOString()});if(pageToken)q.set('pageToken',pageToken);const r=await api(`calendars/${encodeURIComponent(calendarId)}/events?${q}`);items.push(...(r.items??[]).filter(g=>g.status!=='cancelled').map(fromGoogle));pageToken=r.nextPageToken;}while(pageToken);return items;}
export function saveEvent(calendarId,entry,previous){return api(`calendars/${encodeURIComponent(calendarId)}/events${previous?'/'+encodeURIComponent(previous.id):''}`,{method:previous?'PATCH':'POST',body:toGoogle(entry,previous?.raw),etag:previous?.raw?.etag});}
export function deleteEvent(calendarId,entry){return api(`calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(entry.id)}`,{method:'DELETE',etag:entry.raw?.etag});}
