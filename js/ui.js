// Vzhled ovládání: vlastní ikony (SVG maska místo emoji), kompasová růžice, rám mapy, námraza na skle panelů.
import * as THREE from 'three';

// 24×24, kreslené tahem; barvu bere ikona z textu tlačítka
const S = (d, extra='') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${d}${extra}</svg>`;
const ICONS = {
  ruler: S('<path d="M3 16.5 16.5 3 21 7.5 7.5 21z"/><path d="m7 12.5 2 2M10 9.5l2 2M13 6.5l2 2"/>'),
  mute:  S('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="m16 9.5 5 5M21 9.5l-5 5"/>'),
  sound: S('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>'),
  map:   S('<path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20z"/><path d="M9 4v13.5M15 6.5V20"/>'),
  film:  S('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 5v14M17 5v14M3 9.5h4M3 14.5h4M17 9.5h4M17 14.5h4"/>'),
  die:   S('<path d="M12 2.5 20.5 7.5v9L12 21.5 3.5 16.5v-9z"/><path d="M12 2.5 7 13.5h10zM7 13.5l-3.5-6M17 13.5l3.5-6M7 13.5l5 8 5-8M3.5 16.5 7 13.5M20.5 16.5 17 13.5"/>'),
  pin:   S('<path d="M12 21.5s6.5-6.2 6.5-11.2a6.5 6.5 0 0 0-13 0c0 5 6.5 11.2 6.5 11.2z"/><circle cx="12" cy="10" r="2.3"/>'),
  x:     S('<path d="m6 6 12 12M18 6 6 18"/>'),
  boot:  S('<path d="M8 3h5v9.5l5.2 2a3 3 0 0 1 1.8 2.8V19H5v-5.5L8 11z"/><path d="M5 16.2h15M13 6.5h-2M13 9.5h-2"/>'),
  cam:   S('<path d="M3.5 8h4l1.6-2.5h5.8L16.500 8h4v11h-17z"/><circle cx="12" cy="13.2" r="3.4"/>'),
  pack:  S('<path d="M6.5 9.500a5.500 5.500 0 0 1 11 0V20h-11z"/><path d="M9.500 4.700V3.500h5v1.200M6.500 13.500h11M10 13.500v2.500M14 13.500v2.500"/>'),
  note:  S('<path d="M9 18V5.500l10-2V16"/><circle cx="6.500" cy="18" r="2.500"/><circle cx="16.500" cy="16" r="2.500"/>'),
  img:   S('<rect x="3" y="4.500" width="18" height="15" rx="2"/><circle cx="8.500" cy="9.500" r="1.600"/><path d="m3.500 17 5-5 4 4 3-3 5 5"/>'),
  play:  S('<path d="M8 5.500v13l10.500-6.500z" fill="#000"/>'),
  pause: S('<path d="M8.500 5.500v13M15.500 5.500v13" stroke-width="3"/>'),
  time:  S('<path d="M6.500 3h11M6.500 21h11M7.500 3c0 5 4.500 5.500 4.500 9s-4.500 4-4.500 9M16.500 3c0 5-4.500 5.500-4.500 9s4.500 4 4.500 9"/>'),
  top:   S('<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="2.200"/><path d="M12 1.500v4M12 18.500v4M1.500 12h4M18.500 12h4"/>'),
  book:  S('<path d="M12 6.500C10 5 7 4.500 3.500 5v13.500c3.500-.5 6.500 0 8.500 1.500 2-1.500 5-2 8.500-1.500V5C17 4.500 14 5 12 6.500zM12 6.500V20"/>'),
};
const uri = svg => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;

export function initUi(C){
  const { camera, controls, $ } = C;
  const st = document.createElement('style');
  // námraza: jemný šum a pár krystalů v rohu panelu
  const frost = `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="220"><filter id="n" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.9 0.35" numOctaves="3" seed="7"/><feColorMatrix values="0 0 0 0 .82  0 0 0 0 .92  0 0 0 0 1  0 0 0 .55 -.27"/></filter><rect width="220" height="220" filter="url(#n)" opacity=".5"/><g stroke="#dff0ff" stroke-opacity=".16" stroke-width=".8" fill="none"><path d="M0 0 62 38M22 13l4 20M40 25l16-6M0 0 34 70M14 30l-9 14M24 50l15-2"/><path d="M220 220 168 186M196 204l-3-18M220 220l-30-62M207 193l11-9"/></g></svg>`;
  const corner = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 46 46" fill="none" stroke="#d9b877" stroke-width="1.2" stroke-linecap="round"><path d="M2 44V14A12 12 0 0 1 14 2h30"/><path d="M7 44V17A10 10 0 0 1 17 7h27" stroke-opacity=".5"/><path d="M12 12l7 7M12 12c5-4 11-3 13 2M12 12c-4 5-3 11 2 13"/><circle cx="12" cy="12" r="2.200" fill="#d9b877" stroke="none"/></svg>`;
  st.textContent = `:root{--frost:${uri(frost)};--corner:${uri(corner)}}\n` + Object.entries(ICONS).map(([k,v])=>`[data-ic="${k}"]{--ic:${uri(v)}}`).join('\n');
  document.head.appendChild(st);

  for(const [id,ic,t] of [['btnSound',null,'Zvuk'],['btnFilm',null,'Filmový průlet'],['btnMaps',null,'2D mapy'],['btnTop','top','Pohled shora'],['btnMeasure',null,'Měřit vzdálenost a cestu']]){ const b=$(id); if(!b) continue; if(ic) b.dataset.ic=ic; if(!b.title) b.title=t; }
  // rám mapy
  const frame = document.createElement('div'); frame.id='frame'; frame.innerHTML='<i></i><i></i><i></i><i></i>'; document.body.appendChild(frame);

  // kompasová růžice: otáčí se s kamerou, klepnutí srovná mapu severem nahoru
  const comp = document.createElement('button'); comp.id='compass'; comp.title='Sever nahoru'; comp.setAttribute('aria-label','Kompas – klepnutím otočíš mapu severem nahoru');
  comp.innerHTML = `<svg viewBox="-50 -50 100 100"><defs><radialGradient id="cg" cx="50%" cy="40%" r="60%"><stop offset="0" stop-color="#1b2c48" stop-opacity=".92"/><stop offset="1" stop-color="#0a1220" stop-opacity=".92"/></radialGradient></defs>
    <circle r="46" fill="url(#cg)" stroke="#d9b877" stroke-width="1.5"/><circle r="39" fill="none" stroke="#d9b877" stroke-opacity=".35" stroke-width=".8"/>
    <g id="cRose">${Array.from({length:32},(_,i)=>`<path d="M0 -39V${i%8===0?-33:i%4===0?-35:-37}" stroke="#d9b877" stroke-opacity="${i%4===0?.9:.45}" stroke-width="${i%8===0?1.4:.8}" transform="rotate(${i*11.25})"/>`).join('')}
      <g transform="rotate(45)" opacity=".7"><path d="M0-22 4 0 0 22-4 0z" fill="#8fa6c2"/><path d="M-22 0 0-4 22 0 0 4z" fill="#8fa6c2"/></g>
      <path d="M0-31 6.500 0H-6.500z" fill="#e2483d"/><path d="M0-31 6.500 0H0z" fill="#a52a22"/><path d="M0 31 6.500 0H-6.500z" fill="#e8eef6"/><path d="M0 31-6.500 0H0z" fill="#b6c4d6"/>
      <path d="M-31 0 0-5.500V5.500z" fill="#cfd9e6"/><path d="M31 0 0-5.500V5.500z" fill="#e8eef6"/><circle r="3.200" fill="#d9b877"/><circle r="1.300" fill="#0a1220"/>
      <text y="-34.500" text-anchor="middle" font-family="Cormorant Garamond,Georgia,serif" font-weight="700" font-size="13" fill="#fff" stroke="#0a1220" stroke-width="2.600" paint-order="stroke">S</text>
    </g></svg>`;
  document.body.appendChild(comp);
  const rose = comp.querySelector('#cRose'); let last = 1e9;
  C.PRE.push(()=>{ const a = controls.getAzimuthalAngle()*180/Math.PI; if(Math.abs(a-last)>0.2){ last=a; rose.setAttribute('transform',`rotate(${a.toFixed(1)})`); } });
  comp.onclick = () => { const t=controls.target, d=camera.position.clone().sub(t), h=Math.hypot(d.x,d.z); C.flyTo(new THREE.Vector3(t.x, camera.position.y, t.z+Math.max(h,0.001)), t.clone(), 900); };

  // výška spodního panelu (na telefonu nad ním sedí časová osa)
  const panel = $('panel');
  if(panel && window.ResizeObserver){ const ro = new ResizeObserver(()=>document.documentElement.style.setProperty('--panelH', panel.offsetHeight+'px')); ro.observe(panel); }

  // Esc zavírá, co je zrovna otevřené
  window.addEventListener('keydown', e=>{ if(e.key!=='Escape') return; const r=$('rules'); if(r && !r.classList.contains('hidden')){ r.classList.add('hidden'); return; }
    const i=$('info'); if(i && !i.classList.contains('hidden') && !document.body.classList.contains('tlpv')){ try{ C.fn.closeInfo(); }catch(_){} } });
}
