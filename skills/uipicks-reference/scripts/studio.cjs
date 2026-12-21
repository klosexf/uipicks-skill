'use strict';
// Build a portable review from verified task files without network access.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const refs=require('./page-references.cjs'),icons=require('./resource-board.cjs'),compare=require('./compare-interactions.cjs');
const {checkDesign}=require('./check-design.cjs');
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
function need(v,m){if(!v)throw Error(m)}
function text(v,k){need(typeof v==='string'&&v.trim(), '请填写 '+k);return v.trim()}
function doctor(){
 const file=path.join(__dirname,'../assets/sources.json');
 const data=fs.existsSync(file)?read(file):null;
 let browser='未发现自动测试工具。可生成离线试用稿，使用现有浏览器手测。',automation=false;
 for(const name of ['playwright','playwright-core'])try{
   const pw=require(require.resolve(name,{paths:[process.cwd(),__dirname]}));
   if(fs.existsSync(pw.chromium.executablePath())){automation=true;browser='已找到 '+name+' 和 Chromium，实际启动以测试结果为准。';break}
   browser='找到 '+name+'，未发现配套 Chromium。已有 Chrome 可用 test 的 chrome 参数。'
 }catch{}
 return {node:process.version,example:'assets/reader.html',offline:data?{sites:data.sources.length,checkedAt:data.checkedAt}:null,
  automation,browser,scope:'本地检查，不联网，不安装。看图、联网和渲染由当前 AI 环境提供。'}
}
function load(file){
 const cfg=read(file),root=fs.realpathSync(path.dirname(file));
 function local(relative,base=root){
  need(!path.isAbsolute(text(relative,'相对路径')),'请使用项目内的相对路径');
  const f=fs.realpathSync(path.resolve(base,relative));
  need(f.startsWith(root+path.sep)&&fs.statSync(f).isFile(),'材料超出项目目录');
  return f;
 }
 const data={title:text(cfg.title,'title'),goal:text(cfg.goal,'goal'),decision:text(cfg.decision,'decision'),
  limits:text(cfg.limits,'limits'),views:[],pages:{},summary:[],images:[],acceptance:[],visual:[]};
 const {views,pages,summary,images,acceptance}=data;
 let inspected,chosen,reviewDir,design,selected;
 function imageURL(b){
  const mime=b.toString('hex',0,8)==='89504e470d0a1a0a'?'png':b.toString('hex',0,3)==='ffd8ff'?'jpeg':
    b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP'?'webp':null;
  need(mime&&b.length<=12*1024*1024,'需要 PNG、JPEG 或 WebP 截图，单张最多 12 MiB');
  return 'data:image/'+mime+';base64,'+b.toString('base64')
 }
 function shot(name,file,reason,selected=false){
  const b=fs.readFileSync(file);
  images.push({name,src:imageURL(b),reason,selected});
  return hash(b)
 }
 if(cfg.review){
  const f=local(cfg.review);reviewDir=path.dirname(f);design=read(f);
  inspected=checkDesign('--delivery',f);
  need(inspected.status==='ready'&&inspected.approvedScreens?.length,'请先完成整屏评审。'+inspected.errors.concat(inspected.unverified).join(' '));
  if(inspected.researchGate.mode==='deep'){
   const c=inspected.researchGate.counts;
   summary.push('检索独立复核通过 · 目录内深入 '+c.searched+' 站，'+c.libraries+' 个来源有原图，去重初看 '+c.images+' 项，精读 '+c.designs+' 项，重点比较 '+c.qualified+' 项。');
  }else if(inspected.researchGate.mode==='limited-by-user')summary.push('用户限定范围内复核，未作完整市场深查。');
  if(cfg.before)shot('原始截图',local(cfg.before),text(cfg.problem,'problem'));
  selected=text(cfg.selected,'selected');
  chosen=inspected.approvedScreens.find(i=>i.id===selected);
  need(chosen,'所选稿件没有评审凭据');
  for(const sc of design.delivery.screens){
   const label=cfg.labels?.[sc.id]||sc.id;
   const p=cfg.priorities?.[sc.id];
   need(p&&Array.isArray(p.unavailable)&&p.unavailable.every(x=>typeof x==='string')&&
     p.unavailable.every(x=>x.trim()!==text(p.primary,'首要操作'))&&p.supportsTask===true,
     sc.id+' 当前最醒目的操作不可用或偏离目标，请调整后复看');
   const desc=text(sc.difference,'方案差异')+'。'+text(p.observation,'裸屏第一眼');
   text(p.primary,'首要操作');text(p.state,'当前状态');
   const digest=shot(label,local(sc.screen,reviewDir),desc,sc.id===selected);
   need(inspected.approvedScreens.some(x=>x.id===sc.id&&x.sha256===digest),'展示稿和整屏评审不一致');
   const record=sc.id===design.master.id?design.master.modern:sc.modern;
   if(record&&inspected.modernScores[sc.id]>=9){
    const audits=require('./blind-review.cjs').inspect(record,reviewDir);
    for(const x of record.frames){
     const {rank,total,code,ref,v}=audits.get(x.file);
     let src=images.at(-1).src;
     if(x.role!=='main'){
      const b=fs.readFileSync(local(x.file,reviewDir));
      need(hash(b)===x.sha256&&b.length<=12*1024*1024,'评分证据已改变或超出 12 MiB '+sc.id);
      src='data:image/png;base64,'+b.toString('base64');
     }
     const benchmarks=data.benchmarks??={};
     if(!benchmarks[ref.sha256]){
      const original=fs.readFileSync(local(ref.file,reviewDir));
      need(hash(original)===ref.sha256,'对标原图已变化，请重新核实');
      benchmarks[ref.sha256]=imageURL(original);
     }
     data.visual.push({label,state:x.state,src,score:x.score,independent:x.independentScore,first:v.first,
      benchmark:ref.sha256,product:ref.product,refDate:ref.date,rank,total,code,
      reason:v.strength+' '+v.gap,
      comparison:'混排第 '+rank+' / '+total+'（'+code+'）。'+ref.product+' · '+ref.date+'。'+ref.basis+
        ' '+x.region+' · '+x.strength+' '+x.delta+' '+x.reason+' 盲评观察位置 · '+v.region.trim().replace(/([^。！？.!?])$/,'$1。')+' 与 '+v.peer+' 对照，'+v.contrast});
    }
   }
   summary.push(label+' · '+desc);
   if(sc.id===selected)acceptance.push(sc.action)
  }
  views.push(['design','改版对照']);
 }
 if(cfg.references){
  const v=refs.load(local(cfg.references));
  if(chosen){
   if(inspected.researchGate.mode!=='non-app')need(JSON.stringify(v.researchGate)===JSON.stringify(inspected.researchGate),'参考板须沿用本次检索');
   const targets=v.items.filter(x=>x.target);
   need(targets.length&&targets.every(x=>{
     const t=x.target,digest=hash(Buffer.from(v.images[t.image].split(',')[1],'base64'));
     if(t.role!=='design')return false;
     if(t.variant)return t.variant===chosen.id&&chosen.states?.some(a=>a.state===t.state&&a.sha256===digest);
     return t.id===chosen.id&&digest===chosen.sha256;
   }),'参考板须绑定本次所选成稿或其已审状态。无对应区域时只留原图。')
  }
  pages.refs=refs.render(v);views.push(['refs','参考依据']);
  summary.push('参考图 '+v.items.length+' 张。'+v.notes.join(' '));
  data.sources=v.items.map(x=>x.title+' · '+x.state+' '+x.url);
 }
 if(cfg.plan){
  const f=local(cfg.plan),model=compare.load(f),plan=model.d,run=cfg.run?read(local(cfg.run)):null;
  const report=compare.evaluate(model,run);
  const modern=compare.appScores(model);
  if(modern&&inspected)need(JSON.stringify(model.researchGate)===JSON.stringify(inspected.researchGate),'交互原型须沿用本次检索');
  if(modern&&inspected)for(const id of ['A','B']){
   const approved=inspected.approvedScreens.find(x=>x.id===id);
   if(approved)need(plan.modern[id].frames.find(f=>f.role==='main').sha256===approved.sha256,'交互评分首屏与实际交付图不一致 '+id);
  }
  if(modern&&!data.visual.length)summary.push('App 现代感 · 按各版最低单屏记录，A '+modern.A+'/10，B '+modern.B+'/10。');
  if(chosen){
   const source=local(plan.prototype,path.dirname(f));
   need(design.sharedFiles?.some(n=>local(n,reviewDir)===source)&&cfg.interactionBase===selected,
    '交互原型应复用受检的 sharedFiles，interactionBase 须指向所选稿。')
  }
  pages.interaction=compare.render(model,run);views.push(['interaction','交互试用']);
  data.status=report.status;acceptance.push(...plan.acceptance);
  summary.push('交互 · '+(report.status==='verified'?plan.decision.why+' '+plan.decision.switchWhen:'实测未通过或未完成，仅供试用。'));
  if(report.status==='verified'){
   for(const t of plan.tasks)summary.push(t.title+'　'+report.runs.filter(r=>r.task===t.id).map(r=>r.id+' '+r.trace.map(op=>op.label).join(' → ')).join('　/　'))
  }
 }
 if(cfg.resources){
  const rec=icons.load(local(cfg.resources));
  pages.resources=icons.render(rec);views.push(['resources','素材与许可']);
  data.resources=rec.sites.map(s=>({name:s.name,full:s.full,items:s.items.map(x=>[x.need,x.status,x.href,x.difference||x.evidence]),license:s.license?.url,limit:s.limit}));
 }
 need(views.length,'请指定已完成的 review、references、plan 或 resources');
 return data
}
function build(data){
 return fs.readFileSync(path.join(__dirname,'../assets/studio.html'),'utf8').replace('/*UIPICKS_PROJECT*/null',()=>JSON.stringify(data).replace(/</g,'\\u003c'));
}
function main([cmd,file,out]){
 if(cmd==='doctor')return doctor();
 if(cmd==='example'){
  need(file,'请给出新的工作目录');
  const page=fs.readFileSync(path.join(__dirname,'../assets/reader.html'),'utf8');
  const {plan,app}=JSON.parse(page.match(/const \{plan:p,app,results:r\}=(.+);\n/)[1]);
  fs.mkdirSync(file);
  fs.writeFileSync(path.join(file,'plan.json'),JSON.stringify({...plan,prototype:'prototype.html'},null,2)+'\n',{flag:'wx'});
  fs.writeFileSync(path.join(file,'prototype.html'),app,{flag:'wx'});
  return {directory:file,next:'可修改两份示例源文件，换用真实任务时重新测试。'}
 }
 if(cmd==='start'){
  need(file&&text(out,'任务描述'),'用法 start 新目录 "要解决的问题"');
  fs.mkdirSync(file);fs.writeFileSync(path.join(file,'project.json'),JSON.stringify({title:out,goal:out,decision:'',limits:''},null,2)+'\n',{flag:'wx'});
  return {directory:file,next:'把本次任务资料放在同一目录，参照 references/studio.md 按需接入已有成果。'}
 }
 need(['build','check'].includes(cmd)&&file,'用法 doctor | example 新目录 | start 新目录 "目标" | check 项目.json | build 项目.json 评审.html');
 const project=load(file);
 if(cmd==='build'){
  need(out&&out.endsWith('.html'),'请给出新的 HTML 路径');
  fs.writeFileSync(out,build(project),{flag:'wx'})
 }
 return {views:project.views.map(x=>x[1]),interaction:project.status,selected:project.images.find(i=>i.selected)?.name,scope:'设计与来源判断需人工复核。'}
}
module.exports={load,build,doctor};
if(require.main===module)try{console.log(JSON.stringify(main(process.argv.slice(2)),null,2))}catch(e){console.error(e.message);process.exitCode=1}
