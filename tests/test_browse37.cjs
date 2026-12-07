const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const nodes=new Map(),node=id=>{if(!nodes.has(id))nodes.set(id,{id,value:'',textContent:'',innerHTML:'',dataset:{},attributes:{},classList:{add(){},remove(){},toggle(){}},setAttribute(k,v){this.attributes[k]=String(v);if(String(k).startsWith('data-'))this.dataset[String(k).slice(5)]=String(v)},getAttribute(k){return this.attributes[k]},querySelector(){return null},querySelectorAll(){return []},closest(){return null}});return nodes.get(id)};
const chartWrap=node('chart-wrap');
const mainPanel=node('main-chart-panel');
mainPanel.querySelector=(sel)=>String(sel).includes('chart-wrap')?chartWrap:null;
const context={window:{},document:{readyState:'loading',body:{dataset:{}},addEventListener(){},getElementById:id=>id==='home43-chart'?null:id==='main-chart-panel'?mainPanel:node(id),querySelector(sel){if(String(sel)==='#main-chart-panel .chart-wrap'||String(sel)==='.chart-wrap')return chartWrap;if(String(sel)==='#main-chart-panel')return mainPanel;return null},querySelectorAll(){return []}},console,URL,Date,Math,Map,Set,JSON,Object,Number,String,Array,Promise,setTimeout(){return 1},clearTimeout(){},setInterval(){return 1},clearInterval(){}};vm.createContext(context);vm.runInContext(fs.readFileSync(path.join(__dirname,'../site/app.js'),'utf8'),context);const run=s=>vm.runInContext(s,context);
const directory=JSON.parse(fs.readFileSync(path.join(__dirname,'../site/stock-directory.json'),'utf8'));
run(`applyStockDirectory(${JSON.stringify(directory)})`);
run("E.watch=STOCK_DIRECTORY.slice(0,60).map(x=>x.symbol);E.selected=E.watch[0];globalThis.originalWatch=JSON.stringify(E.watch);globalThis.visits=[];renderPickers=()=>{};refreshWatchFreshness=()=>{};changeView=v=>visits.push(v);setTimeout=()=>{};drawChart=()=>{};renderOverview=()=>{};loadChart=()=>{};openStock('WING')");
assert.equal(run('E.selected'),'WING');assert.equal(run('E.watch.length'),60);assert(!run("E.watch.includes('WING')"));assert.equal(run('JSON.stringify(E.watch)'),run('originalWatch'));assert.equal(run('visits[0]'),'overview');assert(run("companyChoices().includes('WING')"));assert.equal(run('companyChoices().length'),316);assert.equal(run('browseSymbols().length'),60);assert.equal(run('browseSymbols()[0]'),'WING');
run("openStock('<script>')");assert.equal(run('E.selected'),'WING');

run("E.view='overview';globalThis.tapeSelectedSymbol=()=>E.watch.at(-1)");
assert(run("desiredSubscriptions().has('WING')"),'The chart temporarily receives live trades for the open company');
assert(run('desiredSubscriptions().has(E.watch.at(-1))'),'The selected tape symbol retains priority');
assert.equal(run('desiredSubscriptions().size'),30);
run("E.view='home'");assert(!run("desiredSubscriptions().has('WING')"),'Leaving the chart releases the temporary stream slot');
assert.equal(run('JSON.stringify(E.watch)'),run('originalWatch'));
