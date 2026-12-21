'use strict';
// Cross-check the independent review against this task, without trusting a saved count.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {validateTask}=require('./validate-report.cjs');
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const text=s=>typeof s==='string'&&!!s.trim();
function need(ok,reason){if(!ok)throw Error('App 检索复核：'+reason)}
function inspect(record,dir){
  const root=fs.realpathSync(dir);
  function read(name){
    need(text(name)&&!path.isAbsolute(name)&&name.endsWith('.json'),'请提供任务内 research、profiles 和 researchAudit 文件');
    const file=fs.realpathSync(path.resolve(root,name));
    need(file.startsWith(root+path.sep)&&fs.statSync(file).size<=8*1024*1024,'记录路径或大小不合规');
    const bytes=fs.readFileSync(file);
    return [JSON.parse(bytes),sha(bytes)];
  }
  const limit=record.userScope;
  if(limit!=null){
    need(!record.mode||record.mode==='revision','开放探索不能缩减检索');
    need(['local','replica','sources'].includes(limit.kind)&&text(limit.quote)&&text(limit.request)&&
      limit.request.includes(limit.quote)&&text(limit.keep)&&text(limit.change),'限定任务须逐字引用用户要求，注明保留区和改动边界');
    need(limit.kind!=='local'||record.appearanceChange===false,'整屏视觉变化不能按局部微调处理');
    need(limit.kind!=='sources'||(Array.isArray(limit.sources)&&limit.sources.length&&limit.sources.every(text)),'缺少用户限定来源');
    return {mode:'limited-by-user',kind:limit.kind,scopeSha256:sha(JSON.stringify(limit))};
  }
  const [report,reportSha256]=read(record.research),[profiles,profilesSha256]=read(record.profiles);
  const result=validateTask(report,profiles,{designPreflight:true});
  const errors=result.errors;
  need(!errors.length&&result.crossSite?.status==='ready',errors.slice(0,5).map(e=>e.message).join('。')||'需补查');
  const cross=result.crossSite,selected=report.recommendations.map(r=>r.candidateId);
  need(selected.length>=4&&selected.length<=8&&result.designPreflight.shortlistedDesigns===selected.length,'需精选 4 至 8 个有原始出处的设计');
  const seen=new Set(),images=Object.create(null);
  for(const c of report.candidates){
    const v=c.visualReview;
    if(!v)continue;
    const ev=c.evidence.find(x=>x.id===v.imageId);
    need(/^[a-f0-9]{64}$/.test(ev.sha256)&&!seen.has(ev.sha256),'原图或初看证据缺摘要或内容重复 '+c.id);
    seen.add(ev.sha256);
    if(selected.includes(c.id))images[c.id]=ev.sha256;
  }
  const [audit,auditSha256]=read(record.researchAudit);
  need(audit.reportSha256===reportSha256&&audit.profilesSha256===profilesSha256,'检索记录或目录与独立复核不符');
  need(audit.verdict==='pass'&&text(audit.reviewer)&&text(audit.author)&&audit.reviewer.trim()!==audit.author.trim()&&
    ['sources','deduplication','relevance','limits'].every(k=>text(audit[k])),'须由独立评审说明来源、去重、相关性及限制并通过');
  for(const t of ['functional','aesthetic']){
    const pair=audit[t];
    need(cross.selected[t].includes(pair?.chosen)&&cross.tracks[t].includes(pair?.alternative)&&
      !selected.includes(pair.alternative)&&text(pair.reason),'缺少同路入选与落选对比 '+t);
  }
  return {mode:'deep',reportSha256,profilesSha256,auditSha256,counts:cross.counts,images};
}
module.exports={inspect};
