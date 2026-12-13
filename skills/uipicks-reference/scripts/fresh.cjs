'use strict';
// Phase receipts verify local dependencies, not the operator's browsing history.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {spawnSync}=require('node:child_process');
const {checkArtboards}=require('./check-artboards.cjs');
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const text=x=>typeof x==='string'&&!!x.trim();
const need=(x,t)=>{if(!x)throw Error(t)};
const unique=a=>new Set(a).size===a.length;
const stages=['start','references','select','seal'];
function run(phase,filename,design){
  const base=path.dirname(path.resolve(filename)),loc=f=>path.resolve(base,f);
  const json=f=>JSON.parse(fs.readFileSync(f,'utf8'));
  const f=json(filename);
  const add=['verify','delivery'].includes(phase)?false:true;
  const end=phase==='verify'?2:phase==='delivery'?3:stages.indexOf(phase);
  need(end>=0,'阶段须为 start / references / select / seal');
  const files=new Set();
  function proof(name){
    need(text(name),'缺文件路径');
    const p=loc(name);need(fs.statSync(p).size&&fs.statSync(p).isFile(),'文件为空 '+name);
    files.add(p);return hash(fs.readFileSync(p));
  }
  function png(name){
    const h=proof(name),b=fs.readFileSync(loc(name));
    need(b.length>32&&b.toString('hex',0,8)==='89504e470d0a1a0a'&&b.toString('ascii',12,16)==='IHDR','缺真实 PNG '+name);
    return [h,b.readUInt32BE(16),b.readUInt32BE(20)];
  }
  function reference(name){
    const sha=proof(name),b=fs.readFileSync(loc(name));
    const type=b.toString('ascii',0,4);
    const supported=b.toString('hex',0,8)==='89504e470d0a1a0a'&&b.toString('ascii',12,16)==='IHDR'||
      b.toString('hex',0,3)==='ffd8ff'||type==='RIFF'&&b.toString('ascii',8,12)==='WEBP'||
      type==='GIF8'||b.toString('ascii',4,12)==='ftypavif';
    need(b.length>32&&supported,'原图文件无法识别 '+name);
    return sha;
  }
  const receipt=k=>filename+'.'+k+'.json';
  function empty(folder){
    need(text(folder)&&loc(folder)!==base,'指定独立目录');
    const p=loc(folder);
    need(!fs.existsSync(p)||!fs.readdirSync(p).length,'应为空目录 '+folder+'，另建一次干净的探索');
  }
  let chain='';const done=[];
  function commit(index,values){
    const name=stages[index],file=receipt(name);
    chain=hash(JSON.stringify([name,chain,values]));
    if(add&&index===end){
      if(fs.existsSync(file))need(json(file).digest===chain,'本阶段已冻结，变更请新建一轮');
      else fs.writeFileSync(file,JSON.stringify({phase:name,digest:chain,checkedAt:new Date().toISOString()},null,2),{flag:'wx'});
    }
    need(fs.existsSync(file)&&json(file).digest===chain,'前置阶段缺失或证据发生变化 '+name);
    done.push(name);
  }
  const result=()=>({status:'ready',phases:done,digest:chain});
  const dims=json(loc(f.baseline)),brief=json(loc(f.brief));
  const errs=checkArtboards(dims,'before',path.dirname(loc(f.baseline)));
  need(!errs.length,errs.join('。'));
  need(text(brief.task)&&Array.isArray(brief.functions)&&brief.functions.length&&brief.functions.every(text),'缺需求与功能');
  need(Array.isArray(f.variants)&&f.variants.length&&unique(f.variants)&&f.variants.every(id=>text(id)&&dims.artboards.some(b=>b.variant===id)),'方案与画板不匹配');
  need(f.variants.length===3||text(brief.userCountReason),'默认六选三，其他数量须注明用户指定的原因');
  need(loc(f.sketchDir)!==loc(f.outputDir),'草图与成稿须独立');
  if(add&&end<2){empty(f.sketchDir);empty(f.outputDir)}
  if(add&&end===2)empty(f.outputDir);
  commit(0,[proof(f.brief),proof(f.baseline),f.sketchDir,f.outputDir,f.variants,!!f.hasPrevious]);
  if(!end)return result();
  const report=json(loc(f.research));
  if(phase==='references'){
    const p=spawnSync(process.execPath,[path.join(__dirname,'validate-report.cjs'),loc(f.research),'--coverage',loc(f.profiles),'--design-preflight'],{encoding:'utf8'});
    const x=JSON.parse(p.stdout);
    need(p.status===0&&x.status==='ready','先补查或修正检索 '+JSON.stringify(x.crossSite?.next?.slice(0,5)||x.errors.slice(0,5)));
  }
  need(report.designBasis?.style?.mode==='explore'&&report.designBasis?.icons?.sourceId!=='project','fresh 不能沿用项目风格或图标');
  const picks=new Map(report.recommendations.map(r=>[r.candidateId,r]));
  need(f.images&&Object.keys(f.images).length===picks.size&&picks.size>0,'每张入选图都要有本地证据');
  const refs=Array.from(picks.keys(),id=>[id,reference(f.images[id])]);
  need(unique(refs.map(t=>t[1])),'入选图内容重复');
  commit(1,[proof(f.research),proof(f.profiles),refs]);
  if(end===1)return result();
  const inside=(file,root)=>fs.realpathSync(loc(file)).startsWith(fs.realpathSync(loc(root))+path.sep);
  const plans=json(loc(f.options));
  need(Array.isArray(plans)&&plans.length>=6&&unique(plans.map(c=>c.id)),'至少六种独立构图');
  const chosen=plans.filter(c=>c.variant);
  need(chosen.length===f.variants.length&&f.variants.every(id=>chosen.some(c=>c.variant===id)),'每稿须独立选中一份草图');
  const shapes=[],thumbs=[],sizes=new Map();
  for(const c of plans){
    need([c.id,c.focus,c.structure,c.action,c.reason,c.without].every(text),'写明重心、布局、操作路径、取舍与移除参考后的差异 '+c.id);
    need(inside(c.image,f.sketchDir),'草图须放入本轮草图目录');
    const [sha,w,h]=png(c.image);
    if(c.variant)sizes.set(c.variant,[w,h]);
    need(dims.artboards.some(b=>(!c.variant||b.variant===c.variant)&&b.target.width===w&&b.target.height===h),'草图须用原尺寸 '+c.id);
    need(!refs.some(([,h])=>h===sha),'不能用参考原图代替草图');
    thumbs.push(sha);shapes.push([c.focus,c.structure,c.action].map(x=>x.trim().toLowerCase()));
    for(const track of ['functional','aesthetic']){
      const ref=c[track];
      need(picks.get(ref?.id)?.track===track&&text(ref.change),c.id+' 需分别关联功能与审美入选图及可见变化');
    }
  }
  need(unique(thumbs),'禁止重复草图');
  // Two attempts for one scene can keep the same intent and action. Compare
  // the three selected routes separately using spatial evidence.
  for(const [i,a] of shapes.entries())for(const b of shapes.slice(i+1))
    need(a.filter((x,j)=>x!==b[j]).length>=2||(f.variants.length===3&&a[1]!==b[1]),'草图近似，须探索不同空间关系');
  const selection=[proof(f.options),thumbs];
  if(f.material){
    selection.push(proof(f.material));
    const problems=require('./materials.cjs').validate(json(loc(f.material)),f.variants,report,chosen);
    need(!problems.length,problems.join('。'));
    if(design)need(text(design.material)&&loc(design.material)===loc(f.material),'评审与选稿应使用同一份质感计划');
  }else {
    // Preserve old, already sealed chains without accepting new, unplanned selections.
    need(fs.existsSync(receipt('select'))&&!design?.material,'选稿前须补 material 质感计划');
  }
  if(f.variants.length===3)require('./three-layouts.cjs').plan(plans,f.variants,brief.functions,sizes);
  commit(2,selection);
  if(design){
    need(loc(design.baseline)===loc(f.baseline)&&loc(design.research)===loc(f.research)&&loc(design.profiles)===loc(f.profiles)&&JSON.stringify(design.variants)===JSON.stringify(f.variants),'探索记录与设计评审不一致');
    need(inside(design.master.screen,f.outputDir)&&refs.every(([id])=>design.references.some(x=>loc(x.image)===loc(f.images[id]))),'母稿或原图未与探索记录关联');
  }
  if(end===2)return result();
  need(fs.existsSync(loc(f.review)+'.master.json'),'先验收母稿');
  const review=json(loc(f.review));
  need(review.mode==='fresh'&&loc(review.fresh)===path.resolve(filename),'冻结须绑定本次从零评审');
  const masterReceipt=json(loc(f.review)+'.master.json');
  if(phase==='seal'){
    const check=require('./check-design.cjs').checkDesign;
    // Recompute without writing a new master receipt.
    const result=check('--verify-master',loc(f.review));
    need(result.status==='ready'&&text(masterReceipt.fingerprint),'请重新验收母稿 '+result.errors.join('。'));
  }
  const final=f.variants.map(id=>{
    const p=f.finals[id],c=chosen.find(c=>c.variant===id);
    need(p?.option===c.id&&inside(p.image,f.outputDir)&&text(p.visible),'缺草图到实稿的落点 '+id);
    const [sha,w,h]=png(p.image);
    need(!thumbs.includes(sha)&&!refs.some(([,h])=>h===sha),'草图或参考图不可直接充当正式稿');
    need(dims.artboards.some(b=>b.variant===id&&b.target.width*p.scale===w&&b.target.height*p.scale===h),'成稿尺寸不符 '+id);
    if(id===review.master.id)need(loc(p.image)===loc(review.master.screen),'母稿不一致');
    if(design)need(design.delivery.screens.some(s=>s.id===id&&loc(s.screen)===loc(p.image)),'提交的成稿非冻结版 '+id);
    return [id,p,sha,w,h];
  });
  need(unique(final.map(t=>t[2])),'成稿重复');
  commit(3,[proof(f.review+'.master.json'),final]);
  if(phase==='delivery'&&f.hasPrevious){
    const rows=json(loc(f.comparison)),previous=new Map();
    need(Array.isArray(rows)&&rows.length===final.length,'每个方向须有且只有一条旧稿对照');
    for(const [id,p,sha,w,h] of final){
      const row=rows.find(v=>v.id===id);
      need(row?.verdict==='different'&&text(row.before)&&text(row.after)&&text(row.cost),'与旧稿同构或未核对，退回构图探索 '+id);
      const [old,ow,oh]=png(row.previous);
      need(!final.some(t=>t[2]===old)&&!inside(row.previous,f.outputDir)&&ow*p.scale===w*row.scale&&oh*p.scale===h*row.scale,'须同尺寸对照且不能复用任一新稿 '+id);
      previous.set(id,old);
      need(row.digest===chain,'对照须基于最后冻结版 '+id);
      need(row.against&&Object.keys(row.against).length===final.length&&final.every(([key])=>text(row.against[key])),'逐一列出与全部旧稿的差异 '+id);
    }
    need(unique([...previous.values()]),'重复使用同一张旧稿');
  }
  return result();
}
module.exports={run};
if(require.main===module){
  try{
    const [phase,file]=process.argv.slice(2);
    need(stages.includes(phase)&&file,'用法 node scripts/fresh.cjs start|references|select|seal 探索.json');
    console.log(JSON.stringify(run(phase,file),null,2));
  }catch(e){console.error(e.message);process.exitCode=1}
}
