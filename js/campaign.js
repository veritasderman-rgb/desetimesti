// Kampaň: více žetonů se stopami, časová osa výpravy, úkoly a zvěsti na mapě, cestovní kalkulačka.
// Stav se ukládá do stejného objektu DM (localStorage) jako ostatní zápisky, takže ho bere i záloha.
import * as THREE from 'three';

export function initCampaign(C){
  const { scene, camera, controls, DM, dmSave, $, el, esc, cz, ground, clamp, smooth, WEATHER, state } = C;
  const X = C.DIARYX, DI = C.DIARY;
  const uid = () => 'k'+Date.now().toString(36)+Math.floor(Math.random()*1e4).toString(36);
  const pl = (n,a,b,c) => n+' '+(n===1?a:(n>=2&&n<=4)?b:c);
  const lookAt = (x,z,far=40) => { const p=new THREE.Vector3(x,gy(x,z),z), o=camera.position.clone().sub(controls.target), d=clamp(o.length(),6,far); C.flyTo(p.clone().add(o.setLength(d)),p); };
  const gy = (x,z) => Math.max(ground(x,z), C.inLake(x,z)?0.035:0);

  // ================================================================ kalendář (i před 1. Hammerem)
  const MON = ['Hammer','Alturiak','Ches','Tarsakh','Mirtul','Kythorn','Flamerule','Eleasis','Eleint','Marpenoth','Uktar','Nightal'];
  const SEASON_OF = ['winter','winter','spring','spring','spring','summer','summer','summer','autumn','autumn','autumn','winter'];
  const monthOf = d => d<0 ? ((11-Math.floor((-d-1)/30))%12+12)%12 : d<=30 ? 0 : (1+Math.floor((d-31)/30))%12;
  const dateOf = d => { d=Math.floor(d); if(d>=0) return C.dateStr(d); const k=-d-1; return (30-(k%30))+'. '+MON[monthOf(d)]; };
  const hourStr = h => { const H=Math.floor(h)%24, M=Math.floor((h%1)*60); return H+':'+String(M).padStart(2,'0'); };
  const now = () => DM.day + clamp((DM.hour??12)/24, 0, 0.999);
  if(!DM.wxLog) DM.wxLog = {};
  const hash01 = n => { const v=Math.sin(n*127.1+311.7)*43758.5453; return v-Math.floor(v); };
  function wxOfDay(d){ if(d===DM.day && !PV.on) return state.weather; const id = (DI&&DI.weather&&DI.weather[d]) || DM.wxLog[d];
    return WEATHER.find(w=>w.id===id) || C.wxByRoll(1+Math.floor(hash01(d*7.13+3)*20)); }

  // ================================================================ žetony
  const PRESETS = [['Družina','#d8342c'],['Pronásledovatelé','#7d3fbf'],['Auril','#7fd0ff'],['Karavana','#e0a53a'],['Nepřítel','#2f2f38'],['Spojenci','#3fa56b']];
  if(!Array.isArray(DM.tokens)){ DM.tokens=[{id:'t1',name:'Družina',color:'#d8342c',x:null,z:null,trail:[]}]; if(DM.party){ const t=DM.tokens[0]; t.x=DM.party.x; t.z=DM.party.z; t.trail.push({x:t.x,z:t.z,d:now()}); } DM.tokA='t1'; }
  if(!DM.tokens.length) DM.tokens.push({id:'t1',name:'Družina',color:'#d8342c',x:null,z:null,trail:[]});
  if(DM.trails==null) DM.trails=true;
  const active = () => DM.tokens.find(t=>t.id===DM.tokA) || (DM.tokA=DM.tokens[0].id, DM.tokens[0]);
  const placed = t => t.x!=null && t.z!=null;
  function pushTrail(t, x, z, d){ t.trail = t.trail||[]; const L=t.trail[t.trail.length-1]; if(L && Math.hypot(L.x-x,L.z-z)<0.02) { L.d=Math.max(L.d,d); return; }
    t.trail.push({x:+x.toFixed(3), z:+z.toFixed(3), d:+d.toFixed(3)}); if(t.trail.length>700) t.trail.splice(1, t.trail.length-700); }
  function moveTok(t, x, z, d){ if(placed(t) && !(t.trail&&t.trail.length)) pushTrail(t,t.x,t.z,Math.min(d,now())); t.x=x; t.z=z; pushTrail(t,x,z,d??now()); }
  // starý kód pracuje s DM.party = poloha družiny; tady je to poloha aktivního žetonu
  function pushParty(){ const a=active(); DM.party = placed(a) ? {x:a.x,z:a.z} : null; }
  function pullParty(){ const a=active(), p=DM.party;
    if(!p){ if(placed(a)){ a.x=a.z=null; } }
    else if(a.x!==p.x || a.z!==p.z){ moveTok(a,p.x,p.z,now()); } }
  C.party.clear();       // původní praporek nahrazují žetony níže
  { const _ur=C.fn.updRing; C.fn.updRing=function(){ if(!PV.on) pullParty(); const v=_ur(); refresh(); return v; }; }

  const flagTex = (()=>{ const c=document.createElement('canvas'); c.width=c.height=64; const g=c.getContext('2d'), gr=g.createRadialGradient(32,32,2,32,32,32); gr.addColorStop(0,'rgba(255,200,120,1)'); gr.addColorStop(0.4,'rgba(255,140,50,0.45)'); gr.addColorStop(1,'rgba(255,120,30,0)'); g.fillStyle=gr; g.fillRect(0,0,64,64); return new THREE.CanvasTexture(c); })();
  const VIS = new Map();      // id → {g, flag, base, fire, line, label, L}
  function mkVis(t){
    const g=new THREE.Group(), M=(c)=>new THREE.MeshBasicMaterial({color:c, fog:false});
    const pole=new THREE.Mesh(new THREE.CylinderGeometry(0.05,0.05,2.2,6), M(0x2a1c12)); pole.position.y=1.1; g.add(pole);
    const flag=new THREE.Mesh(new THREE.ConeGeometry(0.55,1.1,3), M(t.color)); flag.rotation.z=-Math.PI/2; flag.position.set(0.55,1.85,0); g.add(flag);
    const base=new THREE.Mesh(new THREE.SphereGeometry(0.28,10,8), M(0xffd27a)); base.position.y=0.1; g.add(base);
    const halo=new THREE.Mesh(new THREE.RingGeometry(0.42,0.56,24), new THREE.MeshBasicMaterial({color:t.color, fog:false, transparent:true, opacity:0.85, side:THREE.DoubleSide, depthTest:false})); halo.rotation.x=-Math.PI/2; halo.position.y=0.03; halo.renderOrder=8; g.add(halo);
    const fire=new THREE.Sprite(new THREE.SpriteMaterial({map:flagTex, blending:THREE.AdditiveBlending, depthWrite:false, transparent:true})); fire.position.y=0.5; fire.scale.setScalar(1.7); g.add(fire);
    scene.add(g);
    const line=new THREE.Line(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({color:t.color, dashSize:0.3, gapSize:0.2, transparent:true, opacity:0.95, depthTest:false, fog:false})); line.renderOrder=6; line.frustumCulled=false; scene.add(line);
    const lab=C.addLabel(t.name, 0,0,0, 'tok', {y:0, click:()=>{ if(t.ghost) return; DM.tokA=t.id; pushParty(); dmSave(); C.fn.updRing(); drawList(); }}), L=C.labels[C.labels.length-1];
    lab.style.setProperty('--tk', t.color);
    const v={g,flag,halo,fire,line,lab,L,sig:''}; VIS.set(t.id,v); return v;
  }
  function rmVis(id){ const v=VIS.get(id); if(!v) return; scene.remove(v.g); scene.remove(v.line); v.line.geometry.dispose(); const i=C.labels.indexOf(v.L); if(i>=0) C.labels.splice(i,1); v.lab.remove(); VIS.delete(id); }
  function trailGeo(v, pts){      // stopy: přerušovaná čára položená na terén
    const a=[]; for(let i=0;i<pts.length;i++){ const p=pts[i]; if(i){ const q=pts[i-1], L=Math.hypot(p.x-q.x,p.z-q.z), n=Math.max(1,Math.min(60,Math.ceil(L/0.6))); for(let k=1;k<=n;k++){ const x=q.x+(p.x-q.x)*k/n, z=q.z+(p.z-q.z)*k/n; a.push(x,gy(x,z)+0.07,z); } } else a.push(p.x,gy(p.x,p.z)+0.07,p.z); }
    v.line.geometry.dispose(); v.line.geometry=new THREE.BufferGeometry(); v.line.geometry.setAttribute('position', new THREE.Float32BufferAttribute(a.length?a:[0,0,0],3)); v.line.computeLineDistances(); }
  const GHOST = {id:'_diary', name:(DI&&DI.title)||'Deník', color:'#f2c14e', ghost:true, x:null, z:null, trail:[]};
  const allToks = () => X ? [...DM.tokens, GHOST] : DM.tokens;
  function refresh(){
    const ids=new Set(allToks().map(t=>t.id)); for(const id of [...VIS.keys()]) if(!ids.has(id)) rmVis(id);
    for(const t of allToks()){ const v=VIS.get(t.id)||mkVis(t), sig=t.color+'|'+t.name+'|'+(t.trail||[]).length+'|'+((t.trail||[]).slice(-1)[0]||{}).d;
      if(v.sig!==sig){ v.sig=sig; v.flag.material.color.set(t.color); v.halo.material.color.set(t.color); v.line.material.color.set(t.color); v.lab.textContent=t.name; v.lab.style.setProperty('--tk',t.color); v.L.w=0; if(!t.ghost) trailGeo(v, t.trail||[]); } }
    drawList();
  }

  // poloha žetonu v čase T (dny, desetinná část = hodina/24) podle jeho stopy
  function posAt(t, T){ const R=t.trail||[]; if(!R.length) return placed(t)&&T>=now()-1e-6 ? {x:t.x,z:t.z} : null; if(T<R[0].d-1e-6) return null;
    let i=0; while(i<R.length-1 && R[i+1].d<=T) i++; const a=R[i], b=R[i+1]; if(!b || b.d<=a.d) return {x:a.x,z:a.z};
    const k=clamp((T-a.d)/(b.d-a.d),0,1); return {x:a.x+(b.x-a.x)*k, z:a.z+(b.z-a.z)*k}; }
  // deník: kde byla družina který den (klíčové dny z data/diary.json)
  const KF = (DI&&X&&DI.timeline||[]).map(k=>{ const p=X.posOf(k.at), r=k.at.route; let f=null; if(r&&X.RL[r]){ const A=X.RL[r]; f = k.at.i!=null ? A[k.at.i]/A[A.length-1] : (k.at.f||0); } return {d:k.day, p, r, f}; }).sort((a,b)=>a.d-b.d);
  const D0 = KF.length ? KF[0].d : 0, D1 = KF.length ? KF[KF.length-1].d : 0;
  function ghostAt(T){ if(!KF.length || T<D0-0.01 || T>D1+0.99) return null; let i=0; while(i<KF.length-1 && KF[i+1].d<=T) i++; const a=KF[i], b=KF[i+1]; if(!b) return {x:a.p[0],z:a.p[1]};
    const k=clamp((T-a.d)/Math.max(1e-6,b.d-a.d),0,1); if(a.r && a.r===b.r && a.f!=null && b.f!=null){ const p=X.routeAt(a.r, a.f+(b.f-a.f)*k); return {x:p[0],z:p[1]}; }
    return {x:a.p[0]+(b.p[0]-a.p[0])*k, z:a.p[1]+(b.p[1]-a.p[1])*k}; }

  // ================================================================ časová osa
  const PV = { on:false, T:0, play:false, follow:false, saved:null };
  const tl = el('section',{id:'tl',class:'glass'},`<button class="btn tlb" id="tlPlay" title="Přehrát výpravu po dnech" data-ic="play"></button>
    <div id="tlMid"><div id="tlTicks"></div><input type="range" id="tlR" step="0.01" aria-label="Časová osa výpravy"></div>
    <div id="tlLab"><b id="tlDate"></b><span id="tlSub"></span></div>
    <button class="btn" id="tlNow" title="Zpět na dnešní den">Dnes</button>`);
  document.body.appendChild(tl);
  const tlBtn = el('button',{class:'btn',id:'btnTL','data-ic':'time'},'Osa'); $('btnDM').after(tlBtn);
  if(DM.tl==null) DM.tl = C.HQ;
  const tlShow = () => { tl.classList.toggle('hidden', !DM.tl); tlBtn.classList.toggle('on', !!DM.tl); document.body.classList.toggle('hasTL', !!DM.tl); };
  tlBtn.onclick = () => { DM.tl=!DM.tl; dmSave(); tlShow(); if(!DM.tl) leave(); else drawTL(); };
  function range(){ let a=Math.min(0, D0), b=Math.max(DM.day+0.999, D1+0.99); for(const t of DM.tokens) if(t.trail&&t.trail.length) a=Math.min(a, Math.floor(t.trail[0].d)); return [a,b]; }
  function drawTL(){ const [a,b]=range(), r=$('tlR'); r.min=a; r.max=b; if(!PV.on) r.value=now();
    const pc = d => ((d-a)/(b-a)*100).toFixed(2)+'%'; let h='';
    if(X) for(const s of X.STOPS){ if(!s.days) continue; h+=`<i class="tk st" style="left:${pc(s.days[0]+0.4)}" data-stop="${s.i}" title="${esc(s.t)}">${esc(s.n)}</i>`; }
    const seen=new Set(); for(const e of DM.journal||[]){ if(seen.has(e.d)) continue; seen.add(e.d); h+=`<i class="tk jr" style="left:${pc(e.d+0.5)}" title="${esc(dateOf(e.d))}"></i>`; }
    h+=`<i class="tk nw" style="left:${pc(now())}" title="Dnes"></i>`; if(a<0) h+=`<i class="tk yr" style="left:${pc(0)}" title="1. Hammer"></i>`;
    $('tlTicks').innerHTML=h; label(PV.on?PV.T:now()); }
  $('tlTicks').addEventListener('click', e=>{ const i=e.target.dataset&&e.target.dataset.stop; if(i==null) return; const s=X.STOPS[+i]; stop(); enter(); PV.follow=false; setT(s.days[0]+0.5); $('tlR').value=PV.T; X.open(s,true); });
  function label(T){ const d=Math.floor(T), w=wxOfDay(d); $('tlDate').textContent=dateOf(d)+' · '+hourStr((T-d)*24);
    let s=w.name; if(X && PV.on){ const st=X.STOPS.filter(q=>q.days&&d>=q.days[0]&&d<=q.days[1]).pop(); if(st) s=st.n+' '+st.t.split(' – ')[0]+' · '+s; }
    if(!PV.on) s='dnes · '+s; $('tlSub').textContent=s; $('tlNow').classList.toggle('on', PV.on); }
  function enter(){ if(PV.on) return; PV.on=true; PV.saved={hour:DM.hour, clock:DM.clock, w:state.weather, roll:state.roll, season:C.SEASON.id}; DM.clock=false; document.body.classList.add('tlpv'); }
  function leave(){ stop(); if(!PV.on) return; const s=PV.saved; PV.on=false; PV.saved=null; DM.hour=s.hour; DM.clock=s.clock; document.body.classList.remove('tlpv');
    if(C.SEASON.id!==s.season) C.fn.applySeason(s.season); C.fn.setWeather(s.w, s.roll); try{ $('dmHour').value=DM.hour; $('dmHour').dispatchEvent(new Event('input')); }catch(e){} dmSave(); C.fn.drawCal(); drawTL(); }
  function setT(T){ const [a,b]=range(); T=clamp(T,a,b); PV.T=T; const d=Math.floor(T); DM.hour=(T-d)*24;
    const w=wxOfDay(d); if(w.id!==state.weather.id) C.fn.setWeather(w,null);
    if((DM.season||'auto')==='auto'){ const sid=SEASON_OF[monthOf(d)]; if(sid!==C.SEASON.id) C.fn.applySeason(sid); }
    label(T); }
  $('tlR').addEventListener('input', e=>{ stop(); enter(); PV.follow=true; setT(+e.target.value); });
  $('tlR').addEventListener('keydown', e=>e.stopPropagation());
  $('tlNow').onclick = () => leave();
  function stop(){ PV.play=false; $('tlPlay').dataset.ic='play'; }
  $('tlPlay').onclick = () => { if(PV.play){ stop(); return; } const was=PV.on; enter(); const [a,b]=range(); if(!was || PV.T>=b-0.05 || PV.T<a) PV.T=a; PV.play=true; PV.follow=true; $('tlPlay').dataset.ic='pause'; setT(PV.T); };
  C.canvas.addEventListener('pointerdown', ()=>{ PV.follow=false; });
  window.addEventListener('keydown', e=>{ if(e.key==='Escape' && PV.on) leave(); });
  { const _nd=C.fn.nextDay; C.fn.nextDay=function(q){ if(PV.on) leave(); const w=_nd(q); DM.wxLog[DM.day]=w.id; drawTL(); return w; }; }
  { const _sw=C.fn.setWeather; C.fn.setWeather=function(w,r){ if(!PV.on && w){ DM.wxLog[DM.day]=w.id; } return _sw(w,r); }; }
  { const _dc=C.fn.drawCal; C.fn.drawCal=function(){ const v=_dc(); try{ drawTL(); }catch(e){} return v; }; }

  // ================================================================ krok každý snímek: žetony, stopy, osa
  const tmp=new THREE.Vector3(); let travel=null, lastT=0;
  function focusTok(){ const v=VIS.get(active().id); if(v&&v.g.visible) return v; const g=VIS.get('_diary'); return g&&g.g.visible ? g : null; }
  C.LIVE.push((t,dt)=>{
    if(PV.play){ const [a,b]=range(), g0=ghostAt(PV.T), g1=ghostAt(PV.T+0.6), A=active(), p0=posAt(A,PV.T), p1=posAt(A,PV.T+0.6);
      const moving = (g0&&g1&&Math.hypot(g1.x-g0.x,g1.z-g0.z)>0.3) || (p0&&p1&&Math.hypot(p1.x-p0.x,p1.z-p0.z)>0.3);
      let T=PV.T+dt*(moving?1.1:3.5); if(T>=b){ T=b; stop(); } setT(T); $('tlR').value=T; }
    const T = PV.on ? PV.T : now(), night=C.cur.night, player=!!DM.player;
    for(const tk of allToks()){ const v=VIS.get(tk.id); if(!v) continue;
      let p = tk.ghost ? (PV.on ? ghostAt(T) : null) : PV.on ? posAt(tk,T) : (placed(tk) ? {x:tk.x,z:tk.z} : null);
      if(travel && travel.tok===tk && !PV.on){ const f=Math.min(1,(performance.now()-travel.t0)/travel.dur), e=f<0.5?2*f*f:1-Math.pow(-2*f+2,2)/2; p=travel.at(e); if(f>=1) travel=null; }
      const vis = !!p && !(player && tk.gm);
      v.g.visible=vis; v.lab.classList.toggle('off', !vis); v.line.visible = vis && DM.trails && !tk.ghost && (tk.trail||[]).length>1;
      if(!vis){ v.L.max=-1; continue; }
      v.L.max=1e9; const y=gy(p.x,p.z); v.g.position.set(p.x,y,p.z);
      const s=clamp(camera.position.distanceTo(v.g.position)*0.013,0.004,9); v.g.scale.setScalar(s);
      v.g.rotation.y=Math.atan2(camera.position.x-p.x,camera.position.z-p.z)+1.57;
      v.fire.visible=night>0.05; v.fire.material.opacity=night*(0.5+0.15*Math.sin(t*9.0));
      v.halo.visible = !tk.ghost && tk.id===DM.tokA && DM.tokens.length>1;
      v.L.p.set(p.x, y+2.75*s, p.z);
      v.line.material.dashSize=C.camD*0.011; v.line.material.gapSize=C.camD*0.008;
      if(PV.on && v.line.visible){ /* stopa zůstává celá; žeton po ní jezdí */ }
    }
    if(PV.on && PV.follow && !C.anim){ const f=focusTok(); if(f){ tmp.copy(f.g.position).sub(controls.target); tmp.y=0; const k=1-Math.exp(-dt*3.2); tmp.multiplyScalar(k); controls.target.add(tmp); camera.position.add(tmp); } }
    if(!PV.on && t-lastT>1){ lastT=t; if(DM.tl){ const r=$('tlR'); if(document.activeElement!==r){ r.value=now(); label(now()); } } }
  });

  // minimapa: všechny žetony
  { const _dm=C.fn.drawMini; C.fn.drawMini=function(){ const keep=DM.party; DM.party=null; try{ _dm(); } finally { DM.party=keep; }   // žetony kreslí smyčka níže, která ctí i „skrytý“
      if(C.mini.style.display==='none') return; const g=C.mini.getContext('2d'), S=300, M=C.MM, Xp=x=>(x-M.cx+M.half)/(2*M.half)*S, Zp=z=>(z-M.cz+M.half)/(2*M.half)*S;
      for(const tk of allToks()){ const v=VIS.get(tk.id); if(!v||!v.g.visible) continue; g.fillStyle=tk.color; g.strokeStyle='#fff'; g.lineWidth=2; g.beginPath(); g.arc(Xp(v.g.position.x),Zp(v.g.position.z),tk.id===DM.tokA?6:4.5,0,7); g.fill(); g.stroke(); } }; }

  // ---------------------------------------------------------------- seznam žetonů v panelu DM
  const dmPanel=$('dmPanel'), h3s=[...dmPanel.querySelectorAll('h3')], hParty=h3s.find(h=>h.textContent.trim()==='Družina');
  hParty.textContent='Žetony na mapě';
  const tkBox=el('div',{id:'tkBox'},`<div id="tkList"></div>
    <div class="row"><select class="btn" id="tkNew" aria-label="Přidat žeton"><option value="">+ Přidat žeton…</option>${PRESETS.map((p,i)=>`<option value="${i}">${p[0]}</option>`).join('')}<option value="x">Vlastní…</option></select>
    <label class="btn"><input type="checkbox" id="tkTrails" style="margin-right:6px">stopy</label><button class="btn" id="tkUndo" title="Vrátí aktivní žeton o jeden krok zpět">↩ krok zpět</button></div>`);
  hParty.after(tkBox);
  function drawList(){ const L=$('tkList'); if(!L) return; const a=active();
    L.innerHTML=DM.tokens.map(t=>`<div class="tkr${t.id===a.id?' on':''}" data-id="${t.id}"><input type="radio" name="tkA" ${t.id===a.id?'checked':''} title="Aktivní žeton: platí pro něj tlačítka níže">
      <input type="color" value="${esc(t.color)}" title="Barva"><input type="text" value="${esc(t.name)}" maxlength="28" aria-label="Jméno žetonu">
      <button class="btn mini" data-a="go" title="Najít na mapě" ${placed(t)?'':'disabled'}>⌖</button><button class="btn mini${t.gm?' on':''}" data-a="gm" title="Skrýt v režimu pro hráče">${t.gm?'skrytý':'viditelný'}</button><button class="btn mini" data-a="rm" title="Smazat žeton" ${DM.tokens.length>1?'':'disabled'}>×</button></div>`).join('');
    $('tkTrails').checked=!!DM.trails; }
  $('tkList').addEventListener('change', e=>{ const r=e.target.closest('.tkr'); if(!r) return; const t=DM.tokens.find(q=>q.id===r.dataset.id); if(!t) return;
    if(e.target.type==='radio'){ DM.tokA=t.id; pushParty(); dmSave(); C.fn.updRing(); }
    else if(e.target.type==='color'){ t.color=e.target.value; dmSave(); refresh(); }
    else if(e.target.type==='text'){ t.name=e.target.value.trim()||'Žeton'; dmSave(); refresh(); } });
  $('tkList').addEventListener('keydown', e=>e.stopPropagation());
  $('tkList').addEventListener('click', e=>{ const b=e.target.closest('button'); if(!b) return; const r=b.closest('.tkr'), t=DM.tokens.find(q=>q.id===r.dataset.id); if(!t) return;
    if(b.dataset.a==='go' && placed(t)){ lookAt(t.x,t.z,14); }
    else if(b.dataset.a==='gm'){ t.gm=!t.gm; dmSave(); drawList(); }
    else if(b.dataset.a==='rm' && DM.tokens.length>1){ if(b.dataset.arm){ DM.tokens=DM.tokens.filter(q=>q!==t); if(DM.tokA===t.id) DM.tokA=DM.tokens[0].id; pushParty(); dmSave(); C.fn.updRing(); } else { b.dataset.arm=1; b.textContent='smazat?'; setTimeout(()=>{ if(b.isConnected){ delete b.dataset.arm; b.textContent='×'; } },2500); } } });
  $('tkNew').onchange = e=>{ const v=e.target.value; e.target.value=''; if(v==='') return; const p = v==='x' ? ['Žeton '+(DM.tokens.length+1), '#'+Math.floor(hash01(DM.tokens.length*3.7)*0xffffff).toString(16).padStart(6,'0')] : PRESETS[+v];
    const t={id:uid(),name:p[0],color:p[1],x:null,z:null,trail:[]}; DM.tokens.push(t); DM.tokA=t.id; pushParty(); dmSave(); C.fn.updRing(); $('dmPlace').click(); if(!$('dmPlace').classList.contains('on')) $('dmPlace').click(); };
  $('tkTrails').onchange = e=>{ DM.trails=e.target.checked; dmSave(); };
  $('tkUndo').onclick = ()=>{ const a=active(); if(!a.trail||a.trail.length<2) return; a.trail.pop(); const L=a.trail[a.trail.length-1]; a.x=L.x; a.z=L.z; pushParty(); dmSave(); C.fn.updRing(); };

  // ================================================================ úkoly a zvěsti
  const QT = { quest:['Úkol','!'], rumor:['Zvěst','?'], question:['Otázka','?'] };
  if(!Array.isArray(DM.quests)) DM.quests=[]; if(!DM.qSeen) DM.qSeen={};
  if(DI && X) for(const q of DI.questions||[]){ if(DM.qSeen[q.id]) continue; DM.qSeen[q.id]=1; const p=q.pos?X.posOf(q.pos):null; DM.quests.push({id:'d-'+q.id, t:q.text, type:'question', done:false, x:p?+p[0].toFixed(2):null, z:p?+p[1].toFixed(2):null}); }
  const QV = new Map(); let qPlace=null;
  function qSync(){ const ids=new Set(DM.quests.map(q=>q.id));
    for(const [id,v] of QV) if(!ids.has(id)){ const i=C.labels.indexOf(v.L); if(i>=0) C.labels.splice(i,1); v.lab.remove(); QV.delete(id); }
    for(const q of DM.quests){ let v=QV.get(q.id); const has=q.x!=null && !(DM.player&&q.gm) && !(q.done&&DM.qHideDone);
      if(!v){ const lab=C.addLabel('',0,0,0,'quest',{y:0,click:()=>qOpen(q.id)}); v={lab,L:C.labels[C.labels.length-1]}; QV.set(q.id,v); }
      v.lab.className='lbl quest '+q.type+(q.done?' done':''); v.lab.textContent=(q.done?'✓':QT[q.type][1]); v.lab.title=q.t; v.L.w=0;
      if(has){ v.L.max = q.type==='question' ? 420 : 900; v.L.p.set(q.x, gy(q.x,q.z)+0.25+clamp(C.camD*0.004,0,2), q.z); } else v.L.max=-1; v.lab.classList.toggle('off',!has); }
    qList(); }
  function qOpen(id){ const q=DM.quests.find(k=>k.id===id); if(!q) return; C.fn.showNote(q.t, QT[q.type][0]+' · '+(q.done?'uzavřeno':'otevřené')+(q.gm?' · jen pro DM':''), '');
    const d=$('infoDesc'); d.innerHTML=`<div class="qact"><button class="btn" data-a="done">${q.done?'Znovu otevřít':'✓ Uzavřít'}</button><button class="btn" data-a="place">${q.x!=null?'Přesunout':'Umístit na mapu'}</button><button class="btn${q.gm?' on':''}" data-a="gm">jen pro DM</button><button class="btn" data-a="rm">Smazat</button></div><p class="note">Poznámky k úkolu piš do pole níže – ukládají se samy.</p>`;
    d.querySelector('.qact').onclick=e=>{ const a=e.target.dataset.a; if(!a) return; if(a==='done'){ q.done=!q.done; } else if(a==='gm'){ q.gm=!q.gm; } else if(a==='rm'){ DM.quests=DM.quests.filter(k=>k!==q); C.fn.closeInfo(); dmSave(); qSync(); return; } else if(a==='place'){ qPlace=q.id; C.fn.closeInfo(); note('Klepni do mapy, kam úkol patří.'); return; } dmSave(); qSync(); qOpen(id); }; }
  const note = (s)=>{ const m=$('mstat'); if(m){ m.textContent=s; setTimeout(()=>{ if(m.textContent===s) m.textContent=''; },4000); } };
  { const _sp=C.fn.showProbe; C.fn.showProbe=function(p){ if(qPlace){ const q=DM.quests.find(k=>k.id===qPlace); qPlace=null; if(q){ q.x=+p.x.toFixed(2); q.z=+p.z.toFixed(2); dmSave(); qSync(); } return; } return _sp(p); }; }
  const hEnc=h3s.find(h=>h.textContent.trim().startsWith('Náhodné setkání'));
  const qBox=el('div',{id:'qBox'},`<h3>Úkoly a zvěsti</h3><div id="qList"></div>
    <div class="row"><input type="text" id="qIn" placeholder="Nový úkol nebo zvěst…" maxlength="140"><select class="btn" id="qType"><option value="quest">Úkol</option><option value="rumor">Zvěst</option><option value="question">Otázka</option></select><button class="btn" id="qAdd">Přidat</button></div>
    <div class="row"><label class="btn"><input type="checkbox" id="qHide" style="margin-right:6px">skrýt uzavřené na mapě</label><span class="note" id="qCnt"></span></div>`);
  hEnc.before(qBox);
  function qList(){ const L=$('qList'); if(!L) return; const open=DM.quests.filter(q=>!q.done).length;
    L.innerHTML=DM.quests.length?[...DM.quests].sort((a,b)=>(a.done-b.done)).map(q=>`<div class="qr ${q.type}${q.done?' done':''}" data-id="${q.id}"><input type="checkbox" ${q.done?'checked':''} title="Uzavřeno"><i>${QT[q.type][1]}</i><span title="${q.x!=null?'Ukázat na mapě':'Bez místa na mapě'}">${esc(q.t)}</span>${q.x==null?'<button class="btn mini" data-a="place" title="Umístit klepnutím do mapy">⌖</button>':''}</div>`).join(''):'<span class="note">Zatím nic. Přidej úkol a klepnutím ho umísti na mapu.</span>';
    $('qCnt').textContent=open+' otevřených z '+DM.quests.length; $('qHide').checked=!!DM.qHideDone; }
  $('qList').addEventListener('change', e=>{ const r=e.target.closest('.qr'); if(!r) return; const q=DM.quests.find(k=>k.id===r.dataset.id); if(q){ q.done=e.target.checked; dmSave(); qSync(); } });
  $('qList').addEventListener('click', e=>{ const r=e.target.closest('.qr'); if(!r||e.target.tagName==='INPUT') return; const q=DM.quests.find(k=>k.id===r.dataset.id); if(!q) return;
    if(e.target.dataset.a==='place'){ qPlace=q.id; note('Klepni do mapy, kam úkol patří.'); return; }
    if(q.x!=null) lookAt(q.x,q.z,40); qOpen(q.id); });
  const qAdd=()=>{ const v=$('qIn').value.trim(); if(!v) return; const q={id:uid(),t:v,type:$('qType').value,done:false,x:null,z:null}; DM.quests.push(q); $('qIn').value=''; dmSave(); qSync(); qPlace=q.id; note('Klepni do mapy, kam úkol patří (nebo ho nech bez místa).'); };
  $('qAdd').onclick=qAdd; $('qIn').addEventListener('keydown', e=>{ if(e.key==='Enter') qAdd(); e.stopPropagation(); });
  $('qHide').onchange=e=>{ DM.qHideDone=e.target.checked; dmSave(); qSync(); };
  // karta „Otevřené otázky“ v deníku ukazuje stav z tohoto seznamu
  if(X && X.QUEST) Object.defineProperty(X.QUEST,'html',{get(){ const L=DM.quests.filter(q=>q.type==='question'); const o=L.filter(q=>!q.done), d=L.filter(q=>q.done);
    return '<ul>'+o.map(q=>'<li>'+esc(q.t)+'</li>').join('')+'</ul>'+(d.length?'<h4>Už rozpletené</h4><ul class="qdone">'+d.map(q=>'<li>'+esc(q.t)+'</li>').join('')+'</ul>':'')+'<p class="note">Stav otázek měníš v panelu DM v části Úkoly a zvěsti, nebo klepnutím na otazník v mapě.</p>'; }});
  $('dmPlayer').addEventListener('click', ()=>setTimeout(qSync,0));
  C.LIVE.push(()=>{ for(const q of DM.quests){ if(q.x==null) continue; const v=QV.get(q.id); if(v&&v.L.max>0) v.L.p.y=gy(q.x,q.z)+0.12+clamp(C.camD*0.006,0,3); } });

  // ================================================================ cestovní kalkulačka
  const MODES = {
    foot:  {n:'Pěšky bez sněžnic',  road:1,   wild:0.25, wildDry:0.75, animals:0, note:'Mimo cesty ve sněhu ¼ míle/h (tabulka Overland Travel).'},
    shoes: {n:'Pěšky na sněžnicích', road:1,   wild:0.5,  wildDry:0.75, animals:0, note:'Mimo cesty ½ míle/h (tabulka Overland Travel).'},
    sled:  {n:'Psí spřežení',        road:2,   wild:1,    wildDry:0.75, animals:6, snow:true, note:'Po cestách poloviční čas, mimo cesty 1 míle/h. Psi po hodině tahu potřebují krátký odpočinek, jinak získají vyčerpání.'},
    beak:  {n:'Axe beak (sekerozobec)', road:2, wild:1,   wildDry:1.2,  animals:-1, note:'Běhá po sněhu a unese tolik co mula. Rychlost jako u spřežení je odhad (homebrew).'},
  };
  const TEMPO = { slow:[2/3,'pomalé – lze se plížit'], normal:[1,'normální'], fast:[4/3,'rychlé – −5 k pasivnímu Vnímání'] };
  if(!DM.calc) DM.calc={mode:'foot',tempo:'normal',hours:8,people:4,food:10,gear:true,con:2};
  const hTravelRow=$('dmTravel').parentNode; hTravelRow.style.display='none';
  const cBox=el('div',{id:'tcBox'},`<h3>Cestovní kalkulačka</h3>
    <div class="note" id="tcRoute"></div>
    <div class="row"><span>Způsob</span><select class="btn" id="tcMode">${Object.entries(MODES).map(([k,m])=>`<option value="${k}">${m.n}</option>`).join('')}</select></div>
    <div class="row"><span>Tempo</span><select class="btn" id="tcTempo">${Object.entries(TEMPO).map(([k,m])=>`<option value="${k}">${m[1]}</option>`).join('')}</select><span>hodin denně</span><input type="number" id="tcHours" min="1" max="16" step="1"></div>
    <div class="row"><span>Osob</span><input type="number" id="tcPeople" min="1" max="40" step="1"><span>jídla na osobu (dní)</span><input type="number" id="tcFood" min="0" max="99" step="1"></div>
    <div class="row"><label class="btn"><input type="checkbox" id="tcGear" style="margin-right:6px">zimní výstroj</label><span>bonus k Odolnosti</span><input type="number" id="tcCon" min="-5" max="15" step="1"></div>
    <div id="tcOut"></div>
    <div class="row"><button class="btn" id="tcGo" data-ic="boot">Vyrazit</button><button class="btn" id="tcRoll" data-ic="die">Hodit vyčerpání</button></div>
    <div id="tcRes"></div>`);
  hEnc.before(cBox);
  const cf=DM.calc; $('tcMode').value=cf.mode; $('tcTempo').value=cf.tempo; $('tcHours').value=cf.hours; $('tcPeople').value=cf.people; $('tcFood').value=cf.food; $('tcGear').checked=!!cf.gear; $('tcCon').value=cf.con;
  for(const id of ['tcMode','tcTempo','tcHours','tcPeople','tcFood','tcGear','tcCon']){ $(id).addEventListener('change',()=>{ cf.mode=$('tcMode').value; cf.tempo=$('tcTempo').value; cf.hours=clamp(+$('tcHours').value||8,1,16); cf.people=clamp(+$('tcPeople').value||1,1,40); cf.food=clamp(+$('tcFood').value||0,0,99); cf.gear=$('tcGear').checked; cf.con=clamp(+$('tcCon').value||0,-5,15); dmSave(); calc(); }); $(id).addEventListener('keydown',e=>e.stopPropagation()); }
  // trasa z měření: po cestách mezi městy, nebo volné body mimo cesty
  function route(){ const R=C.mRoute; if(R&&R.pts&&R.pts.length>1){ const pts=R.pts.map(p=>({x:p[0],z:p[1]})), seg=[]; for(let i=1;i<pts.length;i++){ const L=Math.hypot(pts[i].x-pts[i-1].x,pts[i].z-pts[i-1].z), mx=(pts[i].x+pts[i-1].x)/2, mz=(pts[i].z+pts[i-1].z)/2; seg.push({L, kind:(mz<31.5&&mx<40&&mx>-30)?'dale':'road'}); }
      return {pts, seg, name:C.mA.name+' → '+C.mB.name}; }
    const P=C.mPts; if(P&&P.length>1){ const pts=P.map(p=>({x:p.x,z:p.z})), seg=[]; for(let i=1;i<pts.length;i++){ const L=Math.hypot(pts[i].x-pts[i-1].x,pts[i].z-pts[i-1].z), mx=(pts[i].x+pts[i-1].x)/2, mz=(pts[i].z+pts[i-1].z)/2; seg.push({L, kind:ground(mx,mz)>3.2?'mount':'wild'}); } return {pts, seg, name:'volná trasa mimo cesty'}; }
    return null; }
  // kolik mil se ujde za den na daném druhu úseku
  function perDay(kind, w){ const S=C.SEASON, m=MODES[cf.mode], snowy=S.patch>0.4, tf=TEMPO[cf.tempo][0], wf=C.WXF[w.id]||1, mode=(m.snow&&!S.sled)?MODES.foot:m;
    if(kind==='road') return S.road*tf*wf*(cf.hours/8);
    const base = kind==='dale' ? S.dale*mode.road : (snowy ? mode.wild : S.dale*mode.wildDry) * (kind==='mount'?0.5:1);
    return base*tf*wf*cf.hours; }
  const EWX = (()=>{ const o=[]; for(let r=1;r<=20;r++) o.push(C.wxByRoll(r)); return o; })();
  function plan(R, known){ const out=[]; let si=0, left=R.seg[0].L, guard=0; const tot=R.seg.reduce((a,s)=>a+s.L,0); let done=0;
    while(done<tot-0.01 && guard++<400){ const k=out.length, w = known&&k<known.length ? known[k] : null; let frac=1, miles=0;
      while(frac>1e-4 && si<R.seg.length){ const kind=R.seg[si].kind, cap = w ? perDay(kind,w) : EWX.reduce((a,q)=>a+perDay(kind,q),0)/20, can=cap*frac;
        if(can>=left){ miles+=left; frac-=left/Math.max(cap,1e-6); si++; left=si<R.seg.length?R.seg[si].L:0; } else { miles+=can; left-=can; frac=0; } }
      done+=miles; out.push({w, miles, done:Math.min(done,tot)}); if(miles<1e-4) break; }
    return {days:out, tot}; }
  const failP = () => clamp((9-cf.con)/20, 0.05, 0.95);
  function calc(){ const R=route(), o=$('tcOut'), m=MODES[cf.mode], S=C.SEASON;
    if(!R){ $('tcRoute').innerHTML='Trasa: zapni <b>Měřit</b> a vyber dvě města, nebo naklepej volnou trasu do mapy.'; o.innerHTML=''; return; }
    const known=DM.forecast.map(r=>C.wxByRoll(r)), P=plan(R, known), n=P.days.length, km=k=>R.seg.filter(s=>s.kind===k).reduce((a,s)=>a+s.L,0);
    const parts=[['dale','po cestách Desetiměstí'],['road','po cestách Severu'],['wild','mimo cesty'],['mount','horami']].filter(([k])=>km(k)>0.05).map(([k,t])=>`${cz(km(k),km(k)<20?1:0)} mil ${t}`).join(', ');
    $('tcRoute').innerHTML=`Trasa: <b>${esc(R.name)}</b> · ${parts}`;
    const animals = m.animals<0 ? cf.people : m.animals*Math.ceil(cf.people/3), need=n*cf.people, have=cf.food*cf.people;
    let h=`<table class="tc"><tr><th>Den</th><th>Počasí</th><th>Mil</th><th>Celkem</th><th>Záchrany</th></tr>`;
    P.days.slice(0,8).forEach((d,i)=>{ const cold=d.w && d.w.t<=-18, sv = !d.w ? '?' : (cold&&!cf.gear ? `${cf.hours}× SO 10` : cold?'výstroj':'–')+(d.w.id==='blizzard'||d.w.id==='whiteout'?' · Přežití SO 15':'');
      h+=`<tr${d.w?'':' class="est"'}><td>${i+1}</td><td>${d.w?esc(d.w.name):'odhad'}</td><td>${cz(d.miles,d.miles<10?1:0)}</td><td>${cz(d.done,d.done<20?1:0)}</td><td>${sv}</td></tr>`; });
    if(n>8) h+=`<tr class="est"><td colspan="5">… dalších ${n-8} dní podle průměrného počasí</td></tr>`;
    h+=`</table><p><b>≈ ${pl(n,'den','dny','dní')}</b> cesty (${cz(P.tot,P.tot<20?1:0)} mil, ${cf.hours} h denně, ${TEMPO[cf.tempo][1].split(' – ')[0]} tempo).`;
    h+=` Jídlo: potřeba <b>${pl(need,'porce','porce','porcí')}</b> pro ${pl(cf.people,'osobu','osoby','osob')}, máte ${have} → ${have>=need?'zbyde '+(have-need):'<b class="bad">chybí '+(need-have)+'</b>'}.`;
    if(animals) h+=` Zvířata: ${animals} × ${pl(n,'den','dny','dní')} = ${pl(animals*n,'porce','porce','porcí')} krmiva (homebrew: 1 porce na zvíře a den).`;
    h+='</p>';
    const coldDays=P.days.filter(d=>d.w&&d.w.t<=-18).length; if(S.refT<=-18||coldDays){ h+= cf.gear ? `<p class="note">Extrémní chlad: se zimní výstrojí automatický úspěch.</p>` : `<p class="note">Extrémní chlad bez výstroje: každou hodinu venku záchrana na Odolnost SO 10 (bonus ${cf.con>=0?'+':''}${cf.con} → neúspěch ${Math.round(failP()*100)} %), tedy asi <b>${cz(failP()*cf.hours,1)}</b> úrovně vyčerpání na osobu a den. Dlouhý odpočinek v teple ubere jednu.</p>`; }
    if(cf.hours>8) h+=`<p class="note">Nucený pochod: za každou hodinu nad 8 záchrana na Odolnost SO ${10+1}–${10+cf.hours-8} (10 + počet hodin navíc), jinak úroveň vyčerpání.</p>`;
    h+=`<p class="note">${m.note}${m.snow&&!S.sled?' Bez sněhu spřežení nejede – počítám pěší tempo.':''} Po cestách na jih od Desetiměstí platí ${S.road} mil za den (${S.name}) bez ohledu na způsob. První dny jsou podle předpovědi v kalendáři, další podle průměru.</p>`;
    o.innerHTML=h; }
  { const _dm=C.fn.drawMeasure; C.fn.drawMeasure=function(){ const v=_dm(); try{ calc(); }catch(e){} return v; }; }
  { const _dc=C.fn.drawCal; C.fn.drawCal=function(){ const v=_dc(); try{ calc(); }catch(e){} return v; }; }
  $('tcRoll').onclick=()=>{ const R=route(); if(!R){ $('tcRes').innerHTML='<p class="note">Nejdřív změř trasu.</p>'; return; } const P=plan(R, DM.forecast.map(r=>C.wxByRoll(r))); let lvl=0, h='', worst=0;
    P.days.forEach((d,i)=>{ const w=d.w||EWX[Math.floor(Math.random()*20)]; let f=0; if(w.t<=-18 && !cf.gear) for(let k=0;k<cf.hours;k++) if(1+Math.floor(Math.random()*20)+cf.con<10) f++; for(let k=9;k<=cf.hours;k++) if(1+Math.floor(Math.random()*20)+cf.con<10+k-8) f++;
      lvl=Math.max(0,lvl+f-(i?1:0)); worst=Math.max(worst,lvl); if(i<10) h+=`<div>Den ${i+1} (${esc(w.name)}): neúspěchy ${f} → vyčerpání <b class="${lvl>=4?'bad':''}">${Math.min(6,lvl)}</b>${lvl>=6?' ☠':''}</div>`; });
    $('tcRes').innerHTML=`<div class="tcr"><b>Hod za jednu postavu</b> (každou noc dlouhý odpočinek = −1)${h}${P.days.length>10?'<div>…</div>':''}<div class="note">Nejvýš se vyčerpání dostalo na ${Math.min(6,worst)}${worst>=6?' – postava by cestu nepřežila':''}.</div></div>`; };
  $('tcGo').onclick=()=>{ const R=route(); if(!R){ $('tcRes').innerHTML='<p class="note">Nejdřív změř trasu.</p>'; return; } if(PV.on) leave();
    const a=active(), cum=[0]; for(const s of R.seg) cum.push(cum[cum.length-1]+s.L); const tot=cum[cum.length-1];
    const at=(d)=>{ d=clamp(d,0,tot); let i=1; while(i<cum.length-1&&cum[i]<d) i++; const k=(d-cum[i-1])/Math.max(1e-6,cum[i]-cum[i-1]); return {x:R.pts[i-1].x+(R.pts[i].x-R.pts[i-1].x)*k, z:R.pts[i-1].z+(R.pts[i].z-R.pts[i-1].z)*k}; };
    C.logJ('Výprava ('+MODES[cf.mode].n.toLowerCase()+'): '+R.name+', '+Math.round(tot)+' mil.');
    const d0=now(); if(!placed(a) || Math.hypot(a.x-R.pts[0].x,a.z-R.pts[0].z)>0.05) moveTok(a,R.pts[0].x,R.pts[0].z,d0);
    let done=0, days=0, si=0, left=R.seg[0].L;
    while(done<tot-0.01 && days<300){ const w=C.fn.nextDay(true); let frac=1, miles=0, from=done;
      while(frac>1e-4 && si<R.seg.length){ const cap=perDay(R.seg[si].kind,w), can=cap*frac; if(can>=left){ miles+=left; frac-=left/Math.max(cap,1e-6); si++; left=si<R.seg.length?R.seg[si].L:0; } else { miles+=can; left-=can; frac=0; } }
      done+=miles; days++;
      for(let i=1;i<cum.length-1;i++) if(cum[i]>from+0.01 && cum[i]<done-0.01) pushTrail(a,R.pts[i].x,R.pts[i].z, DM.day+0.3+0.4*(cum[i]-from)/Math.max(miles,1e-6));
      const p=at(done); pushTrail(a,p.x,p.z,DM.day+0.7);
      let enc=''; if(Math.random()<0.2) enc=' Setkání: '+C.rollEnc([p.x,p.z]);
      C.logJ(w.name+' – '+cz(miles,1)+' mil.'+enc); if(miles<1e-4) break; }
    const e=at(done); a.x=e.x; a.z=e.z; pushParty(); dmSave();
    const arrived=done>=tot-0.01;
    C.logJ((arrived?'Družina dorazila: ':'Cesta nedokončena ('+Math.round(done)+' z '+Math.round(tot)+' mil): ')+R.name+' za '+pl(days,'den','dny','dní')+'. Spotřeba jídla: '+pl(days*cf.people,'porce','porce','porcí')+'.');
    travel={tok:a, at:(f)=>at(done*f), t0:performance.now(), dur:Math.min(9000,1500+days*450)};
    C.fn.updRing(); C.fn.drawCal(); $('tcRes').innerHTML=`<p class="note">${arrived?'':'<b class="bad">Do cíle družina nedošla</b> – ušla '+Math.round(done)+' z '+Math.round(tot)+' mil. '}Cesta trvala ${pl(days,'den','dny','dní')}. Kalendář, deník i žeton jsou posunuté.</p>`; };

  // ================================================================ start
  pushParty(); refresh(); qSync(); tlShow(); drawTL(); calc();
  { const imp=$('dmImp'); if(imp) imp.addEventListener('change', ()=>setTimeout(()=>{ if(!Array.isArray(DM.tokens)||!DM.tokens.length) DM.tokens=[{id:'t1',name:'Družina',color:'#d8342c',x:DM.party?DM.party.x:null,z:DM.party?DM.party.z:null,trail:[]}]; if(!Array.isArray(DM.quests)) DM.quests=[]; pushParty(); refresh(); qSync(); drawTL(); calc(); },400)); }
  window.__camp = { PV, setT, enter, leave, posAt, ghostAt, route, plan, calc, refresh, qSync, active, moveTok, VIS };
}
