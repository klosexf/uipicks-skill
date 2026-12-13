'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const {suggest,validate,library,tasks}=require('../skills/uipicks-reference/scripts/materials.cjs');
const ids=['A','B','C'];
const report={recommendations:[{track:'aesthetic',candidateId:'a'},{track:'aesthetic',candidateId:'b'},{track:'functional',candidateId:'f'}]};
const make=(mode='range')=>({mode,reason:'对照不同读法',lock:'已确认排印与表面体系',variants:ids.map((id,i)=>{
 const item=library[mode==='system'?0:i];
 return {id,direction:item.id,ref:i===1?'b':'a',axes:{...item.axes},why:'先看时间',limit:'仅主读数区',fallback:'静态读数'};
})});
const check=plan=>validate(plan,ids,report);
test('源索引与可视样本同步，逐条能回到公开出处',()=>{
 execFileSync(process.execPath,[path.join(__dirname,'material-gallery.cjs'),'--check']);
 assert.equal(library.length,new Set(library.map(x=>x.id)).size);
 for(const x of library){
  assert.equal(new URL(x.url).protocol,'https:');
  assert.ok(x.primary.every(t=>x.tasks.includes(t)));
  assert.ok([x.apply,x.avoid,x.feedback,x.fallback,x.search,x.observation,x.fit].every(s=>s.trim()));
 }
 for(const t of tasks) assert.ok(suggest([t]).every(x=>x.tasks.includes(t)));
});
test('不同目标与次任务会改变建议，禁用项不回流',()=>{
 for(const [t,id] of [['核对','ledger'],['播放','aura'],['专注','haze'],['进度','pace'],['记录','keepsake'],['调节','instrument'],['阅读','folio'],['筛选','desk']]) assert.equal(suggest([t])[0].id,id);
 assert.equal(suggest(['导航','发现'])[0].id,'atlas');
 assert.equal(suggest(['导航','创作'])[0].id,'float');
 assert.deepEqual(suggest(['核对'],[],['desk','ledger']),[]);
 assert.throws(()=>suggest(['随便']),/任务词/);
});
test('近期方向只影响显式传入的查询，重复时需理由，全新稿不使用历史',()=>{
 assert.notEqual(suggest(['进度'],['pace'])[0].id,'pace');
 assert.equal(suggest(['进度'])[0].id,'pace');
 const plan=make();plan.recent=['pace'];assert.match(check(plan).join(),/近期/);
 plan.variants[0].repeatWhy='运动时需要抬腕看进度';assert.deepEqual(check(plan),[]);
 assert.match(validate(plan,ids,report,[]).join(),/隔离/);
});
test('色值、文案、名称或仅替换表面不足以变成不同方向',()=>{
 const p=make();assert.deepEqual(check(p),[]);
 p.variants[1].axes={...p.variants[0].axes,color:'#fff',surface:'纸面'};
 p.variants[1].why='另一套文案';assert.match(check(p).join(),/过近/);
});
test('同品牌允许相同质感和不同重心，防止擅自改体系',()=>{
 const p=make('system');p.variants[1].axes.space='单栏';
 assert.deepEqual(check(p),[]);
 p.variants[2].axes.surface='纸面';assert.match(check(p).join(),/统一方向/);
 assert.match(validate(make(),ids,{...report,designBasis:{style:{mode:'project'}}}).join(),/指定/);
});
test('拒绝仅一张审美图、功能图冒充审美图、未绑定证据、漏稿或缺失降级',()=>{
 const p=make();p.variants[1].ref='a';assert.match(check(p).join(),/唯一/);
 p.variants[1].ref='f';assert.match(check(p).join(),/审美参考/);
 p.variants[1].ref='bad';assert.match(check(p).join(),/审美参考/);
 p.variants[0].fallback='';assert.match(check(p).join(),/降级/);
 p.variants.pop();assert.match(check(p).join(),/一一对应/);
 assert.match(validate(make(),ids,report,[]).join(),/草图/);
});
test('允许有新证据的库外方向，不能凭任意标签伪造差异',()=>{
 const p=make();const c=p.variants[2];c.direction='custom';c.name='活字拼版';
 c.axes.surface='其他';assert.match(check(p).join(),/可比较/);
 c.other={surface:'局部字模压痕'};assert.deepEqual(check(p),[]);
 c.axes.hero='任意';assert.match(check(p).join(),/可比较/);
});
