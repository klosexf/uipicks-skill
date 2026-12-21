'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),os=require('node:os'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'../skills/uipicks-reference');
const data=require(path.join(root,'assets/sources.json'));
const {researchPlan}=require(path.join(root,'scripts/search-sources.cjs'));
const {load}=require(path.join(root,'scripts/resource-board.cjs'));
const query=q=>researchPlan(data,{query:q});
test('offline lead plan keeps positive framework and desktop, not negative keywords',()=>{
 const mac=query('macOS 做快捷键冲突设置页，找本地 App 的真实截图，不要网页');
 assert(mac.leads.some(x=>x.id==='snaps-desktop'));assert(mac.filters.every(f=>f.platform==='macos'));
 const vue=query('Vue 3 后台项目想要免费商用的日期范围选择器源码，别给 React');
 assert(vue.leads.some(x=>x.id==='elementplus'));assert(vue.leads.some(x=>x.id==='naive'));
 assert(vue.filters.every(f=>f.framework==='vue'&&f.output==='code'&&f.material==='components'));assert.deepEqual(vue.excluded,['react']);
 const native=query('不用 Vue ，需要 React Native 组件源码');assert(native.filters.some(f=>f.framework==='react-native'));
});
test('new stack and destination platform take priority over historical context',()=>{
 for(const [q,k,id] of [
  ['我们从 React 迁移到 Vue 3，请找给新项目用的日期范围选择器组件源码','framework','vue'],
  ['原先用 Vue，现在改成 React Native，找个滑块组件源码','framework','react-native'],
  ['原来是 iOS App，现在换成 macOS，找真实截图','platform','macos'],
  ['由 React Native 切换到 React，找组件代码','framework','react']
 ]){
  const r=query(q);assert(r.leads.length);assert(r.filters.length&&r.filters.every(f=>f[k]===id),q)
 }
});
test('exclusions cover a list without consuming positive alternatives',()=>{
 for(const [q,key,value] of [
  ['我的项目是 SvelteKit，找可复制的对话框组件源码，不要 React 和 Vue','framework','svelte'],
  ['Svelte 项目需要按钮组件代码，排除 React Native、Vue 3 以及 React','framework','svelte'],
  ['不要 Vue 或 Svelte，我需要 React 组件源码','framework','react'],
  ['产品原来只有 Web 版，这次要做 macOS 原生软件，找侧边栏折叠的截图','platform','macos'],
  ['之前只有 iOS 客户端，现在计划做 Windows 桌面版，找页面截图','platform','windows'],
  ['要安卓 App 真实截图，不要 iOS 和 Web','platform','android']
 ]){
  const natural=query(q),explicit=researchPlan(data,{query:q,[key]:value});
  assert(natural.leads.length,q);assert.deepEqual(natural.leads.map(s=>s.id),explicit.leads.map(s=>s.id),q)
 }
 const both=query('为 iPhone 和 Mac 两个客户端找同一功能的页面截图，优先看跨端的对照');
 assert.deepEqual(new Set(both.filters.map(f=>f.platform)),new Set(['macos','ios']));
});
test('portable illustrations and SVG use relevant source routes without making availability claims',()=>{
 const svg=query('给播客 App 找一套能直接下载的线性 SVG 图标，月亮、耳机、播放、定时器。');
 const x=svg.leads.find(v=>v.id==='lucide');assert(x.reason);assert(x.routes.length);assert.equal(svg.status,'unverified');
 assert(query('找 iOS 端可免费使用的播客页面插画网站').filters.some(f=>f.material==='illustrations'&&!f.platform));
 assert.equal(query('给电子书阅读器找两款开源中文衬线字体').total,0)
});
function fixture(fn){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'uipicks-review-'));try{return fn(dir)}finally{fs.rmSync(dir,{recursive:true,force:true})}}
test('resource equivalents are never exact and a single raw URL cannot satisfy unrelated requirements',()=>fixture(dir=>{
 const needs=['搜索','筛选'],file=path.join(dir,'r.json'),items=needs.map((need,i)=>({need,url:'https://demo.example/item.svg?tag='+i,status:'verified',evidence:'样例'}));
 const cfg={title:'test',query:'test',date:'2026-12-20',scope:'fixture',needs,sites:[{id:'demo',name:'test',external:true,url:'https://demo.example/',items,access:'fixture',limit:'fixture',why:'fixture'}]};
 const run=()=>{fs.writeFileSync(file,JSON.stringify(cfg));return load(file).sites[0]};
 assert.throws(run,/重复/);items[1].url='https://demo.example/other.svg';items[1].status='alternative';assert.throws(run,/差异/);
 items[1].difference='入口不同';assert.equal(run().full,false);assert.equal(run().count,1);
 cfg.requireFiles=true;assert.equal(run().count,0)
}));
test('sample unpacks independently and never inherits measurements after source changes',()=>fixture(dir=>{
 const app=path.join(dir,'demo');
 execFileSync(process.execPath,[path.join(root,'scripts/studio.cjs'),'example',app]);
 const {load,render}=require(path.join(root,'scripts/compare-interactions.cjs')),file=path.join(app,'plan.json'),model=load(file);
 assert.equal(model.d.tasks.length,3);assert(render(model).includes('"status":"draft"'));
 fs.appendFileSync(path.join(app,'prototype.html'),' ');assert.notEqual(model.fingerprint,load(file).fingerprint)
}));
