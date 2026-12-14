'use strict';
// Check traceability, not visual taste. Only --master writes a local receipt.
const fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const {spawnSync}=require('node:child_process');
const {checkArtboards,compareManifest}=require('./check-artboards.cjs');
const text=x=>typeof x==='string' && x.trim().length>0;
const digest=x=>createHash('sha256').update(x).digest('hex');
const phases=['--master','--delivery','--verify-master'];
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
    fs.writeFileSync(tmp,JSON.stringify({fingerprint,benchmark:!!critique,checkedAt:new Date().toISOString()},null,2),{flag:'wx'});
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
      if(id!==pre.id)platform.check(r,before,screen,file,need,unverified);
      else if(before.profile)need(screen.platformCheck?.report===pre.platformCheck?.report,'母稿平台记录不一致');
      if(id!==pre.id)compare(screen,false);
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
  return {status:errors.length?'invalid':unverified.length?'limited':'ready',errors,unverified,
    layoutPairs,materials:r.mode==='revision'?'revision':r.material?'planned':'no-plan',
    scope:'只校验关联和记录。实图、操作真实性及偏好须独立复核。'};
}
module.exports={checkDesign};
if(require.main===module){
  try{
    const result=checkDesign(...process.argv.slice(2));
    console.log(JSON.stringify(result,null,2));
    if(result.status!=='ready')process.exitCode=result.status==='limited'?2:1;
  }catch(e){console.error(e.message);process.exitCode=1}
}
