// Private migration model. Runs locally; no network or persistent browser storage.
const migMax103=25*1024*1024, migChunkSize103=128*1024;
function object103(x){return x!==null&&typeof x==='object'&&!Array.isArray(x)}
function walk103(x,depth=0){
 if(depth>45)throw Error('The backup is too deeply nested.');
 if(Array.isArray(x)){for(const v of x)walk103(v,depth+1);return}
 if(object103(x)){for(const [k,v] of Object.entries(x)){if(['__proto__','constructor','prototype'].includes(k))throw Error('Unexpected object key; preview did not load. Original remains unchanged.');walk103(v,depth+1)}}
}
function validateLegacy103(x){
 if(!object103(x)||!['books','movies','steps','lessons'].every(k=>Array.isArray(x[k]))||!object103(x.learning)||!object103(x.elite))throw Error('Choose the original dashboard backup JSON.');
 if(x.pdu!==undefined&&!Array.isArray(x.pdu))throw Error('Invalid PMP collection.');
 for(const k of ['books','movies','steps','pdu'])for(const r of x[k]||[])if(!object103(r)||typeof r.date!=='string')throw Error('An existing tracker needs date review.');
 for(const k of ['bookShelf','vinyl','faith'])if(x.elite[k]!==undefined&&(!Array.isArray(x.elite[k])||x.elite[k].some(r=>!object103(r))))throw Error('Invalid '+k+' collection.');
 walk103(x);
 return x;
}
function count103(x){
 const e=x.elite||{},a=k=>Array.isArray(e[k])?e[k].length:0;let media=0,inline=0;
 const visit=v=>{if(Array.isArray(v)){for(const i of v)visit(i);return}if(!object103(v))return;for(const [k,b] of Object.entries(v)){if(/^(art|cover|coverUrl|image|imageUrl|photo|photos|visionImages|poster|posterUrl)$/i.test(k)&&b){media+=Array.isArray(b)?b.length:object103(b)?Object.keys(b).length:1;if(typeof b==='string'&&/^data:image\//i.test(b))inline++;}if(object103(b)||Array.isArray(b))visit(b);}};visit(x);
 return {vinyl:a('vinyl'),readingQueue:a('bookShelf'),finished2027:x.books.length,faith:a('faith'),learning:Object.keys(x.learning).length,media,inline,topKeys:Object.keys(x).length,extendedKeys:Object.keys(e).length,olderFinished:(e.bookShelf||[]).filter(r=>r.state==='Finished'&&String(r.date).startsWith('2026-')).length};
}
function b64Encode103(a){let s='';for(let i=0;i<a.length;i+=16384)s+=String.fromCharCode(...a.subarray(i,i+16384));return btoa(s)}
function b64Decode103(s){const b=atob(s),out=new Uint8Array(b.length);for(let i=0;i<b.length;i++)out[i]=b.charCodeAt(i);return out}
async function sha103(a){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',a))].map(x=>x.toString(16).padStart(2,'0')).join('')}
async function buildPackage103(snapshot,sourceBytes){
 validateLegacy103(snapshot.data);
 const dataBytes=new TextEncoder().encode(JSON.stringify(snapshot)),chunks=[];
 if(dataBytes.length>migMax103)throw Error('Migrated data is too large for this local rehearsal.');
 for(let offset=0;offset<dataBytes.length;offset+=migChunkSize103){const a=dataBytes.slice(offset,offset+migChunkSize103);chunks.push({index:chunks.length,bytes:a.length,sha256:await sha103(a),base64:b64Encode103(a)});}
 return {format:'meka-life-os-private-migration-v1',source:{bytes:sourceBytes.length,sha256:await sha103(sourceBytes)},payload:{encoding:'utf8-json-base64-chunks',bytes:dataBytes.length,sha256:await sha103(dataBytes),chunks}};
}
async function recoverPackage103(p){
 if(!p||p.format!=='meka-life-os-private-migration-v1'||p.payload?.encoding!=='utf8-json-base64-chunks'||!Array.isArray(p.payload.chunks)||!Number.isInteger(p.payload.bytes)||p.payload.bytes<1||p.payload.bytes>migMax103||p.payload.chunks.length!==Math.ceil(p.payload.bytes/migChunkSize103))throw Error('Unexpected migration package.');
 const out=new Uint8Array(p.payload.bytes);let offset=0;
 for(const [i,c] of p.payload.chunks.entries()){if(c.index!==i||typeof c.base64!=='string'||c.base64.length>Math.ceil(migChunkSize103/3)*4||c.bytes!==Math.min(migChunkSize103,p.payload.bytes-offset))throw Error('Chunk structure mismatch.');
 const b=b64Decode103(c.base64);if(b.length!==c.bytes||await sha103(b)!==c.sha256)throw Error('Chunk integrity check failed.');out.set(b,offset);offset+=b.length;}
 if(offset!==out.length||await sha103(out)!==p.payload.sha256)throw Error('Whole payload integrity check failed.');
 const state=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(out));validateLegacy103(state.data);
 if(state.format!=='meka-life-os-private-ui-v1')throw Error('Unexpected UI state.');
 return state;
}

const arrEmpty=(x)=>Array.isArray(x)&&x.length===0;
const mapEmpty=(x)=>object103(x)&&Object.keys(x).length===0;
export function canonical(x){
 if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';
 if(object103(x))return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';
 return JSON.stringify(x);
}
export function sameData(a,b){return canonical(a)===canonical(b)}
const emptyCollections={fin:['rows'],mem:['rows','bucket'],close:['achievements'],knowledge:['words','notes'],wish:['items'],hobby:['equipment','practice','gallery','challenges','games','play'],hub:['pins','recent','favorites'],brief:['reminders'],years:['milestones']};
const emptyMaps={close:['reviews','plans'],brief:['reflections','states'],yearbook:['reflections']};
export function verifyCleanExtensions(s){
 const keys=['format','data','fin','mem','close','knowledge','wish','hobby','hub','brief','years','yearbook'];
 if(!object103(s)||Object.keys(s).length!==keys.length||keys.some(k=>!Object.hasOwn(s,k)))throw Error('Unexpected migration fields.');
 walk103(s);
 for(const [k,fields] of Object.entries(emptyCollections))for(const f of fields)if(!arrEmpty(s[k]?.[f]))throw Error('Unexpected records in new extension: '+k+'.'+f);
 for(const [k,fields] of Object.entries(emptyMaps))for(const f of fields)if(!mapEmpty(s[k]?.[f]))throw Error('Unexpected records in new extension: '+k+'.'+f);
 if(!object103(s.brief.preferences)||!Object.values(s.brief.preferences).every(v=>typeof v==='boolean'))throw Error('Unexpected briefing preferences.');
 if(!object103(s.years.years)||Object.keys(s.years.years).sort().join(',')!=='2026,2027,2028'||!sameData(s.years.years['2027'],{legacy:true}))throw Error('Unexpected year workspaces.');
 for(const k of ['2026','2028'])if(!arrEmpty(s.years.years[k].records)||!object103(s.years.years[k].goals)||!Object.values(s.years.years[k].goals).every(Number.isFinite))throw Error('Unexpected year records or goals.');
 if(!object103(s.data.elite.profile)||s.data.elite.profile.format!=='personal-dashboard-profile-v1')throw Error('Original private profile missing.');
 const exact={fin:['rows'],mem:['rows','bucket'],close:['reviews','plans','achievements'],knowledge:['words','notes'],wish:['items'],hobby:['equipment','practice','gallery','challenges','games','play'],hub:['pins','recent','favorites'],brief:['preferences','reflections','reminders','states'],years:['years','milestones'],yearbook:['reflections']};
 for(const [k,a] of Object.entries(exact))if(!sameData(Object.keys(s[k]).sort(),a.sort()))throw Error('Unexpected extension fields: '+k);
 for(const k of ['2026','2028'])if(!sameData(Object.keys(s.years.years[k]).sort(),['goals','records']))throw Error('Unexpected year fields.');
}
export async function preflight(sourceBytes,packageBytes){
 if(sourceBytes.length<1||sourceBytes.length>migMax103||packageBytes.length<1||packageBytes.length>40*1024*1024)throw Error('File size outside supported range.');
 const json=b=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b).replace(/^\uFEFF/,''));
 const source=validateLegacy103(json(sourceBytes)),pkg=json(packageBytes);
 if(pkg.source?.bytes!==sourceBytes.length||pkg.source?.sha256!==await sha103(sourceBytes))throw Error('Source backup hash mismatch. Choose the exact backup used to create this migration package.');
 const state=await recoverPackage103(pkg);
 if(!sameData(state.data,source))throw Error('Migration data differs from the source backup.');
 verifyCleanExtensions(state);
 const bytes=new TextEncoder().encode(JSON.stringify(state)).length;
 if(bytes>5*1024*1024)throw Error('Migration exceeds the planned 5 MiB storage cap.');
 return {state,sourceHash:pkg.source.sha256,sourceBytes:sourceBytes.length,bytes,chunks:pkg.payload.chunks.length,counts:count103(source)};
}
export function differences(a,b){
 const keys=[...new Set([...Object.keys(a||{}),...Object.keys(b||{})])].sort();
 return keys.filter(k=>!sameData(a?.[k],b?.[k])).map(k=>k==='elite'?'elite (extended records/preferences)':k);
}
export {buildPackage103,recoverPackage103,sha103};

export function validateCloudJson(x,depth=0){
 if(depth>45)throw Error('Cloud record nesting too deep.');
 if(x===null||typeof x==='string'||typeof x==='boolean'||typeof x==='number'&&Number.isFinite(x))return;
 if(Array.isArray(x)){for(const y of x)validateCloudJson(y,depth+1);return}
 if(x&&typeof x==='object'&&(Object.getPrototypeOf(x)===Object.prototype||Object.getPrototypeOf(x)===null)){for(const [k,v] of Object.entries(x)){if(['__proto__','constructor','prototype'].includes(k))throw Error('Unsafe cloud object key.');validateCloudJson(v,depth+1)}return}
 throw Error('Cloud document includes a non-JSON value. No backup exported.');
}
function kind(v){return v===undefined?'missing':v===null?'null':Array.isArray(v)?'list ('+v.length+' records)':object103(v)?'object ('+Object.keys(v).length+' fields)':typeof v;}
function describe(a,b){
 if(a===undefined||b===undefined)return 'Backup: '+kind(a)+' · Cloud: '+kind(b);
 if(Array.isArray(a)&&Array.isArray(b)){
  const x=a.map(canonical).sort(),y=b.map(canonical).sort();
  if(sameData(x,y))return 'Same '+a.length+' records, different order.';
  let i=0,j=0,shared=0;while(i<x.length&&j<y.length){if(x[i]===y[j]){shared++;i++;j++}else if(x[i]<y[j])i++;else j++}
  return 'Backup: '+a.length+' records · Cloud: '+b.length+' records · '+shared+' exactly matching · '+(a.length-shared)+' backup-only or changed · '+(b.length-shared)+' cloud-only or changed.';
 }
 if(object103(a)&&object103(b)){
  const keys=[...new Set([...Object.keys(a),...Object.keys(b)])];
  const differing=keys.filter(k=>!sameData(a[k],b[k])).length;
  return 'Backup: '+Object.keys(a).length+' fields · Cloud: '+Object.keys(b).length+' fields · '+differing+' differing subfields.';
 }
 return 'Backup: '+kind(a)+' · Cloud: '+kind(b)+' · values differ.';
}
export function describeDifferences(a,b){
 const out=[],keys=[...new Set([...Object.keys(a),...Object.keys(b)])].sort();
 for(const k of keys){
  if(sameData(a[k],b[k]))continue;
  if(k==='elite'&&object103(a[k])&&object103(b[k])){
   const fields=[...new Set([...Object.keys(a[k]),...Object.keys(b[k])])].sort();
   for(const f of fields)if(!sameData(a[k][f],b[k][f]))out.push({field:'elite.'+f,description:describe(a[k][f],b[k][f])});
  }else out.push({field:k,description:describe(a[k],b[k])});
 }
 return out;
}
