import {encode,validate,pack,unpack,readManifest,makeManifest,makeChunk,manifestPath,chunkPath} from './production-model.mjs';
import {sameData,sha103} from './migration.mjs';
import {initGoogle104,clearGoogle104,activateGoogle104} from './google104.mjs?v=10.10.5.7';
const $=id=>document.getElementById(id),text=(id,msg)=>{$(id).textContent=msg},ui=window.fullUI104;
const hosted=location.origin==='https://sgeorgiagirl23.github.io'&&location.pathname.startsWith('/meka-2027-dashboard/'),review=location.origin==='http://localhost:8769';
const project='meka-2027-dashboard',config={apiKey:'AIzaSyCyQ413K7W6zCMLz_0HYQv2Qeyvs4NtdXk',authDomain:project+'.firebaseapp.com',projectId:project,storageBucket:project+'.firebasestorage.app',messagingSenderId:'726753248269',appId:'1:726753248269:web:5aabdd89ea59d8056bc144'};
let auth,fs,db,authSDK,user=null,epoch=0,loaded=false,busy=false,reading=false,blocked=false,rev=0,base=null,source=null,live=false,unsub=null,pending=null,timer=null,liveEpoch=0;
const owner=()=>!!user&&user.emailVerified===true&&user.providerData.some(p=>p.providerId==='google.com')&&/^[A-Za-z0-9_-]{1,128}$/.test(user.uid);
const session=()=>({uid:user.uid,epoch}),current=c=>user?.uid===c.uid&&epoch===c.epoch;
const ref=c=>fs.doc(db,...manifestPath(c.uid)),cr=(c,h)=>fs.doc(db,...chunkPath(c.uid,h));
const capture=()=>encode(ui.capture()),dirty=()=>{if(!loaded)return false;try{return capture()!==base}catch{return true}};
const status=s=>{text('syncstate',s);if(review)text('reviewStatus',s)};
function controls(){
 $('login').hidden=!!user;$('login').disabled=!auth||busy;
 $('logout').hidden=!user;$('logout').disabled=busy||reading;
 $('retry').hidden=!hosted||!loaded||!dirty();$('retry').disabled=busy||reading||blocked||!navigator.onLine;
 $('reloadcloud').hidden=!owner();$('reloadcloud').disabled=busy||reading;
 $('mergecloud').hidden=!hosted||!loaded;$('mergecloud').disabled=busy||reading||blocked;$('mergecloud').textContent=live?'Stop live sync':'Start live sync';
 text('cloudRev',loaded?'Server revision '+rev+(dirty()?' · Unsaved changes':' · Verified working copy'):'');
 $('view').inert=busy;$('nav').inert=busy;$('mobileNav').inert=busy;
}
function stopLive(){live=false;liveEpoch++;unsub?.();unsub=null;pending=null;clearInterval(timer);timer=null}
function clear(){stopLive();loaded=false;blocked=false;rev=0;base=null;source=null;clearGoogle104();ui.clear();controls()}
const error=e=>e?.code==='permission-denied'?'Access denied. Verify your production Google account and security rules.':e?.message||e?.code||'Operation failed.';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function readPayload(c,m){
 const docs=new Map(),hs=[...new Set(m.chunkHashes)];
 for(let i=0;i<hs.length;i+=8){await Promise.all(hs.slice(i,i+8).map(async h=>{const s=await fs.getDocFromServer(cr(c,h));if(!s.exists())throw Error('Missing private chunk. No records loaded.');docs.set(h,s.data())}));if(!current(c))throw Error('Account changed.')}
 return unpack(m,h=>docs.get(h))
}
function apply(m,p){const x=validate(p),original=structuredClone(x.data);ui.apply(x);if(!sameData(ui.capture().data,original)){ui.clear();loaded=false;throw Error("Interface preservation check failed. Original cloud records remain unchanged.");}rev=m.revision;source={sourceRevision:m.sourceRevision,sourceHash:m.sourceHash};base=capture();loaded=true;activateGoogle104({uid:user.uid,email:user.providerData.find(p=>p.providerId==='google.com')?.email||user.email});}
async function load(){
 if(!owner()||busy||reading)return;
 if(loaded&&(dirty()||ui.editing())&&!confirm('Discard unsaved working-copy changes and reload verified cloud records? Export a private backup first if needed.'))return;
 stopLive();busy=true;controls();status('Loading verified private dashboard…');
 try{const c=session(),s=await fs.getDocFromServer(ref(c));if(!current(c))return;
  if(!s.exists())throw Error('Migrated production dashboard not found. No empty dashboard created.');
  const m=readManifest(s.data()),p=await readPayload(c,m);if(!current(c))return;apply(m,p);blocked=false;
  status('PASS: private production snapshot loaded and verified · revision '+rev+'.'+(review?' Read-only review.':''));
  text('lastSync','Verified cloud revision '+rev+' · '+new Date().toLocaleTimeString());if(hosted)startLive(true);
 }catch(e){blocked=true;status(error(e));}finally{busy=false;controls();if(live)drain()}
}
async function save(auto=false){
 if(!hosted||!owner()||!loaded||busy||reading||blocked||!navigator.onLine)return;
 if(ui.editing()){if(!auto)status('Finish or close the open editor before saving.');return}
 let payload;try{payload=capture()}catch(e){status(error(e));return}
 if(payload===base){if(!auto)status('Already saved · revision '+rev+'.');return}
 const c=session(),expected=rev;busy=true;controls();status('Saving private changes…');
 try{
  const p=await pack(payload);if(!current(c))return;
  const ack=await fs.runTransaction(db,async tx=>{
   const s=await tx.get(ref(c));if(!s.exists())throw Error('Production manifest missing. No new snapshot created.');
   const old=readManifest(s.data());const next=makeManifest(old,expected,p,fs.serverTimestamp());
   if(old.sourceHash!==source.sourceHash||old.sourceRevision!==source.sourceRevision)throw Error('Source provenance mismatch.');
   const unique=[...new Map(p.chunks.map(c=>[c.hash,c])).values()],found=await Promise.all(unique.map(a=>tx.get(cr(c,a.hash))));
   for(let i=0;i<found.length;i++){const a=unique[i],d=found[i];if(d.exists()){const x=d.data();if(x.sample!==false||x.schemaVersion!==1||x.hash!==a.hash||x.bytes!==a.bytes||x.base64!==a.base64)throw Error('Existing immutable chunk differs.')}else tx.set(cr(c,a.hash),makeChunk(a,fs.serverTimestamp()))}
   tx.set(ref(c),next);return {revision:next.revision,hash:next.hash};
  });
  if(!current(c))return;rev=ack.revision;base=payload;
  let observed=null;for(let i=0;i<5;i++){const s=await fs.getDocFromServer(ref(c));if(!current(c))return;if(s.exists()){const m=readManifest(s.data());if(m.revision>=rev){observed=m;break}}await delay(250*(i+1))}
  if(!observed)throw Error('Commit acknowledged but readback pending. Reload to verify; do not repeat the write.');
  if(observed.revision===rev){if(observed.hash!==ack.hash||await readPayload(c,observed)!==payload)throw Error('Commit verification mismatch.');if(!current(c))return;status('Saved and server verified · revision '+rev+'.')}
  else{if(dirty()||ui.editing())throw Error('Revision conflict: newer server state exists. Export unsaved changes before reloading.');const next=await readPayload(c,observed);if(!current(c))return;apply(observed,next);status('Save acknowledged; newer server revision '+rev+' verified.')}
  text('lastSync','Verified cloud revision '+rev+' · '+new Date().toLocaleTimeString());
 }catch(e){if(current(c)){blocked=true;stopLive();status(error(e)+' Saves paused; export a backup if needed before reloading.')}}finally{busy=false;controls();drain()}
}
async function drain(){
 if(!live||busy||reading||blocked||!pending)return;
 const m=pending;pending=null;if(m.revision<=rev)return;
 if(dirty()||ui.editing()){blocked=true;stopLive();status('Revision conflict: local edits and newer server state. Export unsaved changes before reloading.');controls();return}
 const c=session(),generation=liveEpoch;reading=true;controls();
 try{const p=await readPayload(c,m);if(!current(c)||generation!==liveEpoch||!live)return;if(m.revision<=rev)return;if(dirty()||ui.editing())throw Error('Revision conflict: local edits appeared during verification.');apply(m,p);status('Live update verified · revision '+rev+'.');text('lastSync','Verified cloud revision '+rev+' · '+new Date().toLocaleTimeString());}
 catch(e){if(current(c)&&generation===liveEpoch){blocked=true;stopLive();status(error(e));}}
 finally{reading=false;controls();if(pending&&live)drain()}
}
function startLive(internal=false){
 if(!hosted||!loaded||!owner()||blocked||(!internal&&busy))return;
 if(live){stopLive();status('Live sync stopped. Use Save changes to save.');controls();return}
 const c=session(),generation=++liveEpoch;live=true;
 unsub=fs.onSnapshot(ref(c),{includeMetadataChanges:true},s=>{
  if(!current(c)||!live||generation!==liveEpoch||s.metadata.fromCache||s.metadata.hasPendingWrites||!s.exists())return;
  try{const m=readManifest(s.data());if(m.revision>rev&&(!pending||m.revision>pending.revision))pending=m;drain()}
  catch(e){blocked=true;stopLive();status(error(e));controls()}
 },e=>{if(current(c)&&generation===liveEpoch){stopLive();status(error(e));controls()}});
 timer=setInterval(()=>{if(live&&!busy&&!reading&&!pending&&!blocked&&dirty()&&!ui.editing())save(true)},2000);controls();
}
window.productionWritable=()=>hosted&&owner()&&loaded&&!blocked;
window.productionChanged=()=>{if(review)status('Read-only review: changes are not saved to production.');controls()};
window.fullStageOwner=()=>hosted&&owner()&&loaded;
window.exportProductionBackup=async()=>{if(!loaded||!owner())return;try{const payload=capture(),doc={format:'meka-life-os-private-backup-v1',ownerUid:user.uid,sourceRevision:source.sourceRevision,sourceHash:source.sourceHash,snapshotRevision:rev,payloadHash:await sha103(new TextEncoder().encode(payload)),payload};const url=URL.createObjectURL(new Blob([JSON.stringify(doc)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='PRIVATE-Meka-Life-OS-Backup-Revision-'+rev+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);text('status','Private full backup download requested. Keep it off GitHub.')}catch(e){status(error(e))}};
window.restoreProductionBackup=async file=>{
 if(!hosted||!loaded||!owner()||busy||reading||blocked){alert('Restore is available only on the signed-in live dashboard after synchronization.');return}
 if(dirty()){alert('Save or export current changes before restoring.');return}
 const c=session();try{if(file.size>12*1024*1024)throw Error('Backup too large.');const d=JSON.parse(await file.text());if(!current(c))return;
  if(d.format!=='meka-life-os-private-backup-v1'||d.ownerUid!==c.uid||d.sourceRevision!==source.sourceRevision||d.sourceHash!==source.sourceHash||d.payloadHash!==await sha103(new TextEncoder().encode(d.payload)))throw Error('Backup integrity or ownership mismatch.');
  const x=validate(d.payload);if(!current(c))return;if(!confirm('Load this verified private backup into the working copy? Cloud is unchanged until you click Save changes.'))return;stopLive();ui.apply(x);status('Backup loaded locally. Review, then click Save changes to commit.');controls();
 }catch(e){alert(error(e))}
};
$('login').onclick=async()=>{if(!auth||busy)return;busy=true;controls();try{const p=new authSDK.GoogleAuthProvider();p.setCustomParameters({prompt:'select_account'});await authSDK.signInWithPopup(auth,p)}catch(e){status(error(e))}finally{busy=false;controls();if(owner()&&!loaded)load()}};
$('logout').onclick=async()=>{if(!auth||busy||reading)return;if(loaded&&(dirty()||ui.editing())&&!confirm('Discard unsaved working-copy changes and sign out? Export first if needed.'))return;stopLive();busy=true;controls();try{await authSDK.signOut(auth)}catch(e){status(error(e))}finally{busy=false;controls()}};
$('retry').onclick=()=>save();$('reloadcloud').onclick=()=>load();$('mergecloud').onclick=()=>startLive();
window.addEventListener('beforeunload',e=>{if(hosted&&(busy||dirty()||ui.editing())){e.preventDefault();e.returnValue=''}});
window.addEventListener('offline',()=>{status('Offline. Existing working copy remains in memory only; do not close this page before saving.');controls()});
window.addEventListener('online',()=>{status('Online. '+(blocked?'Reload after exporting unsaved changes.':'Live sync can resume.'));controls()});
initGoogle104();$('reviewNotice').hidden=!review;controls();
(async()=>{if(!hosted&&!review){status('Open the authorized hosted dashboard or local review address.');return}
 try{const url='https://www.gstatic.com/firebasejs/13.5.1/',[a,b,c]=await Promise.all([import(url+'firebase-app.js'),import(url+'firebase-auth.js'),import(url+'firebase-firestore.js')]);authSDK=b;fs=c;const app=a.initializeApp(config,'meka-life-os-production');auth=b.getAuth(app);await b.setPersistence(auth,hosted?b.browserSessionPersistence:b.inMemoryPersistence);db=c.getFirestore(app);
 b.onAuthStateChanged(auth,u=>{epoch++;user=u;clear();if(owner()){status('Verified Google account · meka-2027-dashboard');if(!busy)load()}else status(u?'Verified Google account required.':'Sign in with Google.');controls()});controls();
 }catch(e){status(error(e))}
})();
if(hosted&&'serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(()=>{});
setInterval(()=>{if(loaded&&!busy)controls()},1600);
