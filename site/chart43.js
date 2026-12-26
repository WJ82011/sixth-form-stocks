/* Chart inspection: crosshair, pan, zoom, pin, reset and back to live.
   The view stays put when newer prices arrive unless Back to live is on.
   Monotone-cubic series paths keep continuous observed segments smooth without
   inventing prices across sleep gaps (segments stay split upstream). */
const Chart43=window.Chart43=(()=>{
  const state={live:true,from:null,to:null,pinned:null,drag:null,review:false,panFrame:0};
  const reduced=()=>document.body?.dataset?.motion==='off'||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  // Fritsch–Carlson monotone cubic: passes through every point, no overshoot.
  function monotoneTangents(pts){
    const n=pts.length,dx=[],dy=[],m=[],t=new Array(n).fill(0);
    for(let i=0;i<n-1;i++){
      dx[i]=pts[i+1].x-pts[i].x;
      dy[i]=pts[i+1].y-pts[i].y;
      m[i]=Math.abs(dx[i])<1e-9?0:dy[i]/dx[i];
    }
    if(n===2){t[0]=m[0];t[1]=m[0];return t}
    t[0]=m[0];t[n-1]=m[n-2];
    for(let i=1;i<n-1;i++)t[i]=m[i-1]*m[i]<=0?0:(m[i-1]+m[i])/2;
    for(let i=0;i<n-1;i++){
      if(Math.abs(m[i])<1e-12){t[i]=0;t[i+1]=0;continue}
      const a=t[i]/m[i],b=t[i+1]/m[i],s=a*a+b*b;
      if(s>9){const tau=3/Math.sqrt(s);t[i]=tau*a*m[i];t[i+1]=tau*b*m[i]}
    }
    return t;
  }
  function seriesPoints(seg,mapX,mapY){
    return (seg||[]).map(p=>({x:mapX(p.t??p.x??p[0]),y:mapY(p.p??p.y??p[1])}))
      .filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y));
  }
  function traceMonotone(ctx,pts){
    if(pts.length<2)return;
    if(pts.length===2){ctx.moveTo(pts[0].x,pts[0].y);ctx.lineTo(pts[1].x,pts[1].y);return}
    const tangents=monotoneTangents(pts);
    ctx.moveTo(pts[0].x,pts[0].y);
    for(let i=0;i<pts.length-1;i++){
      const p0=pts[i],p1=pts[i+1],dx=(p1.x-p0.x)/3;
      ctx.bezierCurveTo(p0.x+dx,p0.y+tangents[i]*dx,p1.x-dx,p1.y-tangents[i+1]*dx,p1.x,p1.y);
    }
  }
  function strokeSeries(ctx,seg,mapX,mapY){
    const pts=seriesPoints(seg,mapX,mapY);
    if(pts.length<2)return false;
    ctx.beginPath();traceMonotone(ctx,pts);return true;
  }
  function fillSeries(ctx,seg,mapX,mapY,bottomY){
    const pts=seriesPoints(seg,mapX,mapY);
    if(pts.length<2||!Number.isFinite(bottomY))return false;
    ctx.beginPath();
    ctx.moveTo(pts[0].x,bottomY);
    ctx.lineTo(pts[0].x,pts[0].y);
    if(pts.length===2)ctx.lineTo(pts[1].x,pts[1].y);
    else{
      const tangents=monotoneTangents(pts);
      for(let i=0;i<pts.length-1;i++){
        const p0=pts[i],p1=pts[i+1],dx=(p1.x-p0.x)/3;
        ctx.bezierCurveTo(p0.x+dx,p0.y+tangents[i]*dx,p1.x-dx,p1.y-tangents[i+1]*dx,p1.x,p1.y);
      }
    }
    ctx.lineTo(pts.at(-1).x,bottomY);
    ctx.closePath();
    return true;
  }
  function smoothSvgPath(values,width=72,height=24,padY=3){
    const nums=(values||[]).map(v=>Number(v?.p??v)).filter(Number.isFinite);
    if(nums.length<2)return '';
    const min=Math.min(...nums),max=Math.max(...nums),span=max-min||1;
    const pts=nums.map((value,index)=>({
      x:index/(nums.length-1)*width,
      y:height-padY-((value-min)/span)*(height-padY*2)
    }));
    if(pts.length===2)return `M${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)} L${pts[1].x.toFixed(1)} ${pts[1].y.toFixed(1)}`;
    const tangents=monotoneTangents(pts);
    let d=`M${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for(let i=0;i<pts.length-1;i++){
      const p0=pts[i],p1=pts[i+1],dx=(p1.x-p0.x)/3;
      const c1x=p0.x+dx,c1y=p0.y+tangents[i]*dx,c2x=p1.x-dx,c2y=p1.y-tangents[i+1]*dx;
      d+=` C${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
    }
    return d;
  }
  function source(){
    if(window.Replay43?.active)return Replay43.prices();
    return (E.chartPoints||[]).filter(point=>Number.isFinite(point.t)&&Number.isFinite(point.p));
  }
  function span(){
    const points=source();
    if(points.length<2)return null;
    return {from:state.from??points[0].t,to:state.to??points.at(-1).t,points};
  }
  function lens(points){
    const clean=points.filter(point=>Number.isFinite(point.t)&&Number.isFinite(point.p));
    if(window.Replay43?.active){
      if(!clean.length)return {points:clean,from:Replay43.cursor,to:Replay43.cursor};
      return {points:clean,from:clean[0].t,to:Math.max(clean.at(-1).t,Replay43.cursor)};
    }
    if(state.live||state.from==null||state.to==null)return null;
    const shown=clean.filter(point=>point.t>=state.from&&point.t<=state.to);
    return {points:shown.length?shown:clean.slice(0,1),from:state.from,to:state.to};
  }
  function draw(){if(typeof drawChart==='function')drawChart()}
  function setWindow(from,to){
    const points=source();
    if(points.length<2)return;
    const first=points[0].t,last=points.at(-1).t,width=Math.max(last-first,1);
    const minSpan=Math.max(60_000,width/80);
    let start=from,end=to;
    if(end-start<minSpan){const mid=(start+end)/2;start=mid-minSpan/2;end=mid+minSpan/2}
    if(start<first){end+=first-start;start=first}
    if(end>last){start-=end-last;end=last}
    state.from=Math.max(first,start);state.to=Math.min(last,end);state.live=false;sync();draw();
  }
  function zoom(factor,anchor){
    const box=span();if(!box)return;
    const next=(box.to-box.from)*factor;
    const ratio=Math.max(0,Math.min(1,(anchor-box.from)/Math.max(1,box.to-box.from)));
    setWindow(anchor-next*ratio,anchor-next*ratio+next);
  }
  function pan(delta){const box=span();if(!box)return;setWindow(box.from+delta,box.to+delta)}
  function reset(){const points=source();if(!points.length)return;state.live=false;state.from=points[0].t;state.to=points.at(-1).t;sync();draw()}
  function fits(points){
    if(state.live||state.from==null||state.to==null)return true;
    return (points||[]).filter(point=>Number.isFinite(point.t)&&point.t>=state.from&&point.t<=state.to).length>=2;
  }
  function backToLive(){state.live=true;state.from=null;state.to=null;state.pinned=null;if(window.Replay43?.active)Replay43.stop();else{sync();draw()}}
  function pinAt(x){
    const canvas=document.getElementById('overview-chart');if(!canvas)return;
    const box=canvas.getBoundingClientRect();
    state.pinned={x:x??(box.width/2),at:Date.now()};
    state.review=true;
    draw();
  }
  function stampDay(ms){
    if(!Number.isFinite(ms))return '';
    try{return new Date(ms).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});}catch{return ''}
  }
  function sync(){
    const note=document.getElementById('chart43-status');
    const back=document.getElementById('chart43-live');
    if(note){
      if(window.Replay43?.active)note.textContent='Replay is showing only prices reached so far.';
      else if(state.live)note.textContent='Following the latest saved close · ← → pan · + − zoom · ? shortcuts';
      else{
        const from=stampDay(state.from),to=stampDay(state.to);
        note.textContent=(from&&to?('Viewing '+from+' → '+to+' · '):'Inspecting a saved window · ')+'Home returns to the latest close · ? shortcuts';
      }
    }
    if(back)back.hidden=state.live&&!window.Replay43?.active;
  }
  function applyDrag(canvas){
    if(!state.drag)return;
    const width=canvas.getBoundingClientRect().width||1;
    const delta=(state.drag.x-state.drag.xLatest)/width*(state.drag.to-state.drag.from);
    if(Math.abs(state.drag.xLatest-state.drag.x)>3)state.drag.moved=true;
    setWindow(state.drag.from+delta,state.drag.to+delta);
  }
  function bindCanvas(canvas){
    if(!canvas||canvas.dataset.chart43Bound==='1')return;
    canvas.dataset.chart43Bound='1';
    canvas.tabIndex=0;
    canvas.setAttribute('aria-keyshortcuts','ArrowLeft ArrowRight + - Home Escape');
    canvas.addEventListener('wheel',event=>{
      if(!source().length)return;
      event.preventDefault();
      const box=span();if(!box)return;
      const ratio=Math.max(0,Math.min(1,(event.clientX-canvas.getBoundingClientRect().left)/canvas.getBoundingClientRect().width));
      // Gentler zoom steps keep pan/zoom feeling continuous instead of jumpy.
      zoom(event.deltaY>0?1.12:0.89,box.from+(box.to-box.from)*ratio);
    },{passive:false});
    canvas.addEventListener('pointerdown',event=>{
      if(event.button!==0)return;
      canvas.setPointerCapture(event.pointerId);
      const box=span();
      state.drag=box?{x:event.clientX,xLatest:event.clientX,from:box.from,to:box.to,moved:false}:null;
    });
    canvas.addEventListener('pointermove',event=>{
      if(!state.drag)return;
      state.drag.xLatest=event.clientX;
      // RAF-throttle redraws so fast pans do not flood drawChart.
      if(state.panFrame)return;
      state.panFrame=requestAnimationFrame(()=>{
        state.panFrame=0;
        applyDrag(canvas);
      });
    });
    canvas.addEventListener('pointerup',event=>{
      if(state.panFrame){cancelAnimationFrame(state.panFrame);state.panFrame=0;applyDrag(canvas)}
      if(state.drag&&!state.drag.moved)pinAt(event.clientX-canvas.getBoundingClientRect().left);
      state.drag=null;
    });
    canvas.addEventListener('pointercancel',()=>{
      if(state.panFrame){cancelAnimationFrame(state.panFrame);state.panFrame=0}
      state.drag=null;
    });
    canvas.addEventListener('keydown',event=>{
      const box=span();if(!box)return;
      const step=(box.to-box.from)*0.1;
      if(event.key==='ArrowLeft'){event.preventDefault();pan(-step)}
      else if(event.key==='ArrowRight'){event.preventDefault();pan(step)}
      else if(event.key==='+'||event.key==='='){event.preventDefault();zoom(0.86,(box.from+box.to)/2)}
      else if(event.key==='-'||event.key==='_'){event.preventDefault();zoom(1.16,(box.from+box.to)/2)}
      else if(event.key==='Home'){event.preventDefault();backToLive()}
      else if(event.key==='Escape'){state.pinned=null;draw()}
      else if(event.key==='0'){event.preventDefault();reset()}
    });
  }
  function toolbar(){
    const ranges=document.getElementById('overview-ranges');
    const canvas=document.getElementById('overview-chart');
    bindCanvas(canvas);
    if(!ranges)return;
    let bar=document.getElementById('chart43-tools');
    if(!bar){
      bar=document.createElement('div');
      bar.id='chart43-tools';bar.className='chart43-tools';
      bar.innerHTML='<button type="button" id="chart43-reset">Reset view</button><button type="button" id="chart43-live" hidden>Back to latest</button><button type="button" id="chart43-pin">Pin point</button><button type="button" id="chart43-shortcuts" class="ghost-btn chart43-help" title="Keyboard shortcuts">Shortcuts</button><span id="chart43-status" role="status">Following the latest saved close · ← → pan · + − zoom · ? shortcuts</span>';
      ranges.after(bar);
      bar.querySelector('#chart43-reset').onclick=()=>{if(source().length)reset();else if(typeof toast==='function')toast('No chart prices to reset yet.')};
      bar.querySelector('#chart43-live').onclick=backToLive;
      bar.querySelector('#chart43-pin').onclick=()=>{if(source().length)pinAt();else if(typeof toast==='function')toast('No chart prices to pin yet.')};
      bar.querySelector('#chart43-shortcuts')?.addEventListener('click',()=>document.getElementById('md-shortcuts-dialog')?.showModal?.());
    }else if(document.body.dataset.edition!=='professional'&&document.getElementById('desk-chart-tools')){
      /* Company view keeps Reset / Pin / Shortcuts inside Chart tools. */
    }else if(bar.previousElementSibling!==ranges&&ranges.parentNode){
      ranges.after(bar);
    }
    sync();
    window.Look43?.refresh?.();
  }
  function paint(ctx,X,Y,points){
    // Annotate60 is painted once from drawChart — avoid doubled strokes/glyphs.
    const marks=window.Strategy54&&Strategy54.markers||[];
    if(marks.length&&points.length){
      ctx.save();
      marks.forEach(mark=>{
        const point=points.find(item=>item.t===mark.t);if(!point)return;
        ctx.fillStyle=mark.kind==='buy'?'#2f6fed':'#c4493a';
        ctx.beginPath();ctx.arc(X(point.t),Y(point.p),5,0,Math.PI*2);ctx.fill();
      });
      ctx.restore();
    }
    if(!state.pinned||!points.length){if(!points.length)state.review=false;return}
    const nearest=points.reduce((best,point)=>Math.abs(X(point.t)-state.pinned.x)<Math.abs(X(best.t)-state.pinned.x)?point:best,points[0]);
    ctx.save();
    ctx.fillStyle='#f2c14e';ctx.beginPath();ctx.arc(X(nearest.t),Y(nearest.p),5,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#f2c14e';ctx.font='11px -apple-system, sans-serif';ctx.textAlign='left';
    ctx.fillText('Pinned '+new Date(nearest.t).toLocaleString('en-GB'),X(nearest.t)+8,Y(nearest.p)-8);
    ctx.restore();
    if(state.review){state.review=false;window.Move44?.fromPoint(nearest)}
  }
  const boot=()=>toolbar();
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
  window.addEventListener('marketdesk:ready',boot);
  window.addEventListener('marketdesk:layout',boot);
  window.addEventListener('marketdesk:edition-change',()=>setTimeout(boot,0));
  return {lens,paint,reset,backToLive,setWindow,sync,fits,window:span,toolbar,strokeSeries,fillSeries,smoothSvgPath,get live(){return state.live},reduced};
})();
