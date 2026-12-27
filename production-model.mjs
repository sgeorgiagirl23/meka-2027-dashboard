import {validateCloudJson,sameData,verifyCleanExtensions,sha103} from './migration.mjs';
export const LIMIT=5*1024*1024,CHUNK=128*1024,FORMAT='lifeos-production-chunks-v1',COLLECTION='lifeosProductionV1';
const hashOK=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x),uidOK=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x),plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
export const manifestPath=uid=>{if(!uidOK(uid))throw Error('Invalid owner');return ['users',uid,COLLECTION,'manifest']};
export const chunkPath=(uid,h)=>{if(!hashOK(h))throw Error('Invalid chunk hash');return [...manifestPath(uid),'chunks',h]};
export function validateState(s){
 validateCloudJson(s);
 const lists={data:['books','movies','steps','lessons'],fin:['rows'],mem:['rows','bucket'],close:['achievements'],knowledge:['words','notes'],wish:['items'],hobby:['equipment','practice','gallery','challenges','games','play'],hub:['pins','recent','favorites'],brief:['reminders'],years:['milestones'],yearbook:[]};
 const maps={data:['learning','elite'],close:['reviews','plans'],brief:['preferences','reflections','states'],years:['years'],yearbook:['reflections']};
 if(!plain(s)||s.format!=='meka-life-os-private-ui-v1'||Object.keys(s).length!==Object.keys(lists).length+1)throw Error('Invalid private UI format.');
 for(const [k,ls] of Object.entries(lists)){if(!plain(s[k]))throw Error('Missing '+k);for(const f of ls)if(!Array.isArray(s[k][f]))throw Error('Missing list '+k+'.'+f);for(const f of maps[k]||[])if(!plain(s[k][f]))throw Error('Missing object '+k+'.'+f)}
 if(s.data.pdu!==undefined&&!Array.isArray(s.data.pdu))throw Error('Invalid PMP collection.');
 if(s.data.elite.profile?.format!=='personal-dashboard-profile-v1'||!s.data.elite.profile?.name?.trim())throw Error('Missing genuine profile.');
 if(!sameData(s.years.years['2027'],{legacy:true}))throw Error('Invalid legacy year workspace.');
 for(const [k,v] of Object.entries(s.years.years))if(!/^20(2[6-9]|[3-9][0-9])$|^2100$/.test(k)||!plain(v)||k!=='2027'&&(!Array.isArray(v.records)||!plain(v.goals)))throw Error('Invalid year workspace.');
 if(!s.hub.favorites.every(a=>Array.isArray(a)&&a.length===2&&typeof a[0]==='string'&&typeof a[1]==='boolean'))throw Error('Invalid favorites.');
 return s;
}
export function encode(s){validateState(s);const text=JSON.stringify(s);if(new TextEncoder().encode(text).length>LIMIT)throw Error('Private snapshot exceeds 5 MiB limit. No write attempted.');return text}
export function validate(text){if(typeof text!=='string'||new TextEncoder().encode(text).length>LIMIT)throw Error('Private snapshot exceeds 5 MiB limit.');return validateState(JSON.parse(text))}
function b64(bytes){let out='';for(let i=0;i<bytes.length;i+=16384)out+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(out)}
function un64(s){const a=atob(s),bytes=new Uint8Array(a.length);for(let i=0;i<a.length;i++)bytes[i]=a.charCodeAt(i);return bytes}
export async function pack(text){validate(text);const bytes=new TextEncoder().encode(text),chunks=[];for(let i=0;i<bytes.length;i+=CHUNK){const p=bytes.slice(i,i+CHUNK);chunks.push({hash:await sha103(p),bytes:p.length,base64:b64(p)})}return {hash:await sha103(bytes),bytes:bytes.length,chunkHashes:chunks.map(c=>c.hash),chunks}}
export function readManifest(d){if(!d||d.schemaVersion!==1||d.sample!==false||d.format!==FORMAT||!Number.isInteger(d.revision)||d.revision<1||!hashOK(d.hash)||!hashOK(d.sourceHash)||!Number.isInteger(d.sourceRevision)||d.sourceRevision<1||!Number.isInteger(d.bytes)||d.bytes<1||d.bytes>LIMIT||!Array.isArray(d.chunkHashes)||d.chunkHashes.length!==Math.ceil(d.bytes/CHUNK)||!d.chunkHashes.every(hashOK)||!d.updatedAt)throw Error('Invalid private manifest.');return {revision:d.revision,hash:d.hash,bytes:d.bytes,chunkHashes:d.chunkHashes,sourceHash:d.sourceHash,sourceRevision:d.sourceRevision}}
export function makeManifest(current,expected,p,stamp,provenance){
 if((current?.revision??0)!==expected)throw Error('Revision conflict: newer production state exists.');
 const source=current||provenance;if(!source||!hashOK(source.sourceHash)||!Number.isInteger(source.sourceRevision)||source.sourceRevision<1)throw Error('Missing source provenance.');
 return {schemaVersion:1,sample:false,format:FORMAT,revision:expected+1,hash:p.hash,bytes:p.bytes,chunkHashes:p.chunkHashes,sourceRevision:source.sourceRevision,sourceHash:source.sourceHash,updatedAt:stamp}
}
export function makeChunk(c,stamp){return {schemaVersion:1,sample:false,hash:c.hash,bytes:c.bytes,base64:c.base64,createdAt:stamp}}
export async function verifyChunk(h,d){if(!d||d.schemaVersion!==1||d.sample!==false||d.hash!==h||!hashOK(h)||!Number.isInteger(d.bytes)||d.bytes<1||d.bytes>CHUNK||typeof d.base64!=='string'||d.base64.length>174764)throw Error('Invalid private chunk.');const b=un64(d.base64);if(b.length!==d.bytes||await sha103(b)!==h)throw Error('Chunk integrity mismatch.');return b}
export async function unpack(m,read){const out=new Uint8Array(m.bytes);let offset=0;for(const h of m.chunkHashes){const b=await verifyChunk(h,await read(h));if(b.length!==Math.min(CHUNK,m.bytes-offset))throw Error('Chunk length mismatch.');out.set(b,offset);offset+=b.length}if(offset!==m.bytes||await sha103(out)!==m.hash)throw Error('Payload integrity mismatch.');const text=new TextDecoder('utf-8',{fatal:true}).decode(out);validate(text);return text}
export function originalOwner(text){
 const normalized=text.replace(/^\uFEFF/,'').replace(/\s+/g,'').replace(/'/g,'"');
 const m=normalized.match(/^rules_version="2";servicecloud\.firestore\{match\/databases\/\{database\}\/documents\{match\/users\/\{userId\}\/\{document=\*\*\}\{allowread,write:ifrequest\.auth!=null&&request\.auth\.uid==userId&&request\.auth\.uid=="([A-Za-z0-9_-]{1,128})";\}\}\}$/);
 if(!m)throw Error('Original rules do not match the reviewed owner-only rule structure. Stop before publishing.');return m[1]
}
export function rulesFor(uid){
 if(!uidOK(uid))throw Error('Invalid owner');
 return `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function originalOwner(userId) {
      return request.auth != null
        && request.auth.uid == userId
        && request.auth.uid == "${uid}";
    }
    function releaseOwner(userId) {
      return originalOwner(userId)
        && request.auth.token.email_verified == true
        && request.auth.token.firebase.sign_in_provider == 'google.com';
    }
    // Preserve the original owner access everywhere under the old user namespace
    // EXCEPT the new production collection, which has stricter rules below.
    match /users/{userId} {
      allow read, write: if originalOwner(userId);
    }
    match /users/{userId}/{collection}/{document=**} {
      allow read, write: if originalOwner(userId) && collection != 'lifeosProductionV1';
    }
    match /users/{userId}/lifeosProductionV1/{docId} {
      function validManifest() {
        let d = request.resource.data;
        return docId == 'manifest'
          && d.keys().hasAll(['schemaVersion','sample','format','revision','hash','bytes','chunkHashes','sourceRevision','sourceHash','updatedAt'])
          && d.keys().hasOnly(['schemaVersion','sample','format','revision','hash','bytes','chunkHashes','sourceRevision','sourceHash','updatedAt'])
          && d.schemaVersion == 1 && d.sample == false && d.format == 'lifeos-production-chunks-v1'
          && d.revision is int && d.revision > 0
          && d.hash is string && d.hash.matches('^[0-9a-f]{64}$')
          && d.sourceHash is string && d.sourceHash.matches('^[0-9a-f]{64}$')
          && d.sourceRevision is int && d.sourceRevision > 0
          && d.bytes is int && d.bytes > 0 && d.bytes <= 5242880
          && d.chunkHashes is list && d.chunkHashes.size() > 0 && d.chunkHashes.size() <= 40
          && d.updatedAt == request.time;
      }
      allow get: if releaseOwner(userId) && docId == 'manifest';
      allow create: if releaseOwner(userId) && validManifest()
        && request.resource.data.revision == 1
        && request.resource.data.sourceRevision == get(/databases/$(database)/documents/users/$(userId)/dashboard/2027).data.rev;
      allow update: if releaseOwner(userId) && validManifest()
        && request.resource.data.revision == resource.data.revision + 1
        && request.resource.data.sourceRevision == resource.data.sourceRevision
        && request.resource.data.sourceHash == resource.data.sourceHash;
      allow list, delete: if false;
      match /chunks/{hash} {
        function validChunk() {
          let d = request.resource.data;
          return docId == 'manifest' && hash.matches('^[0-9a-f]{64}$')
            && d.keys().hasAll(['schemaVersion','sample','hash','bytes','base64','createdAt'])
            && d.keys().hasOnly(['schemaVersion','sample','hash','bytes','base64','createdAt'])
            && d.schemaVersion == 1 && d.sample == false && d.hash == hash
            && d.bytes is int && d.bytes > 0 && d.bytes <= 131072
            && d.base64 is string && d.base64.size() > 0 && d.base64.size() <= 174764
            && d.createdAt == request.time;
        }
        allow get: if releaseOwner(userId) && docId == 'manifest' && hash.matches('^[0-9a-f]{64}$');
        allow create: if releaseOwner(userId) && validChunk();
        allow update, delete, list: if false;
      }
    }
  }
}
`
}
