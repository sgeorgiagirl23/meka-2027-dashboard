import {SCOPES,correctScopes,normalizeGoogle,queryBounds} from './calendar-model.mjs';
let token=null,expires=0,epoch=0,abort=null,expiry=null,timer=null,calendars=[],selected=new Set(),rows=[],busy=false,gisReady=false,gisLoading=false,client='',msg='Read-only Google Calendar. Yahoo is not connected.';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const allowed=()=>(location.origin==='https://sgeorgiagirl23.github.io'&&location.pathname.startsWith('/meka-2027-dashboard/'))&&window.fullStageOwner?.()===true;
const update=()=>window.refreshCalendar104?.();
export function clearGoogle104(){epoch++;abort?.abort();abort=null;clearTimeout(expiry);clearInterval(timer);expiry=timer=null;token=null;expires=0;busy=false;calendars=[];selected.clear();rows=[];msg='Google disconnected. No real events retained.';update()}
function loadGIS(){if(gisReady||gisLoading)return;gisLoading=true;msg='Loading Google authorization library…';update();
 const script=document.createElement('script');script.src='https://accounts.google.com/gsi/client';script.async=true;script.onload=()=>{gisReady=!!window.google?.accounts?.oauth2;gisLoading=false;msg=gisReady?'Ready. Click Connect Google Calendar.':'Google authorization library unavailable.';update()};script.onerror=()=>{gisLoading=false;msg='Google authorization library could not load.';script.remove();update()};document.head.append(script);
}
async function pages(path,params,g,signal,limit){const out=[];let next='';for(let i=0;i<50;i++){if(g!==epoch||!token||Date.now()>=expires||!allowed())throw Error('Expired session');
 const u=new URL('https://www.googleapis.com/calendar/v3/'+path);Object.entries(params).forEach(([k,v])=>u.searchParams.set(k,String(v)));if(next)u.searchParams.set('pageToken',next);
 const response=await fetch(u,{headers:{Authorization:'Bearer '+token},credentials:'omit',cache:'no-store',redirect:'error',signal});if(!response.ok)throw Error('HTTP '+response.status);
 const body=await response.json();if(g!==epoch||!allowed())throw Error('Session changed');if(Array.isArray(body.items))out.push(...body.items);if(out.length>limit)throw Error('Calendar result limit exceeded');next=body.nextPageToken;if(!next)return out;
 }throw Error('Calendar page limit exceeded')}
async function refresh(){if(!allowed()||!token||busy)return;if(Date.now()>=expires){clearGoogle104();return}
 const g=epoch;busy=true;msg='Reading selected 2027 Google calendars…';rows=[];update();abort?.abort();abort=new AbortController();
 try{const result=[];for(const c of calendars.filter(c=>selected.has(c.id))){const list=await pages('calendars/'+encodeURIComponent(c.id)+'/events',{...queryBounds('2027'),timeZone:'America/Chicago',maxResults:2500,singleEvents:'true',showDeleted:'false',fields:'items(summary,start,end,status),nextPageToken'},g,abort.signal,5000);for(const item of list){const r=normalizeGoogle(item,c,'2027');if(r)result.push({...r,kind:'Google calendar',id:'g104-'+result.length})}if(result.length>5000)throw Error('Event limit exceeded')}
 if(g!==epoch||!allowed())return;rows=result;msg='Google connected · '+rows.length+' read-only events in 2027 · '+new Date().toLocaleTimeString('en-US',{timeZone:'America/Chicago'})+' CT';
 }catch(e){if(g!==epoch)return;rows=[];msg='Calendar refresh failed. No partial events retained.';if(e.message==='HTTP 401'){clearGoogle104();return}}
 finally{if(g===epoch){busy=false;update()}}
}
async function accept(r,g){if(g!==epoch||!allowed())return;if(!r?.access_token||r.error||!correctScopes(r.scope)){clearGoogle104();msg='Google access denied or permission mismatch; no calendar requests made.';update();return}
 token=r.access_token;expires=Date.now()+Math.max(1,(Number(r.expires_in)||3600)-30)*1000;expiry=setTimeout(clearGoogle104,Math.max(0,expires-Date.now()));
 try{abort=new AbortController();const list=await pages('users/me/calendarList',{maxResults:250,fields:'items(id,summary,summaryOverride,primary,accessRole),nextPageToken',minAccessRole:'reader'},g,abort.signal,1000);
 if(g!==epoch)return;calendars=list.filter(c=>typeof c.id==='string'&&['reader','writer','owner'].includes(c.accessRole)).map(c=>({id:c.id,summary:String(c.summaryOverride||c.summary||'Calendar').slice(0,200),primary:!!c.primary}));const p=calendars.find(c=>c.primary)||calendars[0];if(p)selected.add(p.id);
 busy=false;await refresh();if(g===epoch)timer=setInterval(()=>{if(!document.hidden&&allowed())refresh()},300000)
 }catch(e){if(g===epoch){clearGoogle104();msg='Calendar list could not load. Try connecting again.';update()}}
}
function connect(){if(!allowed()||busy||token)return;if(!/^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(client)){msg='Enter the Web application OAuth client ID, not a secret.';update();return}
 if(!gisReady){loadGIS();return}
 const g=++epoch;busy=true;msg='Waiting for Google consent…';update();
 try{window.google.accounts.oauth2.initTokenClient({client_id:client,scope:SCOPES.join(' '),include_granted_scopes:false,callback:r=>accept(r,g),error_callback:()=>{if(g===epoch){clearGoogle104();msg='Consent closed or blocked. Retry.';update()}}}).requestAccessToken({prompt:'consent'})}
 catch(e){clearGoogle104();msg='Could not start consent.';update()}
}
function panel(){return '<section class="connections81"><h3>Calendar connections</h3><p>Google events are read-only and held in memory. They are not included in saved dashboard snapshots. Yahoo remains pending.</p><label>Google Calendar web client ID<input id="g104Client" autocomplete="off" value="'+esc(client)+'" placeholder="…apps.googleusercontent.com" '+(token||busy?'disabled':'')+'></label><div class="line69"><button data-g104="connect" '+(!allowed()||token||busy?'disabled':'')+'>Connect Google Calendar</button><button data-g104="refresh" '+(!token||busy?'disabled':'')+'>Refresh now</button><button data-g104="disconnect" '+(!token&&!busy?'disabled':'')+'>Disconnect</button></div><div>'+calendars.map((c,i)=>'<label><input type="checkbox" data-g104-choice="'+i+'" '+(selected.has(c.id)?'checked':'')+' '+(busy?'disabled':'')+'> '+esc(c.summary)+'</label>').join('')+'</div><p role="status">'+esc(msg)+'</p></section>'}
export function initGoogle104(){
 window.googlePanel104=panel;window.googleEvents104=()=>allowed()&&token&&Date.now()<expires?rows.map(r=>({...r})):[];
 document.addEventListener('input',e=>{if(e.target.id==='g104Client')client=e.target.value.trim()});
 document.addEventListener('click',e=>{const b=e.target.closest?.('[data-g104]');if(!b)return;if(b.dataset.g104==='connect')connect();else if(b.dataset.g104==='refresh')refresh();else if(b.dataset.g104==='disconnect')clearGoogle104()});
 document.addEventListener('change',e=>{const i=e.target.dataset?.g104Choice;if(i===undefined||busy||!token)return;const c=calendars[Number(i)];if(!c)return;e.target.checked?selected.add(c.id):selected.delete(c.id);rows=[];refresh()});
}
