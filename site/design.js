const AppDesign=(()=>{
 'use strict';
 const KEY='md-reborn-design-v28',el=id=>document.getElementById(id),root=document.documentElement;
 const defaults={theme:'dark',accent:'blue',roundness:'soft',density:'airy',enabled:true,style:'soft',speed:'balanced',atmosphere:'none',intensity:35,pointer:true,hover:true,reveal:true,chart:true,shell:'focus'};
 const enums={theme:['dark','light','system'],accent:['blue','cyan','violet','mint','brass'],roundness:['soft','extra','compact'],density:['airy','compact','terminal'],shell:['focus','sidebar'],style:['soft','glide','depth'],speed:['relaxed','balanced','snappy'],atmosphere:['glow','glass','none']};
 const presets={quiet:{enabled:true,style:'glide',speed:'snappy',atmosphere:'none',intensity:10,pointer:false,hover:true,reveal:false,chart:true},balanced:{enabled:true,style:'soft',speed:'balanced',atmosphere:'glass',intensity:35,pointer:true,hover:true,reveal:true,chart:true},cinematic:{enabled:true,style:'depth',speed:'relaxed',atmosphere:'glass',intensity:75,pointer:true,hover:true,reveal:true,chart:true},off:{enabled:false}};
 const reduce=window.matchMedia('(prefers-reduced-motion: reduce)'),light=window.matchMedia('(prefers-color-scheme: light)'),coarse=window.matchMedia('(pointer: coarse)');
 let prefs={...defaults},ready=false,saving=true,active='overview',epoch=0,pending=null,opener=null,closing=false,raf=0,lastDraw=0,canvas=null,ctx=null,w=0,h=0,observer=null,seen=new WeakSet(),tilted=null,scrollDepth=0,scrollTarget=0;
 const animations=new Set(),pointer={x:0,y:0,tx:0,ty:0},ease='cubic-bezier(.16,1,.3,1)';
 function normalise(value){const p={...defaults};if(!value||typeof value!=='object'||Array.isArray(value))return p;for(const key of Object.keys(enums))if(enums[key].includes(value[key]))p[key]=value[key];for(const key of ['enabled','pointer','hover','reveal','chart'])if(typeof value[key]==='boolean')p[key]=value[key];if(typeof value.intensity==='number'&&Number.isFinite(value.intensity))p.intensity=Math.max(0,Math.min(100,Math.round(value.intensity/5)*5));return p;}
 function enabled(){return ready&&prefs.enabled&&!reduce.matches;}
 function duration(){return {relaxed:620,balanced:420,snappy:260}[prefs.speed];}
 function cancel(group){for(const item of [...animations])if(!group||item.group===group)item.animation.cancel();}
 function animate(node,frames,options={},group='page'){
  if(!node||!enabled()||typeof node.animate!=='function')return Promise.resolve();
  return new Promise(resolve=>{let animation;try{animation=node.animate(frames,{duration:duration(),easing:ease,fill:'both',...options})}catch{resolve();return}
   const item={animation,group};animations.add(item);let settled=false;
   function finish(){if(settled)return;settled=true;animations.delete(item);animation.onfinish=null;animation.oncancel=null;animation.cancel();resolve();}
   animation.onfinish=finish;animation.oncancel=finish;
  });
 }
 function frames(enter){
  const strength=prefs.intensity/100;
  if(prefs.style==='glide')return enter?[{opacity:0,transform:'translateY(18px)'},{opacity:1,transform:'translateY(0)'}]:[{opacity:1,transform:'translateY(0)'},{opacity:0,transform:'translateY(-7px)'}];
  if(prefs.style==='depth')return enter?[{opacity:0,transform:`perspective(1200px) translateY(${18+strength*10}px) scale(.976) rotateX(1.2deg)`,filter:'blur(3px)'},{opacity:1,transform:'perspective(1200px) translateY(0) scale(1) rotateX(0)',filter:'blur(0)'}]:[{opacity:1,transform:'scale(1)',filter:'blur(0)'},{opacity:0,transform:'scale(.992)',filter:'blur(2px)'}];
  return enter?[{opacity:0,transform:'translateY(11px)',filter:'blur(4px)'},{opacity:1,transform:'translateY(0)',filter:'blur(0)'}]:[{opacity:1,filter:'blur(0)'},{opacity:0,filter:'blur(2px)'}];
 }
 function indicator(){if(typeof window.MarketDeskDemo?.syncFocusNav==='function'){const selected=document.querySelector('#nav .nav-btn.active')?.dataset.view;if(selected)window.MarketDeskDemo.syncFocusNav(selected);return}const nav=document.querySelector('.focus-nav'),pill=el('nav-indicator');const selected=document.querySelector('#nav .nav-btn.active')?.dataset.view;document.querySelectorAll('[data-focus-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.focusView===selected)));const button=nav?.querySelector('[aria-pressed=true]');if(!pill)return;if(!button){pill.style.opacity='0';return}const box=button.getBoundingClientRect(),parent=nav.getBoundingClientRect();pill.style.width=box.width+'px';pill.style.transform='translateX('+(box.left-parent.left)+'px)';pill.style.opacity='1';}
 function clearMotion(node){if(!node)return;node.getAnimations?.().forEach(animation=>animation.cancel());node.style.removeProperty('opacity');node.style.removeProperty('transform');node.style.removeProperty('filter');}
 function flush(){epoch++;cancel('page');if(pending){const job=pending;pending=null;job.commit();active=job.name;document.querySelectorAll('.view').forEach(clearMotion);}indicator();}
 async function page(name,commit){
  if(!ready){commit();active=name;document.querySelectorAll('.view').forEach(clearMotion);return}
  const id=++epoch;cancel('page');pending=null;
  if(el('main-chart-panel')?.classList.contains('is-expanded'))toggleExpandedChart(false);
  commit();active=name;document.querySelectorAll('.view').forEach(clearMotion);indicator();watch();
  if(!enabled())return;
  // Keep figures readable as the workspace changes. Preserve custom motion presets.
  const editorial = document.body.classList.contains('research-edition') && prefs.style==='soft';
  const steps = editorial ? [
    {opacity:.68,transform:'translateY(5px)'},
    {opacity:1,transform:'translateY(0)'}
  ] : frames(true);
  await animate(el('view-'+name),steps,{duration:editorial ? duration()*.5 : duration()},'page');
  if(id!==epoch)return;
 }
 function chart(){if(!ready||!enabled()||!prefs.chart)return;const node=el('overview-chart');cancel('chart');if(node&&node.getBoundingClientRect().width)animate(node,[{opacity:.08},{opacity:1}],{duration:Math.min(320,duration()*.65)},'chart');}
 function company(){if(!enabled())return;cancel('company');animate(el('desk-company-about'),[{opacity:0,transform:'translateY(5px)'},{opacity:1,transform:'translateY(0)'}],{duration:duration()*.65},'company');}
 function watch(){
  observer?.disconnect();observer=null;if(!enabled()||!prefs.reveal||typeof IntersectionObserver==='undefined')return;
  observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting&&!seen.has(entry.target)){seen.add(entry.target);animate(entry.target,[{opacity:0,transform:'translateY(15px)'},{opacity:1,transform:'translateY(0)'}],{duration:duration()*.9},'reveal');observer.unobserve(entry.target)}},{threshold:.12});
  document.querySelectorAll('#view-'+active+' .desk-company,#view-'+active+' .focus-entry').forEach(node=>{if(!seen.has(node))observer.observe(node)});
 }
 function presetName(){if(!prefs.enabled)return 'off';return Object.keys(presets).find(name=>name!=='off'&&Object.entries(presets[name]).every(([key,value])=>prefs[key]===value))||'custom';}
 function controls(){
  for(const key of Object.keys(enums))el('motion-'+key).value=prefs[key];
  for(const key of ['enabled','pointer','hover','reveal','chart'])el('motion-'+key).checked=prefs[key];
  el('motion-intensity').value=prefs.intensity;el('motion-intensity-value').textContent=prefs.intensity+'%';
  const preset=presetName();document.querySelectorAll('[data-motion-preset]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.motionPreset===preset)));
  el('motion-preset-note').textContent=({quiet:'Quiet: quick transitions, a steady background and minimal movement.',balanced:'Balanced: fluid transitions, gentle depth and a little atmosphere.',cinematic:'Cinematic: slower depth transitions and stronger floating-glass atmosphere.',off:'Off: instant navigation and a steady interface.',custom:'Custom: your own mix of appearance and motion.'})[preset];
  el('motion-system-note').textContent=reduce.matches?'Your system’s Reduce Motion setting is on. All motion is currently disabled; your choices are saved for when it is off.':'Your system’s Reduce Motion setting is always respected. Background animation pauses when this tab is hidden.';
 }
 function save(){try{localStorage.setItem(KEY,JSON.stringify(prefs));window.dispatchEvent(new Event('marketdesk:design-saved'));saving=true;el('motion-settings-feedback').textContent='Saved on this Mac. Included in your workspace backup.'}catch{saving=false;el('motion-settings-feedback').textContent='Applied for this session. This browser could not save the settings.'}}
 function apply(persist=true){
  flush();cancel();
  const on=enabled();document.body.dataset.motion=on?'on':'off';document.body.dataset.focusShell=prefs.shell;root.dataset.motion=on?'on':'off';root.dataset.accent=prefs.accent;root.dataset.roundness=prefs.roundness;root.dataset.density=prefs.density;root.dataset.pointer=on&&prefs.pointer&&!coarse.matches?'on':'off';root.dataset.hover=on&&prefs.hover?'on':'off';root.dataset.theme=prefs.theme==='system'?(light.matches?'light':'dark'):prefs.theme;
  root.style.setProperty('--motion-duration',duration()+'ms');const isLight=root.dataset.theme==='light';el('theme-toggle').textContent=isLight?'☾':'☼';el('theme-toggle').setAttribute('aria-pressed',String(isLight));el('theme-toggle').setAttribute('aria-label','Switch to '+(isLight?'dark':'light')+' appearance');
  syncLegacy();clearTilt();controls();watch();stopLoop();if(on&&ctx&&prefs.intensity>0&&prefs.atmosphere!=='none'&&!document.hidden)startLoop();else ctx?.clearRect(0,0,w,h);if(persist)save();requestAnimationFrame(()=>{indicator();if(typeof drawChart==='function')drawChart()});
 }
 function set(key,value){prefs=normalise({...prefs,[key]:value});apply();}
 function toggleTheme(){set('theme',root.dataset.theme==='light'?'dark':'light');}
 function openSettings(){opener=document.activeElement;closing=false;const panel=el('motion-settings');if(panel.open)return;controls();panel.showModal();el('motion-settings-title').focus();animate(panel,[{opacity:0,transform:'translateX(30px) scale(.985)'},{opacity:1,transform:'translateX(0) scale(1)'}],{duration:duration()*.8},'settings');}
 async function closeSettings(replay=false){
  const panel=el('motion-settings');if(!panel.open||closing)return;closing=true;cancel('settings');await animate(panel,[{opacity:1,transform:'translateX(0)'},{opacity:0,transform:'translateX(22px)'}],{duration:Math.min(210,duration()*.45)},'settings');
  if(panel.open)panel.close();closing=false;opener?.focus({preventScroll:true});if(replay&&enabled()){flush();animate(el('view-'+active),frames(true),{duration:duration()},'page');}
 }
 function detailOpen(node){cancel('detail');animate(node,[{opacity:0,transform:'translateY(14px) scale(.975)',filter:'blur(3px)'},{opacity:1,transform:'translateY(0) scale(1)',filter:'blur(0)'}],{duration:duration()*.8},'detail');}
 function detailClose(node,done){cancel('detail');animate(node,[{opacity:1,transform:'translateY(0)'},{opacity:0,transform:'translateY(8px)'}],{duration:Math.min(170,duration()*.4)},'detail').then(done);}
 function clearTilt(){if(tilted){tilted.style.removeProperty('--tilt-x');tilted.style.removeProperty('--tilt-y');tilted=null}}
 function resize(){if(!canvas)return;w=innerWidth;h=innerHeight;const dpr=Math.min(devicePixelRatio||1,1.5);canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);canvas.style.width=w+'px';canvas.style.height=h+'px';ctx?.setTransform(dpr,0,0,dpr,0,0);indicator();if(enabled()&&prefs.atmosphere!=='none')startLoop();}
 function stopLoop(){if(raf)cancelAnimationFrame(raf);raf=0;lastDraw=0;}
 function startLoop(){if(!raf&&!document.hidden&&enabled())raf=requestAnimationFrame(tick);}
 function tick(now){
  raf=0;if(document.hidden||!enabled())return;
  const bg=Boolean(ctx)&&prefs.atmosphere!=='none'&&prefs.intensity>0;
  if(coarse.matches&&now-lastDraw<1000/30){raf=requestAnimationFrame(tick);return}lastDraw=now;
  pointer.x+=(pointer.tx-pointer.x)*.065;pointer.y+=(pointer.ty-pointer.y)*.065;scrollDepth+=(scrollTarget-scrollDepth)*.055;
  if(bg&&ctx){
   ctx.clearRect(0,0,w,h);const strength=prefs.intensity/100,time=now*.00012,blue=({blue:'120,169,255',cyan:'100,210,222',violet:'167,141,255',mint:'100,210,170',brass:'210,180,120'})[prefs.accent],isLight=root.dataset.theme==='light';
   const px=prefs.pointer&&!coarse.matches?pointer.x*24*strength:0,py=prefs.pointer&&!coarse.matches?pointer.y*18*strength:0;
   const cx=w*.77+Math.sin(time*.8)*30+px,cy=h*.15+Math.cos(time)*20+py-scrollDepth*60*strength,radius=Math.max(w*.32,240);
   const glow=ctx.createRadialGradient(cx,cy,0,cx,cy,radius);glow.addColorStop(0,`rgba(${blue},${(isLight?.09:.13)*strength})`);glow.addColorStop(1,`rgba(${blue},0)`);ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
   if(prefs.atmosphere==='glass'){
    const shapes=[{x:.88,y:.16,s:125,a:.3},{x:.12,y:.59,s:90,a:-.25},{x:.67,y:.86,s:75,a:.1}];
    for(let i=0;i<shapes.length;i++){const shape=shapes[i],x=w*shape.x+Math.sin(time+i)*21+px*(i%2?-.5:1),y=h*shape.y+Math.cos(time*.7+i)*17+py-scrollDepth*(i+1)*20*strength,s=Math.min(shape.s,w*.22),angle=shape.a+Math.sin(time*.5+i)*.08;
     ctx.save();ctx.translate(x,y);ctx.rotate(angle);const fill=ctx.createLinearGradient(-s,-s,s,s);fill.addColorStop(0,`rgba(${blue},${.13*strength})`);fill.addColorStop(.5,`rgba(${blue},${.025*strength})`);fill.addColorStop(1,`rgba(${blue},${.075*strength})`);ctx.fillStyle=fill;ctx.strokeStyle=`rgba(${blue},${.19*strength})`;ctx.lineWidth=1;
     ctx.beginPath();ctx.moveTo(-s*.75,-s*.55);ctx.bezierCurveTo(-s*.1,-s*.95,s*.95,-s*.65,s*.8,-s*.1);ctx.lineTo(s*.52,s*.55);ctx.bezierCurveTo(s*.1,s*.92,-s*.8,s*.65,-s*.75,s*.05);ctx.closePath();ctx.fill();ctx.stroke();ctx.beginPath();ctx.moveTo(-s*.6,-s*.44);ctx.bezierCurveTo(0,-s*.72,s*.62,-s*.5,s*.64,-s*.08);ctx.strokeStyle=`rgba(${blue},${.21*strength})`;ctx.stroke();ctx.restore();
    }
    ctx.fillStyle=`rgba(${blue},${.25*strength})`;for(let i=0;i<14;i++){const x=((i*173.3+w*.1+Math.sin(time+i)*14)%w+w)%w,y=((i*91.7+time*13)%h+h)%h;ctx.beginPath();ctx.arc(x,y,i%3===0?1.25:.7,0,Math.PI*2);ctx.fill();}
   }
  }
  if(bg||Math.abs(pointer.tx-pointer.x)+Math.abs(pointer.ty-pointer.y)>.001)raf=requestAnimationFrame(tick);
 }
let syncing=false;
 function syncLegacy(){if(!window.MarketDeskPreferences?.patch)return;const old=MarketDeskPreferences.current(),patch={colour:prefs.accent,density:prefs.density==='airy'?'balanced':prefs.density,motion:prefs.enabled};if(Object.keys(patch).some(k=>patch[k]!==old[k])){syncing=true;try{MarketDeskPreferences.patch(patch)}finally{syncing=false}}document.body.dataset.motion=enabled()?'on':'off';}
 function migrate(){let raw;try{raw=JSON.parse(localStorage.getItem(KEY))}catch{}if(raw&&Object.keys(raw).length)return normalise(raw);const old=window.MarketDeskPreferences?.current?.()||{};return normalise({...defaults,theme:'system',accent:old.colour||'blue',density:old.density==='balanced'?'airy':old.density,enabled:typeof old.motion==='boolean'?old.motion:true});}
 function setup(){
  if(ready)return;prefs=migrate();
  ready=true;canvas=el('atmosphere');try{ctx=canvas.getContext('2d')}catch{ctx=null}
  const pill=document.createElement('span');pill.id='nav-indicator';pill.className='nav-indicator';pill.setAttribute('aria-hidden','true');document.querySelector('.focus-nav').prepend(pill);
  el('theme-toggle').addEventListener('click',toggleTheme);el('motion-settings-open').addEventListener('click',openSettings);el('motion-settings-close').addEventListener('click',()=>closeSettings());el('motion-done').addEventListener('click',()=>closeSettings());el('motion-replay').addEventListener('click',()=>closeSettings(true));el('motion-settings').addEventListener('cancel',event=>{event.preventDefault();closeSettings()});el('motion-settings').addEventListener('click',event=>{if(event.target===el('motion-settings'))closeSettings()});
  for(const key of Object.keys(enums))el('motion-'+key).addEventListener('change',event=>set(key,event.target.value));
  for(const key of ['enabled','pointer','hover','reveal','chart'])el('motion-'+key).addEventListener('change',event=>set(key,event.target.checked));
  el('motion-intensity').addEventListener('input',event=>set('intensity',Number(event.target.value)));
  document.querySelectorAll('[data-motion-preset]').forEach(button=>button.addEventListener('click',()=>{prefs=normalise({...prefs,...presets[button.dataset.motionPreset]});apply()}));
  el('motion-reset').addEventListener('click',()=>{prefs={...defaults};apply()});
  window.addEventListener('resize',resize);window.addEventListener('scroll',()=>{scrollTarget=Math.max(0,Math.min(1,scrollY/Math.max(1,document.documentElement.scrollHeight-innerHeight)));if(prefs.atmosphere!=='none')startLoop()},{passive:true});window.addEventListener('pointermove',event=>{
   if(!enabled()||!prefs.pointer||coarse.matches||event.pointerType==='touch')return;
   pointer.tx=event.clientX/innerWidth*2-1;pointer.ty=event.clientY/innerHeight*2-1;
   const card=prefs.hover?event.target.closest('.context-card,.story,.company-tile'):null;if(card!==tilted)clearTilt();tilted=card;
   if(card){const r=card.getBoundingClientRect(),strength=prefs.intensity/100;card.style.setProperty('--tilt-x',((.5-(event.clientY-r.top)/r.height)*3*strength).toFixed(2)+'deg');card.style.setProperty('--tilt-y',(((event.clientX-r.left)/r.width-.5)*3*strength).toFixed(2)+'deg');}
   startLoop();
  },{passive:true});document.addEventListener('pointerleave',()=>{pointer.tx=pointer.ty=0;clearTilt();startLoop()});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){flush();cancel();stopLoop()}else apply(false)});
  for(const query of [reduce,light,coarse]){if(query.addEventListener)query.addEventListener('change',()=>apply(false));else query.addListener?.(()=>apply(false))}
  window.addEventListener('marketdesk:workspace-restored',()=>{prefs=migrate();apply(false)});window.addEventListener('marketdesk:preference-saved',()=>{if(syncing)return;const old=MarketDeskPreferences.current();prefs=normalise({...prefs,enabled:old.motion,accent:old.colour,density:old.density==='balanced'?'airy':old.density});apply()});apply(false);resize();if(!window.startResearchWorkspace)animate(el('view-overview'),frames(true),{duration:duration()},'page');
 }
 return {setup,page,chart,company,toggleTheme,detailOpen,detailClose,normalise,flush,current:()=>({...prefs})};
})();

 function snapshotDateLabel(){
  const feed=document.getElementById('look43-feed')?.textContent||'';
  const stamped=feed.match(/SNAPSHOT\s*·\s*(\d{4}-\d{2}-\d{2})/);
  if(stamped)return 'SNAPSHOT · '+stamped[1];
  const quote=typeof quoteFor==='function'&&typeof E!=='undefined'?quoteFor(E.selected):null;
  const quoteDay=quote&&Number.isFinite(quote.t)?new Date(quote.t).toISOString().slice(0,10):'';
  if(/SNAPSHOT/.test(feed))return quoteDay?'SNAPSHOT · '+quoteDay:'';
  if(quoteDay)return 'QUOTE · '+quoteDay;
  return '';
 }
 function paintSnapshotDate(){
  const price=document.getElementById('overview-chart-price');
  if(!price)return;
  let stamp=document.getElementById('desk-snapshot-date');
  if(!stamp){
    stamp=document.createElement('span');
    stamp.id='desk-snapshot-date';
    stamp.className='desk-snapshot-date';
  }
  const label=price.querySelector('.chart-price-main')?snapshotDateLabel():'';
  const badge=price.querySelector('.quote-mode-badge')?.textContent||'';
  const shown=badge&&label.startsWith(badge+' · ')?label.slice(badge.length+3):label;
  if(stamp.textContent!==shown)stamp.textContent=shown;
  stamp.hidden=!shown;
  const meta=price.querySelector('.chart-price-meta')||price;
  if(stamp.parentNode!==meta)meta.append(stamp);
 }
 function placeQuotePrice(hero){
  const price=document.getElementById('overview-chart-price');
  const panel=document.getElementById('main-chart-panel');
  if(!price||!panel)return;
  const professional=document.body.dataset.edition==='professional';
  if(professional){
    const head=panel.querySelector('.panel-head');
    if(price.parentNode!==panel)head?head.after(price):panel.prepend(price);
    return;
  }
  if(hero&&price.parentNode!==hero){
    const top=hero.querySelector('.desk-company-top');
    if(top)top.after(price);
    else hero.append(price);
  }
 }
 function placeDeskStatus(hero){
  const status=document.getElementById('desk-status');
  const start=document.getElementById('desk-start');
  if(!status)return;
  status.classList.add('desk-checked');
  const stockMode=document.body.dataset.deskMode==='stock'&&document.body.dataset.edition!=='professional';
  const sourceBody=document.querySelector('#desk-source-details .desk-source-details-body');
  if(stockMode&&sourceBody){if(status.parentNode!==sourceBody)sourceBody.append(status)}
  else if(stockMode&&hero){if(status.parentNode!==hero)hero.append(status)}
  else if(start&&status.parentNode!==start)start.append(status);
 }
 function placeSourceDetails(hero){
  if(!hero)return;
  let details=document.getElementById('desk-source-details');
  if(!details){
    details=document.createElement('details');
    details.id='desk-source-details';
    details.className='desk-details desk-source-details';
    details.innerHTML='<summary>Source details</summary><div class="desk-source-details-body"></div>';
  }
  const stockMode=document.body.dataset.deskMode==='stock'&&document.body.dataset.edition!=='professional';
  if(!stockMode){
    details.hidden=true;
    return;
  }
  details.hidden=false;
  if(details.previousElementSibling!==hero)hero.after(details);
  const body=details.querySelector('.desk-source-details-body');
  const quoteDate=document.getElementById('desk-quote-date');
  if(body&&quoteDate&&quoteDate.parentNode!==body)body.append(quoteDate);
  placeDeskStatus(hero);
  paintChartSource();
 }
 function companyStockMode(){
  return document.body.dataset.deskMode==='stock'&&document.body.dataset.edition!=='professional';
 }
 function chartDayLabel(iso){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(iso||''))return '';
  return new Date(iso+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
 }
 function plottedCloseIso(stamp){
  const t=Number(stamp);
  if(!Number.isFinite(t)||t<=0)return '';
  const ms=t<1e12?t*1000:t;
  const iso=new Date(ms).toISOString().slice(0,10);
  return /^\d{4}-\d{2}-\d{2}$/.test(iso)?iso:'';
 }
 function lastPlottedCloseIso(){
  const points=typeof E!=='undefined'?E.chartPoints:null;
  const last=points?.at?.(-1)||(Array.isArray(points)&&points.length?points[points.length-1]:null);
  return plottedCloseIso(last?.t);
 }
 function firstPlottedCloseIso(){
  const points=typeof E!=='undefined'?E.chartPoints:null;
  const first=Array.isArray(points)&&points.length?points[0]:null;
  return plottedCloseIso(first?.t);
 }
 function shortChartSource(full,iso){
  const text=String(full||'').trim();
  if(!text||/^Loading\b/i.test(text))return text;
  if(/^AWAITING DATA$/i.test(text)||/^UNAVAILABLE$/i.test(text)||/no recorded prices/i.test(text))return 'Unavailable';
  const day=chartDayLabel(iso||lastPlottedCloseIso()||(text.match(/AS OF\s+(\d{4}-\d{2}-\d{2})/i)||[])[1]||'');
  const dated=day?' · '+day:'';
  if(/LIVE CACHED EOD|LIVE CACHED DAILY CLOSES|LIVE (FINNHUB|MASSIVE).*DAILY CLOSES|LIVE · CACHED DAILY CLOSES/i.test(text)&&!/DEMO DAILY/i.test(text))return 'Cached closes'+dated;
  if(/DEMO DAILY|BUNDLED DEMO|DEMO OBSERVATIONS|DEMO CLOSES|DEMO INTRADAY/i.test(text))return 'Demo closes'+dated;
  if(/SNAPSHOT/i.test(text))return 'Snapshot closes'+dated;
  if(/LIVE/i.test(text))return 'Cached closes'+dated;
  return text;
 }
 function chartSourceWithAsOf(full,iso){
  const text=String(full||'').trim();
  if(!text||/^Loading\b/i.test(text)||!iso)return text;
  if(/AS OF\s+\d{4}-\d{2}-\d{2}/i.test(text))return text.replace(/AS OF\s+\d{4}-\d{2}-\d{2}/i,'AS OF '+iso);
  if(/CHART ·|CLOSES|DEMO|SNAPSHOT|LIVE|OBSERVATIONS/i.test(text))return text+' · AS OF '+iso;
  return text;
 }
 function isShortChartSource(text){
  return /^(Demo|Live|Cached|Snapshot) closes\b/i.test(String(text||'').trim())||/^Unavailable$/i.test(String(text||'').trim());
 }
 function plottedHistorySpan(){
  const first=chartDayLabel(firstPlottedCloseIso());
  const last=chartDayLabel(lastPlottedCloseIso());
  return first&&last?first+' – '+last:'';
 }
 function historyShorterThanRange(){
  if(typeof E==='undefined')return false;
  const range=E.range;
  if(!range||['1H','1D'].includes(range))return false;
  const points=E.chartPoints||[];
  if(points.length<2)return false;
  const coverageText=String(document.getElementById('chart-data-coverage')?.textContent||'');
  if(/Partial\s+\S+\s+history/i.test(coverageText))return true;
  const last=Number(points.at?.(-1)?.t??points[points.length-1]?.t);
  const first=Number(points[0]?.t);
  if(!Number.isFinite(first)||!Number.isFinite(last))return false;
  const wanted=window.ChartResearch?.dailyRangeMs?window.ChartResearch.dailyRangeMs(range,last):0;
  return wanted>0&&first>last-wanted+14*86400000;
 }
 function paintChartSpan(){
  const panel=document.getElementById('main-chart-panel');
  const plot=panel?.querySelector('.chart-wrap');
  if(!panel||!plot)return;
  let span=document.getElementById('desk-chart-span');
  if(!span){
    span=document.createElement('p');
    span.id='desk-chart-span';
    span.className='desk-chart-span';
    span.setAttribute('role','status');
  }
  const show=document.body.dataset.deskMode==='stock';
  const label=show&&historyShorterThanRange()?plottedHistorySpan():'';
  if(span.textContent!==label)span.textContent=label;
  span.hidden=!label;
  if(label&&span.nextElementSibling!==plot)plot.before(span);
  else if(!span.parentNode)panel.append(span);
 }
 function paintChartSource(){
  const source=document.getElementById('overview-chart-source');
  if(!source)return;
  const current=String(source.textContent||'').trim();
  if(!companyStockMode()){
    if(source.dataset.fullSource&&current!==source.dataset.fullSource)source.textContent=source.dataset.fullSource;
    paintChartSpan();
    return;
  }
  if(typeof E!=='undefined' && !E.chartUpdating && E.chartPoints?.length===0 && !E.chartForecast){
    delete source.dataset.fullSource;
    if(current!=='Unavailable')source.textContent='Unavailable';
    paintChartSpan();
    return;
  }
  const alreadyShort=isShortChartSource(current);
  const full=alreadyShort&&source.dataset.fullSource?source.dataset.fullSource:current;
  const plotted=lastPlottedCloseIso();
  const datedFull=chartSourceWithAsOf(full,plotted);
  if(datedFull&&!isShortChartSource(datedFull))source.dataset.fullSource=datedFull;
  const short=shortChartSource(source.dataset.fullSource||datedFull,plotted);
  if(short&&source.textContent!==short)source.textContent=short;
  const body=document.querySelector('#desk-source-details .desk-source-details-body');
  paintChartSpan();
  if(!body)return;
  let note=document.getElementById('desk-chart-provenance');
  if(!note){
    note=document.createElement('p');
    note.id='desk-chart-provenance';
    note.className='desk-source';
  }
  const provenance=source.dataset.fullSource||'';
  if(note.textContent!==provenance)note.textContent=provenance;
  note.hidden=!provenance;
  if(note.parentNode!==body)body.prepend(note);
 }
 function placeMoreRanges(){
  const ranges=document.getElementById('overview-ranges');
  if(!ranges)return;
  let more=document.getElementById('desk-more-ranges');
  if(!more){
    more=document.createElement('button');
    more.type='button';
    more.id='desk-more-ranges';
    more.className='desk-more-ranges';
    more.textContent='More ranges';
    more.setAttribute('aria-expanded','false');
    more.setAttribute('aria-controls','overview-ranges');
    more.addEventListener('click',()=>{
      const open=!ranges.classList.contains('is-more-open');
      ranges.classList.toggle('is-more-open',open);
      more.setAttribute('aria-expanded',String(open));
    });
  }
  const stock=companyStockMode();
  more.hidden=!stock;
  if(!stock){
    ranges.classList.remove('is-more-open');
    more.setAttribute('aria-expanded','false');
  }
  const host=document.getElementById('desk-chart-primary')||ranges;
  if(more.parentNode!==host)ranges.after(more);
  more.querySelector?.('.desk-range-caption')?.remove?.();
  more.removeAttribute?.('title');
  more.removeAttribute?.('aria-describedby');
  more.setAttribute?.('aria-label','More ranges');
 }
 function restoreChartChrome(){
  const panel=document.getElementById('main-chart-panel');
  if(!panel)return;
  const tray=document.getElementById('desk-chart-tools');
  const headRight=panel.querySelector('.chart-head-right');
  const expand=document.getElementById('chart-expand');
  if(expand&&headRight&&expand.parentNode!==headRight)headRight.append(expand);
  let bar=document.getElementById('chart43-tools');
  const ranges=document.getElementById('overview-ranges');
  if(!bar&&ranges){
    bar=document.createElement('div');
    bar.id='chart43-tools';
    bar.className='chart43-tools';
    ranges.after(bar);
  }
  if(bar){
    for(const id of ['chart43-reset','chart43-live','chart43-pin','chart43-shortcuts','chart43-status']){
      const node=document.getElementById(id);
      if(node&&node.parentNode!==bar)bar.append(node);
    }
    if(ranges&&bar.previousElementSibling!==ranges)ranges.after(bar);
  }
  const plot=panel.querySelector('.chart-wrap');
  const research=panel.querySelector('.chart-research-toolbar');
  const hint=document.getElementById('desk-range-hint');
  const primary=document.getElementById('desk-chart-primary');
  if(primary&&ranges&&ranges.parentNode===primary)primary.before(ranges);
  if(plot&&research&&research.parentNode!==panel)plot.after(research);
  if(research&&hint&&hint.parentNode!==panel)research.after(hint);
  if(primary)primary.hidden=true;
  if(tray)tray.hidden=true;
  const more=document.getElementById('desk-more-ranges');
  if(more)more.hidden=true;
  document.getElementById('overview-ranges')?.classList.remove('is-more-open');
  paintChartSource();
  paintChartSpan();
 }
 function groupChartTools(){
  const panel=document.getElementById('main-chart-panel');
  const plot=panel?.querySelector('.chart-wrap');
  if(!panel||!plot)return;
  if(document.body.dataset.edition==='professional'){
    restoreChartChrome();
    return;
  }
  let tray=document.getElementById('desk-chart-tools');
  if(!tray){
    tray=document.createElement('details');
    tray.id='desk-chart-tools';
    tray.className='desk-details desk-chart-tools';
    tray.innerHTML='<summary>Chart tools</summary><div class="desk-chart-tools-body"></div>';
  }
  tray.hidden=false;
  if(tray.previousElementSibling!==plot)plot.after(tray);
  const body=tray.querySelector('.desk-chart-tools-body');
  if(!body)return;
  for(const node of [
    document.getElementById('chart-expand'),
    document.getElementById('chart43-reset'),
    document.getElementById('chart43-live'),
    document.getElementById('chart43-pin'),
    document.getElementById('chart43-shortcuts'),
    document.getElementById('chart43-status'),
    document.getElementById('desk-range-hint'),
    panel.querySelector('.chart-research-toolbar')
  ]) if(node&&node.parentNode!==body)body.append(node);
  const bar=document.getElementById('chart43-tools');
  if(bar)bar.hidden=true;
 }
 function placeChartControls(){
  const panel=document.getElementById('main-chart-panel');
  const plot=panel?.querySelector('.chart-wrap');
  const ranges=document.getElementById('overview-ranges');
  if(!panel||!plot||!ranges)return;
  const price=document.getElementById('overview-chart-price');
  if(document.body.dataset.edition==='professional'){
    restoreChartChrome();
    if(price&&price.parentNode===panel&&ranges.previousElementSibling!==price)price.after(ranges);
    return;
  }
  const head=panel.querySelector('.panel-head');
  let primary=document.getElementById('desk-chart-primary');
  if(!primary){
    primary=document.createElement('div');
    primary.id='desk-chart-primary';
    primary.className='desk-chart-primary';
  }
  primary.hidden=false;
  if(head&&primary.previousElementSibling!==head)head.after(primary);
  if(ranges.parentNode!==primary)primary.append(ranges);
  const series=panel.querySelector('#chart43-series, .chart43-series');
  if(series&&series.parentNode!==primary)primary.append(series);
  if(plot.previousElementSibling!==primary)primary.after(plot);
  placeMoreRanges();
  groupChartTools();
  paintChartSource();
  paintChartSpan();
 }
 function cueMobileNav(){
  const nav=document.querySelector('.look43-desk-nav');
  const top=document.getElementById('look43-top');
  if(!nav||!top||typeof top.append!=='function'||typeof nav.addEventListener!=='function')return;
  let more=document.getElementById('desk-nav-more');
  if(!more&&typeof document.createElement==='function'){
    more=document.createElement('button');
    more.type='button';
    more.id='desk-nav-more';
    more.className='desk-nav-more';
    more.textContent='More';
    more.setAttribute('aria-controls','look43-desk-nav');
    more.addEventListener('click',()=>{
      const max=Math.max(0,nav.scrollWidth-nav.clientWidth);
      const atEnd=nav.scrollLeft>=max-4;
      const step=Math.max(120,Math.round(nav.clientWidth*0.6));
      nav.scrollTo({left:atEnd?0:Math.min(max,nav.scrollLeft+step),behavior:'smooth'});
    });
    nav.id=nav.id||'look43-desk-nav';
    nav.addEventListener('scroll',cueMobileNav,{passive:true});
    if(typeof top.append==='function')top.append(more);
  }
  if(!more)return;
  const mobile=typeof window.matchMedia==='function'&&window.matchMedia('(max-width: 900px)').matches;
  const overflow=mobile&&nav.scrollWidth>nav.clientWidth+2;
  const atEnd=overflow&&nav.scrollLeft+nav.clientWidth>=nav.scrollWidth-4;
  const edge=nav.getBoundingClientRect().right;
  const partial=overflow&&[...nav.querySelectorAll('button, #look43-search')].some((el)=>{
    const box=el.getBoundingClientRect();
    return box.left<edge-1&&box.right>edge+1;
  });
  more.hidden=!overflow;
  more.textContent=atEnd?'Start':'More';
  more.setAttribute('aria-label',atEnd?'Show the first desk sections':'Show remaining desk sections');
  nav.classList.toggle('nav-overflow',overflow);
  nav.classList.toggle('nav-partial',Boolean(partial));
  nav.classList.toggle('nav-at-end',Boolean(atEnd));
  nav.classList.toggle('nav-scrolled',overflow&&nav.scrollLeft>4);
  if(overflow&&nav.dataset.navCued!=='1'){
    nav.dataset.navCued='1';
    cueMobileNav();
  }else if(!overflow){
    delete nav.dataset.navCued;
  }
 }
 function placeWalkthrough(){
  const walk=document.querySelector('.tutor-walkthrough');
  const scroll=document.querySelector('.page-scroll');
  if(!walk||!scroll||typeof scroll.append!=='function')return;
  walk.hidden=false;
  const guide=document.getElementById('tutor-guide');
  const touring=Boolean(guide&&!guide.hidden);
  const overview=document.getElementById('view-overview')?.classList.contains('active');
  if(touring||!overview){
    if(scroll.firstElementChild!==walk)scroll.insertBefore(walk,scroll.firstElementChild);
    return;
  }
  if(scroll.lastElementChild!==walk)scroll.append(walk);
 }
 function arrangeCompanyFocus(){
  const stock=document.getElementById('desk-stock');
  const company=stock?.querySelector('.desk-company');
  const mount=document.getElementById('desk-chart-mount');
  const tools=stock?.querySelector('.desk-stock-tools');
  if(!stock||!company||!mount)return;
  const details=company.querySelector('.desk-details');
  const about=document.getElementById('desk-company-about');
  const descriptionSource=document.getElementById('desk-company-description-source');
  if(details&&about&&about.parentNode!==details)details.insertBefore(about,details.firstChild.nextSibling);
  if(details&&descriptionSource&&descriptionSource.parentNode!==details)about?.after(descriptionSource);
  let hero=document.getElementById('desk-quote-hero');
  if(!hero){
    hero=document.createElement('div');
    hero.id='desk-quote-hero';
    hero.className='desk-quote-hero';
  }
  const top=document.querySelector('#desk-quote-hero .desk-company-top')||company.querySelector('.desk-company-top');
  if(top&&top.parentNode!==hero)hero.append(top);
  placeQuotePrice(hero);
  if(tools){if(tools.nextElementSibling!==hero)tools.after(hero)}
  else if(typeof stock.insertBefore==='function'&&stock.firstElementChild!==hero)stock.insertBefore(hero,stock.firstChild);
  else if(hero.parentNode!==stock&&typeof stock.append==='function')stock.append(hero);
  placeSourceDetails(hero);
  const source=document.getElementById('desk-source-details');
  const layout=document.querySelector('.focus-chart-layout');
  const afterHero=source&&!source.hidden?source:hero;
  if(layout&&afterHero.nextElementSibling!==layout)afterHero.after(layout);
  if(company.parentNode===stock&&(layout||afterHero).nextElementSibling!==company)(layout||afterHero).after(company);
  placeChartControls();
  cueMobileNav();
  paintSnapshotDate();
  let tray=document.getElementById('desk-secondary-tools');
  if(!tray){
    tray=document.createElement('details');
    tray.id='desk-secondary-tools';
    tray.className='desk-details desk-secondary-tools';
    tray.innerHTML='<summary>Desk tools</summary><div class="desk-secondary-tools-body"></div>';
  }
  const body=tray.querySelector('.desk-secondary-tools-body');
  if(body)for(const node of [
    document.getElementById('demo-first-run-cta'),
    document.querySelector('.v3-entry-links'),
    document.getElementById('desk-refresh-company'),
    document.getElementById('desk-follow'),
    document.getElementById('desk-history-link'),
    document.getElementById('desk-open-heat')
  ]) if(node&&node.parentNode!==body)body.append(node);
  placeWalkthrough();
  const headlines=document.getElementById('desk-company-headlines');
  if(headlines){if(headlines.nextElementSibling!==tray)headlines.after(tray)}
  else if(tray.parentNode!==stock)stock.append(tray);
 }
 const boot=()=>{
  AppDesign.setup();
  const price=document.getElementById('overview-chart-price');
  if(price)new MutationObserver(paintSnapshotDate).observe(price,{childList:true,subtree:true});
  const feed=document.getElementById('look43-feed');
  if(feed)new MutationObserver(paintSnapshotDate).observe(feed,{childList:true,subtree:true});
  const chartSource=document.getElementById('overview-chart-source');
  if(chartSource)new MutationObserver(paintChartSource).observe(chartSource,{childList:true,characterData:true,subtree:true});
  const coverage=document.getElementById('chart-data-coverage');
  if(coverage)new MutationObserver(paintChartSpan).observe(coverage,{childList:true,characterData:true,subtree:true});
  window.MarketDeskChartCopy={shortChartSource,lastPlottedCloseIso,firstPlottedCloseIso,plottedHistorySpan,historyShorterThanRange,chartSourceWithAsOf,chartDayLabel};
  window.Desk68?.regroup();
  const tools=document.getElementById('focus-tools-dialog'),grid=document.getElementById('focus-tools-grid');let opener;
  function close(){tools.close();opener?.focus({preventScroll:true})}
  function fillTools(){
    // Public demo: admissions shortlist from demo-wiring (excludes Mac/thin shells).
    if(typeof window.MarketDeskDemo?.trimAllTools==='function'&&(document.documentElement.dataset.demoMode==='true'||window.MarketDeskHost?.demoMode)){
      window.MarketDeskDemo.trimAllTools();
      return;
    }
    grid.replaceChildren();
    document.querySelectorAll('#sidebar .nav-btn[data-view]').forEach(source=>{
      if(source.classList.contains('demo-nav-soft-hidden'))return;
      const b=document.createElement('button');b.type='button';
      const name=source.dataset.navLabel||source.querySelector('span:nth-child(2)')?.textContent||source.textContent.trim();
      b.textContent=name;b.dataset.area=source.dataset.area||'';b.title=source.title||name;
      b.addEventListener('click',()=>{close();changeView(source.dataset.view)});grid.append(b);
    });
  }
  fillTools();
  const search=document.getElementById('focus-tools-search');
  search?.addEventListener('input',()=>{const query=search.value.trim().toLowerCase();grid.querySelectorAll('button').forEach(button=>{button.hidden=Boolean(query)&&!button.textContent.toLowerCase().includes(query)&&!button.title.toLowerCase().includes(query)});});
  document.getElementById('focus-tools').addEventListener('click',()=>{opener=document.activeElement;fillTools();tools.showModal();document.getElementById('focus-tools-close').focus();AppDesign.detailOpen(tools)});
  document.getElementById('focus-tools-close').addEventListener('click',close);
  tools.addEventListener('click',e=>{if(e.target===tools)close()});
  const focusButtons=[...document.querySelectorAll('[data-focus-view]')];
  const focusViews=['home','markets','company','research'];
  function syncFocusButtons(){
    const active=(typeof window.MarketDeskDemo?.FOCUS_FOR==='object'?window.MarketDeskDemo.FOCUS_FOR[E.view]||E.view:E.view);
    focusButtons.forEach((button,index)=>{
      const current=button.dataset.focusView===active;
      button.setAttribute('aria-pressed',String(current));
      button.tabIndex=current?0:-1;
      if(current)button.dataset.focusIndex=String(index);
      else delete button.dataset.focusIndex;
    });
  }
  function moveFocus(next){
    const target=focusButtons.find(button=>button.dataset.focusView===next);
    if(!target)return;
    target.focus({preventScroll:true});
    changeView(next);
  }
  focusButtons.forEach(button=>{
    button.addEventListener('click',()=>changeView(button.dataset.focusView));
    button.addEventListener('keydown',event=>{
      if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
      event.preventDefault();
      const current=focusViews.includes(button.dataset.focusView)?button.dataset.focusView:'home';
      const index=focusViews.indexOf(current);
      const next=
        event.key==='Home' ? focusViews[0] :
        event.key==='End' ? focusViews.at(-1) :
        focusViews[(index+(event.key==='ArrowRight'?1:-1)+focusViews.length)%focusViews.length];
      moveFocus(next);
    });
  });
  document.getElementById('focus-home').addEventListener('click',e=>{e.preventDefault();changeView(document.body.dataset.edition==='professional'?'overview':'home')});
  const stock=document.getElementById('desk-stock'),company=stock.querySelector('.desk-company'),mount=document.getElementById('desk-chart-mount');
  const layout=document.createElement('div');layout.className='focus-chart-layout';mount.before(layout);layout.append(mount);
  const chart=document.getElementById('main-chart-panel'),plot=chart.querySelector('.chart-wrap');if(plot)plot.after(chart.querySelector('.chart-research-toolbar'),document.getElementById('desk-range-hint'));
  const stats=document.getElementById('overview-key-stats');if(plot&&stats)plot.after(stats);
  const context=document.createElement('aside');context.className='focus-context';layout.append(context);
  arrangeCompanyFocus();
  window.addEventListener('load',arrangeCompanyFocus);
  window.addEventListener('resize',arrangeCompanyFocus);
  window.addEventListener('resize',cueMobileNav);
  new MutationObserver(arrangeCompanyFocus).observe(document.body,{attributes:true,attributeFilter:['data-edition','data-desk-mode']});
  document.querySelectorAll('.view').forEach(view=>new MutationObserver(arrangeCompanyFocus).observe(view,{attributes:true,attributeFilter:['class']}));
  const guide=document.getElementById('tutor-guide');
  if(guide)new MutationObserver(placeWalkthrough).observe(guide,{attributes:true,attributeFilter:['hidden']});
  if(typeof window.setTimeout==='function'){
    window.setTimeout(arrangeCompanyFocus,400);
    window.setTimeout(arrangeCompanyFocus,1600);
    window.setTimeout(arrangeCompanyFocus,3200);
  }
  const ai=document.createElement('nav');ai.className='focus-intelligence focus-research-links';ai.setAttribute('aria-label','Company research');
  const links=[
    ...(E.demoMode ? [['Compare performance',()=> {
      const url = new URL('/performance.html',location.origin);
      url.searchParams.set('company',E.selected);
      const params = new URLSearchParams(location.search);
      if (params.get('demo') === '1') url.searchParams.set('demo','1');
      if (params.get('workspace') === '1') url.searchParams.set('workspace','1');
      location.assign(url);
    }]] : []),
    ['Company brief',()=>{if(typeof openStockResearch==='function')openStockResearch('intelligence');else changeView('intelligence')}],
    ['Financial health',()=>{if(typeof openStockResearch==='function')openStockResearch('company');else changeView('company')}],
    ['Ask Intelligence',()=>changeView('intelligence')],
    ['Full company research',()=>{if(typeof openStockResearch==='function')openStockResearch('company');else changeView('company')}]
  ];
  for(const [label,go] of links){const button=document.createElement('button');button.type='button';button.className='focus-research-link';button.textContent=label;button.addEventListener('click',go);ai.append(button)}
  const note=document.createElement('small');note.textContent='Answers depend on available sources. Forecasts can be wrong.';ai.append(note);context.append(ai);
  const entries=document.createElement('div');entries.className='focus-entries';
  for(const [view,title,desc] of [['news','The latest context','Read publisher headlines and their dates.'],['heatmap','Your market, in colour','Explore the moves across your watchlist.'],['research','Make it your own','Keep your notes and build your research.']]){const b=document.createElement('button');b.type='button';b.className='focus-entry';const h=document.createElement('strong');h.textContent=title;const p=document.createElement('span');p.textContent=desc;b.append(h,p);b.addEventListener('click',()=>changeView(view));entries.append(b)}
  stock.append(entries);
  arrangeCompanyFocus();
  const sync=()=>{
    if(typeof window.MarketDeskDemo?.syncFocusNav==='function')window.MarketDeskDemo.syncFocusNav(E.view);
    syncFocusButtons();
  };
  new MutationObserver(sync).observe(document.getElementById('nav'),{subtree:true,attributes:true,attributeFilter:['class']});sync();
  document.getElementById('overview-ranges')?.addEventListener('click',()=>AppDesign.chart());
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
