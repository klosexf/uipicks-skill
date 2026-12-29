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
