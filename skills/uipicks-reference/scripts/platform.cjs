'use strict';
const fs=require('node:fs'),crypto=require('node:crypto');
const profiles={
 'macos':['resize','panes','keyboard','appearance','context'],
 'web-site':['reflow','zoom','keyboard','motion','conversion'],
 'web-app':['reflow','zoom','keyboard','data','recovery']
};
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const text=x=>typeof x==='string'&&x.trim().length>0;
function family(s){
 const p=String(s).trim().toLowerCase();
 if(/ios|iphone|ipad/.test(p))return 'ios';
 if(/web|网页|浏览器|网站|官网|后台|落地页|html|h5|dashboard|saas/.test(p))return 'web';
 if(/mac|os x|苹果电脑|appkit/.test(p))return 'macos';
 if(/desktop|桌面/.test(p)&&!/linux|windows/.test(p))return 'desktop';
 return p;
}
function check(r,before,s,file,need,unverified,hashes){
 const a=family(r.platform),kind=before.profile;
 if(!kind&&![a,family(before.platform)].some(k=>['web','macos','desktop'].includes(k)))return;
 if(!Object.hasOwn(profiles,kind)){need(false,'在基线指定 profile 为 macos、web-site 或 web-app，并锁定 platform');return}
 const target=kind==='macos'?'macos':'web',id=s.id;
 const assert=(ok,why)=>need(ok,id+' '+why);
 assert(a===target&&family(before.platform)===target,'目标平台与画板不符');
 const p=s.platformCheck;
 if(!p||!text(p.report)){assert(false,'缺平台专项证据');return}
 const load=f=>{
  if(!text(f)||!fs.existsSync(file(f))||!fs.statSync(file(f)).isFile())return;
  const b=fs.readFileSync(file(f)); if(hashes)hashes.push(sha(b));return b;
 };
 try{
  const q=JSON.parse(load(p.report));
  const base=before.artboards.find(x=>x.variant===id).target;
  const primary=fs.readFileSync(file(s.screen));
  assert(q.variant===id&&q.profile===kind&&q.screenHash===sha(primary),'证据与稿件版本、编号或类型不符');
  assert(q.width===base.width&&q.height===base.height,'运行尺寸不符');
  assert(text(q.environment)&&text(q.method),'写明运行环境及取证方式');
  if(q.runtime==='static'||(target==='macos'&&q.runtime==='browser')){
   unverified.push(id+' 仅静态或浏览器模拟，未完成目标平台实测');return;
  }
  assert(target==='macos'?['appkit','swiftui','mac-app'].includes(q.runtime):q.runtime==='browser','运行平台不符');
  const frames=new Set([q.screenHash]);
  for(const key of profiles[kind]){
   const t=q.tests?.[key];
   if(t?.result==='未核验'&&text(t.reason)){unverified.push(id+' '+key);continue}
   assert(t?.result==='通过'&&text(t.action)&&text(t.observed),key+' 缺实际操作与结果或测试未通过');
  }
  for(const role of ['compact','action']){
   const frame=q.frames?.[role],b=load(frame?.file);
   if(!b||b.length<33||b.toString('hex',0,8)!=='89504e470d0a1a0a'){assert(false,role+' 缺 PNG 证据');continue}
   const h=sha(b);
   assert(h===frame.sha256&&!frames.has(h),role+' 证据重复或已改变');frames.add(h);
   const scale=frame.scale??1;
   assert(Number.isFinite(scale)&&scale>0&&frame.width>0&&frame.height>0&&Math.round(frame.width*scale)===b.readUInt32BE(16)&&Math.round(frame.height*scale)===b.readUInt32BE(20),role+' 图幅与记录不符');
   if(role==='compact'){
    assert(frame.width!==base.width,'须检查第二种宽度');
    if(target==='web')assert(Math.min(base.width,frame.width)<=390&&Math.max(base.width,frame.width)>=960||text(before.viewportReason),'缺窄宽重排实测或限定视口依据');
   }else assert(frame.width===base.width&&frame.height===base.height,'关键操作状态须同尺寸');
  }
 }catch(e){assert(false,'平台证据读取失败 '+e.message)}
}
module.exports={family,profiles,check};

