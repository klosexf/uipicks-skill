'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {plan,run}=require('../skills/uipicks-reference/scripts/search-cases.cjs');
const item={id:'sample',title:'测试',kind:'component',kinds:['component','motion'],previewUrl:'https://www.uipicks.top/components/?pick=sample',sourceUrl:'https://example.org/button'};
const page={schemaVersion:1,catalogVersion:'a',results:[item],total:1,offset:0,next:null,limit:10};
const request=data=>async()=>({ok:true,json:async()=>structuredClone(data)});

test('exact filters survive composition and a dry run makes no request',async()=>{
 const args=['--part','component:按钮','--part','motion:点击涟漪','--tech','React','--plan'];
 const result=await run(args,()=>assert.fail('request'));
 assert.deepEqual(result.queries.map(q=>[q.kind,q.q,q.tech]),[['component','按钮','React'],['motion','点击涟漪','React']]);
 for(const bad of [['--id','../foo'],['--base-url','https://elsewhere.example','test'],['--limit','51','test'],['--kind','bad','test']])assert.throws(()=>plan(bad));
});
test('multiple routes preserve order but count the same ID once',async()=>{
 const result=await run(['--part','component:按钮','--part','motion:涟漪'],request(page));
 assert.equal(result.status,'unverified');
 assert.equal(result.uniqueFetched,1);
 assert.deepEqual(result.searches.map(row=>row.ids),[['sample'],['sample']]);
});
test('empty results are distinct from incompatible responses and missing details',async()=>{
 const empty=await run(['abc'],request({...page,total:0,results:[]}));
 assert.equal(empty.status,'unverified');assert.equal(empty.total,0);
 for(const fetch of [request({}),request({schemaVersion:1,case:item}),async()=>({ok:false,status:404}),async()=>{throw Error('offline')}]){
  const result=await run(['--id','other'],fetch);
  assert.equal(result.status,'unavailable');assert.equal(result.fallback.script,'scripts/search-sources.cjs');
 }
});
test('stop on a changed catalogue, keep earlier results and show pending lookups',async()=>{
 let n=0;
 const result=await run(['--compose','涟漪'],async()=>request(n++?{...page,catalogVersion:'b'}:page)());
 assert.equal(result.status,'partial');assert.equal(result.pending.length,2);assert.equal(n,2);
 assert.deepEqual(result.results,[item]);
});
test('local preview keeps original source intact',async()=>{
 const base='http://127.0.0.1:8888';
 const result=await run(['--base-url',base,'--id','sample'],request({schemaVersion:1,case:item}));
 assert.equal(result.case.previewUrl,base+'/components/?pick=sample');
 assert.equal(result.case.sourceUrl,item.sourceUrl);
});

const {analyze}=require('../skills/uipicks-reference/scripts/case-intent.cjs');
const mock=(results,extra={})=>request({...page,total:results.length,results,...extra})();
const sample=(id,title,previewType,tip='')=>({...item,id,title,previewType,tip});

test('parse object, multiple requested operations, platform and framework, without network',async()=>{
 const r=await run(['--plan','能加附件同时切换模型的 Web React 聊天输入框'],()=>assert.fail('offline plan'));
 const intent=r.queries[0].intent;
 assert.deepEqual(intent.features,['附件','切换模型']);
 assert.deepEqual(intent.inferred,{platform:'web',tech:'react'});
 assert.equal(intent.subject,'AI 输入框');
 assert.equal(analyze('带插画的注册页面').subject,'注册页');
 assert.equal(analyze('AI input with attachments').features[0],'附件');
 assert.equal(analyze('可折叠的侧栏').features[0],'可折叠');
});
test('zero results allow at most two rewrites. Keep the original scope and require support for both actions',async()=>{
 const seen=[];
 const query='带附件同时支持切换模型的聊天框';
 const r=await run([query,'--kind','component','--source','Example','--tech','React','--platform','Web','--limit','2'],async url=>{
  const u=new URL(url);
  seen.push(u.searchParams.get('q'));
  for(const [key,value] of Object.entries({kind:'component',tech:'React',source:'Example',platform:'Web'}))
    assert.equal(u.searchParams.get(key),value);
  if(seen.length===1)return mock([]);
  const rows=[sample('a','聊天框','demo','不支持附件，支持切换模型'),sample('b','附件工具栏','demo')];
  if(seen.length===3)rows.push(sample('c','聊天框','demo','添加附件或切换模型'));
  return mock(rows);
 });
 assert.deepEqual(seen,[query,'AI 输入框 附件栏 模型选择器','AI 输入框']);
 assert.deepEqual(r.results.map(x=>x.id),['c']);
 assert.equal(r.total,1);assert.equal(r.query,query);
 assert.equal(r.search.recovered,true);
 assert.equal(r.search.matches[0].evidence.length,2);
 assert.equal(r.search.attempts.length,3);
 assert.equal(r.status,'unverified');
});
test('do not broaden unknown requirements, exclusions or conflicting frameworks',async()=>{
 for(const q of ['不要附件的输入框','图文登录页 银行专用','未知品牌带附件的聊天框','React 图文登录页','不支持上传文件的输入框','不存在xyz123']){
  let calls=0;
  const result=await run([q,'--tech','Vue'],async()=>{calls++;return mock([])});
  assert.equal(result.total,0);assert.equal(calls,1,q);
 }
});
test('a server error or catalogue change on recovery never becomes an empty success',async()=>{
 for(const failure of [()=>({ok:false,status:429}),()=>mock([item],{catalogVersion:'b'}),()=>{throw Error('offline')}]){
  let count=0;
  const result=await run(['图文注册页'],async()=>++count===1?mock([]):failure());
  assert.equal(result.status,'unavailable');
  assert.equal(count,2);assert.equal(result.original.q,'图文注册页');
  assert.equal(result.failed.q,'注册页 图文');
 }
});
test('prefer related demos, keep literal named titles, honor explicit stills and raw order',async()=>{
 const rows=[sample('a','图文登录页','image'),sample('b','图文登录页','demo'),sample('c','居中登录页','video')];
 const ids=async(...args)=>(await run(args,async()=>mock(rows))).results.map(x=>x.id);
 assert.deepEqual(await ids('登录页'),['b','a','c']);
 assert.deepEqual(await ids('居中登录页'),['c','b','a']);
 assert.deepEqual(await ids('登录页截图'),['a']);
 assert.deepEqual(await ids('登录页录屏'),['c']);
 assert.deepEqual(await ids('可交互的登录页'),['b']);
 assert.deepEqual(await ids('登录页','--raw'),['a','b','c']);
});
test('rank fixed windows before paging, never replace a past-end page with a different query',async()=>{
 const rows=Array.from({length:123},(_,i)=>sample('id-'+i,'注册页 '+i,i%3?'image':'demo'));
 const source=async url=>{
  const u=new URL(url).searchParams,start=Number(u.get('offset')),size=Number(u.get('limit'));
  return mock(rows.slice(start,start+size),{limit:size,offset:start,total:rows.length});
 };
 const list=async size=>{
  const result=[];
  for(let n=0;n<rows.length;n+=size){
   const resp=await run(['注册页','--limit',String(size),'--offset',String(n)],source);
   assert.equal(resp.total,rows.length);
   result.push(...resp.results.map(x=>x.id));
  }
  return result;
 };
 const full=await list(50);
 assert.equal(new Set(full).size,123);
 assert.deepEqual(await list(13),full);
 let calls=0;
 const past=await run(['图文注册页','--offset','250'],url=>{calls++;return source(url)});
 assert.equal(past.results.length,0);assert.equal(calls,1);
});
