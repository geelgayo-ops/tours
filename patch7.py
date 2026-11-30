# Address-to-address planner. Injects a2a.js and wires it into the new-tour screen.
t=open('index.html',encoding='utf-8').read()
def R(a,b):
    global t
    assert a in t, a[:90]
    t=t.replace(a,b,1)

js=open('a2a.js',encoding='utf-8').read()
R("// ---- v4: home screen, tour cards, new-tour screen, reviews ----",
  js+"\n// ---- v4: home screen, tour cards, new-tour screen, reviews ----")
R("if(su.area==='new'){$('gSel').textContent=su.loc?'📍 '+su.loc.name:''}$('sReq').value=su.req||''}",
  "if(su.area==='new'){$('gSel').textContent=su.loc?'📍 '+su.loc.name:''}if(window.paintPlan)paintPlan();$('sReq').value=su.req||''}")
R("su.area==='new'||String(su.area).startsWith('gen:')",
  "su.area==='new'||su.area==='a2a'||String(su.area).startsWith('gen:')")
R("async function startTour(){if(su.area!=='new'){ensureOpt(su.area);$('sArea').value=su.area}if(su.area==='new'){su.area='new';const g=await genTour();if(!g)return;su.area=g;renderMyGen();$('sArea').value=g}",
  "async function startTour(){if(su.area!=='new'&&su.area!=='a2a'){ensureOpt(su.area);$('sArea').value=su.area}if(su.area==='a2a'){const g=await genA2A();if(!g)return;su.area=g;renderMyGen();ensureOpt(g);$('sArea').value=g}else if(su.area==='new'){su.area='new';const g=await genTour();if(!g)return;su.area=g;renderMyGen();$('sArea').value=g}")
R("function openNew(){su=JSON.parse(JSON.stringify(st.setup||su));su.area='new';su.loc=null;",
  "function openNew(){if(window.a2aOnOpen)a2aOnOpen();su=JSON.parse(JSON.stringify(st.setup||su));su.area='new';su.loc=null;")
open('index.html','w',encoding='utf-8').write(t)
