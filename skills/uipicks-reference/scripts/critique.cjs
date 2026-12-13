'use strict';
// Pure, local helpers. Never discover customer files, persist decisions or assign taste scores.
const library=require('../references/industries.json');
const text=x=>typeof x==='string'&&x.trim().length>0;
const kinds=['subject','layout','type','surface','color','control'];
function preferences(record,project,page,mode){
 if(!['revision','open'].includes(mode))throw Error('从零探索不读取历史');
 if(record?.consent!==true||!text(project)||record.project!==project||!text(page)||!Array.isArray(record.signals))throw Error('须显式授权、本项目和指定页面');
 const byFeature=new Map();
 for(const x of record.signals){
  if(x?.page!==page)continue;
  if(!kinds.includes(x.axis)||!['keep','avoid'].includes(x.vote)||![x.feature,x.evidence,x.reason].every(text))throw Error('偏好须记录具体特征、选择、原始证据与原因');
  const key=x.axis+'|'+x.feature.trim(),votes=byFeature.get(key)??new Map();
  votes.set(x.evidence.trim(),{vote:x.vote,reason:x.reason});
  byFeature.set(key,votes);
 }
 return [...byFeature].map(([feature,v])=>{
  const list=[...v.values()],votes=new Set(list.map(x=>x.vote));
  return {feature,decision:votes.size>1?'conflict':list[0].vote,examples:v.size,scope:'仅本页的候选排序与复核',reasons:list.map(x=>x.reason)};
 });
}
function inspect(r,s,plan,report,imageProof,need){
 const b=s.benchmark||{},id=s.id;
 const test=library.find(l=>l.id===r.industry);
 need(!!test||r.industry==='custom'&&text(r.context),id+' 指定行业任务或自定义情境');
 const ref=r.references?.find(x=>x.candidateId===b.product);
 need(!!ref&&ref.kind==='product'&&text(ref.product)&&/^https?:\/\//.test(ref.source)&&report.recommendations.some(x=>x.candidateId===b.product&&x.track==='functional'),id+' 缺同任务功能原图，风格图或宣传图不可代替');
 const style=plan.variants?.find(x=>x.id===id)?.ref;
 need(text(style)&&style!==b.product&&r.references?.some(x=>x.candidateId===style),id+' 未绑定独立审美原图');
 need([b.observed,b.tradeoff,b.test].every(text),id+' 写明对照位置、代价与任务实测');
 need(['clear','reworked'].includes(b.status),id+' 未解决差距，须返工再对照');
 if(b.status==='reworked'){
  const old=imageProof(b.before),current=imageProof(s.screen);
  need(old&&current&&old.hash!==current.hash&&old.size===current.size&&text(b.fix)&&text(b.recheck),id+' 返工须保留同尺寸修改前图、调整和复看结果');
 }else need(!b.before&&!b.fix&&!b.recheck,id+' 有返工记录请用 reworked 核实');
}
module.exports={library,preferences,inspect};
if(require.main===module){
 try{
  const [cmd,id,page,mode,file]=process.argv.slice(2);
  let data;
  if(cmd==='industry'){
   data=id?library.find(x=>x.id===id):library;
   if(!data)throw Error('未知行业。自定义情境请另写任务、依据和试验');
  }else if(cmd==='preferences'&&file&&['open','revision'].includes(mode)){
   data=preferences(JSON.parse(require('node:fs').readFileSync(file,'utf8')),id,page,mode);
  }else throw Error('industry [id] | preferences 项目 页面 open或revision 指定文件。fresh 禁读旧偏好');
  console.log(JSON.stringify(data,null,2));
 }catch(e){console.error(e.message);process.exitCode=1}
}
