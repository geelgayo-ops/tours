import { createClient } from "npm:@supabase/supabase-js@2";
const CORS={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const MODEL=Deno.env.get("GEMINI_MODEL")||"gemini-3.1-flash-lite", LIM_USER=15, LIM_IP=8;
const j=(b:unknown,s=200)=>new Response(JSON.stringify(b),{status:s,headers:{...CORS,"Content-Type":"application/json"}});
const s=(x:unknown,n=1500)=>typeof x==="string"?x.slice(0,n):"";
const UA={"User-Agent":"tours-app/1 (geelgayo-ops.github.io/tours)"};
const LN:Record<string,string>={he:"Hebrew",en:"English",ar:"Arabic",ru:"Russian"};
function dist(a:number,b:number,c:number,d:number){const R=6371e3,r=Math.PI/180,x=(d-b)*r*Math.cos((a+c)/2*r),y=(c-a)*r;return Math.sqrt(x*x+y*y)*R}
function osmHours(v:unknown){if(typeof v!=="string")return "";const h=v.trim();return h&&h.length<=300?h:""}
function putHours(row:any,v:unknown){const h=osmHours(v);if(h)row.hours=h;return row}
async function pois(lat:number,lng:number,rad:number){
 const f=`(around:${rad},${lat},${lng})`;
 const q=`[out:json][timeout:20];(nwr["historic"]["name"]${f};nwr["tourism"~"attraction|museum|viewpoint|artwork|gallery"]["name"]${f};nwr["amenity"~"place_of_worship|marketplace|theatre|fountain|townhall"]["name"]${f};nwr["leisure"~"park|nature_reserve"]["name"]${f};nwr["natural"~"beach|cape|peak"]["name"]${f};nwr["man_made"~"pier|lighthouse"]["name"]${f};);out center tags 300;`;
 const one=async(ep:string)=>{const r=await fetch(ep,{method:"POST",headers:{...UA,"Content-Type":"application/x-www-form-urlencoded"},body:"data="+encodeURIComponent(q),signal:AbortSignal.timeout(15000)});
  if(!r.ok) throw new Error(String(r.status)); return await r.json()};
 let d:any; try{d=await Promise.any(["https://overpass-api.de/api/interpreter","https://overpass.private.coffee/api/interpreter"].map(one))}catch(_){return null}
 const out:any[]=[],seen=new Set<string>();
 for(const e of d.elements||[]){const la=e.lat??e.center?.lat, lo=e.lon??e.center?.lon, nm=e.tags?.name; if(!la||!nm||seen.has(nm))continue; seen.add(nm);
  const t=e.tags; const row:any={name:nm,name_en:t["name:en"]||"",name_he:t["name:he"]||"",kind:t.historic||t.tourism||t.amenity||t.leisure||t.natural||t.man_made||"",
   desc:(t.description||"").slice(0,150),wiki:t.wikipedia||"",lat:+la.toFixed(6),lng:+lo.toFixed(6),d:Math.round(dist(lat,lng,la,lo))}; putHours(row,t.opening_hours); out.push(row);}
 return out;
}
const dbg:string[]=[];const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));
// fallback when Overpass is down/slow: Wikipedia geosearch + a few Nominatim category searches (real places, real coordinates)
async function fallback(lat:number,lng:number,rad:number){
 const out:any[]=[],seen=new Set<string>();const add=(nm:string,la:number,lo:number,kind:string,wiki="",hours="")=>{if(!nm||seen.has(nm))return;seen.add(nm);const row:any={name:nm,name_en:"",name_he:"",kind,desc:"",wiki,lat:+(+la).toFixed(6),lng:+(+lo).toFixed(6),d:Math.round(dist(lat,lng,la,lo))};putHours(row,hours);out.push(row)};
 const wk=fetch(`https://en.wikipedia.org/w/api.php?action=query&list=geosearch&gscoord=${lat}|${lng}&gsradius=${Math.min(10000,rad)}&gslimit=50&format=json`,{headers:UA,signal:AbortSignal.timeout(10000)}).then(r=>r.json()).catch(()=>({}));
 const dy=rad/111000,dx=rad/(111000*Math.cos(lat*Math.PI/180)),vb=`${lng-dx},${lat+dy},${lng+dx},${lat-dy}`;
 for(const q of ["museum","monument","church","market","park","plaza","beach","viewpoint"]){
  try{const r=await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=jsonv2&extratags=1&limit=12&bounded=1&viewbox=${vb}`,{headers:UA,signal:AbortSignal.timeout(6000)});
   for(const x of await r.json()) if(!/resort|hotel|guest_house|hostel|restaurant/.test(x.type)) add(x.name,+x.lat,+x.lon,x.type||q,"",x?.extratags?.opening_hours||"")}catch(e){dbg.push(q+':'+String(e).slice(0,60))}
  await sleep(1000);
 }
 for(const g of (await wk).query?.geosearch||[]) add(g.title,g.lat,g.lon,"wikipedia","en:"+g.title);
 return out;
}
function pick(all:any[],n:number){for(const rad of [1200,2500,4000,6000]){const P=all.filter(p=>p.d<=rad);if(P.length>=n||rad===6000)return {P,rad}}return {P:all,rad:0}}
const KB_M=1550;
function kbSplit(raw:any[],lat:number,lng:number,allow?:(la:number,lo:number,d:number)=>boolean){
 const places:any[]=[],background:any[]=[];
 for(const e of (Array.isArray(raw)?raw:[]).slice(0,40)){
  const la=+e?.lat,lo=+e?.lng;
  if(!e||typeof e.name!=="string"||!e.name||!Number.isFinite(la)||!Number.isFinite(lo))continue;
  const d=Math.round(dist(lat,lng,la,lo));
  if(allow){if(!allow(la,lo,d))continue}else if(d>KB_M)continue;
  const facts=(Array.isArray(e.facts)?e.facts:[]).slice(0,12).map((f:unknown)=>s(f,400)).filter(Boolean);
  const source=e.source&&typeof e.source==="object"?{title:s(e.source.title,200),author:s(e.source.author,120),publisher:s(e.source.publisher,120),date:s(e.source.date,40),url:s(e.source.url,300)}:null;
  const item={id:s(e.id,80),name:s(e.name,160),aliases:(Array.isArray(e.aliases)?e.aliases:[]).slice(0,8).map((a:unknown)=>s(a,80)).filter(Boolean),address:s(e.address,200),neighborhood:s(e.neighborhood,80),city:s(e.city,80),facts,story:s(e.story,1200),source,lat:+la.toFixed(6),lng:+lo.toFixed(6),d};
  if(e.type==="background")background.push(item);else places.push(item);
 }
 return {places,background};
}
function mergeKb(P:any[],places:any[]){
 const norm=(x:string)=>String(x||"").replace(/["'«»״]/g,"").replace(/\s+/g," ").trim();
 const curated=places.map(p=>{const near=P.find((o:any)=>dist(o.lat,o.lng,p.lat,p.lng)<45||norm(o.name)===norm(p.name)||(p.aliases||[]).some((a:string)=>norm(a)&&norm(a)===norm(o.name)));
  const row:any={name:p.name,name_en:"",name_he:p.name,kind:"curated",desc:p.facts.slice(0,6).join(" · ").slice(0,500),wiki:p.source?.url||"",lat:p.lat,lng:p.lng,d:p.d,curated:true,facts:p.facts,story:p.story,source:p.source,address:p.address,aliases:p.aliases};
  putHours(row,osmHours(p.hours)||(near?osmHours(near.hours):"")); return row});
 const rest=P.filter(p=>!curated.some(c=>dist(c.lat,c.lng,p.lat,p.lng)<45||[c.name,...(c.aliases||[])].some(n=>norm(n)&&norm(n)===norm(p.name))));
 const all=[...curated,...rest];
 all.sort((a,b)=>(b.curated?1:0)-(a.curated?1:0)||(b.wiki?1:0)-(a.wiki?1:0)||a.d-b.d);
 return all.slice(0,60).map((p,i)=>({...p,id:i}));
}
async function findPois(lat:number,lng:number,n:number,cp:any[],kbRaw:any[]){
 const kb=kbSplit(kbRaw,lat,lng);
 const pack=(P:any[],src:string,rad:number)=>({P:mergeKb(P,kb.places),src:src+((kb.places.length||kb.background.length)?"+knowledge":""),rad,background:kb.background});
 const seen0=new Set<string>();const client=(Array.isArray(cp)?cp:[]).slice(0,120).map((x:any)=>putHours({name:s(x?.name,120),name_en:"",name_he:"",kind:s(x?.kind,40),desc:"",wiki:s(x?.wiki,120),lat:+x?.lat,lng:+x?.lng},x?.hours??x?.opening_hours))
  .filter((x:any)=>x.name&&Number.isFinite(x.lat)&&Number.isFinite(x.lng)&&!seen0.has(x.name)&&seen0.add(x.name)).map((x:any)=>({...x,lat:+x.lat.toFixed(6),lng:+x.lng.toFixed(6),d:Math.round(dist(lat,lng,x.lat,x.lng))})).filter((x:any)=>x.d<=6000);
 if(client.filter((p:any)=>p.d<=4000).length>=n){const {P,rad}=pick(client,n);return pack(P,"client-osm",rad)}
 let all=await pois(lat,lng,4000),src="overpass";
 if(client.length){const sn=new Set((all||[]).map(p=>p.name));all=[...(all||[]),...client.filter((p:any)=>!sn.has(p.name))];src=(all.length>client.length?"overpass+":"")+"client-osm"}
 if(!all||all.filter(p=>p.d<=4000).length<Math.min(n,5)){const fb=await fallback(lat,lng,6000);const seen=new Set((all||[]).map(p=>p.name));all=[...(all||[]),...fb.filter(p=>!seen.has(p.name))];src=all.length?"overpass+wikipedia+nominatim":"none"}
 const {P,rad}=pick(all||[],n);
 return pack(P,src,rad);
}
async function route(st:any[]){
 const c=st.map(p=>`${p.lng},${p.lat}`).join(";");
 try{const r=await fetch(`https://routing.openstreetmap.de/routed-foot/route/v1/foot/${c}?overview=full&geometries=geojson`,{headers:UA,signal:AbortSignal.timeout(20000)});
  const d=await r.json(); const rt=d.routes?.[0]; if(!rt) return null;
  return {coords:rt.geometry.coordinates.map(([x,y]:number[])=>[+y.toFixed(6),+x.toFixed(6)]),dist:Math.round(rt.distance),dur:Math.round(rt.duration/60)};
 }catch(_){return null}
}
// order greedily by nearest neighbour from the start point
function order(st:any[],lat:number,lng:number){const left=[...st],o:any[]=[];let cl=lat,cg=lng;
 while(left.length){let bi=0,bd=1e12;left.forEach((p,i)=>{const d=dist(cl,cg,p.lat,p.lng);if(d<bd){bd=d;bi=i}});const p=left.splice(bi,1)[0];o.push(p);cl=p.lat;cg=p.lng}return o}
function loopLen(arr:any[]){let n=0;for(let i=1;i<arr.length;i++)n+=dist(arr[i-1].lat,arr[i-1].lng,arr[i].lat,arr[i].lng);if(arr.length>1)n+=dist(arr[arr.length-1].lat,arr[arr.length-1].lng,arr[0].lat,arr[0].lng);return n}
function orderCircular(st:any[],lat:number,lng:number){
 if(st.length<=2) return order(st,lat,lng);
 let cla=0,cln=0; st.forEach(p=>{cla+=p.lat;cln+=p.lng}); cla/=st.length; cln/=st.length;
 const ang=(p:any)=>Math.atan2(p.lat-cla,p.lng-cln);
 const cw=[...st].sort((a,b)=>ang(a)-ang(b)||a.lat-b.lat||a.lng-b.lng);
 let bi=0,bd=1e12; cw.forEach((p,i)=>{const d=dist(lat,lng,p.lat,p.lng);if(d<bd){bd=d;bi=i}});
 const rot=cw.slice(bi).concat(cw.slice(0,bi));
 const ccw=[rot[0],...rot.slice(1).reverse()];
 return loopLen(rot)<=loopLen(ccw)?rot:ccw;
}
// Point-to-point walks (body.walk). v10 ignored this field. When present: stations stay in the route corridor, ordered along the route, and the tour is NOT inserted into tours_generated.
type LL={lat:number,lng:number};
type Walk={end:LL,endName:string,corridor:number,samples:LL[],targetM:number|null};
function parseWalk(b:any):Walk|null{
 const w=b?.walk; if(!w||typeof w!=="object") return null;
 const ela=+w.end?.lat, elo=+w.end?.lng;
 if(!(Math.abs(ela)<=85&&Math.abs(elo)<=180)) return null;
 const corridor=Math.min(500,Math.max(200,Math.round(+w.corridor_m||350)));
 const samples:LL[]=[];
 for(const p of (Array.isArray(w.route)?w.route:[]).slice(0,80)){
  const la=Array.isArray(p)?+p[0]:+p?.lat, lo=Array.isArray(p)?+p[1]:+p?.lng;
  if(Math.abs(la)<=85&&Math.abs(lo)<=180) samples.push({lat:+la.toFixed(6),lng:+lo.toFixed(6)});
 }
 let targetM:number|null=null;
 if(Number.isFinite(+w.target_m)&&+w.target_m>=300&&+w.target_m<=40000) targetM=Math.round(+w.target_m);
 return {end:{lat:+ela.toFixed(6),lng:+elo.toFixed(6)},endName:s(w.end?.name,160),corridor,samples,targetM};
}
function distToLine(lat:number,lng:number,line:LL[]){
 if(!line.length) return {d:1e12,along:0};
 if(line.length===1) return {d:dist(lat,lng,line[0].lat,line[0].lng),along:0};
 let best=1e12, along=0, acc=0, edge:string|null=null;
 const R=6371000, rad=Math.PI/180;
 for(let i=1;i<line.length;i++){
  const a=line[i-1], b=line[i];
  const seg=dist(a.lat,a.lng,b.lat,b.lng);
  let t=0;
  if(seg>0.5){
   const cos=Math.cos((a.lat+b.lat)/2*rad);
   const bx=(b.lng-a.lng)*rad*cos*R, by=(b.lat-a.lat)*rad*R;
   const px=(lng-a.lng)*rad*cos*R, py=(lat-a.lat)*rad*R;
   const den=bx*bx+by*by;
   t=den>0?Math.max(0,Math.min(1,(px*bx+py*by)/den)):0;
  }
  const plat=a.lat+(b.lat-a.lat)*t, plng=a.lng+(b.lng-a.lng)*t;
  const dd=dist(lat,lng,plat,plng);
  if(dd<best){best=dd; along=acc+seg*t; edge=(t<=0.02&&i===1)?"start":(t>=0.98&&i===line.length-1)?"end":null}
  acc+=seg;
 }
 return {d:best, along, edge};
}
function walkLine(lat:number,lng:number,walk:Walk){return walk.samples.length>=2?walk.samples:[{lat,lng},walk.end]}
function dedupePts(pts:LL[]){const out:LL[]=[]; for(const p of pts){const prev=out[out.length-1]; if(prev&&dist(prev.lat,prev.lng,p.lat,p.lng)<25) continue; out.push(p)} return out}
async function findWalkPois(lat:number,lng:number,walk:Walk,cp:any[],kbRaw:any[]){
 const line=walkLine(lat,lng,walk), corridor=walk.corridor;
 const kb=kbSplit(kbRaw,lat,lng,(la,lo)=>distToLine(la,lo,line).d<=Math.max(corridor+80,420));
 const seen=new Set<string>();
 const ingest=(arr:any[],widest:number)=>{
  const out:any[]=[];
  for(const x of arr||[]){
   const name=s(x?.name,120), la=+x?.lat, lo=+x?.lng;
   if(!name||!Number.isFinite(la)||!Number.isFinite(lo)||seen.has(name)) continue;
   const q=distToLine(la,lo,line);
   if(q.d>widest) continue;
   if((q.edge==="start"||q.edge==="end")&&q.d>70) continue;
   seen.add(name);
   const row:any={name,name_en:s(x?.name_en,120),name_he:s(x?.name_he,120),kind:s(x?.kind,40),desc:s(x?.desc,150),wiki:s(x?.wiki,120),lat:+la.toFixed(6),lng:+lo.toFixed(6),d:Math.round(dist(lat,lng,la,lo)),along:Math.round(q.along),off:Math.round(q.d)};
   putHours(row,x?.hours??x?.opening_hours); out.push(row);
  }
  return out;
 };
 let src="client-osm";
 let all=ingest(Array.isArray(cp)?cp.slice(0,160):[], corridor+80);
 if(all.length<3){
  const mid=line[Math.floor(line.length/2)];
  let span=0; for(let i=1;i<line.length;i++) span+=dist(line[i-1].lat,line[i-1].lng,line[i].lat,line[i].lng);
  const reach=Math.min(8000,Math.round(span/2+corridor+500));
  const op=await pois(mid.lat,mid.lng,Math.max(1200,reach));
  if(op&&op.length){const extra=ingest(op,corridor+80); if(extra.length){all=[...all,...extra]; src="overpass+client-osm"}}
 }
 if(all.length<3){
  const mid=line[Math.floor(line.length/2)];
  const fb=await fallback(mid.lat,mid.lng,6000);
  const extra=ingest(fb,Math.max(corridor+80,450));
  if(extra.length){all=[...all,...extra]; src=(src==="client-osm"?"wikipedia+nominatim":src+"+fallback")}
 }
 all.sort((a,b)=>a.along-b.along||a.off-b.off);
 const kbPlaces=kb.places.map(p=>{const q=distToLine(p.lat,p.lng,line); return {...p,along:Math.round(q.along),off:Math.round(q.d)}}).filter(p=>p.off<=corridor+120);
 const packed=mergeKb(all,kbPlaces).map(p=>{const q=distToLine(p.lat,p.lng,line); return {...p,along:Math.round(q.along),off:Math.round(q.d)}}).filter(p=>p.off<=corridor+150);
 packed.sort((a,b)=>a.along-b.along||a.off-b.off);
 const P=packed.slice(0,60).map((p,i)=>({...p,id:i}));
 return {P,src:src+((kb.places.length||kb.background.length)?"+knowledge":""),rad:corridor,background:kb.background};
}
function walkBrief(walk:Walk,lat:number,lng:number,available:number){
 const line=walkLine(lat,lng,walk);
 let span=0; for(let i=1;i<line.length;i++) span+=dist(line[i-1].lat,line[i-1].lng,line[i].lat,line[i].lng);
 const target=walk.targetM||span||2000;
 let n=target<2200?4:target<3800?5:target<5500?6:7;
 n=Math.max(3,Math.min(n,available,8));
 return {n,target,span,line};
}
const ST={type:"OBJECT",properties:{poi_id:{type:"INTEGER"},name:{type:"STRING"},where:{type:"STRING"},dir:{type:"STRING"},parents:{type:"STRING"},kids:{type:"STRING"},q:{type:"STRING"},video:{type:"STRING"}},required:["poi_id","name","where","dir","parents","q","video"]};
Deno.serve(async req=>{
 if(req.method==="OPTIONS") return new Response("ok",{headers:CORS});
 try{
  const url=Deno.env.get("SUPABASE_URL")!, admin=createClient(url,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  // Publishable keys are not user JWTs. getUser on one fails and used to leave user_id null even for a signed-in browser.
  const raw=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"").trim();
  const token=raw&&!raw.startsWith("sb_")&&raw.split(".").length===3?raw:"";
  let uid:string|null=null;
  if(token){try{const {data,error}=await admin.auth.getUser(token); if(!error) uid=data?.user?.id||null}catch(_){}}
  const ip=(req.headers.get("x-forwarded-for")||"").split(",")[0].trim()||"unknown";
  const {error:rl}=await admin.rpc("bump_tour_ai",{key:uid?"u:"+uid:"ip:"+ip,lim:uid?LIM_USER:LIM_IP});
  if(rl) return j({error:rl.message.includes("rate_limit")?"rate_limit":"usage_error"},429);
  const b=await req.json(); const lat=+b.lat,lng=+b.lng;
  if(!(Math.abs(lat)<=85&&Math.abs(lng)<=180)) return j({error:"bad location"},400);
  const lang=LN[b.lang]?b.lang:"he", dur=[60,90,120].includes(+b.dur)?+b.dur:90, ad=Math.min(10,Math.max(1,+b.adults||2)), kids=Math.min(10,Math.max(0,+b.kids||0));
  const ages=(Array.isArray(b.ages)?b.ages:[]).slice(0,10).map((x:unknown)=>parseInt(String(x))).filter((x:number)=>x>0&&x<18);
  const place=s(b.place,200), n=dur===60?6:dur===90?7:9;
  const hasWalk=!!(b.walk&&typeof b.walk==="object");
  const wantLoop=b.circular===true;
  const walk=hasWalk?parseWalk(b):null;
  if(hasWalk&&!walk) return j({error:"bad walk"},400);
  dbg.length=0;
  let P:any[], src:string, rad:number, background:any[];
  if(walk){const w=await findWalkPois(lat,lng,walk,b.pois,b.knowledge); P=w.P; src=w.src; rad=w.rad; background=w.background}
  else {const f=await findPois(lat,lng,n,b.pois,b.knowledge); P=f.P; src=f.src; rad=f.rad; background=f.background}
  if(P.length<3) return j({error:"not_enough_places",found:P.length,src,dbg:dbg.slice(0,4)},422);
  const poiPayload=P.map((p:any)=>{const o:any={id:p.id,name:p.name,name_en:p.name_en,kind:p.kind,desc:p.desc,wiki:p.wiki,dist_m:p.d};if(walk){o.along_m=p.along??null;o.off_m=p.off??null}if(p.curated){o.curated=true;o.facts=p.facts;o.story=p.story;o.source=p.source;if(p.address)o.address=p.address;if(p.aliases?.length)o.aliases=p.aliases}return o});
  const hasCurated=P.some((p:any)=>p.curated);
  const bgNote=background.length?`\nBACKGROUND — trusted city context, NOT stations. Do not assign these a poi_id, do not walk to their coordinates, and do not contradict them. Weave at most one or two sentences into a station only when it genuinely fits, and cite lightly (publisher and year): ${JSON.stringify(background.map((e:any)=>({name:e.name,city:e.city,facts:e.facts,story:e.story,source:e.source,dist_m:e.d})))}\n`:"";
  const curatedNote=hasCurated?`Curated POIs (curated:true) come from a reviewed local knowledge base and are high priority. Treat their facts, story and source as authoritative: prefer including them when they fit the walk, use those facts in the narration, cite the source lightly once (publisher and year, or author and publisher — not a bibliography), and do not contradict them. Do not add dates, names or numbers that are not in those facts or in well-established public history. If a curated fact conflicts with your general knowledge, follow the curated fact.\n`:"";
  const onlyFrom=hasCurated?"ONLY from this list of real places (refer by poi_id; never invent places)":"ONLY from this list of real places from OpenStreetMap (refer by poi_id; never invent places)";
  const parentsRule="90-160 word engaging narration with real, well-established history/facts only. If unsure about a fact, stay general rather than invent dates or numbers."+(hasCurated?" For a curated station, base the narration on the curated facts.":"");
  const loopNote=wantLoop&&!walk?" This tour is CIRCULAR: choose a compact cluster that can be walked as a loop so the last stop finishes close to the first. Do not plan a one-way crossing of the city.":"";
  const areaPrompt=`You are an expert local walking-tour guide. Build a ${dur}-minute urban WALKING tour near "${place||`${lat},${lng}`}" (start point ${lat},${lng}) for ${ad} adults and ${kids} children${ages.length?` aged ${ages.join(", ")}`:""}.
Choose ${Math.min(n,P.length)} stations (fewer if the area is sparse; include beaches, piers, markets, churches, viewpoints if walkable; skip places requiring a vehicle) ${onlyFrom}. Prefer well-known, interesting, publicly accessible places that form a compact walk (total walk ideally under ${dur===60?2:dur===90?3:4} km; dist_m is distance from start) starting near the start point.${loopNote}
POIS: ${JSON.stringify(poiPayload)}
${bgNote}${curatedNote}Write ALL text in ${LN[lang]}${lang==="he"?" (use local names transliterated to Hebrew, with the original name in parentheses once)":""}. For each station:
- name: station title; where: short location hint; dir: walking direction from previous station (first: how to find the start).
- parents: ${parentsRule}
- kids: ${kids?"a fun, safe 1-2 sentence task for children (look/count/find), suitable for the ages":"empty string"}.
- q: an observation question for adults. video: one line script idea for a short station video.
Also return a tour title.`;
  let prompt=areaPrompt;
  if(walk){
   const brief=walkBrief(walk,lat,lng,P.length);
   const samples=brief.line.slice(0,36).map(p=>p.lat.toFixed(5)+","+p.lng.toFixed(5)).join("; ");
   prompt=`You are an expert local walking-tour guide. Build a point-to-point urban WALKING tour FROM the start (${lat},${lng}) TO the fixed end (${walk.end.lat},${walk.end.lng}${walk.endName?`, ${walk.endName}`:""}) for ${ad} adults and ${kids} children${ages.length?` aged ${ages.join(", ")}`:""}. Place context: "${place||"the route"}".
The walking route is already fixed (about ${(brief.target/1000).toFixed(1)} km). along_m is meters from the start along that route; off_m is meters off the route. Stay inside a corridor of about ${walk.corridor} m. Do not add detours.
Choose ${brief.n} stations ONLY from this list of real places (refer by poi_id; never invent a place, a name, or coordinates). Spread them from the start toward the end, ordered by along_m. Skip anything that would pull the walker off the route. The start and end addresses are not stations unless they themselves appear in the list.
ROUTE lat,lng from start to end: ${samples}
POIS: ${JSON.stringify(poiPayload)}
${bgNote}${curatedNote}Write ALL text in ${LN[lang]}${lang==="he"?" (use the local Hebrew name, and add the original name in parentheses once only if it is usually known in another language)":""}. For each station:
- name: station title; where: short location hint; dir: walking direction from the previous station in along_m order (the first dir leaves the start address toward that station).
- parents: ${parentsRule}
- kids: ${kids?"a fun, safe 1-2 sentence task for children (look/count/find), suitable for the ages":"empty string"}.
- q: an observation question for adults. video: one line script idea for a short station video.
Return the stations already sorted by along_m. Also return a short tour title.`;
  }
  const key=Deno.env.get("GEMINI_API_KEY");
  const r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${key}`,{method:"POST",headers:{"Content-Type":"application/json"},
   body:JSON.stringify({contents:[{role:"user",parts:[{text:prompt}]}],generationConfig:{responseMimeType:"application/json",temperature:0.6,
    responseSchema:{type:"OBJECT",properties:{title:{type:"STRING"},stations:{type:"ARRAY",items:ST}},required:["title","stations"]}}})});
  if(!r.ok) throw new Error("gemini "+r.status+": "+(await r.text()).slice(0,200));
  const d=await r.json(); const out=JSON.parse(d?.candidates?.[0]?.content?.parts?.map((p:any)=>p.text||"").join("")||"{}");
  const used=new Set<number>();
  let st=(out.stations||[]).filter((x:any)=>P[x.poi_id]&&!used.has(x.poi_id)&&used.add(x.poi_id)).slice(0,9)
   .map((x:any)=>{const poi=P[x.poi_id]; const row:any={name:s(x.name,120),where:s(x.where,200),dir:s(x.dir,400),parents:s(x.parents),kids:kids?s(x.kids,500):"",q:s(x.q,500),video:s(x.video,300),
    lat:poi.lat,lng:poi.lng,osm:poi.name}; const hours=osmHours(poi.hours); if(hours) row.hours=hours; return row});
  if(st.length<3) throw new Error("model returned too few stations");
  if(walk){
   const line=walkLine(lat,lng,walk);
   st=st.map((x:any)=>{const q=distToLine(x.lat,x.lng,line);return {...x,_along:q.along}}).sort((a:any,b:any)=>a._along-b._along).map((x:any,i:number)=>{const {_along,...rest}=x;return {n:i+1,...rest}});
   const via=dedupePts([{lat,lng},...st.map((x:any)=>({lat:x.lat,lng:x.lng})),{lat:walk.end.lat,lng:walk.end.lng}]);
   const rt=await route(via);
   const title=s(out.title,200)||place;
   return j({id:crypto.randomUUID(),title,place,lat,lng,lang,duration:dur,stations:st,route:rt,pois_found:P.length,poi_source:src,radius:rad,private:true,a2a:true,end:{lat:walk.end.lat,lng:walk.end.lng,name:walk.endName}});
  }
  const circular=wantLoop&&!walk;
  st=(circular?orderCircular(st,lat,lng):order(st,lat,lng)).map((x,i)=>({n:i+1,...x}));
  let rt=circular&&st.length>1?await route([...st,{lat:st[0].lat,lng:st[0].lng}]):null;
  if(!rt) rt=await route(st);
  const title=s(out.title,200)||place;
  const dev=typeof b.device_id==="string"?b.device_id.trim():"";
  const device_id=/^[A-Za-z0-9_-]{8,80}$/.test(dev)?dev:null;
  const notrack=b.notrack===true;
  const {data:row,error}=await admin.from("tours_generated").insert({user_id:uid,device_id,notrack,place,lat,lng,lang,duration:dur,title,stations:st,route:rt,model:MODEL}).select("id,created_at").single();
  if(error) throw new Error(error.message);
  return j({id:row.id,title,place,lat,lng,lang,duration:dur,stations:st,route:rt,pois_found:P.length,poi_source:src,radius:rad});
 }catch(e){return j({error:String((e as Error).message||e)},500)}
});
