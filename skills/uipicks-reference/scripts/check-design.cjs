'use strict';
// Check traceability, not visual taste. Only --master writes a local receipt.
const fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const {spawnSync}=require('node:child_process');
const {checkArtboards,compareManifest}=require('./check-artboards.cjs');
const text=x=>typeof x==='string' && x.trim().length>0;
const digest=x=>createHash('sha256').update(x).digest('hex');
const phases=['--master','--delivery','--verify-master'];
// Human visual judgement, bound to the images the reviewer actually saw.
function appSurface(platform){
  return /ios|iphone|ipad|android|harmonyos|watchos|macos|mobile|(?:^|[^a-z])app(?:$|[^a-z])|手机客户端|移动端|应用界面|手机|安卓|鸿蒙|平板/i.test(platform||'');
}
function checkModern(review,root,expected={}){
  const requireVisual=(ok,msg)=>{if(!ok)throw Error('App 现代感 · '+msg)};
  requireVisual(text(review?.reviewer)&&text(review?.comparison)&&Array.isArray(review.frames),'缺少裸屏评审人、同类实图对照或逐屏记录');
  const dir=fs.realpathSync(root),seen=new Set(),roles=new Set();
  const files=review.inventory;
  requireVisual(Array.isArray(files)&&files.length>=2&&files.every(text)&&new Set(files).size===files.length,'评审前须列出要交付和核对的全部原图文件');
  const pending=new Set(files);
  for(const item of review.frames){
    requireVisual(text(item?.file)&&text(item.state)&&text(item.first)&&text(item.reason),'写明文件、状态、第一眼与具体差距');
    requireVisual(['main','key','extra'].includes(item.role)&&(!roles.has(item.role)||item.role==='extra'),'重复或未知的画面角色');
    requireVisual(pending.delete(item.file),'未列入清单或重复评分 '+item.file);
    const file=fs.realpathSync(path.resolve(dir,item.file));
    requireVisual(file.startsWith(dir+path.sep)&&!path.isAbsolute(item.file),'画面须在任务目录内');
    const bytes=fs.readFileSync(file);
    const hash=digest(bytes);
    requireVisual(bytes.length>=33&&bytes.toString('hex',0,8)==='89504e470d0a1a0a'&&hash===item.sha256&&!seen.has(hash),item.file+' 缺原图、重复或已换图，须重新盲评');
    if(expected[item.role])requireVisual(file===fs.realpathSync(path.resolve(dir,expected[item.role])),'评分与实际交付图不一致');
    roles.add(item.role);seen.add(hash);
    const scores=[item.score];
    if(review.independent!==undefined||item.independentScore!==undefined){
      requireVisual(text(review.independent)&&review.independent!==review.reviewer,'缺独立评审人');
      scores.push(item.independentScore);
    }
    requireVisual(item.veto!==true,'评审已否决 '+item.file);
    for(const score of scores)requireVisual(Number.isFinite(score)&&score>=9&&score<=10,item.file+' 评分缺失或未达 9/10，打回重做，不允许取整或平均');
  }
  requireVisual(!pending.size,'清单有漏评画面 '+[...pending].join('、'));
  requireVisual(roles.has('main')&&roles.has('key'),'首屏和关键操作状态都要单独打分');
  require('./blind-review.cjs').inspect(review,dir);
  return Math.min(...review.frames.flatMap(x=>[x.score,x.independentScore??10]));
}
function checkDesign(stage,filename){
  if(!phases.includes(stage)||!text(filename))throw Error('用法：node check-design.cjs --master|--delivery 评审.json');
  const dir=path.dirname(path.resolve(filename)), file=f=>path.resolve(dir,f);
  const read=f=>JSON.parse(fs.readFileSync(file(f),'utf8'));
  const r=JSON.parse(fs.readFileSync(filename,'utf8')),errors=[],unverified=[];
  const need=(ok,label)=>{if(!ok)errors.push(label)};
  const proof=(f,label)=>{
    if(!text(f)|| !fs.existsSync(file(f))||!fs.statSync(file(f)).isFile()||!fs.statSync(file(f)).size){errors.push(label+' 缺本地证据');return '';}
    return digest(fs.readFileSync(file(f)));
  };
  const pre=r.master, wanted=r.variants;
  need(text(r.task)&&text(r.platform)&&['revision','open','fresh'].includes(r.mode),'缺少任务、平台或模式');
  need(Array.isArray(wanted)&&wanted.every(text)&&new Set(wanted).size===wanted.length&&wanted.includes(pre.id),'方案 ID 应唯一且包含母稿');
  const before=read(r.baseline);
  errors.push(...checkArtboards(before,'before',path.dirname(file(r.baseline))));
  for(const id of wanted)need(before.artboards.some(b=>b.variant===id),'原画板未指定 variant '+id);
  for (const b of before.artboards)need(wanted.includes(b.variant),'原画板有未声明的方案 '+b.id);
  const hashes=[proof(r.baseline,'基线'),proof(r.guide,'项目规则'),proof(pre.screen,'母稿'),proof(pre.stateScreen,'母稿关键状态')];
  let layoutPlan;
  const layoutChecks=require('./three-layouts.cjs');
  if(wanted.length===3){
    try{
      layoutPlan=layoutChecks.loadPlan(r,dir,before);
      if(r.mode!=='fresh')hashes.push(...layoutPlan.hashes);
    }catch(e){errors.push('三稿选稿未通过 '+e.message)}
  }
  need(hashes[2]!==hashes[3],'关键状态或压力测试必须另附图');
  if(hashes[2]){
    const matched=before.artboards.some(b=>b.variant===pre.id&&
      !checkArtboards({artboards:[{...b,output:{...b.target,scale:pre.scale??1,png:file(pre.screen)}}]},'delivery',path.dirname(file(r.baseline))).length);
    need(matched,'母稿 PNG 必须对应原画板与导出倍率');
  }
  for(const f of r.sharedFiles||[])hashes.push(proof(f,'共用文件 '+f));
  if(r.mode==='fresh'){
    try{
      need(path.dirname(file(r.fresh))===dir,'探索与评审记录须同目录');
      const f=read(r.fresh);
      if(stage==='--delivery')need(file(f.review)===path.resolve(filename),'探索记录应绑定本次评审');
      const check=require('./fresh.cjs').run(stage==='--delivery'?'delivery':'verify',file(r.fresh),r);
      hashes.push(stage==='--master'?check.digest:read(r.fresh+'.select.json').digest);
    }catch(e){errors.push('探索未通过 '+e.message)}
  }
  if(r.mode==='open'||r.mode==='fresh'){
    const p=spawnSync(process.execPath,[path.join(__dirname,'validate-report.cjs'),file(r.research),'--coverage',file(r.profiles),'--design-preflight'],{encoding:'utf8'});
    if(p.status!==0){
      let detail=p.stdout.slice(0,640);
      try{
        const gate=JSON.parse(p.stdout);
        if(gate.status==='retry'||gate.status==='limited')detail=gate.status+' '+gate.crossSite.next.slice(0,6).map(v=>[v.id,v.action].filter(Boolean).join(' ')).join('。');
      }catch{/* retain the raw diagnostic */}
      need(false,'请先通过市场检索预检 '+detail);
    }
    hashes.push(proof(r.research,'检索记录'),proof(r.profiles,'快照'));
    if(r.material){
      hashes.push(proof(r.material,'质感计划'));
      const plan=read(r.material);
      if(r.mode==='open'){
        errors.push(...require('./materials.cjs').validate(plan,wanted,read(r.research)));
        for(const item of plan.variants||[])need(r.references?.some(x=>x.candidateId===item.ref),item.id+' 对标图未绑定质感计划的 candidateId');
      }
      need(text(pre.materialReview),'母稿缺实际画面与质感计划的对照');
    }else if(stage==='--master')need(false,'新探索或开放出图须先提供 material 质感计划');
  } else need(text(r.scopeReason),'说明已有方向或限定资料的范围');
  need(r.references?.length>0,'缺对标原图');
  for(const item of r.references||[]){
    hashes.push(proof(item.image,'对标原图'));
    need(text(item.source)&&text(item.region)&&text(item.takeaway),'对标须记录来源、区域和取舍');
  }
  const visual=(v,id)=>{
    for(const name of ['balance','rhythm','color','type']){
      const x=v?.[name];
      need(['更好','相当','退步'].includes(x?.result)&&text(x?.observation),id+' 缺视觉对标 '+name);
      if(x?.result==='退步')need(x.critical===false&&text(x.tradeoff),id+' 须修复关键退步或解释非关键代价 '+name);
    }
  };
  visual(pre.visual,pre.id);
  // Old receipts keep their original fingerprint. Every new open/fresh master is checked.
  const receipt=filename+'.master.json';
  // Old receipts can be replayed, but cannot certify a new recommendation.
  const full=stage==='--master'||!fs.existsSync(receipt)||JSON.parse(fs.readFileSync(receipt,'utf8')).wholeScreen===1;
  const approvedScreens=[];
  const app=r.surface==='app'||appSurface(r.platform)||appSurface(before.platform);
  let researchGate={mode:'non-app'};
  if(app||pre.modern||r.delivery?.screens?.some(s=>s.modern)){
    try{
      researchGate=require('./app-research.cjs').inspect(r,dir);
      hashes.push(digest(JSON.stringify(researchGate)));
      if(researchGate.mode==='deep'){
        for(const [id,sha] of Object.entries(researchGate.images)){
          const ref=r.references.find(x=>x.candidateId===id);
          need(ref&&proof(ref.image,id)===sha,'检索入选图未绑定或已更换 '+id);
        }
      }
    }catch(err){need(false,err.message)}
  }
  const modernScores={};
  const fullScreen=(s,freeze)=>{
    if(app||s.modern){
      try{
        need(text(s.stateScreen),s.id+' 缺 App 关键状态图');
        modernScores[s.id]=checkModern(s.modern,dir,{main:s.screen,key:s.stateScreen});
      }catch(err){need(false,s.id+' '+err.message)}
    }
    if(!full)return;
    const a=s.wholeScreen||{},id=s.id;
    const refs=(r.references||[]).filter(x=>text(a.ref)&&x.candidateId===a.ref);
    const ref=refs[0];
    const complete=refs.length===1&&ref.extent==='screen'&&text(ref.state)&&text(ref.platform)
      &&(ref.kind==='product'||(r.mode==='revision'&&ref.kind==='approved'&&text(ref.approval)));
    need(complete,id+' 缺同任务完整产品画面或已确认母版，局部素材不能承担整屏对标');
    need(['match','firstLook','choice'].every(k=>text(a[k]))&&a.pass===true,id+' 须说明任务匹配、裸屏第一眼及整屏取舍，未通过先返工');
    if(r.mode!=='revision'&&s.benchmark)need(a.ref===s.benchmark.product,id+' 任务对标与整屏来源不一致');
    const newer=proof(s.screen,'整屏成稿');
    if(complete)need(proof(ref.image,'整屏参照')!==newer,id+' 不能用本次成稿对标自己');
    if(a.trial||r.appearanceChange===true){
      const trial=proof(a.trial,id+' 视觉重做须保留同内容、同尺寸的另一版完整试排');
      if(trial&&newer){
        const dimensions=f=>{
          const b=fs.readFileSync(file(f));
          return b.length>=33&&b.toString('hex',0,8)==='89504e470d0a1a0a'&&b.toString('ascii',12,16)==='IHDR'&&b.toString('hex',16,24);
        };
        need(trial!==newer&&trial!==hashes[3]&&dimensions(a.trial)&&dimensions(a.trial)===dimensions(s.screen),
          id+' 试排须独立于成稿和压力图，且 PNG 尺寸相同');
        if(freeze)hashes.push(trial);
      }
    }
    approvedScreens.push({id,sha256:newer,...(s.modern?.frames&&Array.isArray(s.modern.frames)?{
      states:s.modern.frames.filter(v=>v.role!=='main').map(v=>({state:v.state,sha256:v.sha256}))
    }:{})});
  };
  fullScreen(pre,true);
  const critique=r.mode!=='revision'&&(stage==='--master'||r.industry||!fs.existsSync(receipt)||JSON.parse(fs.readFileSync(receipt,'utf8')).benchmark);
  const compare=(s,freeze)=>{
    if(!critique)return;
    const img=f=>{
      const hash=proof(f,'返工图');
      if(!hash)return;
      const data=fs.readFileSync(file(f));
      if(data.length<24||data.toString('hex',0,8)!=='89504e470d0a1a0a')return;
      if(freeze&&f===s.benchmark?.before)hashes.push(hash);
      return {hash,size:data.toString('hex',16,24)};
    };
    if(r.material)require('./critique.cjs').inspect(r,s,read(r.material),read(r.research),img,need);
  };
  const platform=require('./platform.cjs');
  platform.check(r,before,pre,file,need,unverified,hashes);
  compare(pre,true);
  for(const k of ['first','second','gap','adjustment','recheck'])need(text(pre[k]),'母稿缺 '+k);
  need(pre.verdict==='通过'&&Array.isArray(pre.blockers)&&!pre.blockers.length,'母稿仍有阻塞问题');
  const {delivery,...frozen}=r;
  if(stage==='--delivery')need(file(r.baseline)!==file(delivery.boards),'不能用成稿覆盖原画板清单');
  const fingerprint=digest(JSON.stringify({frozen,hashes}));
  if(stage==='--master'&&!errors.length&&!unverified.length){
    if(delivery?.screens?.length)throw Error('先独立验收母稿，再填写交付记录');
    const tmp=receipt+'.'+process.pid+'.tmp';
    fs.writeFileSync(tmp,JSON.stringify({fingerprint,benchmark:!!critique,wholeScreen:1,checkedAt:new Date().toISOString()},null,2),{flag:'wx'});
    fs.renameSync(tmp,receipt);
  }
  if(stage==='--verify-master')need(fs.existsSync(receipt)&&JSON.parse(fs.readFileSync(receipt,'utf8')).fingerprint===fingerprint,'母稿或基线有变化');
  let layoutPairs;
  if(stage==='--delivery'){
    need(fs.existsSync(receipt)&&JSON.parse(fs.readFileSync(receipt,'utf8')).fingerprint===fingerprint,'母稿或基线变化，须重新验收母稿');
    const boards=read(delivery.boards);
    errors.push(...checkArtboards(boards,'delivery',path.dirname(file(delivery.boards))),...compareManifest(before,boards));
    const seen=new Set(),outputs=new Set();
    for(const screen of delivery.screens){
      const id=screen.id;
      need(wanted.includes(id)&&!seen.has(id),'未知或重复稿件 '+id);
      seen.add(id);
      const list=boards.artboards.filter(b=>b.variant===id);
      need(list.length&&list.every(b=>b.content?.reachable===true&&b.content?.firstVisible===true&&text(b.content?.checked)),id+' 缺首屏或滚动可达检查');
      need(text(screen.difference)&&text(screen.iconReview)&&text(screen.action)&&screen.verdict==='通过',id+' 逐稿复核未通过');
      if(r.material&&r.mode!=='revision')need(text(screen.materialReview),id+' 缺实际质感差异与降级复核');
      visual(screen.visual,id);
      if(id===pre.id&&app){
        need(!screen.modern||JSON.stringify(screen.modern)===JSON.stringify(pre.modern),'母稿现代感记录已变化');
        need(!screen.stateScreen||screen.stateScreen===pre.stateScreen,'母稿关键状态已变化');
      }
      if(id!==pre.id)platform.check(r,before,screen,file,need,unverified);
      else if(before.profile)need(screen.platformCheck?.report===pre.platformCheck?.report,'母稿平台记录不一致');
      if(id!==pre.id){compare(screen,false);fullScreen(screen,false)}
      else if(full&&screen.wholeScreen)need(JSON.stringify(screen.wholeScreen)===JSON.stringify(pre.wholeScreen),'母稿整屏复核记录不一致');
      else if(critique&&screen.benchmark)need(JSON.stringify(screen.benchmark)===JSON.stringify(pre.benchmark),'母稿对照记录不一致');
      const sha=proof(screen.screen,id+' 截图');
      need(!outputs.has(sha),'不同构图不能交付相同的 PNG '+id);
      outputs.add(sha);
      if(id===pre.id)need(sha===hashes[2],'母稿与正式输出不符');
      need(list.some(b=>b.output?.png&&path.resolve(path.dirname(file(delivery.boards)),b.output.png)===file(screen.screen)),id+' 截图未对应画板');
      if(/ios|iphone|ipad/i.test(r.platform)){
        const ios=screen.ios;
        need(text(ios?.environment)&&text(ios?.textScale),id+' 缺 iOS 运行环境或字体档位');
        for(const k of ['sheet','bottom','text','icons']){
          const x=ios?.[k];
          need(['通过','不适用','未核验'].includes(x?.result)&&text(x?.operation),id+' 缺少或失败 '+k);
          if(x?.result==='通过')proof(x.evidence,id+' '+k);
          if(x?.result==='未核验')unverified.push(id+' '+k);
        }
      }
    }
    for(const id of wanted)need(seen.has(id),'漏验 '+id);
    if(layoutPlan){
      try{
        for(const v of layoutPlan.rows){
          const s=delivery.screens.find(x=>x.id===v.id);
          need(boards.artboards.some(b=>b.variant===v.id&&b.output?.png&&file(s.screen)===path.resolve(path.dirname(file(delivery.boards)),b.output.png)&&b.target.width===v.size[0]&&b.target.height===v.size[1]),v.id+' 成稿与选稿尺寸不一致');
        }
        layoutPairs=layoutChecks.delivery(layoutPlan,delivery);
      }catch(e){errors.push('三稿复看未通过 '+e.message)}
    }
  }
  return {modernScores,status:errors.length?'invalid':unverified.length?'limited':'ready',errors,unverified,
    ...(full&&stage==='--delivery'&&!errors.length?{wholeScreen:1,approvedScreens,researchGate}:{}),
    layoutPairs,materials:r.mode==='revision'?'revision':r.material?'planned':'no-plan',
    scope:'只校验关联和记录。实图、操作真实性及偏好须独立复核。'};
}
module.exports={checkDesign,checkModern,appSurface};
if(require.main===module){
  try{
    const result=checkDesign(...process.argv.slice(2));
    console.log(JSON.stringify(result,null,2));
    if(result.status!=='ready')process.exitCode=result.status==='limited'?2:1;
  }catch(e){console.error(e.message);process.exitCode=1}
}
