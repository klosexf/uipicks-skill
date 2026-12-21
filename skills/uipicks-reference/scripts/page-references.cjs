'use strict';
// Node 18+. Consume a checked research record and local assets. No fetch or installation.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {validateReport,validateCoverage}=require('./validate-report.cjs');
function ensure(ok,msg){if(!ok)throw new Error(msg)}
function string(s,label){ensure(typeof s==='string'&&s.trim(),label+' 不能为空');return s.trim()}
function url(s){
  const u=new URL(string(s,'链接'));
  ensure(/^https?:$/.test(u.protocol)&&!u.username&&!u.password,'仅接受无凭据的公开 HTTP(S) 链接');
  return u.href;
}
function rect(a,id) {
  ensure(Array.isArray(a)&&a.length===4&&a.every(Number.isFinite)&&a[0]>=0&&a[1]>=0&&a[2]>0&&a[3]>0&&a[0]+a[2]<=100&&a[1]+a[3]<=100,id+' 标注超出原图或格式不正确');
  return a;
}
function load(file){
  const root=fs.realpathSync(path.dirname(file));
  function local(name,format){
    ensure(typeof name==='string'&&!path.isAbsolute(name)&&format.test(name),'需要工作目录内的相对路径');
    const f=fs.realpathSync(path.resolve(root,name));
    ensure(f.startsWith(root+path.sep)&&format.test(f)&&fs.statSync(f).isFile(),'文件超出任务目录');
    return f;
  }
  function json(name){
    const p=local(name,/\.json$/i);
    ensure(fs.statSync(p).size<=8*1024*1024,'JSON 超出 8 MiB');
    return JSON.parse(fs.readFileSync(p,'utf8'));
  }
  const cfg=json(path.basename(file)),report=json(cfg.report);
  const profiles=cfg.catalog?json(cfg.catalog):null;
  const result=validateReport(report,{profiles,crossSite:!!profiles&&report.coverage?.rows?.some(r=>['core','adjacent'].includes(r.role))});
  if(profiles)result.errors.push(...validateCoverage(report,profiles).errors);
  const partial=cfg.scope==='sampled'&&report.coverage?.conclusion==='sampled'&&result.crossSite;
  if(partial){
    const depth=new Set(['unsearched','search-depth','compare-track','new-gallery','concentration']);
    result.errors=result.errors.filter(e=>!partial.problems.includes(e)||!depth.has(e.code));
  }
  ensure(!result.errors.length&&result.visualPool,'请先通过 --visual-pool 校验。'+(result.errors[0]?.message||'缺少核图记录'));
  const pool=result.visualPool,notes=new Set([...(report.scope.gaps||[]),report.scope.visualPool.shortfall].filter(Boolean));
  for(const w of result.warnings){
    if(w.code==='coverage-limited'){
      if(!report.scope.gaps?.length)notes.add('检索范围受限。'+report.scope.stopDetail);
    }else if(w.code==='below-target')notes.add('实际检索的来源少于三个。');
    else if(w.code==='original-limited')notes.add('部分作品的原始出处未核实，详见各图说明。');
    else notes.add(w.message);
  }
  if(result.crossSite?.supplements?.length)notes.add('站外补充图独立标注，未计入目录覆盖。');
  if(!profiles)notes.add('未提供来源快照，未核对目录覆盖范围。');
  if(result.crossSite?.status&&result.crossSite.status!=='ready')notes.add('跨站复核未完成，只作阶段性参考。');
  const candidates=new Map(report.candidates.map(c=>[c.id,c])),approved=new Map(report.recommendations.map(r=>[r.candidateId,r]));
  let researchGate;
  const images=[],seen=new Map(),targets=new Map();
  const hash=buf=>crypto.createHash('sha256').update(buf).digest('hex');
  function picture(row){
    const file=local(row.file,/\.(png|webp|jpe?g)$/i),buf=fs.readFileSync(file),digest=hash(buf);
    const ext=path.extname(file).slice(1).toLowerCase().replace('jpg','jpeg');
    const type=buf.subarray(0,8).toString('hex')==='89504e470d0a1a0a'?'png':
      buf.subarray(0,3).toString('hex')==='ffd8ff'?'jpeg':
      buf.subarray(0,4).toString()==='RIFF'&&buf.subarray(8,12).toString()==='WEBP'?'webp':'';
    ensure(type&&ext===type,row.file+' 图片格式不符');
    if(row.sha256!==undefined)ensure(row.sha256===digest,row.file+' 与留档摘要不符');
    if(!seen.has(digest)){seen.set(digest,images.length);images.push('data:image/'+type+';base64,'+buf.toString('base64'))}
    return seen.get(digest);
  }
  for(const row of cfg.targets||[]){
    const id=string(row.id,'目标稿件 id');
    ensure(!targets.has(id),'目标稿件重复');
    // Unmarked targets from earlier manifests are historical examples only.
    const role=row.role??'archive',image=picture(row);
    const captions={archive:'历史稿 · 未复审',input:'原始界面',design:'新稿 · 已复核整屏',draft:'本次预览 · 未完成整屏验收'};
    ensure(Object.hasOwn(captions,role),'目标稿件类型无效');
    if(role==='draft'){
      ensure(row.sha256,'预览稿需要绑定实际交付图片的 sha256');
      ensure(row.review==null,'预览稿不能附带通过凭据');
      notes.add('预览稿「'+string(row.title,'目标稿名称')+'」尚未完成整屏验收。'+string(row.limit,'预览限制'));
    }
    if(role==='design'){
      ensure(row.review,'新稿缺交付复核记录');
      const receipt=json(row.review);
      ensure(receipt.wholeScreen===1&&receipt.status==='ready'&&Array.isArray(receipt.approvedScreens)
        &&receipt.approvedScreens.some(s=>{
          const digest=hash(Buffer.from(images[image].split(',')[1],'base64'));
          if(row.variant)return s.id===row.variant&&row.variant!==id&&s.states?.some(v=>v.state===row.state&&v.sha256===digest);
          return s.id===id&&s.sha256===digest;
        }),
        '请复核这张新稿的完整画面，历史记录、未验收或已更换的图片不能标为新稿');
      ensure(receipt.researchGate,'旧凭据缺检索复核，请重新验收整屏');
      ensure(['deep','limited-by-user','non-app'].includes(receipt.researchGate.mode),'未知的检索复核类型');
      if(receipt.researchGate.mode!=='non-app'){
        ensure(cfg.designFile,'请关联本次设计评审原记录 designFile');
        const live=require('./check-design.cjs').checkDesign('--delivery',local(cfg.designFile,/\.json$/i));
        ensure(live.status==='ready'&&JSON.stringify(live.approvedScreens)===JSON.stringify(receipt.approvedScreens)
          &&JSON.stringify(live.researchGate)===JSON.stringify(receipt.researchGate),'设计记录或证据已变化，请重新验收');
        const current=require('./app-research.cjs').inspect({...cfg,research:cfg.report,profiles:cfg.catalog},root);
        ensure(JSON.stringify(current)===JSON.stringify(receipt.researchGate),'参考板与成稿检索复核不一致');
        researchGate=current;
      }
    }
    targets.set(id,{id,role,...(role==='design'&&row.variant?{variant:row.variant,state:row.state}:{}),caption:captions[role],title:string(row.title,'目标稿名称'),image});
  }
  const used=new Set(),usedPictures=new Set();
  ensure(Array.isArray(cfg.items)&&cfg.items.length,'至少选一张已核图的参考');
  const items=cfg.items.map((x,i)=>{
    const c=candidates.get(x.id),r=approved.get(x.id),k='第 '+(i+1)+' 张';
    ensure(c&&r&&c.decision==='recommend'&&c.visualReview?.level==='original',k+' 不是已放大核对的入选作品');
    const v=c.visualReview,ev=c.evidence.find(e=>e.kind==='image'&&e.id===x.imageId);
    ensure(ev&&c.displayEvidenceIds.includes(ev.id)&&[v.imageId,...(v.supportingImageIds||[])].includes(ev.id),k+' 图片证据不属于此作品或状态');
    ensure(!used.has(v.designKey),k+' 同款设计重复');
    used.add(v.designKey);
    const image=picture(x);
    if(researchGate?.mode==='deep')ensure(researchGate.images[x.id]===hash(fs.readFileSync(local(x.file,/\.(png|webp|jpe?g)$/i))),'参考板入选图与检索不一致');
    ensure(!usedPictures.has(image),k+' 与其他作品使用相同图片');usedPictures.add(image);
    const target=x.target==null?null:targets.get(x.target);
    if(x.target!=null)ensure(target&&target.image!==image,k+' 目标稿件不存在或与原图相同');
    if(targets.size&&!target)string(x.unmapped,k+' 未指定对照稿，请绑定目标或说明未采用的原因');
    ensure(Array.isArray(x.points)&&x.points.length,k+' 缺少具体标注');
    const points=x.points.map(p=>{
      ensure(!!target===(p.to!=null),k+' 需要成对标注，只有原图时省略 to');
      return {box:rect(p.box,k),to:target?rect(p.to,k):null,
        ...Object.fromEntries(['label','observe','apply','avoid','check'].map(key=>[key,string(p[key],k+' '+key)]))};
    });
    const track=x.track||r.track||'functional';
    ensure(['functional','aesthetic'].includes(track)&&(!r.track||track===r.track),k+' 筛选类型与记录不符');
    const ref=url(x.source||c.canonicalUrl);
    const verified=c.originalCheck?.status==='opened';
    const warnings=[...(r.unverified||[])];
    if(result.crossSite?.supplements?.some(s=>s.id===c.id))warnings.push('站外补充，未计入图库覆盖。');
    if(!target&&x.unmapped)warnings.push('仅展示参考原图。'+x.unmapped);
    if(!verified)warnings.push(c.originalCheck?.note||'原始出处未核实');
    return {id:c.id,title:string(x.title||c.title,k+' 名称'),kind:string(x.kind,k+' 画面类型'),track,
      state:string(x.state,k+' 画面状态'),url:ref,source:c.sourceId,image,target,points,
      imageUrl:/^https?:\/\//i.test(ev.location)?url(ev.location):null,limits:[...new Set(warnings)]};
  });
  for(const [id] of targets)ensure(items.some(x=>x.target?.id===id),'未使用的目标稿件 '+id+'，请核对是否忘了绑定');
  for(const x of items)ensure(![...targets.values()].some(t=>t.image===x.image),'原图不能同时充当对照稿');
  const counts=researchGate?.counts;
  if(counts)notes.add('统计限目录内，站外补充图另计。');
  const stats=counts?{viewed:counts.images,originals:counts.designs,qualified:counts.qualified,shown:items.length}:{viewed:pool.viewedDesigns,originals:pool.originalDesigns,qualified:pool.qualifiedDesigns,shown:items.length};
  const sources=(result.crossSite?.stats||[]).map(x=>({site:x.site,viewed:x.images,originals:x.originals,qualified:x.qualified,selected:x.selected}));
  const boardId=hash(JSON.stringify([cfg.title,cfg.goal,cfg.boundary,items,[...seen.keys()]]));
  return {boardId,researchGate,title:string(cfg.title,'标题'),goal:string(cfg.goal,'要解决的问题'),context:string(cfg.context,'检索范围和时间'),
    boundary:string(cfg.boundary,'须保留的条件'),items,images,stats,sources,notes:[...notes],
    stop:report.scope.stopDetail,challenge:report.challenge?.reason,excluded:string(cfg.excluded,'具体淘汰理由')};
}
function render(data){
  const html=fs.readFileSync(path.join(__dirname,'../assets/page-references.html'),'utf8');
  return html.replace('/*UIPICKS_PAGE_DATA*/null',()=>JSON.stringify(data).replace(/</g,'\\u003c'));
}
function main([cmd,input,out]){
  ensure(['check','build'].includes(cmd)&&input,'用法：check 参考.json 或 build 参考.json 页面参考.html');
  const data=load(input);
  if(cmd==='build'){
    ensure(typeof out==='string'&&/\.html$/i.test(out),'请指定新 HTML 文件');
    fs.writeFileSync(out,render(data),{flag:'wx'});
  }
  console.log(JSON.stringify({stats:data.stats,regions:data.items.reduce((a,x)=>a+x.points.length,0),notes:data.notes}));
}
module.exports={load,render};
if(require.main===module)try{main(process.argv.slice(2))}catch(e){console.error(e.message);process.exitCode=1}
