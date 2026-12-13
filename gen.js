const GK='tours_gen_v1';let GEN=JSON.parse(localStorage.getItem(GK)||'{}');
function regGen(g){TOURS['gen:'+g.id]={name:g.place||g.title,title:'🌍 '+g.title,stations:g.stations,route:g.route?{coords:g.route.coords,dist:g.route.dist}:null,gen:1,lat:g.lat,lng:g.lng,skip:g.skip||null};AREAS['gen:'+g.id]=(g.a2a&&g.place&&g.title)?(g.place+' – '+g.title):(g.place||g.title)}
Object.values(GEN).forEach(regGen);
function renderMyGen(){$('myGen').innerHTML=Object.values(GEN).map(g=>`<option value="gen:${g.id}">🌍 ${g.title}</option>`).join('');$('myGen').style.display=Object.keys(GEN).length?'':'none'}
function geoUA(){return {'Accept-Language':(typeof su!=='undefined'&&su&&su.lang==='en')?'en':'he,en'}}
function havM(a,b,c,d){const R=6371000,r=Math.PI/180,x=(d-b)*r*Math.cos((a+c)/2*r),y=(c-a)*r;return Math.sqrt(x*x+y*y)*R}
function knowledgeNear(la,lo){const kb=(typeof KNOWLEDGE==="object"&&KNOWLEDGE)||{},rad=+kb.radius_m||1500;
 return (kb.entries||[]).filter(e=>e&&e.name&&Number.isFinite(+e.lat)&&Number.isFinite(+e.lng)&&havM(la,lo,+e.lat,+e.lng)<=rad).map(e=>({id:e.id,type:e.type==='background'?'background':'place',name:e.name,aliases:e.aliases||[],lat:+e.lat,lng:+e.lng,city:e.city||'',neighborhood:e.neighborhood||'',address:e.address||'',facts:e.facts||[],story:e.story||'',source:e.source||null}))}
async function geoSearch(){const q=$('gq').value.trim();if(!q)return;$('gRes').textContent='מחפש…';
 try{const r=await (await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&q='+encodeURIComponent(q),{headers:geoUA()})).json();
  window._gr=r;$('gRes').innerHTML=r.length?r.map((x,i)=>`<div class="gr" onclick="pickLoc(+_gr[${i}].lat,+_gr[${i}].lon,_gr[${i}].display_name)">📍 ${x.display_name}</div>`).join(''):'לא נמצא – נסו ניסוח אחר באנגלית'}catch(e){$('gRes').textContent='שגיאת חיפוש'}}
function useGps(){if(!navigator.geolocation){toast('אין GPS בדפדפן');return}$('gSel').textContent='מאתר מיקום…';
 navigator.geolocation.getCurrentPosition(async p=>{const la=p.coords.latitude,lo=p.coords.longitude;let nm=`${la.toFixed(4)}, ${lo.toFixed(4)}`;
  try{const r=await (await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=16&lat=${la}&lon=${lo}`,{headers:geoUA()})).json();if(r.display_name)nm=r.display_name}catch(e){}
  pickLoc(la,lo,nm)},e=>{$('gSel').textContent='';toast('אין גישה למיקום: '+e.message)},{enableHighAccuracy:true,timeout:20000})}
async function pickLoc(la,lo,nm){su.loc={lat:la,lng:lo,name:String(nm).split(',').slice(0,3).join(',').trim()};$('gRes').innerHTML='';
 if(su.lang!=='he'&&su.lang!=='en')su.lang='he';renderSetup();if(!SB)return;
 const d=.03,dx=d/Math.cos(la*Math.PI/180),{data}=await SB.from('tours_generated').select('id,title,place,lat,lng,lang,duration,stations,route,rating_sum,rating_count').gte('lat',la-d).lte('lat',la+d).gte('lng',lo-dx).lte('lng',lo+dx).order('rating_count',{ascending:false}).limit(5);
 window._near=data||[];$('gNear').innerHTML=_near.length?'<div style="margin-top:8px;font-size:14px"><b>סיורים שכבר נוצרו בקרבת מקום:</b></div>'+_near.map((g,i)=>`<div class="gr" onclick="useNear(${i})">🌍 ${g.title} · ${g.stations.length} תחנות · ${g.lang==='en'?'English':'עברית'}${g.rating_count?` · ⭐${(g.rating_sum/g.rating_count).toFixed(1)} (${g.rating_count})`:''}</div>`).join('')+'<div style="font-size:12px;color:#666">או לחצו "יוצאים לסיור" ליצירת סיור חדש</div>':''}
function useNear(i){const g=_near[i];GEN[g.id]=g;localStorage.setItem(GK,JSON.stringify(GEN));regGen(g);su.area='gen:'+g.id;renderSetup();toast('נבחר: '+g.title)}
// gather real POIs in the browser (Overpass, fallback Nominatim+Wikipedia) and pass them to the server
function poiHours(v){const h=typeof v==='string'?v.trim():'';return h&&h.length<=300?h:''}
function stampHours(stations,pois){(stations||[]).forEach(s=>{if(!s)return;const has=(typeof s.hours==='string'&&s.hours.trim())||(typeof s.opening_hours==='string'&&s.opening_hours.trim());if(has)return;const list=(pois||[]).filter(p=>p&&poiHours(p.hours));const named=list.find(p=>String(p.name)===String(s.osm));const near=named||list.find(p=>havM(+s.lat,+s.lng,+p.lat,+p.lng)<40);if(near)s.hours=poiHours(near.hours)})}
async function clientPois(la,lo){const out=[],seen=new Set(),add=(name,lat,lng,kind,wiki,hours)=>{if(name&&lat&&!seen.has(name)){seen.add(name);const o={name,lat,lng,kind,wiki:wiki||''};const h=poiHours(hours);if(h)o.hours=h;out.push(o)}};
 const f=`(around:3000,${la},${lo})`,q=`[out:json][timeout:20];(nwr["historic"]["name"]${f};nwr["tourism"~"attraction|museum|viewpoint|artwork|gallery"]["name"]${f};nwr["amenity"~"place_of_worship|marketplace|theatre|fountain|townhall"]["name"]${f};nwr["leisure"~"park|nature_reserve"]["name"]${f};nwr["natural"~"beach|cape"]["name"]${f};nwr["man_made"~"pier|lighthouse"]["name"]${f};);out center tags 250;`;
 try{const ac=new AbortController();setTimeout(()=>ac.abort(),15000);const d=await (await fetch('https://overpass-api.de/api/interpreter',{method:'POST',body:'data='+encodeURIComponent(q),signal:ac.signal})).json();
  (d.elements||[]).forEach(e=>{const t=e.tags||{};add(t.name,e.lat??e.center?.lat,e.lon??e.center?.lon,t.historic||t.tourism||t.amenity||t.leisure||t.natural||t.man_made,t.wikipedia,t.opening_hours)})}catch(e){}
 if(out.length<8){try{const w=await (await fetch(`https://en.wikipedia.org/w/api.php?action=query&list=geosearch&gscoord=${la}|${lo}&gsradius=6000&gslimit=50&format=json&origin=*`)).json();(w.query?.geosearch||[]).forEach(g=>add(g.title,g.lat,g.lon,'wikipedia','en:'+g.title))}catch(e){}
  const dy=.04,dx=.04/Math.cos(la*Math.PI/180),vb=`${lo-dx},${la+dy},${lo+dx},${la-dy}`;
  for(const k of ['museum','monument','church','market','park','plaza','beach','viewpoint','pier','town hall']){try{$('busyT').textContent='מחפשים מקומות בסביבה… ('+k+')';
   (await (await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&extratags=1&limit=12&bounded=1&viewbox=${vb}&q=${encodeURIComponent(k)}`,{headers:geoUA()})).json()).forEach(x=>{if(!/resort|hotel|guest_house|hostel|restaurant/.test(x.type))add(x.name,+x.lat,+x.lon,x.type,'',x.extratags&&x.extratags.opening_hours)})}catch(e){}await new Promise(r=>setTimeout(r,1000))}}
 window.__lastPois=out;return out}
function tourDevice(){try{if(typeof tripmeDeviceId==='function')return tripmeDeviceId()}catch(e){}
 const k='tripme_session_id';let id=null;try{id=localStorage.getItem(k)}catch(e){}
 if(!id){id=(crypto.randomUUID&&crypto.randomUUID())||String(Date.now());try{localStorage.setItem(k,id)}catch(e){}}return id}
function tourNotrack(){try{return localStorage.getItem('tripme_notrack')==='1'}catch(e){return false}}
async function tourCall(body){body=body||{};body.device_id=tourDevice();body.notrack=tourNotrack();
 const headers={};
 try{if(SB){let {data}=await SB.auth.getSession();let s=data&&data.session;
  if(s&&s.expires_at&&s.expires_at*1000<Date.now()+60000){const r=await SB.auth.refreshSession();if(r&&r.data&&r.data.session)s=r.data.session}
  if(s&&s.access_token)headers.Authorization='Bearer '+s.access_token}}catch(e){}
 try{if(typeof track==='function')track('tour_generate',{path:(location.pathname+'#generate').slice(0,500),lang:body.lang||null})}catch(e){}
 return SB.functions.invoke('tour-ai',{body,headers})}
async function genTour(){if(!su.loc){toast('בחרו מיקום נוכחי או חפשו מקום');return null}
 $('busy').style.display='flex';$('busyT').textContent='מחפשים מקומות בסביבה…';
 try{const pois=await clientPois(su.loc.lat,su.loc.lng);$('busyT').textContent='כותבים את ההדרכה לכל תחנה…';
  const knowledge=knowledgeNear(su.loc.lat,su.loc.lng);
  const {data,error}=await tourCall({lat:su.loc.lat,lng:su.loc.lng,place:su.loc.name,dur:su.dur,lang:su.lang==='en'?'en':'he',adults:su.adults,kids:su.kids,ages:su.ages,pois,knowledge,circular:su.circular===true});
  if(error||!data||data.error){let m=data&&data.error;try{m=m||(await error.context.json()).error}catch(e){}window.__genErr=m||String(error);
   toast(m==='rate_limit'?'הגעתם למגבלת הסיורים היומית – נסו מחר':m==='not_enough_places'?'לא נמצאו מספיק מקומות מעניינים בסביבה – נסו מקום אחר':'יצירת הסיור נכשלה, נסו שוב');return null}
  try{if(typeof track==='function')track('tour_generated',{path:(location.pathname+'#generate').slice(0,500),tourId:'gen:'+data.id,lang:data.lang||su.lang})}catch(e){}
  try{stampHours(data.stations,pois)}catch(e){}
  GEN[data.id]=data;localStorage.setItem(GK,JSON.stringify(GEN));regGen(data);window.__gen=data;return 'gen:'+data.id}
 catch(e){window.__genErr=String(e);toast('יצירת הסיור נכשלה: '+e.message);return null}finally{$('busy').style.display='none'}}
