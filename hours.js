/* Lightweight reader for common OSM opening_hours values.
   Unknown or holiday-dependent strings stay unparsed so the UI can show
   the raw text without claiming the place is closed. Hours are never invented. */
(function(root){
const DAYS={su:0,mo:1,tu:2,we:3,th:4,fr:5,sa:6};
function escH(s){return String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}
function stationHours(s){
 if(!s) return '';
 const h=s.hours!=null?s.hours:s.opening_hours;
 return typeof h==='string'?h.trim():'';
}
function daySpan(a,b){
 const out=[]; let i=DAYS[a];
 for(let k=0;k<7;k++){out.push(i); if(i===DAYS[b]) break; i=(i+1)%7}
 return out;
}
function toMin(h,m,isStart){
 const hh=+h, mm=+m;
 if(!Number.isInteger(hh)||!Number.isInteger(mm)||mm<0||mm>59||hh<0) return null;
 if(hh===24){if(mm!==0||isStart) return null; return 1440}
 if(hh>23) return null;
 return hh*60+mm;
}
function splitRules(spec){
 const out=[];
 spec.split(';').forEach(part=>{
  const bits=part.split(',');
  let acc='';
  bits.forEach(bit=>{
   const b=bit.trim(); if(!b) return;
   const startsDay=/^(?:mo|tu|we|th|fr|sa|su)\b/i.test(b);
   if(acc && startsDay && /\d{1,2}:\d{2}/.test(acc)){out.push(acc.trim()); acc=b}
   else acc=acc?acc+', '+b:b;
  });
  if(acc.trim()) out.push(acc.trim());
 });
 return out;
}
function parseDays(chunk){
 const days=[];
 const bits=chunk.split(',');
 for(let i=0;i<bits.length;i++){
  const t=bits[i].trim(); if(!t) continue;
  const m=/^(mo|tu|we|th|fr|sa|su)(?:\s*-\s*(mo|tu|we|th|fr|sa|su))?$/i.exec(t);
  if(!m) return null;
  if(m[2]) daySpan(m[1].toLowerCase(),m[2].toLowerCase()).forEach(d=>days.push(d));
  else days.push(DAYS[m[1].toLowerCase()]);
 }
 return days;
}
function parseRule(part){
 let rest=part.trim();
 let days=null;
 const head=/^((?:(?:mo|tu|we|th|fr|sa|su)(?:\s*-\s*(?:mo|tu|we|th|fr|sa|su))?(?:\s*,\s*)?)+)\s+(.+)$/i.exec(rest);
 if(head && /^(?:mo|tu|we|th|fr|sa|su)/i.test(rest)){
  days=parseDays(head[1]);
  if(!days||!days.length) return null;
  rest=head[2].trim();
 }
 if(/^(off|closed)$/i.test(rest)) return {days:days, off:true, times:[]};
 const times=[];
 const segs=rest.split(/\s*,\s*/);
 for(let i=0;i<segs.length;i++){
  const tm=/^(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})$/.exec(segs[i].trim());
  if(!tm) return null;
  const a=toMin(tm[1],tm[2],true), b=toMin(tm[3],tm[4],false);
  if(a==null||b==null||a===b) return null;
  times.push([a,b]);
 }
 if(!times.length) return null;
 return {days:days, off:false, times:times};
}
function parseOpeningHours(raw){
 if(typeof raw!=='string') return null;
 let s=raw.replace(/"[^"]*"/g,' ').replace(/\s+/g,' ').trim();
 if(!s) return null;
 if(/^24\s*\/\s*7$/i.test(s)) return {always:true};
 if(/^(off|closed)$/i.test(s)) return {always:false};
 if(/[+]/.test(s)) return null;
 if(/\b(ph|sh|sunrise|sunset|dawn|dusk|week|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|easter)\b/i.test(s)) return null;
 if(/\d{4}/.test(s)) return null;
 if(/[^0-9A-Za-z,;:\-\s\/]/.test(s)) return null;
 const rules=[];
 const parts=splitRules(s);
 if(!parts.length) return null;
 for(let i=0;i<parts.length;i++){
  const rule=parseRule(parts[i]);
  if(!rule) return null;
  rules.push(rule);
 }
 return {rules:rules};
}
function covers(rule, day, mins){
 if(rule.off) return (rule.days==null||rule.days.indexOf(day)>=0)?'off':null;
 const prev=(day+6)%7;
 for(let i=0;i<rule.times.length;i++){
  const a=rule.times[i][0], b=rule.times[i][1];
  const on=rule.days==null||rule.days.indexOf(day)>=0;
  const onPrev=rule.days==null||rule.days.indexOf(prev)>=0;
  if(b>a){if(on&&mins>=a&&mins<b) return 'open'}
  else {if(on&&mins>=a) return 'open'; if(onPrev&&mins<b) return 'open'}
 }
 return null;
}
function evalOpeningHours(spec, now){
 const parsed=parseOpeningHours(spec);
 if(!parsed) return {parsed:false, open:null};
 if(parsed.always===true) return {parsed:true, open:true};
 if(parsed.always===false) return {parsed:true, open:false};
 const when=now instanceof Date?now:new Date();
 const day=when.getDay(), mins=when.getHours()*60+when.getMinutes();
 let open=false;
 for(let i=0;i<parsed.rules.length;i++){
  const hit=covers(parsed.rules[i], day, mins);
  if(hit==='open') open=true;
  else if(hit==='off') open=false;
 }
 return {parsed:true, open:open};
}
function hoursCardHtml(s, now){
 const raw=stationHours(s);
 if(!raw) return '';
 const ev=evalOpeningHours(raw, now||new Date());
 let badge='';
 if(ev.parsed) badge=ev.open?'<span class="oh-badge open">פתוח עכשיו</span>':'<span class="oh-badge shut">סגור כרגע</span>';
 return `<div class="oh"><div><b>שעות פתיחה:</b> <span dir="ltr" style="unicode-bidi:isolate">${escH(raw)}</span></div>${badge}</div>`;
}
function stationClosedNow(s, now){
 const raw=stationHours(s); if(!raw) return false;
 const ev=evalOpeningHours(raw, now||new Date());
 return !!(ev.parsed&&ev.open===false);
}
const api={stationHours,evalOpeningHours,hoursCardHtml,stationClosedNow};
Object.assign(root,api);
if(typeof module!=='undefined'&&module.exports) module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
