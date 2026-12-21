'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm');
const {load,render,evaluate}=require('../skills/uipicks-reference/scripts/compare-interactions.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'uipicks-compare-test-'));
const file=path.join(dir,'plan.json');
const input={
 title:'删除任务',goal:'移除一行',start:'两条记录',variable:'删除确认',constants:'相同数据',
 initial:{count:'2'},viewport:{width:390,height:844,input:'touch'},prototype:'app.html',
 variants:{A:{name:'确认',benefit:'拦截',cost:'多一步'},B:{name:'撤销',benefit:'直接',cost:'需关注反馈'}},
 tasks:['primary','risk','recovery'].map(kind=>({kind,id:kind,title:kind,instruction:'移除并检查',
   stages:[{A:[{type:'click',target:'delete',expect:{q:'是否删除'}},'confirm'],B:['delete'],expect:{count:'1'}}]})),
 sources:[],sourceGap:'只用本地样本',acceptance:['可恢复'],limits:'结构测试',
 decision:{pick:'B',why:'可以撤销',risk:'检查误删',switchWhen:'无法撤销时用 A'}
};
function prepare(change=()=>{}){
 const data=structuredClone(input);change(data);
 fs.writeFileSync(file,JSON.stringify(data));
 fs.writeFileSync(path.join(dir,'app.html'),'<html><head></head><body data-proof="count"><button data-act="delete">删</button></body></html>');
 return load(file);
}
function fixture(m){
 return {method:'browser',fingerprint:m.fingerprint,environment:'synthetic fixture',date:'2026-01-01',runs:m.d.tasks.flatMap(t=>['A','B'].map(id=>({
   id,task:t.id,trace:t.stages[0][id].map(op=>({op,label:op.target||op})),
   snapshots:id==='A'?[input.initial,{q:'是否删除'},{count:'1'}]:[input.initial,{count:'1'}]
 })))};
}
test('草案没有测量成绩，结构检查不放行无恢复任务的记录',()=>{
 const m=prepare();assert.equal(evaluate(m).status,'draft');
 assert.throws(()=>prepare(d=>d.tasks.pop()),/recovery/);
 assert.throws(()=>prepare(d=>d.tasks[2].stages[0].A=[]),/路径/);
 assert.throws(()=>prepare(d=>d.tasks[1].id='primary'),/重复/);
 assert.throws(()=>prepare(d=>d.initial={}),/起点/);
});
test('触屏尺寸要求参与校验和实测版本控制，保留旧计划',()=>{
 const result=fixture(prepare());
 const withTarget=prepare(d=>d.viewport.minTarget=44);
 assert.throws(()=>evaluate(withTarget,result),/重新实测/);
 for(const min of [0,44.5,'44',400])assert.throws(()=>prepare(d=>d.viewport.minTarget=min),/minTarget/);
 assert.throws(()=>prepare(d=>Object.assign(d.viewport,{input:'mouse',minTarget:44})),/minTarget/);
});
test('操作次数由完整路径推导，支持两边独有的确认动作',()=>{
 const m=prepare(),r=fixture(m);r.runs[0].count=30;
 const ok=evaluate(m,r);assert.equal(ok.status,'verified');assert.deepEqual(ok.runs.slice(0,2).map(x=>x.count),[2,1]);
 r.runs[0].snapshots[1].q='另一个弹窗';assert.throws(()=>evaluate(m,r),/实测值/);
});
test('错误路径、不同终点、缺一边、重复一边均不能通过',()=>{
 const m=prepare();
 for(const tamper of [r=>r.runs[1].trace.reverse().pop(),r=>r.runs[1].snapshots[1].count='0',r=>r.runs.pop(),r=>r.runs[0]=r.runs[1],r=>r.runs[0].trace.reverse()]){
  const r=fixture(m);tamper(r);assert.throws(()=>evaluate(m,r));
 }
});
test('失败路径不计入完成步数',()=>{
 const m=prepare(),r=fixture(m);r.runs[0].error='确认失败';r.runs[0].trace.pop();
 const result=evaluate(m,r);assert.equal(result.status,'failed');assert.equal(result.runs[0].count,null);
});
test('DOM 逻辑验证不升级为浏览器实测，未声明测试方式时拒绝',()=>{
 const m=prepare(),r=fixture(m);r.method='dom';
 assert.equal(evaluate(m,r).status,'simulated');
 delete r.method;assert.throws(()=>evaluate(m,r),/验证方式/);
});
test('修正文案保留证据，改画板、变更原型、步骤或起点必须重测',()=>{
 const r=fixture(prepare());
 assert.equal(evaluate(prepare(d=>d.decision.pick='pending'),r).status,'verified');
 for(const mutate of [d=>d.viewport.height++,d=>d.initial.count='3',d=>d.tasks[1].stages[0].A.push('extra')]){
  assert.throws(()=>evaluate(prepare(mutate),r),/重新实测/);
 }
 prepare();fs.appendFileSync(path.join(dir,'app.html'),'<!-- changed -->');
 assert.throws(()=>evaluate(load(file),r),/重新实测/);
});
test('对照页保留内联原型、外部链接边界及特殊字符',()=>{
 const text='</script><script>throw new Error()</script>$&';
 const m=prepare(d=>d.title=text),html=render(m);
 assert.throws(()=>render(m,fixture(m)),/现代感/);
 const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
 assert.equal(scripts.length,1);new vm.Script(scripts[0][1]);
 assert(!html.includes(text));assert(html.includes('allow-scripts'));assert(!html.includes('allow-same-origin'));
 assert.throws(()=>prepare(d=>d.sources=[{name:'a',url:'file:///etc/hosts',evidence:'a'}]),/公开网址/);
 assert.throws(()=>prepare(d=>d.prototype='/tmp/outside.html'),/相对文件/);
});
test('画面清单与操作实测绑定，删掉额外画面和评分也不能沿用原实测',()=>{
 const rated=d=>{d.modern={A:{inventory:['a.png','a-key.png','a-state.png']},B:{inventory:['b.png','b-key.png']}}}
 const data=fixture(prepare(rated))
 const fewer=prepare(d=>{rated(d);d.modern.A.inventory.pop()})
 assert.throws(()=>evaluate(fewer,data),/画面清单/)
})
test.after(()=>{for(const name of ['plan.json','app.html'])fs.unlinkSync(path.join(dir,name));fs.rmdirSync(dir)});
