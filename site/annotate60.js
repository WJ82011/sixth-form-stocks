/* Annotations stay on the instrument, price and time. Drawing uses the chart scale.
   Overview always mounts Level + Measure; public demo keeps marks in this browser. */
const Annotate60=(()=>{
  let items=[],symbol='',tool='',selected='',history=[],draft=null;
  const STORE='md-annotate60-v1';
  function demoLocal(){
    return Boolean(
      (typeof E!=='undefined'&&E.demoMode)||
      window.MarketDeskHost?.demoMode||
      document.documentElement?.dataset?.demoMode==='true'
    );
  }
  function round4(n){return Math.round(Number(n)*10000)/10000}
  function measureMeta(p1,p2,t1,t2){
    const changePct=((p2-p1)/p1)*100;
    const elapsedMs=t2-t1;
    const elapsedDays=elapsedMs/86400000;
    return {
      changePct:round4(changePct),
      elapsedMs,
      elapsedDays:round4(elapsedDays),
      label:`${changePct.toFixed(2)}% over ${elapsedDays.toFixed(2)} days`
    };
  }
  function makeId(body){
    const raw=JSON.stringify(body);
    let h=0;
    for(let i=0;i<raw.length;i++)h=((h<<5)-h)+raw.charCodeAt(i)|0;
    return Math.abs(h).toString(16).padStart(8,'0').slice(0,12);
  }
  function cleanLocal(kind,payload){
    const body={kind,symbol};
    if(kind==='level'){
      body.price=Number(payload.price);
      body.label=String(payload.label||'Price level').slice(0,80);
      if(!(body.price>0))throw new Error('A price level has to be above zero.');
    }else if(kind==='note'){
      body.t=Number(payload.t);body.price=Number(payload.price);body.text=String(payload.text||'').trim().slice(0,180);
      if(!body.text||!(body.price>0))throw new Error('A note needs a recorded price and some wording.');
    }else{
      body.t1=Number(payload.t1);body.p1=Number(payload.p1);body.t2=Number(payload.t2);body.p2=Number(payload.p2);
      if(kind==='measure')Object.assign(body,measureMeta(body.p1,body.p2,body.t1,body.t2));
    }
    body.id=makeId(body);
    return body;
  }
  function readStore(){
    try{return JSON.parse(localStorage.getItem(STORE)||'{}')||{}}catch{return {}}
  }
  function writeStore(all){
    try{localStorage.setItem(STORE,JSON.stringify(all))}catch{/* quota / private mode */}
  }
  function localFor(sym){
    const all=readStore();
    const row=all[String(sym||'').toUpperCase()]||{};
    return {items:Array.isArray(row.items)?row.items.slice(0,40):[],undo:Array.isArray(row.undo)?row.undo:[]};
  }
  function saveLocal(sym,nextItems,undoStack){
    const key=String(sym||'').toUpperCase();
    if(!key)return;
    const all=readStore();
    all[key]={items:(nextItems||[]).slice(0,40),undo:(undoStack||[]).slice(-20)};
    writeStore(all);
  }
  function mountBar(host,opts={}){
    if(!host||host.querySelector('[data-annotate60-bar]'))return host.querySelector('[data-annotate60-bar]');
    const lightweight=Boolean(opts.lightweight);
    const bar=document.createElement('div');
    bar.dataset.annotate60Bar='1';
    bar.className=lightweight?'annotate60 annotate60-overview':'annotate60';
    if(!lightweight)bar.id='annotate60';
    else bar.id='annotate60-overview';
    const statusId=lightweight?'annotate60-status-overview':'annotate60-status';
    const textId=lightweight?'annotate60-text-overview':'annotate60-text';
    bar.innerHTML=(lightweight
      ?'<span class="annotate60-label">Measure</span><button type="button" data-annotate="level">Level</button><button type="button" data-annotate="measure">Measure</button><button type="button" data-annotate60-undo>Undo</button><button type="button" data-annotate60-clear title="Clear marks for this symbol">Clear</button>'
      :'<button type="button" data-annotate="level">Level</button><button type="button" data-annotate="trend">Trend</button><button type="button" data-annotate="note">Note</button><button type="button" data-annotate="measure">Measure</button><button type="button" data-annotate60-undo>Undo</button><button type="button" data-annotate60-remove>Remove</button><input id="'+textId+'" aria-label="Annotation note" placeholder="Note" maxlength="180">'
    )+'<span id="'+statusId+'" class="annotate60-status" role="status"></span>';
    host.append(bar);
    bar.addEventListener('click',event=>{
      const button=event.target.closest('[data-annotate]');
      if(button){
        tool=button.dataset.annotate;draft=null;
        const layer=document.getElementById('annotate60-layer');
        if(layer)layer.style.pointerEvents='auto';
        status(tool==='measure'?'Click the first recorded point.':'Click the chart.');
        return;
      }
      if(event.target.closest('[data-annotate60-undo]'))undo();
      if(event.target.closest('[data-annotate60-remove]'))removeSelected();
      if(event.target.closest('[data-annotate60-clear]'))clearSymbol();
    });
    return bar;
  }
  function ensureLayer(){
    const wrap=document.querySelector('#main-chart-panel .chart-wrap')||document.querySelector('#home43 .chart-wrap')||document.querySelector('.chart-wrap');
    if(!wrap||document.getElementById('annotate60-layer'))return;
    const layer=document.createElement('div');
    layer.id='annotate60-layer';
    wrap.append(layer);
    layer.addEventListener('pointerdown',place);
    wrap.addEventListener('keydown',key);
  }
  function mount(){
    const overviewHost=document.getElementById('overview-annotate-tools');
    if(overviewHost)mountBar(overviewHost,{lightweight:true});
    const tools=document.getElementById('look43-tools');
    if(tools)mountBar(tools,{lightweight:false});
    ensureLayer();
    load();
  }
  function status(text){
    for(const id of ['annotate60-status-overview','annotate60-status']){
      const node=document.getElementById(id);
      if(node)node.textContent=text||'';
    }
  }
  async function load(){
    const wanted=typeof E!=='undefined'?E.selected:'';
    if(!wanted)return;
    if(demoLocal()){
      const packed=localFor(wanted);
      items=packed.items;history=packed.undo;symbol=wanted;
      status(items.filter(item=>item.kind==='measure').slice(-1).map(item=>item.label).join('')||(items.length?'Browser-local marks · DEMO':'Level / Measure stay in this browser on the public demo.'));
      if(typeof drawChart==='function')drawChart();
      return;
    }
    try{
      const data=await fetch('/api/v3/annotate60?symbol='+encodeURIComponent(wanted)).then(r=>r.json());
      if(wanted!==E.selected)return;
      if(data.demoMode){
        const packed=localFor(wanted);
        items=packed.items;history=packed.undo;symbol=wanted;
        status(data.notice||'Browser-local marks on this host.');
        if(typeof drawChart==='function')drawChart();
        return;
      }
      symbol=wanted;items=data.items||[];
      status((data.items||[]).filter(item=>item.kind==='measure').slice(-1).map(item=>item.label).join(''));
      if(typeof drawChart==='function')drawChart();
    }catch(err){
      const packed=localFor(wanted);
      items=packed.items;history=packed.undo;symbol=wanted;
      status('Marks kept in this browser · '+(err.message||'API unavailable'));
      if(typeof drawChart==='function')drawChart();
    }
  }
  function nearest(event){
    const canvas=document.getElementById('overview-chart');
    const points=(E.chartPoints||[]).filter(point=>Number.isFinite(point.t)&&Number.isFinite(point.p));
    if(!canvas||points.length<1)return null;
    const box=canvas.getBoundingClientRect();
    const ratio=Math.max(0,Math.min(1,(event.clientX-box.left)/Math.max(1,box.width)));
    const index=Math.round(ratio*(points.length-1));
    return points[Math.max(0,Math.min(points.length-1,index))];
  }
  async function place(event){
    if(!tool)return;
    const point=nearest(event);
    if(!point){status('No recorded point there.');return;}
    let next=null;
    try{
      if(tool==='level')next=cleanLocal('level',{price:point.p,label:'Price level'});
      if(tool==='note'){
        const text=(document.getElementById('annotate60-text')||document.getElementById('annotate60-text-overview'))?.value.trim();
        if(!text){status('Write the note first.');return;}
        next=cleanLocal('note',{t:point.t,price:point.p,text});
      }
      if(tool==='trend'||tool==='measure'){
        if(!draft){draft=point;status('Click the second recorded point.');return;}
        next=cleanLocal(tool,{t1:draft.t,p1:draft.p,t2:point.t,p2:point.p});
        draft=null;
      }
    }catch(err){status(err.message||'Could not place mark.');return;}
    if(!next)return;
    await send([].concat(items,[next]));
    tool='';
    const layer=document.getElementById('annotate60-layer');if(layer)layer.style.pointerEvents='none';
  }
  async function send(list){
    const wanted=E.selected;
    const prior=items.slice();
    const next=(list||[]).slice(0,40);
    const pushLocal=()=>{
      const undo=[prior].concat(localFor(wanted).undo||[]).slice(0,20);
      items=next;symbol=wanted;saveLocal(wanted,items,undo);
      status(items.filter(item=>item.kind==='measure').slice(-1).map(item=>item.label).join('')||'Saved in this browser.');
      if(typeof drawChart==='function')drawChart();
    };
    if(demoLocal()){pushLocal();return;}
    const response=await fetch('/api/v3/annotate60',{method:'POST',headers:{'Content-Type':'application/json','X-MD-Request':'1'},body:JSON.stringify({action:'replace',symbol:wanted,items:next})});
    const data=await response.json();
    if(wanted!==E.selected)return;
    if(data.demoMode){pushLocal();status(data.notice||'Saved in this browser on the public demo.');return;}
    if(!response.ok||data.error){status(data.error||'The annotation was not saved.');return;}
    items=data.items||[];symbol=wanted;status((data.items||[]).filter(item=>item.kind==='measure').slice(-1).map(item=>item.label).join(''));
    if(typeof drawChart==='function')drawChart();
  }
  async function undo(){
    const wanted=E.selected;
    if(demoLocal()){
      const packed=localFor(wanted);
      const stack=packed.undo||[];
      if(!stack.length){status('Nothing to undo.');return;}
      const previous=stack.shift();
      items=Array.isArray(previous)?previous:[];
      saveLocal(wanted,items,stack);
      status('Undone · browser-local.');
      if(typeof drawChart==='function')drawChart();
      return;
    }
    const response=await fetch('/api/v3/annotate60',{method:'POST',headers:{'Content-Type':'application/json','X-MD-Request':'1'},body:JSON.stringify({action:'undo',symbol:wanted})});
    const data=await response.json();
    if(wanted!==E.selected)return;
    if(data.demoMode){
      const packed=localFor(wanted);
      const stack=packed.undo||[];
      if(!stack.length){status(data.notice||'Nothing to undo.');return;}
      const previous=stack.shift();
      items=Array.isArray(previous)?previous:[];
      saveLocal(wanted,items,stack);
      status('Undone · browser-local.');
      if(typeof drawChart==='function')drawChart();
      return;
    }
    status(data.error||data.notice||'');
    if(data.items){items=data.items;if(typeof drawChart==='function')drawChart();}
  }
  async function removeSelected(){
    if(!selected){status('Select an annotation on the chart first.');return;}
    const wanted=E.selected;
    if(demoLocal()){
      history=items.slice();
      items=items.filter(item=>item.id!==selected);
      saveLocal(wanted,items,[history].concat(localFor(wanted).undo||[]));
      selected='';status('Removed.');
      if(typeof drawChart==='function')drawChart();
      return;
    }
    const response=await fetch('/api/v3/annotate60',{method:'POST',headers:{'Content-Type':'application/json','X-MD-Request':'1'},body:JSON.stringify({action:'remove',symbol:wanted,id:selected})});
    const data=await response.json();
    if(wanted!==E.selected)return;
    if(data.demoMode){
      history=items.slice();
      items=items.filter(item=>item.id!==selected);
      saveLocal(wanted,items,[history].concat(localFor(wanted).undo||[]));
      selected='';status('Removed.');
      if(typeof drawChart==='function')drawChart();
      return;
    }
    if(data.items){items=data.items;selected='';if(typeof drawChart==='function')drawChart();}
    status(data.error||'Removed.');
  }
  async function clearSymbol(){
    const wanted=E.selected;
    if(!wanted)return;
    if(!items.length){status('No marks on this symbol.');return;}
    history=items.slice();
    items=[];
    if(demoLocal()){
      saveLocal(wanted,items,[history].concat(localFor(wanted).undo||[]));
    }else{
      await send([]);
      return;
    }
    selected='';status('Cleared browser-local marks.');
    if(typeof drawChart==='function')drawChart();
  }
  function key(event){
    if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='z'){event.preventDefault();undo();}
    else if(event.key==='Delete'||event.key==='Backspace'){event.preventDefault();removeSelected();}
    else if(event.key==='Escape'){tool='';draft=null;status('');const layer=document.getElementById('annotate60-layer');if(layer)layer.style.pointerEvents='none';}
  }
  function paint(ctx,X,Y){
    if(typeof E==='undefined'||!E.selected)return;
    if(symbol!==E.selected){load();return;}
    if(!items.length)return;
    // Compare-% mode remaps Y to percent — skip price-anchored marks.
    if(E.compareSymbol&&E.comparePoints?.length>1&&!['1H','1D'].includes(E.range))return;
    ctx.save();
    const sx=(typeof ctx.getTransform==='function'&&ctx.getTransform().a)||1;
    const logicalW=ctx.canvas.width/Math.max(sx,0.001);
    items.forEach(item=>{
      ctx.strokeStyle=item.id===selected?'#f2c14e':'#7eb6ff';
      ctx.fillStyle='#d5e2f2';
      ctx.lineWidth=item.id===selected?2:1.25;
      ctx.font='11px -apple-system,sans-serif';
      if(item.kind==='level'){
        const y=Y(item.price);
        const label=item.label+' '+Number(item.price).toFixed(2);
        ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(logicalW,y);ctx.stroke();
        // Keep Level text inside the plot (pad ~54) so it is not clipped at the left edge.
        const labelX=Math.max(54,Math.min(logicalW-120,54));
        ctx.fillText(label,labelX,Math.max(12,y-4));
      }else if(item.kind==='note'){
        ctx.beginPath();ctx.arc(X(item.t),Y(item.price),4,0,Math.PI*2);ctx.fill();
        ctx.fillText(item.text,X(item.t)+8,Y(item.price)-6);
      }else{
        ctx.beginPath();ctx.moveTo(X(item.t1),Y(item.p1));ctx.lineTo(X(item.t2),Y(item.p2));ctx.stroke();
        if(item.label)ctx.fillText(item.label,X(item.t2)+6,Y(item.p2));
      }
    });
    ctx.restore();
  }
  function hit(x,y,X,Y){
    let best='',score=18;
    items.forEach(item=>{
      const px=item.kind==='level'?x:X(item.t||item.t2), py=item.kind==='level'?Y(item.price):Y(item.price||item.p2);
      const distance=Math.hypot(px-x,py-y);
      if(distance<score){score=distance;best=item.id;}
    });
    selected=best;
  }
  document.addEventListener('DOMContentLoaded',()=>setTimeout(mount,0));
  const previous=window.setSelected;
  if(typeof previous==='function')window.setSelected=function(sym){const result=previous.apply(this,arguments);load();return result;};
  return window.Annotate60={paint,mount,hit,load};
})();
