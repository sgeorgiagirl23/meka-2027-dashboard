import {SCOPES,correctScopes,normalizeGoogle,queryBounds} from './calendar-model.mjs';
// OAuth credentials and event contents are memory only. Browser preferences contain
// the public client ID, opt-in flag, and salted hashes of calendar IDs, never calendar names.
const PREFIX='meka-lifeos-calendar-v2:', INTERVAL=300000, CLIENT=/^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/;
let identity=null,prefs=null,client='',token=null,expires=0,epoch=0,abort=null,expiry=null,timer=null,consentTimer=null,calendars=[],selected=new Set(),rows=[],busy=false,gisReady=false,gisLoading=false,autoAttempted=false,lastSuccess=0,lastTry=0,storageOK=true,msg='Sign in to connect Google Calendar.';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const hosted=()=>location.origin==='https://sgeorgiagirl23.github.io'&&location.pathname.startsWith('/meka-2027-dashboard/');
const allowed=()=>hosted()&&!!identity&&window.fullStageOwner?.()===true;
const validToken=()=>allowed()&&!!token&&Date.now()<expires;
const update=()=>window.refreshCalendar104?.();
const time=ms=>new Date(ms).toLocaleTimeString('en-US',{timeZone:'America/Chicago'})+' CT';
const key=()=>PREFIX+identity.uid;
const emptyPrefs=()=>({version:2,client:'',auto:true,hashes:null,salt:crypto.randomUUID()});
function readPrefs(){
 storageOK=true;try{const p=JSON.parse(localStorage.getItem(key())||'null');
 if(p?.version===2&&CLIENT.test(p.client)&&typeof p.auto==='boolean'&&/^[a-f0-9-]{36}$/.test(p.salt)&&(p.hashes===null||Array.isArray(p.hashes)&&p.hashes.length<=1000&&p.hashes.every(h=>/^[a-f0-9]{64}$/.test(h))))return p;
 }catch{storageOK=false}
 return emptyPrefs();
}
function remember(){if(!identity||!prefs||!CLIENT.test(prefs.client))return;try{localStorage.setItem(key(),JSON.stringify(prefs));storageOK=true}catch{storageOK=false}}
async function hashID(id,salt){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(salt+'\n'+id));return Array.from(new Uint8Array(b),n=>n.toString(16).padStart(2,'0')).join('')}
function resetSession(message){
 epoch++;abort?.abort();abort=null;clearTimeout(expiry);clearTimeout(consentTimer);clearInterval(timer);expiry=timer=consentTimer=null;
 token=null;expires=0;busy=false;calendars=[];selected.clear();rows=[];lastSuccess=lastTry=0;msg=message;update();
}
export function clearGoogle104(){identity=null;prefs=null;client='';autoAttempted=false;resetSession('Google disconnected. No real events retained.')}
export function activateGoogle104(account){
 if(!hosted()||!account||!account.uid||!account.email)return;
 if(identity?.uid===account.uid&&identity.email===account.email)return;
 clearGoogle104();identity={uid:account.uid,email:account.email};prefs=readPrefs();client=prefs.client;
 msg=client?(prefs.auto?'Connection saved. Open Master Calendar to reconnect, or click Connect Google Calendar.':'Connection saved. Automatic reconnection is off; click Connect Google Calendar.'):'Enter your Google Calendar web client ID once, then connect.';
 loadGIS();update();
}
function loadGIS(){
 if(gisReady||gisLoading)return;
 if(window.google?.accounts?.oauth2){gisReady=true;return}
 gisLoading=true;
 const script=document.createElement('script');script.src='https://accounts.google.com/gsi/client';script.async=true;
 script.onload=()=>{gisReady=!!window.google?.accounts?.oauth2;gisLoading=false;if(identity&&!gisReady)msg='Google authorization library unavailable. Click Connect Google Calendar to retry.';update()};
 script.onerror=()=>{gisLoading=false;if(identity)msg='Google authorization library could not load. Click Connect Google Calendar to retry.';script.remove();update()};document.head.append(script);
}
async function pages(path,params,g,signal,limit){
 const out=[];let next='';for(let i=0;i<50;i++){
 if(g!==epoch||!validToken())throw Error('Expired session');
 const u=new URL('https://www.googleapis.com/calendar/v3/'+path);Object.entries(params).forEach(([k,v])=>u.searchParams.set(k,String(v)));if(next)u.searchParams.set('pageToken',next);
 const response=await fetch(u,{headers:{Authorization:'Bearer '+token},credentials:'omit',cache:'no-store',redirect:'error',signal});if(!response.ok)throw Error('HTTP '+response.status);
 const body=await response.json();if(g!==epoch||!validToken())throw Error('Session changed');if(Array.isArray(body.items))out.push(...body.items);if(out.length>limit)throw Error('Calendar result limit exceeded');next=body.nextPageToken;if(!next)return out;
 }throw Error('Calendar page limit exceeded')
}
function needReconnect(message='Google authorization expired. Open Master Calendar again or click Connect Google Calendar.'){
 autoAttempted=false;resetSession(message)
}
async function refresh(){
 if(!allowed()||!token||busy)return;if(!validToken()){needReconnect();return}
 if(navigator.onLine===false){msg='Offline. Calendar refresh paused.';update();return}
 const g=epoch;busy=true;lastTry=Date.now();msg='Refreshing selected 2027 Google calendars…';update();abort?.abort();abort=new AbortController();
 try{
 const result=[];for(const c of calendars.filter(c=>selected.has(c.id))){
 const list=await pages('calendars/'+encodeURIComponent(c.id)+'/events',{...queryBounds('2027'),timeZone:'America/Chicago',maxResults:2500,singleEvents:'true',showDeleted:'false',fields:'items(summary,start,end,status),nextPageToken'},g,abort.signal,5000);
 for(const item of list){const r=normalizeGoogle(item,c,'2027');if(r)result.push({...r,kind:'Google calendar',id:'g104-'+result.length})}if(result.length>5000)throw Error('Event limit exceeded')
 }
 if(g!==epoch||!validToken())return;rows=result;lastSuccess=Date.now();msg='Google connected · '+rows.length+' read-only events in 2027 · Last refreshed '+time(lastSuccess);
 }catch(e){
 if(g!==epoch)return;
 if(!validToken()||e.message==='HTTP 401'||e.message==='HTTP 403'){needReconnect('Google authorization ended or access changed. Connect Google Calendar again.');return}
 msg='Calendar refresh failed. '+(lastSuccess?'Showing last verified results from '+time(lastSuccess)+'. ':'No events loaded. ')+'Retry with Refresh now.';
 }finally{if(g===epoch){busy=false;update()}}
}
async function accept(r,g,automatic){
 if(g!==epoch||!allowed())return;clearTimeout(consentTimer);consentTimer=null;
 if(!r?.access_token||r.error||!correctScopes(r.scope)){
 resetSession(automatic?'Automatic reconnect not available. Click Connect Google Calendar.':'Google access denied or permission mismatch. Click Connect Google Calendar to retry.');return
 }
 token=r.access_token;expires=Date.now()+Math.max(1,(Number(r.expires_in)||3600)-30)*1000;expiry=setTimeout(()=>needReconnect(),Math.max(0,expires-Date.now()));
 try{
 abort=new AbortController();const list=await pages('users/me/calendarList',{maxResults:250,fields:'items(id,summary,summaryOverride,primary,accessRole),nextPageToken',minAccessRole:'reader'},g,abort.signal,1000);
 if(g!==epoch||!validToken())return;
 // Pin calendar authorization to the verified Google account used by the dashboard.
 const primary=list.find(c=>c.primary===true);
 if(!primary||String(primary.id).toLowerCase()!==identity.email.toLowerCase()){resetSession('Google Calendar account does not match your signed-in dashboard account. Connect using the same Google account.');return}
 const usable=list.filter(c=>typeof c.id==='string'&&['reader','writer','owner'].includes(c.accessRole));
 const hashed=await Promise.all(usable.map(async c=>({id:c.id,summary:String(c.summaryOverride||c.summary||'Calendar').slice(0,200),primary:!!c.primary,hash:await hashID(c.id,prefs.salt)})));
 if(g!==epoch||!validToken())return;calendars=hashed;selected.clear();
 if(prefs.client===client&&prefs.hashes!==null){const saved=new Set(prefs.hashes);for(const c of calendars)if(saved.has(c.hash))selected.add(c.id)}
 else {const p=calendars.find(c=>c.primary);if(p)selected.add(p.id)}
 prefs.client=client;prefs.hashes=calendars.filter(c=>selected.has(c.id)).map(c=>c.hash);remember();
 busy=false;await refresh();if(g===epoch&&validToken())timer=setInterval(()=>{if(!document.hidden)refresh()},INTERVAL)
 }catch(e){if(g===epoch){resetSession('Calendar list could not load. Try connecting again.')}}
}
function connect(automatic=false){
 if(!allowed()||busy||validToken())return;
 if(token)needReconnect();
 if(!CLIENT.test(client)){msg='Enter the Web application OAuth client ID, not a secret.';update();return}
 if(!gisReady){loadGIS();msg='Loading Google authorization. Click Connect Google Calendar again when ready.';update();return}
 autoAttempted=true;const g=++epoch;busy=true;msg=automatic?'Reconnecting Google Calendar…':'Waiting for Google authorization…';update();
 const failure=()=>{if(g===epoch)resetSession(automatic?'Automatic reconnect blocked or unavailable. Click Connect Google Calendar.':'Authorization closed or blocked. Click Connect Google Calendar to retry.')};
 // GIS requires a user gesture. The automatic attempt is triggered only when the
 // user opens Master Calendar, not on a page-load timer or background refresh.
 try{consentTimer=setTimeout(failure,120000);
 window.google.accounts.oauth2.initTokenClient({client_id:client,scope:SCOPES.join(' '),include_granted_scopes:false,login_hint:identity.email,callback:r=>accept(r,g,automatic),error_callback:failure}).requestAccessToken({prompt:automatic?'none':''})
 }catch{failure()}
}
export function enterGoogle104(){
 if(!allowed())return;
 if(token&&!validToken())needReconnect();
 if(validToken()){if(!busy&&Date.now()-lastTry>=60000)refresh();return}
 if(!busy&&prefs.auto&&prefs.client===client&&CLIENT.test(client)&&!autoAttempted&&gisReady&&navigator.userActivation?.isActive===true)connect(true);
}
function disconnect(){
 if(!allowed())return;prefs.auto=false;remember();autoAttempted=true;resetSession('Google disconnected. Automatic reconnection is off. Connect Google Calendar when ready.')
}
function forget(){
 if(!allowed()||!confirm('Forget the Google Calendar setup on this browser? You will need the web client ID again.'))return;
 try{localStorage.removeItem(key())}catch{storageOK=false}
 prefs=emptyPrefs();client='';autoAttempted=false;resetSession('Calendar setup forgotten. No Google events retained.')
}
function panel(){
 const on=validToken(),state=busy?(on&&calendars.length?'Refreshing':'Connecting'):on?(msg.startsWith('Calendar refresh failed')||msg.startsWith('Offline')?'Connected · refresh paused':'Connected'):client?'Not connected · reconnect required':'Not connected';
 return '<section class="connections81"><h3>Calendar connections</h3><div class="line69"><span class="sourcePill81 google"><i></i>Google Calendar</span><b>'+esc(state)+'</b></div><p>Read-only Google events stay in memory. Automatic refresh every 5 minutes while authorized. Yahoo remains pending.</p><label>Google Calendar web client ID<input id="g104Client" autocomplete="off" value="'+esc(client)+'" placeholder="…apps.googleusercontent.com" '+(on||busy?'disabled':'')+'></label><div class="line69"><button data-g104="connect" '+(!allowed()||on||busy?'disabled':'')+'>Connect Google Calendar</button><button data-g104="refresh" '+(!on||busy?'disabled':'')+'>Refresh now</button><button data-g104="disconnect" '+(!on&&!busy&&!prefs?.auto?'disabled':'')+'>Disconnect</button></div><label><input type="checkbox" id="g104Auto" '+(prefs?.auto?'checked':'')+' '+(!allowed()?'disabled':'')+'> Reconnect automatically when opening Master Calendar</label><p>Google may require you to click Connect Google Calendar again. Calendar choices and the web client ID are remembered only on this browser; authorization tokens are never saved.</p><div>'+calendars.map((c,i)=>'<label><input type="checkbox" data-g104-choice="'+i+'" '+(selected.has(c.id)?'checked':'')+' '+(busy?'disabled':'')+'> '+esc(c.summary)+'</label>').join('')+'</div><p role="status">'+esc(msg)+'</p>'+(lastSuccess?'<small>Last successful refresh: '+esc(time(lastSuccess))+'</small>':'')+(!storageOK?'<small>Browser preference storage unavailable. Choices cannot be remembered after reload.</small>':'')+(client?'<button class="soft69" data-g104="forget">Forget calendar setup</button>':'')+'</section>'
}
export function initGoogle104(){
 window.googlePanel104=panel;window.googleEvents104=()=>validToken()?rows.map(r=>({...r})):[];
 window.enterGoogle104=enterGoogle104;
 document.addEventListener('input',e=>{if(e.target.id==='g104Client'&&allowed()&&!busy&&!token){client=e.target.value.trim();autoAttempted=false}});
 document.addEventListener('click',e=>{const b=e.target.closest?.('[data-g104]');if(!b)return;if(b.dataset.g104==='connect')connect();else if(b.dataset.g104==='refresh')refresh();else if(b.dataset.g104==='disconnect')disconnect();else if(b.dataset.g104==='forget')forget()});
 document.addEventListener('change',e=>{
 if(!allowed())return;
 if(e.target.id==='g104Auto'){prefs.auto=!!e.target.checked;autoAttempted=false;remember();update();return}
 const i=e.target.dataset?.g104Choice;if(i===undefined||busy||!validToken())return;const c=calendars[Number(i)];if(!c)return;
 e.target.checked?selected.add(c.id):selected.delete(c.id);prefs.hashes=calendars.filter(c=>selected.has(c.id)).map(c=>c.hash);remember();rows=[];lastSuccess=0;refresh()
 });
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(token&&!validToken())needReconnect();else if(validToken()&&Date.now()-lastTry>=60000)refresh()}});
 window.addEventListener('online',()=>{if(validToken())refresh()});
 window.addEventListener('offline',()=>{if(validToken()){msg='Offline. Calendar refresh paused.';update()}});
}
