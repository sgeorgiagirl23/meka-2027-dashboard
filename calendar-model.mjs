export const SCOPES=Object.freeze(['https://www.googleapis.com/auth/calendar.events.readonly','https://www.googleapis.com/auth/calendar.calendarlist.readonly']);
export const MONTHS=Array.from({length:12},(_,i)=>new Intl.DateTimeFormat('en-US',{month:'long',timeZone:'UTC'}).format(new Date(Date.UTC(2027,i,1))));
const dateOK=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
export function shiftDay(d,n){if(!dateOK(d))throw Error('Invalid date');const x=new Date(d+'T00:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10);}
const central=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export function centralParts(ms){const p=Object.fromEntries(central.formatToParts(new Date(ms)).map(x=>[x.type,x.value]));return {date:p.year+'-'+p.month+'-'+p.day,time:p.hour+':'+p.minute};}
export function correctScopes(raw){const a=typeof raw==='string'?raw.trim().split(/\s+/):[];return a.length===SCOPES.length&&SCOPES.every(x=>a.includes(x));}
export function normalizeGoogle(r,c,year){
 if(r?.status==='cancelled'||!r?.start||!r?.end)return null;
 let start,end,time='',until='';
 if(dateOK(r.start.date)&&dateOK(r.end.date)){
  start=r.start.date;end=shiftDay(r.end.date,-1);if(end<start)return null;
 }else if(typeof r.start.dateTime==='string'&&typeof r.end.dateTime==='string'){
  const a=Date.parse(r.start.dateTime),b=Date.parse(r.end.dateTime);
  if(!Number.isFinite(a)||!Number.isFinite(b)||b<a)return null;
  const x=centralParts(a),y=centralParts(b),z=centralParts(Math.max(a,b-1));start=x.date;end=z.date;time=x.time;until=y.date===start?y.time:'';
 }else return null;
 const min=year+'-01-01',max=year+'-12-31';
 if(end<min||start>max)return null;
 if(start<min){start=min;time='';until='';}if(end>max){end=max;until='';}
 return {source:'Google',title:String(r.summary||'Untitled event').slice(0,300),category:String(c.summary||'Calendar').slice(0,200),start,end,time,until,readOnly:true};
}
export function manualRows(records,year){
 const mapping={CalendarEvents:'Life OS · manual',Experiences:'Life OS · experience',Reminders:'Life OS · reminder',TravelPlans:'Life OS · travel'};
 return records.filter(r=>r.sample===true&&r.year===year&&Object.hasOwn(mapping,r.tracker)&&dateOK(r.date)&&r.payload.status!=='Cancelled').map(r=>({source:'Life OS sample',title:r.payload.title,category:mapping[r.tracker],start:r.date,end:dateOK(r.payload.end)&&r.payload.end>=r.date?r.payload.end:r.date,time:'',until:'',readOnly:false}));
}
export function monthDays(year,month){
 const first=year+'-'+String(month+1).padStart(2,'0')+'-01',next=month===11?String(Number(year)+1)+'-01-01':year+'-'+String(month+2).padStart(2,'0')+'-01',days=[];
 for(let d=first;d<next;d=shiftDay(d,1))days.push(d);return {first,last:days.at(-1),days,offset:new Date(first+'T00:00:00Z').getUTCDay()};
}
export function overlaps(row,start,end=start){return row.start<=end&&row.end>=start;}
export function queryBounds(year){return {timeMin:year+'-01-01T00:00:00-06:00',timeMax:String(Number(year)+1)+'-01-01T00:00:00-06:00'};}
