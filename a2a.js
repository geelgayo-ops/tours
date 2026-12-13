// Address-to-address walk: geocode two points, route with the same OSRM foot
// service the app already uses, then ask tour-ai for real places along that corridor.
const A2A={from:null,to:null,len:'natural',direct:null,work:null,start:null,moved:null,skip:null,detourNote:'',phase:'form',_clear:false,_bound:false,_lock:false,_gps:0};
if(typeof window!=='undefined')window.__a2a=A2A;
const A2A_LENS=[['natural','המסלול הטבעי'],['k2','2 ק"מ'],['k4','4 ק"מ'],['k6','6 ק"מ'],['t30','~30 דק׳'],['t60','~60 דק׳'],['t90','~90 דק׳']];
const A2A_KM={k2:2,k4:4,k6:6,t30:2,t60:4,t90:6};
let _nomAt=0, a2aMap=null;

function a2aTargetM(){return (A2A_KM[A2A.len]||0)*1000}
function hebKm(m){const km=m/1000;const whole=Math.abs(km-Math.round(km))<0.05;const n=whole?String(Math.round(km)):(km>=10?km.toFixed(1):km.toFixed(1));return n+' ק"מ'}
function hebTime(sec){const m=Math.max(1,Math.round((+sec||0)/60));if(m<60)return 'כ־'+m+' דקות';const h=Math.floor(m/60),mm=m%60;const hs=h===1?'כשעה':h===2?'כשעתיים':'כ־'+h+' שעות';return mm?hs+' ו־'+mm+' דקות':hs}
function clipLabel(s,n){s=String(s||'').replace(/\s+/g,' ').trim();return s.length>(n||42)?s.slice(0,n-1)+'…':s}
function a2aErr(m){const e=$('a2aErr');if(e)e.textContent=m?('⚠️ '+m):'';if(m){try{toast(m)}catch(x){} if(e)e.scrollIntoView({block:'center'})}}
async function nomWait(){const d=1100-(_nomAt?Date.now()-_nomAt:1100);if(d>0)await new Promise(r=>setTimeout(r,d));_nomAt=Date.now()}
function cityFrom(a){if(!a)return '';return a.city||a.town||a.village||a.municipality||''}
function placeFromNom(r){
 const a=r&&r.address||{};
 const road=a.road||a.pedestrian||a.footway||'';
 const num=a.house_number||'';
 const named=(r&&r.name&&String(r.name).trim())||'';
 const roadLabel=road?(road.startsWith('רחוב')?road:'רחוב '+road)+(num?' '+num:''):'';
 const useName=named&&named!==road&&!/^\d+$/.test(named);
 const short=clipLabel((useName?named:roadLabel)||named||String((r&&r.display_name)||'').split(',')[0]||'הנקודה',48);
 return {lat:+r.lat,lng:+(r.lon!=null?r.lon:r.lng),short,name:short,road,num,city:cityFrom(a),display:r.display_name||short};
}
function shortPlace(p){return clipLabel((p&&(p.short||p.name))||'',40)}
function readableAddr(p){if(!p)return '';const base=p.short||p.name||'';if(p.city&&base&&base.indexOf(p.city)<0)return clipLabel(base+', '+p.city,80);return clipLabel(base||p.display||'',80)}
function llLine(coords){return (coords||[]).map(p=>Array.isArray(p)?{lat:+p[0],lng:+p[1]}:{lat:+p.lat,lng:+p.lng})}
function distToLine(lat,lng,line){
 if(!line||!line.length)return {d:1e12,along:0};
 if(line.length===1)return {d:havM(lat,lng,line[0].lat,line[0].lng),along:0};
 let best=1e12,along=0,acc=0,edge=null;const R=6371000,rad=Math.PI/180;
 for(let i=1;i<line.length;i++){
  const a=line[i-1],b=line[i],seg=havM(a.lat,a.lng,b.lat,b.lng);
  let t=0;
  if(seg>0.5){
   const cos=Math.cos((a.lat+b.lat)/2*rad);
   const bx=(b.lng-a.lng)*rad*cos*R,by=(b.lat-a.lat)*rad*R;
   const px=(lng-a.lng)*rad*cos*R,py=(lat-a.lat)*rad*R;
   const den=bx*bx+by*by;t=den>0?Math.max(0,Math.min(1,(px*bx+py*by)/den)):0;
  }
  const plat=a.lat+(b.lat-a.lat)*t,plng=a.lng+(b.lng-a.lng)*t,dd=havM(lat,lng,plat,plng);
  if(dd<best){best=dd;along=acc+seg*t;edge=(t<=0.02&&i===1)?'start':(t>=0.98&&i===line.length-1)?'end':null}
  acc+=seg;
 }
 return {d:best,along,edge};
}
function inCorridor(hit,total){
 if(!hit||hit.d>280)return false;
 if((hit.edge==='start'||hit.edge==='end')&&hit.d>70)return false;
 if(hit.along<50||(total&&hit.along>total-50)){if(hit.d>70)return false}
 return true;
}
function spaceAlong(list,gap){
 const sorted=list.slice().sort((a,b)=>(a.along||a._along||0)-(b.along||b._along||0)||(a.off||a._off||0)-(b.off||b._off||0));
 const out=[];
 sorted.forEach(p=>{
  const prev=out[out.length-1];
  const along=p.along!=null?p.along:p._along;
  const off=p.off!=null?p.off:p._off;
  if(prev){
   const pa=prev.along!=null?prev.along:prev._along;
   const po=prev.off!=null?prev.off:prev._off;
   if(along-pa<(gap||220)){if(off<po)out[out.length-1]=p;return}
  }
  out.push(p);
 });
 return out;
}
function pointAlong(coords,distM){
 const cum=[0];
 for(let i=1;i<coords.length;i++)cum.push(cum[i-1]+havM(coords[i-1][0],coords[i-1][1],coords[i][0],coords[i][1]));
 const total=cum[cum.length-1]||0,want=Math.max(0,Math.min(total,distM));
 let i=1;while(i<cum.length-1&&cum[i]<want)i++;
 const prev=Math.max(0,i-1),span=cum[i]-cum[prev];
 const t=span>0.5?Math.max(0,Math.min(1,(want-cum[prev])/span)):0;
 return {lat:coords[prev][0]+(coords[i][0]-coords[prev][0])*t,lng:coords[prev][1]+(coords[i][1]-coords[prev][1])*t,total};
}
function cutFromEnd(coords,keepM){
 if(!coords||coords.length<2)return null;
 const cum=[0];
 for(let i=1;i<coords.length;i++)cum.push(cum[i-1]+havM(coords[i-1][0],coords[i-1][1],coords[i][0],coords[i][1]));
 const total=cum[cum.length-1];
 if(!(total>200))return null;
 const keep=Math.min(total,Math.max(300,keepM));
 const fromStart=Math.max(0,total-keep);
 let i=1;while(i<cum.length-1&&cum[i]<fromStart)i++;
 const prev=Math.max(0,i-1),span=cum[i]-cum[prev];
 const t=span>0.5?Math.max(0,Math.min(1,(fromStart-cum[prev])/span)):0;
 const lat=coords[prev][0]+(coords[i][0]-coords[prev][0])*t,lng=coords[prev][1]+(coords[i][1]-coords[prev][1])*t;
 const walked=[[lat,lng]].concat(coords.slice(i)),skipped=coords.slice(0,i).concat([[lat,lng]]);
 let wd=0;for(let k=1;k<walked.length;k++)wd+=havM(walked[k-1][0],walked[k-1][1],walked[k][0],walked[k][1]);
 return {start:{lat,lng},walked,skipped,dist:Math.round(wd),total:Math.round(total)};
}
function destPoint(lat,lng,bearingDeg,distM){
 const R=6371000,rad=Math.PI/180,br=bearingDeg*rad,φ1=lat*rad,λ1=lng*rad,δ=distM/R;
 const φ2=Math.asin(Math.sin(φ1)*Math.cos(δ)+Math.cos(φ1)*Math.sin(δ)*Math.cos(br));
 const λ2=λ1+Math.atan2(Math.sin(br)*Math.sin(δ)*Math.cos(φ1),Math.cos(δ)-Math.sin(φ1)*Math.sin(φ2));
 return {lat:φ2/rad,lng:λ2/rad};
}
function bearingDeg(a,b){
 const rad=Math.PI/180,y=Math.sin((b.lng-a.lng)*rad)*Math.cos(b.lat*rad);
 const x=Math.cos(a.lat*rad)*Math.sin(b.lat*rad)-Math.sin(a.lat*rad)*Math.cos(b.lat*rad)*Math.cos((b.lng-a.lng)*rad);
 return (Math.atan2(y,x)/rad+360)%360;
}
function slimCoords(coords){return (coords||[]).map(p=>[+Number((+p[0]).toFixed(6)),+Number((+p[1]).toFixed(6))])}
function sampleLine(coords,n){
 if(!coords||!coords.length)return [];
 if(coords.length<=n)return slimCoords(coords);
 const out=[];for(let i=0;i<n;i++){const p=coords[Math.round(i*(coords.length-1)/(n-1))];out.push([+Number(p[0].toFixed(5)),+Number(p[1].toFixed(5))])}
 return out;
}
async function osrmRoute(pts){
 const c=pts.map(p=>`${p.lng},${p.lat}`).join(';');
 const r=await fetch('https://routing.openstreetmap.de/routed-foot/route/v1/foot/'+c+'?overview=full&geometries=geojson');
 if(!r.ok)throw new Error('osrm '+r.status);
 const d=await r.json();const rt=d.routes&&d.routes[0];
 if(!rt||!rt.geometry)throw new Error('no route');
 return {coords:rt.geometry.coordinates.map(([x,y])=>[+y,+x]),dist:Math.round(rt.distance),sec:Math.round(rt.duration)};
}
async function a2aGeocode(q){
 await nomWait();
 const r=await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=6&q='+encodeURIComponent(q),{headers:{'Accept-Language':'he,en'}});
 if(!r.ok)throw new Error('geocode '+r.status);
 return r.json();
}
async function a2aReverse(lat,lng){
 await nomWait();
 const r=await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=18&lat=${lat}&lon=${lng}`,{headers:{'Accept-Language':'he,en'}});
 if(!r.ok)throw new Error('reverse '+r.status);
 const d=await r.json();
 if(!d||!d.lat)return null;
 return placeFromNom(d);
}

function a2aEnsureBox(){
 if($('planMode'))return;
 const plan=`<div class="fld" id="planMode" style="display:none"><b>איך מתכננים?</b><div class="seg"><button type="button" id="pmPlace" onclick="setPlanMode('new')">🌍 סיור במקום</button><button type="button" id="pmA2a" onclick="setPlanMode('a2a')">מכתובת לכתובת</button></div></div>`;
 const shape=`<div class="fld" id="routeShape" style="display:none"><b>צורת המסלול</b><div class="seg" id="routeSeg"><button type="button" id="rsReg" onclick="setRouteShape(false)">מסלול רגיל</button><button type="button" id="rsCirc" onclick="setRouteShape(true)">מסלול מעגלי</button></div><div id="routeNote" style="font-size:13px;color:#444;margin-top:6px"></div></div>`;
 const box=`<div class="fld" id="a2aBox" style="display:none"><b>מכתובת לכתובת</b>
<div class="note" style="font-weight:400;font-size:13px;background:#eff6ff;border-color:#60a5fa">סיור הליכה מנקודת התחלה לנקודת סיום, עם מקומות אמיתיים לאורך המסלול. נשמר אצלכם ב«הסיורים שלי» ולא מתפרסם לקהילה.</div>
<div style="margin-top:8px"><b>נקודת התחלה</b></div>
<div class="row"><button type="button" onclick="a2aGps()">📍 המיקום הנוכחי כהתחלה</button></div>
<div style="display:flex;gap:6px;margin-top:8px"><input type="text" id="a2aFrom" placeholder="למשל ויצמן 6, תל אביב" autocomplete="off"><button type="button" onclick="a2aSearch('from')">🔍</button></div>
<div id="a2aFromRes"></div><div id="a2aFromSel" style="margin-top:6px;font-weight:600"></div>
<div style="margin-top:10px"><b>נקודת סיום</b></div>
<div style="display:flex;gap:6px;margin-top:8px"><input type="text" id="a2aTo" placeholder="למשל טולדאנו 4, תל אביב" autocomplete="off"><button type="button" onclick="a2aSearch('to')">🔍</button></div>
<div id="a2aToRes"></div><div id="a2aToSel" style="margin-top:6px;font-weight:600"></div>
<div style="margin-top:10px"><b>אורך הסיור</b></div>
<div class="seg" id="a2aLen"></div>
<div id="a2aLenNote" style="font-size:13px;color:#666;margin-top:6px"></div>
<div id="a2aErr" style="color:#b91c1c;font-weight:600;margin-top:6px"></div>
<div id="a2aAlert" style="display:none"></div></div>`;
 $('newBox').insertAdjacentHTML('beforebegin',plan);
 $('newBox').insertAdjacentHTML('afterend',shape+box);
 a2aBind();
}
function a2aBind(){
 if(A2A._bound)return;A2A._bound=true;
 $('a2aFrom').addEventListener('input',()=>{A2A._gps++;A2A.from=null;$('a2aFromSel').textContent='';a2aErr('');A2A.phase='form';a2aHideAlert()});
 $('a2aTo').addEventListener('input',()=>{A2A.to=null;$('a2aToSel').textContent='';a2aErr('');A2A.phase='form';a2aHideAlert()});
 $('a2aFrom').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();a2aSearch('from')}});
 $('a2aTo').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();a2aSearch('to')}});
}
function a2aHideAlert(){const n=$('a2aAlert');if(n){n.style.display='none';n.innerHTML=''}a2aKillMap()}
function a2aKillMap(){if(a2aMap){try{a2aMap.remove()}catch(e){}a2aMap=null}}
function setPlanMode(m){MODE=m;su.area=m==='a2a'?'a2a':'new';if(m!=='a2a'){A2A.phase='form';a2aHideAlert()}renderSetup()}
function setRouteShape(circular){su.circular=!!circular;renderSetup()}
function a2aOnOpen(){A2A.from=A2A.to=A2A.direct=A2A.work=A2A.start=A2A.moved=A2A.skip=null;A2A.detourNote='';A2A.len='natural';A2A.phase='form';A2A._clear=true}
function a2aSetLen(id){A2A.len=id;A2A.direct=A2A.work=null;A2A.phase='form';A2A.moved=null;A2A.skip=null;A2A.detourNote='';a2aHideAlert();a2aPaintLen()}
function a2aPaintLen(){
 const box=$('a2aLen');if(!box)return;
 box.innerHTML=A2A_LENS.map(([id,lab])=>`<button type="button" class="${A2A.len===id?'on':''}" onclick="a2aSetLen('${id}')">${lab}</button>`).join('');
 const note=$('a2aLenNote');
 if(note)note.textContent=A2A.len==='natural'
  ?'המסלול הטבעי הוא מרחק ההליכה הישיר בין הכתובות. אם הוא ארוך מ־6 ק"מ, נשאל אם לקצר.'
  :'כ־30 דקות הן בערך 2 ק"מ הליכה, כשעה בערך 4 ק"מ, וכשעה וחצי בערך 6 ק"מ (בלי עצירות ארוכות).';
}
function paintPlan(){
 a2aEnsureBox();
 const a2a=MODE==='a2a'||su.area==='a2a';
 const planning=a2a||MODE==='new'||su.area==='new';
 $('planMode').style.display=planning?'':'none';
 $('pmPlace').classList.toggle('on',planning&&!a2a);
 $('pmA2a').classList.toggle('on',a2a);
 $('newBox').style.display=planning&&!a2a?'':'none';
 $('a2aBox').style.display=a2a?'':'none';
 if($('routeShape'))$('routeShape').style.display=(planning&&!a2a)?'':'none';
 if($('rsReg')){$('rsReg').classList.toggle('on',!su.circular);$('rsReg').setAttribute('aria-pressed',su.circular?'false':'true')}
 if($('rsCirc')){$('rsCirc').classList.toggle('on',!!su.circular);$('rsCirc').setAttribute('aria-pressed',su.circular?'true':'false')}
 if($('routeNote'))$('routeNote').textContent='מסלול מעגלי: התחלה וסיום קרובים אחד לשני.';
 if($('goBtn'))$('goBtn').textContent=a2a?'✨ צרו סיור מכתובת לכתובת':(planning?'✨ צרו לי סיור':'יוצאים לסיור! 🚶');
 const durFld=$('sDur')&&$('sDur').parentElement;if(durFld)durFld.style.display=a2a?'none':'';
 if(A2A._clear){$('a2aFrom').value='';$('a2aTo').value='';$('a2aFromRes').innerHTML='';$('a2aToRes').innerHTML='';$('a2aFromSel').textContent='';$('a2aToSel').textContent='';a2aErr('');a2aHideAlert();A2A._clear=false}
 else {
  if(A2A.from&&document.activeElement!==$('a2aFrom'))$('a2aFrom').value=A2A.from.query||$('a2aFrom').value;
  if(A2A.to&&document.activeElement!==$('a2aTo'))$('a2aTo').value=A2A.to.query||$('a2aTo').value;
  $('a2aFromSel').textContent=A2A.from?('📍 '+readableAddr(A2A.from)):'';
  $('a2aToSel').textContent=A2A.to?('📍 '+readableAddr(A2A.to)):'';
 }
 a2aPaintLen();
}
function a2aPick(which,i){
 const hit=(window._a2aHits&&window._a2aHits[which]||[])[i];if(!hit)return;
 const p=placeFromNom(hit);p.query=$(which==='from'?'a2aFrom':'a2aTo').value.trim()||p.short;
 if(which==='from'){A2A.from=p;$('a2aFromRes').innerHTML='';$('a2aFromSel').textContent='📍 '+readableAddr(p)}
 else {A2A.to=p;$('a2aToRes').innerHTML='';$('a2aToSel').textContent='📍 '+readableAddr(p)}
 A2A.direct=A2A.work=null;A2A.phase='form';A2A.moved=null;A2A.skip=null;a2aErr('');a2aHideAlert();
}
async function a2aSearch(which){
 const input=$(which==='from'?'a2aFrom':'a2aTo'),res=$(which==='from'?'a2aFromRes':'a2aToRes');
 const q=input.value.trim();if(!q){a2aErr(which==='from'?'הקלידו נקודת התחלה':'הקלידו נקודת סיום');return null}
 res.textContent='מחפש…';a2aErr('');
 try{
  const rows=await a2aGeocode(q);
  window._a2aHits=window._a2aHits||{};window._a2aHits[which]=rows;
  if(!rows.length){res.textContent='לא נמצא – נסו ניסוח אחר, עם שם העיר';return null}
  if(rows.length===1){res.innerHTML='';a2aPick(which,0);return A2A[which]}
  res.innerHTML=rows.map((x,i)=>`<div class="gr" onclick="a2aPick('${which}',${i})">📍 ${esc(x.display_name)}</div>`).join('');
  return null;
 }catch(e){res.textContent='';a2aErr('חיפוש הכתובת נכשל ('+e.message+') – בדקו חיבור ונסו שוב');return null}
}
function a2aGps(){
 if(!navigator.geolocation){a2aErr('אין GPS בדפדפן');return}
 const token=++A2A._gps;
 $('a2aFromSel').textContent='מאתר מיקום…';a2aErr('');
 const ok=async p=>{
  if(token!==A2A._gps)return;
  const la=p.coords.latitude,lo=p.coords.longitude;let place=null;
  try{place=await a2aReverse(la,lo)}catch(e){}
  if(token!==A2A._gps)return;
  const hit=place||{lat:la,lng:lo,short:la.toFixed(4)+', '+lo.toFixed(4),name:la.toFixed(4)+', '+lo.toFixed(4),city:'',road:'',num:''};
  hit.lat=la;hit.lng=lo;hit.query=hit.short;
  A2A.from=hit;$('a2aFrom').value=hit.short;$('a2aFromRes').innerHTML='';$('a2aFromSel').textContent='📍 '+readableAddr(hit);
  A2A.direct=null;A2A.phase='form';a2aHideAlert();
 };
 const fail=e=>{if(token!==A2A._gps)return;$('a2aFromSel').textContent=A2A.from?('📍 '+readableAddr(A2A.from)):'';a2aErr('אין גישה למיקום'+(e&&e.message?': '+e.message:''))};
 navigator.geolocation.getCurrentPosition(ok,()=>{
  if(token!==A2A._gps)return;
  navigator.geolocation.getCurrentPosition(ok,fail,{enableHighAccuracy:false,timeout:10000,maximumAge:300000});
 },{enableHighAccuracy:true,timeout:8000,maximumAge:15000});
}
async function a2aNeed(which){
 if(which==='from'&&A2A.from)return A2A.from;
 if(which==='to'&&A2A.to)return A2A.to;
 const q=$(which==='from'?'a2aFrom':'a2aTo').value.trim();
 if(!q){a2aErr(which==='from'?'בחרו נקודת התחלה, או השתמשו במיקום הנוכחי':'בחרו נקודת סיום');return null}
 let rows;
 try{rows=await a2aGeocode(q)}catch(e){a2aErr('חיפוש הכתובת נכשל ('+e.message+') – בדקו חיבור ונסו שוב');return null}
 window._a2aHits=window._a2aHits||{};window._a2aHits[which]=rows||[];
 if(!rows||!rows.length){a2aErr('לא מצאנו את "'+q+'" – נסו ניסוח אחר, עם שם העיר');return null}
 if(rows.length>1){const res=$(which==='from'?'a2aFromRes':'a2aToRes');res.innerHTML=rows.map((x,i)=>`<div class="gr" onclick="a2aPick('${which}',${i})">📍 ${esc(x.display_name)}</div>`).join('');a2aErr('נמצאו כמה כתובות. בחרו אחת מהרשימה.');return null}
 a2aPick(which,0);return A2A[which];
}

function a2aTooLong(dist){const t=a2aTargetM();if(t>0)return dist>t+150;return dist>6000}
function a2aMuchShorter(dist){const t=a2aTargetM();return !!(t&&dist<t*0.65&&t-dist>800)}
function a2aUse(route,start){A2A.work=route;A2A.start=start||A2A.from}

async function a2aComputeDirect(){
 $('busy').style.display='flex';$('busyT').textContent='מחשבים את מסלול ההליכה…';
 try{
  const rt=await osrmRoute([A2A.from,A2A.to]);
  A2A.direct=rt;A2A.work=rt;A2A.start=A2A.from;A2A.moved=null;A2A.skip=null;A2A.detourNote='';
  return rt;
 }catch(e){a2aErr('לא הצלחנו לחשב מסלול הליכה בין הכתובות. בדקו אותן ונסו שוב.');return null}
 finally{$('busy').style.display='none'}
}
function a2aDraw(host){
 a2aKillMap();
 const el=$('a2aMap');if(!el||!A2A.work)return;
 a2aMap=L.map(el,{zoomControl:false});
 L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,attribution:'Tiles © Esri'}).addTo(a2aMap);
 const layers=[];
 if(A2A.skip&&A2A.skip.length>1)layers.push(L.polyline(A2A.skip,{color:'#64748b',weight:4,opacity:.85,dashArray:'7 7'}).addTo(a2aMap));
 layers.push(L.polyline(A2A.work.coords,{color:'#c2410c',weight:5,opacity:.95}).addTo(a2aMap));
 const dot=(ll,color,text)=>{const m=L.circleMarker(ll,{radius:7,color:'#fff',weight:2,fillColor:color,fillOpacity:1}).addTo(a2aMap);m.bindTooltip(text,{permanent:true,direction:'top',offset:[0,-6]});return m};
 if(A2A.moved)dot([A2A.from.lat,A2A.from.lng],'#64748b','התחלה מקורית');
 dot([A2A.start.lat,A2A.start.lng],A2A.moved?'#16a34a':'#15803d',A2A.moved?'התחלה חדשה':'התחלה');
 dot([A2A.to.lat,A2A.to.lng],'#c2410c','סיום');
 const fit=()=>{a2aMap.invalidateSize();const b=L.latLngBounds(A2A.work.coords.map(p=>[p[0],p[1]]));if(A2A.skip)A2A.skip.forEach(p=>b.extend(p));if(A2A.moved)b.extend([A2A.from.lat,A2A.from.lng]);a2aMap.fitBounds(b,{padding:[28,28]})};
 setTimeout(fit,60);setTimeout(fit,350);
 if(host)host.scrollIntoView({block:'center'});
}
function a2aShowAlert(){
 a2aKillMap();
 A2A.phase='alert';A2A.moved=null;A2A.skip=null;A2A.work=A2A.direct;A2A.start=A2A.from;
 const dist=A2A.direct.dist,t=a2aTargetM();
 const why=t>0?`זה ארוך מהאורך שבחרתם (${hebKm(t)}).`:'זה ארוך מ־6 ק"מ.';
 const box=$('a2aAlert');
 box.style.display='block';
 box.innerHTML=`<div class="note" style="margin-top:10px">המסלול הישיר הוא <b>${hebKm(dist)}</b>, ${hebTime(A2A.direct.sec)} הליכה. ${why}</div>
<div id="a2aMap" style="height:240px;border-radius:12px;margin:8px 0;border:1px solid #e7e5e4;direction:ltr"></div>
<div style="font-size:13px;color:#444">הקו הכתום הוא כל ההליכה מההתחלה עד הסיום.</div>
<div class="row"><button type="button" class="pri" onclick="a2aChoose('full')">להמשיך עם המסלול המלא</button></div>
<div class="row"><button type="button" onclick="a2aChoose('short')">לקצר</button><button type="button" onclick="a2aChoose('cancel')">ביטול</button></div>`;
 a2aDraw(box);
}
function a2aShowShorten(){
 a2aKillMap();
 A2A.phase='shorten';
 const dist=A2A.direct.dist;
 const opts=[2,4,6].filter(k=>k*1000<dist-200);
 const preset=A2A_KM[A2A.len]&&opts.includes(A2A_KM[A2A.len])?A2A_KM[A2A.len]:(opts[0]||'');
 const box=$('a2aAlert');
 box.style.display='block';
 box.innerHTML=`<div class="note" style="margin-top:10px;background:#eff6ff;border-color:#60a5fa">לכמה ק"מ לקצר?</div>
<div style="font-size:13px;color:#444;margin-top:6px">המסלול הישיר הוא ${hebKm(dist)}. נקודת הסיום נשארת, ונקודת ההתחלה זזה אחורה לאורך המסלול.</div>
<div class="seg" id="a2aShort" style="margin-top:8px">${opts.map(k=>`<button type="button" class="${preset===k?'on':''}" onclick="a2aMarkKm(${k})">${k} ק"מ</button>`).join('')}</div>
<div style="display:flex;gap:6px;margin-top:8px;align-items:center"><input type="number" id="a2aCustomKm" min="0.4" max="30" step="0.1" inputmode="decimal" placeholder="מספר אחר" value="${preset}" style="max-width:140px"><button type="button" class="pri" onclick="a2aApplyShorten()">קצרו</button></div>
<div class="row"><button type="button" onclick="a2aShowAlert()">חזרה</button><button type="button" onclick="a2aChoose('cancel')">ביטול</button></div>`;
 window._a2aKm=preset||null;
}
function a2aMarkKm(k){window._a2aKm=k;const inp=$('a2aCustomKm');if(inp)inp.value=k;document.querySelectorAll('#a2aShort button').forEach(b=>b.classList.toggle('on',b.textContent.indexOf(String(k))===0))}
async function a2aApplyShorten(){
 const raw=$('a2aCustomKm')?$('a2aCustomKm').value:window._a2aKm;
 const km=parseFloat(String(raw).replace(',','.'));
 if(!(km>=0.4&&km<=40)){a2aErr('הקלידו אורך בקילומטרים, למשל 4');return}
 const keep=Math.round(km*1000);
 if(keep>A2A.direct.dist-150){a2aErr('האורך הזה לא קצר יותר מהמסלול הישיר ('+hebKm(A2A.direct.dist)+')');return}
 const cut=cutFromEnd(A2A.direct.coords,keep);
 if(!cut){a2aErr('לא הצלחנו לקצר את המסלול');return}
 $('busy').style.display='flex';$('busyT').textContent='מאתרים את נקודת ההתחלה החדשה…';
 let rev=null;try{rev=await a2aReverse(cut.start.lat,cut.start.lng)}catch(e){}finally{$('busy').style.display='none'}
 const addr=rev?readableAddr(rev):(cut.start.lat.toFixed(4)+', '+cut.start.lng.toFixed(4));
 const sec=Math.max(60,Math.round(A2A.direct.sec*(cut.dist/Math.max(1,A2A.direct.dist))));
 A2A.work={coords:cut.walked,dist:cut.dist,sec};
 A2A.skip=cut.skipped;
 A2A.start=Object.assign({},rev||{},{lat:cut.start.lat,lng:cut.start.lng,short:addr,name:addr,city:(rev&&rev.city)||(A2A.from&&A2A.from.city)||'',query:addr});
 A2A.moved={orig:readableAddr(A2A.from),addr,kmLabel:hebKm(cut.dist)};
 A2A.phase='moved';
 const sentence=`נקודת ההתחלה הוזזה ל${addr} כדי שהסיור יהיה ${hebKm(cut.dist)}; את הקטע עד לשם אפשר לעשות בתחבורה.`;
 const box=$('a2aAlert');
 box.style.display='block';
 box.innerHTML=`<div class="note" style="margin-top:10px;background:#ecfdf5;border-color:#16a34a">${esc(sentence)}</div>
<div id="a2aMap" style="height:260px;border-radius:12px;margin:8px 0;border:1px solid #e7e5e4;direction:ltr"></div>
<div style="font-size:13px;color:#444">הקו האפור המקווקו הוא הקטע עד להתחלה החדשה (אפשר בתחבורה). הקו הכתום הוא הסיור ברגל, עד הסיום שנשאר במקומו. ${hebKm(cut.dist)}, ${hebTime(sec)} הליכה.</div>
<div class="row"><button type="button" class="pri" onclick="a2aChoose('go')">צרו את הסיור לפי ההתחלה החדשה</button></div>
<div class="row"><button type="button" onclick="a2aShowShorten()">אורך אחר</button><button type="button" onclick="a2aChoose('cancel')">ביטול</button></div>`;
 a2aDraw(box);
}
async function a2aTryDetour(){
 const target=a2aTargetM(),direct=A2A.direct;
 const mid=pointAlong(direct.coords,direct.dist/2);
 const before=pointAlong(direct.coords,direct.dist*0.35),after=pointAlong(direct.coords,direct.dist*0.65);
 const br=(bearingDeg(before,after)+90)%360;
 let best=null;
 for(const side of [0,180]){
  for(const off of [400,800,1200]){
   const wp=destPoint(mid.lat,mid.lng,br+side,off);
   try{
    const rt=await osrmRoute([A2A.from,wp,A2A.to]);
    if(rt.dist>target*1.12||rt.dist>direct.dist+2500||rt.dist<direct.dist+250)continue;
    const score=Math.abs(rt.dist-target)+(rt.dist>target?400:0);
    if(!best||score<best.score)best={rt,score,off};
    if(rt.dist>=target*0.85&&rt.dist<=target*1.05)return best.rt;
   }catch(e){}
  }
 }
 return best?best.rt:null;
}
function a2aShowDetour(){
 a2aKillMap();
 A2A.phase='detour';
 const box=$('a2aAlert');
 box.style.display='block';
 box.innerHTML=`<div class="note" style="margin-top:10px;background:#eff6ff;border-color:#60a5fa">${esc(A2A.detourNote)}</div>
<div id="a2aMap" style="height:240px;border-radius:12px;margin:8px 0;border:1px solid #e7e5e4;direction:ltr"></div>
<div class="row"><button type="button" class="pri" onclick="a2aChoose('go')">המשיכו ליצירת הסיור</button></div>
<div class="row"><button type="button" onclick="a2aChoose('cancel')">ביטול</button></div>`;
 a2aDraw(box);
}
function a2aChoose(kind){
 if(kind==='cancel'){A2A.phase='form';A2A.work=null;A2A.moved=null;A2A.skip=null;A2A.detourNote='';a2aHideAlert();a2aErr('');return}
 if(kind==='short'){a2aShowShorten();return}
 if(kind==='full'){A2A.work=A2A.direct;A2A.start=A2A.from;A2A.moved=null;A2A.skip=null;A2A.phase='go'}
 if(kind==='full'||kind==='go')a2aProceed();
}

function poiScore(p){let s=0;if(p.wiki)s+=5;const k=String(p.kind||'');if(/historic|monument|memorial|attraction|museum|artwork|gallery|viewpoint|worship|marketplace|theatre|fountain|tower/.test(k))s+=3;if(/park|garden/.test(k))s+=1;return s}
function bucketPois(list,n){
 const sorted=list.slice().sort((a,b)=>a.along-b.along);
 if(sorted.length<=n)return sorted;
 const out=[],used=new Set();
 for(let i=0;i<n;i++){
  const a=Math.floor(i*sorted.length/n),b=Math.max(a+1,Math.floor((i+1)*sorted.length/n));
  let best=null;for(let j=a;j<b;j++){if(used.has(j))continue;if(!best||poiScore(sorted[j])>poiScore(best.p))best={j,p:sorted[j]}}
  if(!best)continue;used.add(best.j);out.push(best.p);
 }
 return out.length?out:sorted.slice(0,n);
}
async function corridorPois(coords){
 const line=llLine(coords);
 let south=90,north=-90,west=180,east=-180;
 coords.forEach(([la,lo])=>{south=Math.min(south,la);north=Math.max(north,la);west=Math.min(west,lo);east=Math.max(east,lo)});
 const midLat=(south+north)/2,latPad=450/111320,lngPad=450/(111320*Math.cos(midLat*Math.PI/180));
 south-=latPad;north+=latPad;west-=lngPad;east+=lngPad;
 const bbox=`(${south},${west},${north},${east})`;
 const q=`[out:json][timeout:25];(nwr["historic"]["name"]${bbox};nwr["tourism"~"attraction|museum|viewpoint|artwork|gallery"]["name"]${bbox};nwr["amenity"~"place_of_worship|marketplace|theatre|fountain|townhall"]["name"]${bbox};nwr["leisure"~"park|garden"]["name"]${bbox};nwr["man_made"~"tower|lighthouse"]["name"]${bbox};);out center tags 250;`;
 const out=[],seen=new Set();
 const add=(name,lat,lng,kind,wiki,hours)=>{
  if(!name||!Number.isFinite(+lat)||!Number.isFinite(+lng)||seen.has(name))return;
  const hit=distToLine(+lat,+lng,line);
  if(hit.d>520)return;
  seen.add(name);const o={name,lat:+lat,lng:+lng,kind:kind||'',wiki:wiki||'',along:hit.along,off:hit.d,edge:hit.edge};
  const h=typeof hours==='string'?hours.trim():'';if(h&&h.length<=300)o.hours=h;out.push(o);
 };
 const endpoints=['https://overpass-api.de/api/interpreter','https://overpass.private.coffee/api/interpreter'];
 for(const ep of endpoints){
  if(out.length>=8)break;
  try{
   const ac=new AbortController();const tm=setTimeout(()=>ac.abort(),22000);
   const d=await (await fetch(ep,{method:'POST',body:'data='+encodeURIComponent(q),signal:ac.signal})).json();
   clearTimeout(tm);
   (d.elements||[]).forEach(e=>{const t=e.tags||{};add(t.name,e.lat??e.center?.lat,e.lon??e.center?.lon,t.historic||t.tourism||t.amenity||t.leisure||t.man_made,t.wikipedia,t.opening_hours)});
  }catch(e){}
 }
 if(out.length<6){
  const picks=[coords[0],coords[Math.floor(coords.length/2)],coords[coords.length-1]];
  for(const p of picks){
   try{
    const w=await (await fetch(`https://en.wikipedia.org/w/api.php?action=query&list=geosearch&gscoord=${p[0]}|${p[1]}&gsradius=2500&gslimit=20&format=json&origin=*`)).json();
    (w.query?.geosearch||[]).forEach(g=>add(g.title,g.lat,g.lon,'wikipedia','en:'+g.title));
   }catch(e){}
  }
 }
 const kb=(typeof KNOWLEDGE==='object'&&KNOWLEDGE)||{};
 (kb.entries||[]).forEach(e=>{if(e&&e.type!=='background')add(e.name,+e.lat,+e.lng,'curated',e.source&&e.source.url||'')});
 const total=routeLen(coords);
 let pool=spaceAlong(out.filter(p=>inCorridor({d:p.off,along:p.along,edge:p.edge},total)),220);
 if(pool.length<6){
  const extra=out.filter(p=>p.off<=400&&p.along>80&&!pool.some(q=>q.name===p.name)).sort((a,b)=>a.off-b.off);
  pool=spaceAlong(pool.concat(extra),200);
 }
 return pool.slice(0,8);
}
function routeLen(coords){let t=0;for(let i=1;i<coords.length;i++)t+=havM(coords[i-1][0],coords[i-1][1],coords[i][0],coords[i][1]);return t}
function a2aKnowledge(coords){
 const kb=(typeof KNOWLEDGE==='object'&&KNOWLEDGE)||{},line=llLine(coords);
 return (kb.entries||[]).filter(e=>e&&e.name&&Number.isFinite(+e.lat)&&Number.isFinite(+e.lng)&&distToLine(+e.lat,+e.lng,line).d<=450).map(e=>({id:e.id,type:e.type==='background'?'background':'place',name:e.name,aliases:e.aliases||[],lat:+e.lat,lng:+e.lng,city:e.city||'',neighborhood:e.neighborhood||'',address:e.address||'',facts:e.facts||[],story:e.story||'',source:e.source||null}));
}
function orderAlong(stations,coords){
 const line=llLine(coords);
 return stations.map(st=>{const q=distToLine(+st.lat,+st.lng,line);return Object.assign({},st,{_along:q.along,_off:q.d,_edge:q.edge})}).sort((a,b)=>a._along-b._along);
}
function pubStation(s){const o={name:s.name||'',where:s.where||'',dir:s.dir||'',parents:s.parents||'',kids:s.kids||'',q:s.q||'',video:s.video||'',lat:+s.lat,lng:+s.lng,osm:s.osm||s.name||''};const h=typeof s.hours==='string'?s.hours.trim():(typeof s.opening_hours==='string'?s.opening_hours.trim():'');if(h)o.hours=h.slice(0,300);return o}
function a2aBookends(ai,start,end){
 const moved=A2A.moved;
 const sentence=moved?`נקודת ההתחלה הוזזה ל${moved.addr} כדי שהסיור יהיה ${moved.kmLabel}; את הקטע עד לשם אפשר לעשות בתחבורה.`:'';
 const first={name:'נקודת התחלה',where:readableAddr(start),dir:sentence||'זו נקודת ההתחלה. עמדו כאן וצאו לכיוון התחנה הבאה.',parents:sentence||`כאן מתחיל הסיור, ב${readableAddr(start)}.`,kids:'',q:'מה הדבר הראשון שמושך את העין ברחוב?',video:'',lat:start.lat,lng:start.lng};
 const last={name:'נקודת סיום',where:readableAddr(end),dir:'ממשיכים ברגל עד נקודת הסיום.',parents:`כאן נגמר הסיור, ב${readableAddr(end)}.`,kids:'',q:'מה השתנה בנוף מאז תחנת ההתחלה?',video:'',lat:end.lat,lng:end.lng};
 const mid=ai.filter(s=>havM(s.lat,s.lng,start.lat,start.lng)>55&&havM(s.lat,s.lng,end.lat,end.lng)>55);
 return [first].concat(mid).concat([last]).map((s,i)=>Object.assign({},s,{n:i+1}));
}
async function a2aGenerate(){
 const start=A2A.start||A2A.from,end=A2A.to,route=A2A.work||A2A.direct;
 if(!start||!end||!route){a2aErr('חסר מסלול. נסו שוב.');return null}
 $('busy').style.display='flex';$('busyT').textContent='מחפשים מקומות לאורך המסלול…';
 try{
  const found=await corridorPois(route.coords);
  if(found.length<3){a2aErr('לא נמצאו מספיק מקומות מעניינים לאורך המסלול. נסו כתובות אחרות.');return null}
  const sendN=route.dist<2500?7:8;
  const pois=bucketPois(found,Math.min(sendN,found.length)).map(p=>{const o={name:p.name,lat:+p.lat.toFixed(6),lng:+p.lng.toFixed(6),kind:String(p.kind||'').slice(0,40),wiki:p.wiki||''};if(p.hours)o.hours=p.hours;return o});
  const knowledge=a2aKnowledge(route.coords);
  const city=(start.city||end.city||A2A.from.city||'').trim();
  const dur=route.dist<2500?60:90;
  su.dur=dur;
  if(!SB){a2aErr('אין חיבור לשרת הסיורים. בדקו את הרשת ונסו שוב.');return null}
  $('busyT').textContent='כותבים את ההדרכה לכל תחנה…';
  const body={lat:start.lat,lng:start.lng,place:clipLabel((city?city+': ':'')+'מ'+readableAddr(start)+' ל'+readableAddr(end),180),dur,lang:su.lang==='en'?'en':'he',adults:su.adults,kids:su.kids,ages:su.ages,pois,knowledge,walk:{end:{lat:end.lat,lng:end.lng,name:readableAddr(end)},corridor_m:280,target_m:Math.round(route.dist),route:sampleLine(route.coords,36)}};
  const {data,error}=await tourCall(body);
  if(error||!data||data.error){let m=data&&data.error;try{m=m||(await error.context.json()).error}catch(e){}window.__genErr=m||String(error);
   a2aErr(m==='rate_limit'?'הגעתם למגבלת הסיורים היומית – נסו מחר':m==='not_enough_places'?'לא נמצאו מספיק מקומות מעניינים לאורך המסלול – נסו מסלול אחר':'יצירת הסיור נכשלה ('+(m||'שגיאת שרת')+'), נסו שוב');return null}
  const raw=(data.stations||[]).filter(s=>Number.isFinite(+s.lat)&&Number.isFinite(+s.lng));
  try{if(typeof stampHours==='function')stampHours(raw,found)}catch(e){}
  const total=routeLen(route.coords);
  let ai=spaceAlong(orderAlong(raw,route.coords).filter(s=>inCorridor({d:s._off,along:s._along,edge:s._edge},total)),220);
  if(ai.length<2)ai=spaceAlong(orderAlong(raw,route.coords).filter(s=>s._off<=400&&(!s._edge||s._off<=80)),250);
  if(!ai.length){a2aErr('לא נמצאו תחנות ממש על המסלול. נסו שוב או בחרו אורך אחר.');return null}
  const stations=a2aBookends(ai.map(pubStation),start,end);
  $('busyT').textContent='מחשבים את המסלול הסופי…';
  let final=null;
  try{final=await osrmRoute(stations.map(s=>({lat:s.lat,lng:s.lng})))}catch(e){final=null}
  const coords=final?slimCoords(final.coords):stations.map(s=>[s.lat,s.lng]);
  const dist=final?final.dist:route.dist,sec=final?final.sec:route.sec;
  const id=(data.id)||(crypto.randomUUID?crypto.randomUUID():('a2a-'+Date.now()));
  const title='מ'+shortPlace(start)+' ל'+shortPlace(end);
  const saved={id,title,place:city||'סיור',lat:start.lat,lng:start.lng,lang:body.lang,duration:dur,stations,route:{coords,dist,dur:Math.round(sec/60)},skip:A2A.moved&&A2A.skip?slimCoords(A2A.skip):null,a2a:1,private:!!(data&&data.private===true),from:readableAddr(A2A.from),to:readableAddr(end)};
  try{if(typeof track==='function')track('tour_generated',{path:(location.pathname+'#generate').slice(0,500),tourId:'gen:'+id,lang:body.lang})}catch(e){}
  GEN[id]=saved;localStorage.setItem(GK,JSON.stringify(GEN));regGen(saved);
  window.__gen=saved;
  try{status(`המסלול: ${hebKm(dist)}, ${hebTime(sec)} הליכה`)}catch(e){}
  try{toast('הסיור נשמר ב«הסיורים שלי»')}catch(e){}
  A2A.phase='form';
  return 'gen:'+id;
 }catch(e){window.__genErr=String(e);a2aErr('יצירת הסיור נכשלה: '+e.message);return null}
 finally{$('busy').style.display='none'}
}
function a2aFinish(key){
 MODE='tour';su.area=key;renderMyGen();ensureOpt(key);$('sArea').value=key;
 if(su.req&&su.req!==(st.setup||{}).req)send('tour_feedback',{tour:null,free_text:'בקשת אזור: '+su.req,req_area:su.req});
 if(su.kids>0)su.showKids=true;loadTour(key);st.setup=JSON.parse(JSON.stringify(su));save();
 $('setup').classList.add('hidden');$('home').style.display='none';history.replaceState({v:'tour'},'');renderChip();
 setTimeout(()=>map.invalidateSize(),50);
}
async function a2aProceed(){
 if(A2A._lock)return;A2A._lock=true;
 try{const key=await a2aGenerate();if(key)a2aFinish(key)}finally{A2A._lock=false}
}
async function genA2A(){
 if(A2A._lock)return null;
 if(A2A.phase==='alert'||A2A.phase==='shorten'||A2A.phase==='moved'||A2A.phase==='detour'){const n=$('a2aAlert');if(n)n.scrollIntoView({block:'center'});return null}
 a2aErr('');
 A2A._lock=true;
 try{
  $('busy').style.display='flex';$('busyT').textContent='מאתרים את הכתובות…';
  try{
   const from=await a2aNeed('from');if(!from)return null;
   const to=await a2aNeed('to');if(!to)return null;
  }finally{$('busy').style.display='none'}
  if(havM(A2A.from.lat,A2A.from.lng,A2A.to.lat,A2A.to.lng)<180){a2aErr('הכתובות קרובות מדי לסיור הליכה. בחרו נקודת סיום רחוקה יותר.');return null}
  const direct=await a2aComputeDirect();if(!direct)return null;
  if(direct.dist<250){a2aErr('הכתובות קרובות מדי לסיור הליכה. בחרו נקודת סיום רחוקה יותר.');return null}
  if(a2aTooLong(direct.dist)){a2aShowAlert();return null}
  if(a2aMuchShorter(direct.dist)){
   $('busy').style.display='flex';$('busyT').textContent='מחפשים עיקוף קל כדי להתקרב לאורך שבחרתם…';
   let det=null;try{det=await a2aTryDetour()}catch(e){det=null}finally{$('busy').style.display='none'}
   if(det){A2A.work=det;A2A.start=A2A.from;A2A.skip=null;A2A.moved=null;A2A.detourNote=`המסלול הישיר הוא רק ${hebKm(direct.dist)}, קצר מהאורך שבחרתם (${hebKm(a2aTargetM())}). הוספנו עיקוף קל של ${hebKm(det.dist)} כדי שיהיה מקום לתחנות, בלי להתרחק יותר מדי.`}
   else A2A.detourNote=`המסלול הישיר הוא ${hebKm(direct.dist)}, קצר מהאורך שבחרתם (${hebKm(a2aTargetM())}). לא מצאנו עיקוף קל שמתאים, אז הסיור יישאר על המסלול הישיר.`;
   a2aShowDetour();return null;
  }
  const key=await a2aGenerate();
  if(key)MODE='tour';
  return key;
 }finally{A2A._lock=false}
}
