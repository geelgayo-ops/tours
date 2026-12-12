# Circular route choice, OSM opening hours, skip-station, and end-tour anytime.
t=open('index.html',encoding='utf-8').read()
def R(a,b):
    global t
    assert a in t, a[:90]
    t=t.replace(a,b,1)

R('#chip{position:fixed','''.num.sk{background:#64748b}
.oh{display:flex;flex-wrap:wrap;align-items:center;gap:8px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:12px;padding:10px;margin:8px 0;font-size:14px;line-height:1.45}
.oh-badge{display:inline-block;font-weight:800;font-size:13px;border-radius:999px;padding:3px 10px}
.oh-badge.open{background:#dcfce7;color:#166534}
.oh-badge.shut{background:#fee2e2;color:#991b1b}
button.skipb{background:#fff7ed;color:#9a3412;border:2px solid #c2410c;font-weight:800}
#bEndTour{background:#c2410c;color:#fff;white-space:nowrap}
#chip{position:fixed''')
R('<div id="chip"><span id="chipTxt"></span><button onclick="openSetup()">✏️ עריכה</button></div>',
  '<div id="chip"><span id="chipTxt"></span><button type="button" id="bEndTour" onclick="askEndTour()">סיום סיור</button><button onclick="openSetup()">✏️ עריכה</button></div>')
R("const save=()=>{if(TOUR)st.tours[TOUR]={visited:st.visited,cur:st.cur,radius:st.radius};localStorage.setItem(LS,JSON.stringify(st))};",
  "const save=()=>{if(TOUR)st.tours[TOUR]={visited:st.visited,cur:st.cur,radius:st.radius,skipped:st.skipped||[]};localStorage.setItem(LS,JSON.stringify(st))};")
R('''function icon(s){return L.divIcon({className:'',iconSize:[30,30],iconAnchor:[15,15],html:`<div class="num ${st.visited.includes(s.n)?'v':''} ${st.cur===s.n?'cur':''}">${st.visited.includes(s.n)?'✓':s.n}</div>`})}''',
  '''function icon(s){const v=st.visited.includes(s.n),sk=!v&&st.skipped&&st.skipped.includes(s.n);return L.divIcon({className:'',iconSize:[30,30],iconAnchor:[15,15],html:`<div class="num ${v?'v':''} ${sk?'sk':''} ${st.cur===s.n?'cur':''}">${v?'✓':sk?'↷':s.n}</div>`})}''')
R("const p=st.tours[t]||{visited:[],cur:1};st.visited=p.visited;st.cur=p.cur;st.radius=p.radius||T.radius||30;lastAuto=null;",
  "const p=st.tours[t]||{visited:[],cur:1};st.visited=p.visited||[];st.skipped=Array.isArray(p.skipped)?p.skipped:[];st.cur=p.cur;st.radius=p.radius||T.radius||30;lastAuto=null;")
hours=open('hours.js',encoding='utf-8').read()
flow=r'''
function askEndTour(skipConfirm){
 if(typeof STATIONS==='undefined'||!STATIONS||!STATIONS.length||typeof TOUR!=='string'||!TOUR)return;
 const home=$('home'),setup=$('setup');
 if(home&&home.style.display!=='none')return;
 if(setup&&!setup.classList.contains('hidden'))return;
 const v=st.visited.length,y=STATIONS.length,sk=(st.skipped||[]).length;
 if(!skipConfirm&&!confirm('לסיים את הסיור עכשיו?\nסיימת '+v+' מתוך '+y+' תחנות.'+(sk?'\nדילגתם על '+sk+'.':'')))return;
 window.__explicitEnd=true;openReview()}
function skipStation(n){
 st.skipped=st.skipped||[];if(st.skipped.indexOf(n)<0)st.skipped.push(n);
 st.visited=(st.visited||[]).filter(x=>x!==n);save();
 const nx=byN(n+1);
 if(!nx){refresh();status('דילגתם על התחנה האחרונה');if(confirm('דילגתם על התחנה האחרונה. לסיים את הסיור?'))askEndTour(true);else if($('card').classList.contains('open'))openCard(n);return}
 st.cur=nx.n;save();map.flyTo([nx.lat,nx.lng],19);openCard(nx.n);status('דילגנו על התחנה. ממשיכים לתחנה '+nx.n+': '+nx.name)}
'''
R('function openCard(n,auto){', hours+'\n'+flow+'\nfunction openCard(n,auto){')
R('''function openCard(n,auto){const prevOpen=openN;const s=byN(n);openN=n;st.cur=n;save();['list','menu','rev','fb'].forEach(hide);
 const v=st.visited.includes(n);
 $('card').innerHTML=`<button class="close" onclick="hide('card')">✕</button>
 <div style="color:#888;font-size:13px">תחנה ${n} מתוך ${STATIONS.length}${auto?' · הגעתם! 📍':''}</div><h2>${s.name}</h2>
 <div style="font-size:13px;color:#555">📍 ${s.where}<br>🚶 ${s.dir}</div>
 <div class="box vid">▶️ סרטון התחנה (בקרוב)<br><small style="opacity:.8">${s.video}</small></div>
 ${narrCardLine()}
 ${narrParentsBox(s)}
 ${narrKidsBox(s)}
 ${narrQBox(s)}
 <div class="strip">${STATIONS.map(x=>`<div class="num ${st.visited.includes(x.n)?'v':''} ${x.n===n?'cur':''}" onclick="jump(${x.n})">${st.visited.includes(x.n)?'✓':x.n}</div>`).join('')}</div>
 <div class="row">${n>1?`<button onclick="jump(${n-1})">→ הקודמת</button>`:''}${n<STATIONS.length?`<button class="pri" onclick="goNext(${n})">הבאה ←</button>`:`<button class="pri" onclick="markVisited(${n});openReview()">🎉 סיום ודירוג</button>`}</div>
 <div class="row"><button onclick="toggleVisit(${n})">${v?'↩️ בטל סימון':'✅ סמן כבוקר'}</button>
 <button onclick="showList()">📋 רשימת תחנות</button></div>`;
 show('card');refresh();narrAfterCard(prevOpen,n)}''',
 '''function openCard(n,auto){const prevOpen=openN;const s=byN(n);openN=n;st.cur=n;save();['list','menu','rev','fb'].forEach(hide);
 const v=st.visited.includes(n),sk=st.skipped&&st.skipped.includes(n);
 $('card').innerHTML=`<button class="close" onclick="hide('card')">✕</button>
 <div style="color:#888;font-size:13px">תחנה ${n} מתוך ${STATIONS.length}${auto?' · הגעתם! 📍':''}${sk?' · דולגה':''}</div><h2>${s.name}</h2>
 <div style="font-size:13px;color:#555">📍 ${s.where}<br>🚶 ${s.dir}</div>
 ${typeof hoursCardHtml==='function'?hoursCardHtml(s):''}
 <div class="row"><button type="button" class="skipb" onclick="skipStation(${n})">דלג על תחנה זו</button></div>
 <div class="row"><button type="button" onclick="askEndTour()">סיום סיור</button></div>
 <div class="box vid">▶️ סרטון התחנה (בקרוב)<br><small style="opacity:.8">${s.video}</small></div>
 ${narrCardLine()}
 ${narrParentsBox(s)}
 ${narrKidsBox(s)}
 ${narrQBox(s)}
 <div class="strip">${STATIONS.map(x=>{const xv=st.visited.includes(x.n),xs=!xv&&st.skipped&&st.skipped.includes(x.n);return `<div class="num ${xv?'v':''} ${xs?'sk':''} ${x.n===n?'cur':''}" onclick="jump(${x.n})">${xv?'✓':xs?'↷':x.n}</div>`}).join('')}</div>
 <div class="row">${n>1?`<button onclick="jump(${n-1})">→ הקודמת</button>`:''}${n<STATIONS.length?`<button class="pri" onclick="goNext(${n})">הבאה ←</button>`:`<button class="pri" onclick="markVisited(${n});openReview()">🎉 סיום ודירוג</button>`}</div>
 <div class="row"><button onclick="toggleVisit(${n})">${v?'↩️ בטל סימון':'✅ סמן כבוקר'}</button>
 <button onclick="showList()">📋 רשימת תחנות</button></div>`;
 show('card');refresh();narrAfterCard(prevOpen,n)}''')
R('''function renderList(){$('list').innerHTML=`<button class="close" onclick="hide('list')">✕</button><h2>תחנות הסיור</h2><div style="font-size:13px;color:#666">בוקרו ${st.visited.length} מתוך ${STATIONS.length}${ROUTE?` · כ-${Math.round(ROUTE.dist)} מ' הליכה`:''}</div>`+
 STATIONS.map(s=>`<div class="list-item" onclick="jump(${s.n})"><div class="num ${st.visited.includes(s.n)?'v':''}">${st.visited.includes(s.n)?'✓':s.n}</div><div><b>${s.name}</b><br><small>${s.where}</small></div></div>`).join('')}''',
 '''function renderList(){const sk=(st.skipped||[]).length;$('list').innerHTML=`<button class="close" onclick="hide('list')">✕</button><h2>תחנות הסיור</h2><div style="font-size:13px;color:#666">בוקרו ${st.visited.length} מתוך ${STATIONS.length}${sk?` · דילגתם על ${sk}`:''}${ROUTE?` · כ-${Math.round(ROUTE.dist)} מ' הליכה`:''}</div>`+
 STATIONS.map(s=>{const v=st.visited.includes(s.n),x=!v&&st.skipped&&st.skipped.includes(s.n);return `<div class="list-item" onclick="jump(${s.n})"><div class="num ${v?'v':''} ${x?'sk':''}">${v?'✓':x?'↷':s.n}</div><div><b>${s.name}</b><br><small>${s.where}${x?' · דולגה':''}</small></div></div>`}).join('')+
 `<div class="row"><button type="button" onclick="askEndTour()">סיום סיור</button></div>`}''')
R("if(confirm('לאפס את כל הסימונים?')){st.visited=[];st.cur=1;lastAuto=null;save();refresh();hide('menu')}",
  "if(confirm('לאפס את כל הסימונים?')){st.visited=[];st.skipped=[];st.cur=1;lastAuto=null;try{if(window.tripmeResetFinish)window.tripmeResetFinish()}catch(e){}save();refresh();hide('menu')}")
R('<div class="row"><button onclick="openReview()">⭐ דירוג הסיור</button></div>',
  '<div class="row"><button type="button" onclick="askEndTour()">סיום סיור</button></div><div class="row"><button onclick="openReview()">⭐ דירוג הסיור</button></div>')
R('''function openReview(keep,k){if(k)RVT=k;else if(!keep)RVT=TOUR;const RK=RVT||TOUR,RT=TOURS[RK];if(!keep)rv={stars:0,text:''};else rv.text=($('rT')||{}).value||rv.text;hideAll();
 $('rev').innerHTML=`<button class="close" onclick="hide('rev')">✕</button><h2>${RK===TOUR&&st.visited.length===STATIONS.length?'🎉 כל הכבוד! ':''}איך היה הסיור?</h2><div style="font-size:13px;color:#666">${esc(RT.title)}${RK===TOUR?` · ביקרתם ב-${st.visited.length} מתוך ${STATIONS.length} תחנות`:''}</div>''',
 '''function openReview(keep,k){if(k)RVT=k;else if(!keep)RVT=TOUR;const RK=RVT||TOUR,RT=TOURS[RK];if(!keep)rv={stars:0,text:''};else rv.text=($('rT')||{}).value||rv.text;hideAll();
 const sk=RK===TOUR&&st.skipped?st.skipped.length:0;const prog=RK===TOUR?`סיימת ${st.visited.length} מתוך ${STATIONS.length} תחנות${sk?` · דילגתם על ${sk}`:''}`:'';
 const revEl=$('rev');revEl.dataset.end=window.__explicitEnd?'1':'';window.__explicitEnd=false;
 revEl.innerHTML=`<button class="close" onclick="hide('rev')">✕</button><h2>${RK===TOUR&&st.visited.length===STATIONS.length?'🎉 כל הכבוד! ':''}איך היה הסיור?</h2><div style="font-size:13px;color:#666">${esc(RT.title)}${prog?`<div style="font-size:16px;font-weight:800;color:#111;margin-top:4px">${prog}</div>`:''}</div>''')
open('index.html','w',encoding='utf-8').write(t)
