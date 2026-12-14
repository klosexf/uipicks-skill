'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto'),z=require('node:zlib');
const {check,family}=require('../skills/uipicks-reference/scripts/platform.cjs');
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const png=(w,h,value)=>{
 const int=x=>{const b=Buffer.alloc(4);b.writeUInt32BE(x);return b};
 const chunk=(k,b)=>{const d=Buffer.concat([Buffer.from(k),b]);return Buffer.concat([int(b.length),d,int(z.crc32(d))])};
 const row=Buffer.alloc(w+1,value);row[0]=0;
 return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',Buffer.concat([int(w),int(h),Buffer.from([8,0,0,0,0])])),chunk('IDAT',z.deflateSync(Buffer.concat(Array(h).fill(row)))),chunk('IEND',Buffer.alloc(0))]);
};
const fields={macos:'resize panes keyboard appearance context','web-site':'reflow zoom keyboard motion conversion','web-app':'reflow zoom keyboard data recovery'};
function run(profile,edit=()=>{}){
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'uipicks-platform-'));
 try {
 const file=f=>path.join(tmp,f),mac=profile==='macos',platform=mac?'macOS':'Web',size={width:1280,height:820};
 const frame=(f,w,c)=>{const b=png(w,820,c);fs.writeFileSync(file(f),b);return {file:f,width:w,height:820,sha256:hash(b)}};
 const before={profile,platform,artboards:[{variant:'A',target:size}]},screen={id:'A',screen:'A.png',platformCheck:{report:'q.json'}};
 const q={profile,variant:'A',screenHash:frame('A.png',1280,10).sha256,...size,environment:'test',method:'fixture',runtime:mac?'appkit':'browser',frames:{compact:frame('narrow.png',mac?840:390,20),action:frame('action.png',1280,30)},tests:Object.fromEntries(fields[profile].split(' ').map(k=>[k,{result:'通过',action:'sample',observed:'sample'}]))};
 const errors=[],unverified=[],hashes=[],r={platform};edit({q,screen,before,r,file,frame});fs.writeFileSync(file('q.json'),JSON.stringify(q));
 check(r,before,screen,file,(ok,msg)=>{if(!ok)errors.push(msg)},unverified,hashes);return {errors,unverified,hashes};
 }finally{fs.rmSync(tmp,{recursive:true,force:true})}
}
for(const [p,list] of Object.entries(fields)){
 test(p+' 独立平台证据与五项必测',()=>{
  const t=run(p);assert.deepEqual(t.errors,[]);assert.equal(t.hashes.length,3);assert.deepEqual(t.unverified,[]);
  for(const k of list.split(' '))assert.match(run(p,({q})=>delete q.tests[k]).errors.join(),new RegExp(k));
 });
}
test('浏览器模拟 Mac、静态预览和未测均不能取得完整验收',()=>{
 for(const f of [({q})=>q.runtime='browser',({q})=>q.runtime='static',({q})=>q.tests.panes={result:'未核验',reason:'unavailable'}])assert.equal(run('macos',f).unverified.length,1);
 assert.equal(family('Mac 浏览器网页'),'web')
});
test('平台、画板与内容绑定',()=>{
 for(const f of [({before})=>delete before.profile,({screen})=>delete screen.platformCheck,({r})=>r.platform='ios',({q})=>q.variant='B',({q})=>q.width--,({q})=>q.screenHash='stale',({q})=>q.runtime='appkit',({q})=>q.tests.data.result='失败'])assert.ok(run('web-app',f).errors.length);
});
test('拒绝同尺寸窄图、缺图、重复帧、错图与错误倍率',()=>{
 for(const f of [({q,frame})=>q.frames.compact=frame('x.png',1280,4),({q})=>delete q.frames.action,({q})=>q.frames.action=q.frames.compact,({q})=>q.frames.compact.sha256='stale',({q})=>q.frames.action.scale=2,({q})=>q.frames.action={file:'A.png',sha256:q.screenHash,width:1280,height:820}])assert.ok(run('web-site',f).errors.length);
});
