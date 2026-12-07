/* Behaviour checks: invalid settings, interrupted navigation and accessibility overrides. */
const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('assert/strict');
const code=fs.readFileSync(path.join(__dirname,'../site/design.js'),'utf8');
const nodes=new Map(),animations=[],events={},saved={},frames=[];
let created=0;
function node(id){if(nodes.has(id))return nodes.get(id);const children=[];const n={id,dataset:{},style:{setProperty(){},removeProperty(){}},classList:{contains(){return false},add(){},remove(){},toggle(){}},value:'',textContent:'',innerHTML:'',checked:false,open:false,parentNode:null,children,addEventListener(){},setAttribute(){},prepend(...items){for(const c of items.reverse()){children.unshift(c);if(c)c.parentNode=n}},append(...items){for(const c of items){children.push(c);if(c)c.parentNode=n}},appendChild(child){children.push(child);if(child)child.parentNode=n;return child},before(...items){const parent=n.parentNode;if(!parent){for(const c of items){if(c){c.parentNode=null}}return}const idx=parent.children.indexOf(n);for(let i=0;i<items.length;i++){const c=items[i];parent.children.splice(idx+i,0,c);if(c)c.parentNode=parent}},after(...items){const parent=n.parentNode;if(!parent)return;const idx=parent.children.indexOf(n)+1;for(let i=0;i<items.length;i++){const c=items[i];parent.children.splice(idx+i,0,c);if(c)c.parentNode=parent}},replaceChildren(...nodesIn){children.length=0;for(const c of nodesIn){children.push(c);if(c)c.parentNode=n}},querySelector(sel){
      if(String(sel)==='button'){
        const existing=children.find(c=>c&&c.tagName==='BUTTON');
        if(existing)return existing;
        const btn=node(id+'-button');btn.tagName='BUTTON';btn.parentNode=n;children.push(btn);return btn;
      }
      if(String(sel)==='.desk-company')return node('desk-company');
      if(String(sel)==='.chart-wrap')return node('chart-wrap');
      if(String(sel)==='.chart-research-toolbar')return node('chart-research-toolbar');
      return null;
    },showModal(){},close(){},getBoundingClientRect(){return {width:800,height:500,left:0,top:0}},getContext(){return null},animate(k,o){const a={k,o,cancel(){this.oncancel?.()}};animations.push(a);return a}};nodes.set(id,n);return n}
const reduced={matches:false,addEventListener(k,f){this.change=f}},scheme={matches:false,addEventListener(){}},coarse={matches:false,addEventListener(){}};
node('desk-stock');node('desk-company').parentNode=node('desk-stock');node('desk-chart-mount').parentNode=node('desk-stock');node('desk-stock').children.push(node('desk-company'),node('desk-chart-mount'));
node('main-chart-panel');node('chart-wrap').parentNode=node('main-chart-panel');node('main-chart-panel').children.push(node('chart-wrap'),node('chart-research-toolbar'));
node('desk-range-hint');node('overview-ranges');node('nav');node('focus-home');
const document={documentElement:node('html'),body:node('body'),hidden:false,getElementById:node,querySelector:s=>s==='.focus-nav'?node('nav'):s==='.desk-company'?node('desk-company'):s==='.chart-wrap'?node('chart-wrap'):null,querySelectorAll:()=>[],createElement:(tag)=>{created+=1;const el=node('created-'+created);el.tagName=String(tag||'DIV').toUpperCase();return el},addEventListener(){}};
const context={document,window:{matchMedia:q=>q.includes('reduced')?reduced:q.includes('scheme')?scheme:coarse,addEventListener(k,f){events[k]=f},dispatchEvent(){},MarketDeskDemo:null},localStorage:{getItem:k=>saved[k]||null,setItem(k,v){saved[k]=v}},requestAnimationFrame:f=>(frames.push(f),frames.length),cancelAnimationFrame(){},innerWidth:1280,innerHeight:900,devicePixelRatio:1,Event:class{},MutationObserver:class{constructor(cb){this.cb=cb}observe(){}},console,E:{view:'home'},changeView(){},openStockResearch(){}};
vm.createContext(context);vm.runInContext(code,context);const design=vm.runInContext('AppDesign',context);
let p=design.normalise({theme:'bad',enabled:'yes',intensity:200,accent:'cyan',shell:'sidebar',unknown:'ignored'});assert.equal(p.theme,'dark');assert.equal(p.enabled,true);assert.equal(p.intensity,100);assert.equal(p.accent,'cyan');assert.equal(p.shell,'sidebar');assert(!('unknown' in p));assert.equal(design.normalise({intensity:-30}).intensity,0);assert.equal(design.normalise({intensity:NaN}).intensity,35);
design.setup();
const commits=[];
const result=(async()=>{
 // Current page() commits the destination immediately, then animates; a superseding
 // navigation must still land on the latest view without inventing prices.
 const first=design.page('markets',()=>commits.push('markets'));
 const second=design.page('news',()=>commits.push('news'));
 animations.at(-1)?.onfinish?.();await Promise.resolve();await Promise.resolve();
 animations.at(-1)?.onfinish?.();await first;await second;assert.deepEqual(commits,['markets','news'],'Each navigation commits immediately; later destinations still win');
 const third=design.page('research',()=>commits.push('research'));reduced.matches=true;reduced.change();await third;assert.deepEqual(commits,['markets','news','research'],'Reduce Motion settles the latest destination');
 const count=animations.length;await design.page('overview',()=>commits.push('overview'));assert.equal(animations.length,count,'OS Reduce Motion bypasses animation');assert.equal(document.body.dataset.motion,'off');
 assert.equal(node('html').dataset.motion,'off');assert(!saved['marketdesk-motion-preview-v1']);
 console.log('Design: validated settings, immediate commit, OS Reduce Motion and production storage PASS');return true;
})();
globalThis.designTestResult=result;
