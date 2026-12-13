'use strict';
// Offline starting points only. No crawling, scoring beauty or implicit project history.
const fs = require('node:fs');
const library = require('../references/materials.json');
const byId = new Map(library.map(x => [x.id, x]));
const axes = ['hero', 'space', 'type', 'surface'];
const terms = Object.fromEntries(axes.map(k => [k, [...new Set(library.map(x => x.axes[k]))]]));
const tasks = [...new Set(library.flatMap(x => x.tasks))];
const distance = (a,b) => axes.filter(k => a[k] !== b[k]).length;
const text = x => typeof x === 'string' && x.trim().length > 0;
function suggest(goals, recent = [], exclude = []) {
  if (!goals.length || goals.some(g => !tasks.includes(g))) throw Error('请选择任务词 '+tasks.join('、'));
  if ([...recent,...exclude].some(id => !byId.has(id))) throw Error('未知历史或排除项，先用 list 查看 ID');
  const prior = recent.map(id => byId.get(id).axes);
  const matches = library.filter(x => !exclude.includes(x.id) && goals.some(g => x.tasks.includes(g)));
  const selected = [];
  while (matches.length) {
    const score = x => [
      +x.tasks.includes(goals[0]), goals.filter(g => x.tasks.includes(g)).length,
      +!prior.some(a => distance(a,x.axes)<2),
      +x.primary.includes(goals[0]),
      Math.min(4,...selected.map(y => distance(x.axes,y.axes))),
      Math.min(4,...prior.map(a => distance(x.axes,a)))
    ];
    matches.sort((a,b) => {
      const l=score(a),r=score(b);
      for (let i=0; i<l.length; i++) if (l[i]!==r[i]) return r[i]-l[i];
      return 0;
    });
    selected.push(matches.shift());
  }
  return selected.map(x => ({...x,matched:goals.filter(g=>x.tasks.includes(g)),near:recent.filter(id=>distance(byId.get(id).axes,x.axes)<2)}));
}
// Check the actual proposed axes, never infer diversity from product names or palette labels.
function validate(plan, variants, report, sketches) {
  const errors=[],need=(ok,msg)=>{if(!ok)errors.push(msg)};
  const picks=new Set((report?.recommendations || []).filter(x=>x.track==='aesthetic').map(x=>x.candidateId));
  const mode=plan?.mode, rows=plan?.variants;
  need(['range','system'].includes(mode) && text(plan.reason),'说明质感范围 range 或 system 和取舍原因');
  if (mode==='system') need(text(plan.lock),'统一方向须注明要守住的品牌、母版或任务约束');
  if (['project','supplied'].includes(report?.designBasis?.style?.mode)) need(mode==='system','遵守已指定的风格规范');
  if (!Array.isArray(rows) || !variants.length || !variants.every(text) || new Set(variants).size!==variants.length ||
      rows.length!==variants.length || !variants.every(id=>rows.some(r=>r?.id===id))) return errors.concat('质感计划须与方案 ID 一一对应');
  if (mode==='range' && rows.length>1) need(new Set(rows.map(x=>x.ref)).size>1,'跨方向探索不应共用唯一审美图，补查后再选稿');
  const recent=plan.recent??[];
  if (!Array.isArray(recent)||recent.some(id=>!byId.has(id))) return errors.concat('recent 仅填已知的方向 ID');
  if (sketches) need(!recent.length,'从零设计保持旧稿隔离，冻结后再对照历史');
  for (const [i,row] of rows.entries()) {
    const {id,direction,ref,why,limit,fallback,axes:a}=row;
    need(byId.has(direction) || (direction==='custom' && text(row.name)),id+' 填方向 ID 或为自定义方向命名');
    need([why,limit,fallback].every(text),id+' 写清服务哪项判断、效果的使用边界和降级方法');
    need(text(ref)&&picks.has(ref),id+' 需要真实入选的审美参考 ID');
    if (sketches) need(sketches.find(x=>x.variant===id)?.aesthetic?.id===ref,id+' 必须沿用入选草图绑定的审美参考');
    need(axes.every(k=>terms[k].includes(a?.[k]) || (a?.[k]==='其他' && text(row.other?.[k]))),id+' 缺可比较的视觉特征，查看 list 输出的 terms');
    if (!a) continue;
    if(mode==='system') {
      const first=rows[0];
      const same=k=>a[k]===first.axes?.[k] && (a[k]!=='其他'||row.other?.[k]===first.other?.[k]);
      need(direction===first.direction && row.name===first.name && same('type') && same('surface'),
        id+' 统一方向要沿用同一风格、排印和表面体系');
    } else if (mode==='range') {
      for(const b of rows.slice(0,i)) if (b.axes) need(distance(a,b.axes)>=2,id+' 与 '+b.id+' 过近，补查实图并重做差异。改色、改名或仅换一种效果不算');
      if(recent.some(key=>distance(byId.get(key).axes,a)<2||key===direction)) need(text(row.repeatWhy),id+' 与近期方向相近，说明保留理由或再探索');
    }
  }
  return errors;
}
module.exports={library,terms,tasks,suggest,validate};
if(require.main===module) {
  try {
    const [cmd='list',...args]=process.argv.slice(2);
    const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
    let result;
    if(cmd==='list') result={tasks,terms,library:library.map(({id,name,tasks,fit})=>({id,name,tasks,fit}))};
    else if(cmd==='show' && byId.has(args[0])) result=byId.get(args[0]);
    else if(cmd==='suggest'){
      const arg=k=>args.filter(x=>x.startsWith(k+'=')).flatMap(x=>x.slice(k.length+1).split(','));
      const matches=suggest([...new Set(args.filter(x=>!x.startsWith('--')))],arg('--recent'),arg('--exclude'));
      if (args.some(x=>x.startsWith('--')&&!/^--(recent|exclude)=./.test(x))) throw Error('未知参数');
      result={scope:'只供选搜索方向。核对任务和禁用条件，回到实际原图验证。', matches};
    } else if(cmd==='check'&&args.length===3) {
      const errors=validate(read(args[0]),args[1].split(','),read(args[2]));
      result={status:errors.length?'invalid':'ready',errors};
      if(errors.length)process.exitCode=1;
    } else throw Error('materials.cjs list | show ID | suggest 主任务 [次任务] [--recent=id,id] [--exclude=id,id] | check 质感.json A,B,C 检索.json');
    console.log(JSON.stringify(result,null,2));
  } catch(e) { console.error(e.message); process.exitCode=1; }
}
