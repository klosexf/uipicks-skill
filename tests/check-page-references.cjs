'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fixture = require('./reference-report-fixture.cjs');
const {load,render} = require('../skills/uipicks-reference/scripts/page-references.cjs');

function run(change, check) {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'uipicks-board-'));
  try {
    const r=fixture(), [a,b]=r.candidates;
    r.scope.visualPool={target:1};
    r.searches[0].resultUrls=[a.canonicalUrl];
    r.searches[1].resultUrls=[a.canonicalUrl,b.canonicalUrl];
    a.visualReview={level:'original',designKey:'layoutA',imageId:'a-image'};
    b.visualReview={level:'thumbnail',designKey:'layoutB',imageId:'b-image'};
    const p={label:'测试',box:[0,20,100,80],observe:'看见',apply:'怎么用',avoid:'舍弃',check:'验收'};
    const item={id:'a',title:'案例',file:'a.png',imageId:'a-image',state:'已输入',kind:'应用图',points:[p]};
    const cfg={report:'report.json',title:'标题',goal:'查找',context:'测试',boundary:'保留',excluded:'不匹配',items:[item]};
    change?.(cfg,item,p,r,root);
    fs.writeFileSync(path.join(root,'a.png'),Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64'));
    fs.writeFileSync(path.join(root,'report.json'),JSON.stringify(r));
    const file=path.join(root,'board.json');
    fs.writeFileSync(file,JSON.stringify(cfg));
    const data=load(file);
    check?.(data,render(data),root);
  } finally { fs.rmSync(root,{recursive:true,force:true}); }
}

test('one checked reference works without a target and without a source snapshot',()=>run(null,(data,html,root)=>{
  assert.equal(data.items[0].target,null);
  assert.ok(data.notes.some(s=>s.includes('快照')));
  assert.ok(!html.includes(root));
  assert.equal(html.split('data:image/png;base64,').length,2);
  assert.ok(!html.includes('/*UIPICKS_PAGE_DATA*/'));
}));
test('user text stays inert when embedded',()=>run(c=>{c.title='</script><h1>$&';},(d,html)=>{
  assert.ok(!html.includes(d.title));
  assert.equal(html.match(/<\/script>/g).length,1);
}));
const reject=(name,change,re)=>test(name,()=>assert.throws(()=>run(change),re));
reject('reject mixed-up original IDs',(c,i)=>{i.imageId='b-image'},/图片证据/);
reject('reject a replacement image failing digest check',(c,i)=>{i.sha256='0'.repeat(64)},/摘要/);
reject('reject a rejected thumbnail',(c,i)=>{i.id='b';i.imageId='b-image'},/入选作品/);
reject('reject duplicate references',(c,i)=>c.items.push(i),/重复/);
reject('reject negative coordinate',(c,i,p)=>{p.box=[-1,0,1,1]},/越界|超出/);
reject('reject rectangle past right edge',(c,i,p)=>{p.box=[55,10,50,10]},/超出/);
reject('reject a mark detached from its target',(c,i,p)=>{p.to=[0,0,10,10]},/成对/);
reject('reject repeating the reference as target',(c,i)=>{c.targets=[i];i.target='a'},/与原图相同/);
reject('reject absolute paths',(c,i)=>{i.file='/a.png'},/相对路径/);
reject('reject active URLs',(c,i)=>{i.source='javascript:void(0)'},/HTTP/);
reject('require concrete verification',(c,i,p)=>{p.check=' '},/check/);
reject('reject broken research',(c,i,p,r)=>{r.candidates[0].decision='reject'},/校验/);

function putTarget(c,i,p,r,root,role='design',status='ready',wrong=false){
  const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
  const sha256=require('node:crypto').createHash('sha256').update(bytes).digest('hex');
  fs.writeFileSync(path.join(root,'result.json'),JSON.stringify({status,wholeScreen:1,researchGate:{mode:'non-app'},approvedScreens:[{id:'A',sha256:wrong?'0'.repeat(64):sha256}]}));
  fs.writeFileSync(path.join(root,'ref.png'),Buffer.concat([bytes,Buffer.from('test reference')]));
  c.targets=[{id:'A',title:'画面',file:'a.png',role,review:'result.json'}];
  i.file='ref.png';i.target='A';p.to=[20,10,40,50];
}
test('only the reviewed screen is presented as a new design',()=>run(putTarget,d=>assert.equal(d.items[0].target.role,'design')));
reject('replaced target cannot inherit review',(...args)=>putTarget(...args,'design','ready',true),/已更换/);
reject('incomplete validation cannot certify a target',(...args)=>putTarget(...args,'design','limited'),/未验收/);
test('legacy example is labelled as historical',()=>run((...args)=>{putTarget(...args);delete args[0].targets[0].role},d=>assert.equal(d.items[0].target.role,'archive')));
function draft(...args) {
  putTarget(...args,'draft');
  const t=args[0].targets[0];delete t.review;
  t.sha256=JSON.parse(fs.readFileSync(path.join(args[4],'result.json'))).approvedScreens[0].sha256;
  t.limit='交互待核';return t;
}
test('original and draft are explicitly mapped without a full-review claim',()=>run(draft,d=>{
  const i=d.items[0];assert.equal(i.target.role,'draft');assert.match(i.target.caption,/未完成/);assert.deepEqual(i.points[0].to,[20,10,40,50]);
}));
reject('preview needs file binding',(...args)=>{delete draft(...args).sha256},/sha256/);
reject('preview must disclose its limits',(...args)=>{delete draft(...args).limit},/预览限制/);
reject('do not silently show another original when a design exists',(...args)=>{draft(...args);delete args[1].target;delete args[2].to},/未指定/);
reject('each point needs its own target rectangle',(...args)=>{draft(...args);delete args[2].to},/成对/);
