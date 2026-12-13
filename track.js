/* First-party visit counts. Separate from the app's Supabase login client.
   Failures are ignored. ?notrack=1 stores tripme_notrack and skips every event. */
(function(){
const TRACK_URL='https://qxmobfyofvvqtkfzklzx.supabase.co';
const TRACK_KEY='sb_publishable_p_IUB4Q1otkSbIN5q48V7A_aPYUQtbe';
const NO_KEY='tripme_notrack';
function optedOut(){try{return localStorage.getItem(NO_KEY)==='1'}catch(e){return false}}
function getSessionId(){const k='tripme_session_id';let id=null;try{id=localStorage.getItem(k)}catch(e){}if(!id){id=(crypto.randomUUID&&crypto.randomUUID())||String(Date.now());try{localStorage.setItem(k,id)}catch(e){}}return id}
function track(event,opts){
 try{
  if(optedOut())return;
  opts=opts||{};
  const path=(opts.path||(location.pathname+location.search+location.hash)).slice(0,500);
  const tourId=opts.tourId?String(opts.tourId).slice(0,200):null;
  const lang=opts.lang||(document.documentElement&&document.documentElement.lang)||null;
  return fetch(TRACK_URL+'/rest/v1/page_views',{method:'POST',headers:{apikey:TRACK_KEY,Authorization:'Bearer '+TRACK_KEY,'Content-Type':'application/json',Prefer:'return=minimal'},body:JSON.stringify({event:event||'view',path:path,tour_id:tourId,referrer:(document.referrer||'').slice(0,500)||null,lang:lang,session_id:getSessionId()}),keepalive:true}).catch(function(){});
 }catch(e){}
}
function trackLang(){
 try{
  if(typeof su!=='undefined'&&su&&su.lang)return su.lang;
  if(typeof st!=='undefined'&&st&&st.setup&&st.setup.lang)return st.setup.lang;
 }catch(e){}
 return (document.documentElement&&document.documentElement.lang)||null;
}
function tourIdNow(){try{return typeof TOUR==='string'&&TOUR?TOUR:null}catch(e){return null}}
function onTour(){
 try{
  const home=document.getElementById('home'),setup=document.getElementById('setup');
  return !!(home&&home.style.display==='none'&&setup&&setup.classList.contains('hidden')&&tourIdNow());
 }catch(e){return false}
}
function screenOf(){
 try{
  const page=document.getElementById('betaPage');
  if(page&&page.classList.contains('open')){
   const title=(page.querySelector('.bar span')||{}).textContent||'';
   const id={ 'תנאי שימוש':'terms','מדיניות פרטיות':'privacy','הצהרת נגישות':'access','המשוב שלכם':'feedback' }[title]||'doc';
   return {hash:'#'+id,tourId:null};
  }
  const revs=document.getElementById('revs');
  if(revs&&revs.classList.contains('open'))return {hash:'#reviews',tourId:null};
  const rev=document.getElementById('rev');
  if(rev&&rev.classList.contains('open'))return {hash:'#review',tourId:tourIdNow()};
  const setup=document.getElementById('setup');
  if(setup&&!setup.classList.contains('hidden')){
   let area='';
   try{area=(typeof su!=='undefined'&&su&&su.area)||''}catch(e){}
   return {hash:area?('#setup/'+area):'#setup',tourId:null};
  }
  const home=document.getElementById('home');
  if(!home||home.style.display!=='none')return {hash:'#home',tourId:null};
  return {hash:'#tour',tourId:tourIdNow()};
 }catch(e){return {hash:'#home',tourId:null}}
}
let lastView='';
function trackScreen(){
 try{
  const s=screenOf();
  const path=(location.pathname+s.hash).slice(0,500);
  const sig=path+'|'+(s.tourId||'');
  if(sig===lastView)return;
  lastView=sig;
  track('view',{path:path,tourId:s.tourId,lang:trackLang()});
 }catch(e){}
}
/* page_views has event, path, tour_id, referrer, lang, session_id
   (plus id, created_at, city). It has no visited, total, skipped, or early column.
   Those counts ride in the path query. The insert body stays on the existing columns.
   event stays tour_start / tour_finish. */
let finishKeys={};
function tourCounts(){
 let visited=0,total=0,skipped=0;
 try{
  visited=(st.visited||[]).length;
  skipped=(st.skipped||[]).length;
  total=(STATIONS||[]).length;
 }catch(e){}
 return {visited:visited,total:total,skipped:skipped};
}
function finishPath(early){
 const c=tourCounts();
 return (location.pathname+'#tour?visited='+c.visited+'&total='+c.total+'&skipped='+c.skipped+'&early='+(early?'true':'false')).slice(0,500);
}
function noteTourFinish(early){
 try{
  if(!tourIdNow())return;
  const c=tourCounts();
  const isEarly=!!early;
  const key=TOUR+'|'+c.visited+'|'+c.total+'|'+c.skipped+'|'+(isEarly?'1':'0');
  if(finishKeys[key])return;
  finishKeys[key]=1;
  track('tour_finish',{path:finishPath(isEarly),tourId:TOUR,lang:trackLang()});
 }catch(e){}
}
function maybeFinish(){
 try{
  if(!onTour()||!tourIdNow()||typeof STATIONS==='undefined'||!STATIONS||typeof st==='undefined'||!st||!st.visited)return;
  if(typeof RVT!=='undefined'&&RVT&&RVT!==TOUR)return;
  const all=st.visited.length>=STATIONS.length;
  let explicit=false;
  try{const rev=document.getElementById('rev');explicit=!!(rev&&rev.classList.contains('open')&&rev.dataset&&rev.dataset.end==='1')}catch(e){}
  if(!all&&!explicit)return;
  noteTourFinish(!all);
 }catch(e){}
}
function noteStart(){
 try{
  if(!onTour())return;
  const c=tourCounts();
  track('tour_start',{path:(location.pathname+'#tour?visited='+c.visited+'&total='+c.total+'&skipped='+c.skipped).slice(0,500),tourId:TOUR,lang:trackLang()});
  trackScreen();
 }catch(e){}
}
function wrap(name,after){
 try{
  const prev=window[name];
  if(typeof prev!=='function')return;
  window[name]=function(){
   const args=arguments;
   let ret;
   try{ret=prev.apply(this,args)}catch(err){try{after(args,err)}catch(e){}throw err}
   const run=function(){try{after(args)}catch(e){}};
   if(ret&&typeof ret.then==='function')return ret.then(function(v){run();return v},function(err){run();return Promise.reject(err)});
   run();
   return ret;
  };
 }catch(e){}
}
const TOAST_KEY='tripme_notrack_toast';
function showToast(msg){
 try{
  if(typeof toast==='function'){toast(msg);return}
  const t=document.getElementById('toast');
  if(!t)return;
  t.textContent=msg;t.style.display='block';
  clearTimeout(t._h);t._h=setTimeout(function(){t.style.display='none'},3000);
 }catch(e){}
}
function applyNotrack(){
 try{
  const q=new URLSearchParams(location.search);
  if(q.get('notrack')==='1'||q.get('notrack')==='0'){
   const off=q.get('notrack')==='1';
   try{if(off)localStorage.setItem(NO_KEY,'1');else localStorage.removeItem(NO_KEY)}catch(e){}
   const msg=off?'המדידה כבויה במכשיר הזה':'המדידה הופעלה מחדש';
   try{sessionStorage.setItem(TOAST_KEY,msg)}catch(e){}
   showToast(msg);
   q.delete('notrack');
   const search=q.toString();
   try{history.replaceState(history.state,'',location.pathname+(search?'?'+search:'')+location.hash)}catch(e){}
  }
  let pending='';
  try{pending=sessionStorage.getItem(TOAST_KEY)||''}catch(e){}
  if(pending&&!new URLSearchParams(location.search).has('notrack'))showToast(pending);
  let reloading=false;
  try{if(navigator.serviceWorker)navigator.serviceWorker.addEventListener('controllerchange',function(){reloading=true})}catch(e){}
  setTimeout(function(){if(!reloading){try{sessionStorage.removeItem(TOAST_KEY)}catch(e){}}},1200);
 }catch(e){}
}
function boot(){
 try{getSessionId()}catch(e){}
 applyNotrack();
 wrap('showHome',function(){trackScreen()});
 wrap('openTourSetup',function(){trackScreen()});
 wrap('openNew',function(){trackScreen()});
 wrap('openBetaDoc',function(){trackScreen()});
 wrap('openRevs',function(){trackScreen()});
 wrap('openReview',function(args){
  if(args[0])return;
  if(args[1]&&tourIdNow()&&args[1]!==TOUR)return;
  maybeFinish();
  trackScreen();
 });
 wrap('startTour',function(){noteStart()});
 wrap('a2aFinish',function(){noteStart()});
 if(window.__tour)window.__tour.startTour=window.startTour;
 const back=document.getElementById('betaBack');
 if(back)back.addEventListener('click',function(){setTimeout(trackScreen,0)});
 document.addEventListener('keydown',function(e){if(e.key==='Escape')setTimeout(trackScreen,0)});
 window.addEventListener('popstate',function(){setTimeout(trackScreen,0)});
 trackScreen();
}
try{boot()}catch(e){}
window.tripmeDeviceId=getSessionId;
window.tripmeNotrack=optedOut;
window.tripmeResetFinish=function(){finishKeys={}};
window.noteTourFinish=noteTourFinish;
window.track=track;
})();
