const fs = require('fs'), z=require('zlib'), p=require('path'), dir=p.resolve(__dirname,'../skills/uipicks-reference')+'/', {run}=require(dir+'scripts/fresh.cjs'), {checkDesign}=require(dir+'scripts/check-design.cjs')
// Synthetic files for the workflow guards. No site access or project artifacts.
const assert=require('node:assert/strict'), os=require('node:os'),work=fs.mkdtempSync(p.join(os.tmpdir(),'uipicks-fresh-test-'))
process.chdir(work)
process.on('exit',()=>{process.chdir(os.tmpdir());fs.rmSync(work,{recursive:true,force:true})})
const put=(name,d)=>fs.writeFileSync(name,JSON.stringify(d)),arr=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)),fill=(k,v)=>Object.fromEntries(k.split(' ').map(key=>[key,v]))
function png(f,n){
 const int=x=>{const b=Buffer.alloc(4);b.writeUInt32BE(x);return b},chunk=(name,b)=>Buffer.concat([int(b.length),Buffer.from(name),b,int(z.crc32(Buffer.concat([Buffer.from(name),b])))])
 fs.writeFileSync(f,Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',Buffer.concat([int(390),int(844),Buffer.from([8,0,0,0,0])])),chunk('IDAT',z.deflateSync(Buffer.concat(arr(844,i=>Buffer.concat([Buffer.from([0]),Buffer.alloc(390,n)]))))),chunk('IEND',Buffer.alloc(0))]))
}
const task='从零重做一款已有 app 的详情页，先查参考再画六种构图选三种，冻结后才对照旧稿', target={width:390,height:844}, variants=['A','B','C']
const fresh={brief:'task.json',baseline:'baseline.json',sketchDir:'sketch',outputDir:'screens',variants,hasPrevious:true}, artboards=variants.map(v=>({id:v,variant:v,kind:'fixed',origin:'existing',target,baseline:target,state:'详情'}))
put('task.json',{task,functions:['查看详情']});put('baseline.json',{artboards})
function test(stage,pattern){
 put('f.json',fresh)
 try{const res=run(stage,'f.json'); if(!pattern)return res.digest}catch(e){if(!pattern)throw e;assert.match(e.message,pattern);return}throw Error('missed rejection: '+pattern)
}
test('select',/start/);fresh.variants=['A'];test('start',/六选三/);fresh.variants=variants
fs.mkdirSync('sketch');fs.mkdirSync('screens');test('start')
const sources=arr(8,i=>({id:'s'+i,eligible:true,materials:['screens'],url:'https://s'+i+'.example.org/'})),checkedAt='2026-12-13',searches=sources.map(({id,url},i)=>({id,sourceId:id,query:'详情',note:'synthetic',status:'ok',round:i<7?'initial':'challenge',depth:'results',url,resultUrls:[]}))
const candidates=arr(100,i=>{const s=searches[i%8],id='c'+i,page='p'+i,img='i'+i,canonicalUrl=s.url+id; s.resultUrls.push(canonicalUrl)
 return {id,canonicalUrl,sourceId:s.id,searchId:s.id,title:id,reason:id,decision:i<4?'recommend':'alternative',evidence:[{id:page,kind:'page',location:canonicalUrl,toolRef:'stub',observation:'stub'},{id:img,kind:'image',location:canonicalUrl+'.png',toolRef:'stub',observation:'stub'}],displayEvidenceIds:[img],checks:[{conditionId:'detail',status:'pass',evidenceIds:[img]}],visualReview:{level:'original',designKey:id,imageId:img},originalCheck:{status:'opened',note:id,evidenceIds:[page]},assessments:{functional:{result:'pass',reason:'action'},aesthetic:{result:'pass',reason:'color'}}}
})
const rows=sources.map(({id})=>({id,role:'core',status:'case-reviewed',searchIds:[id],caseIds:candidates.filter(c=>c.sourceId===id).map(c=>c.id),reason:'mock'}))
const report={schemaVersion:1,request:{text:task,assumptions:[],preferences:[],hardConditions:[{id:'detail',kind:'visual',origin:'explicit',text:'详情页',basis:'详情页'}]},scope:{claim:'within-reviewed-scope',description:'simulation',budget:'100',stopDetail:'comparison',stopReason:'no-better-found',gaps:[],visualPool:{target:50}},coverage:{checkedAt,conclusion:'sampled',rows},searches,candidates,recommendations:arr(4,i=>({candidateId:'c'+i,reason:'synthetic',tradeoff:'mock',region:'title',unverified:[],track:i===1?'functional':'aesthetic'})),challenge:{status:'completed',searchIds:['s7'],candidateIds:rows[7].caseIds,outcome:'kept',reason:'test'},designBasis:{areas:['detail'],style:{mode:'project',reason:'沿用原样式',selectedGuide:'/old/DESIGN.md',rules:[{section:'test',element:'detail',implementation:'test'}]},icons:{mode:'none',reason:'test'}}}
Object.assign(fresh,{profiles:'p.json',research:'r.json',images:{c0:'0.png',c1:'1.png',c2:'2.png',c3:'3.png'}})
put('p.json',{sources,checkedAt});put('r.json',report)
for(const [i,f] of Object.values(fresh.images).entries())fs.writeFileSync(f,'not image '+i)
test('references',/fresh/)
Object.assign(report.designBasis.style,{mode:'explore',sourceId:'s0',selectedGuide:sources[0].url,options:sources.slice(0,2).map(s=>({product:s.id,guide:s.url,decision:'stub'}))})
put('r.json',report)
test('references',/原图文件/)
Object.values(fresh.images).forEach((f,i)=>png(f,20+i))
const sha=x=>require('node:crypto').createHash('sha256').update(x).digest('hex');
candidates.forEach((c,i)=>c.evidence[1].sha256=sha(i<4?fs.readFileSync(fresh.images[c.id]):c.id))
put('r.json',report)
put('independent.json',{author:'test',reviewer:'second fixture',verdict:'pass',reportSha256:sha(fs.readFileSync('r.json')),profilesSha256:sha(fs.readFileSync('p.json')),
 ...fill('sources deduplication relevance limits','fixture'),functional:{chosen:'c1',alternative:'c4',reason:'fixture'},aesthetic:{chosen:'c2',alternative:'c5',reason:'fixture'}})
test('references')
fresh.options='opt.json'
const opts=arr(6,i=>{const image='sketch/'+i+'.png'; png(image,i); return {image,id:'sk'+i,variant:variants[i],focus:'f'+i,structure:'s'+i,action:'a',reason:'r',without:'w',functional:{id:'c1',change:'x'},aesthetic:{id:i%2?'c2':'c0',change:'y'}}})
put('opt.json',opts.slice(0,5));test('select',/六种/)
put('opt.json',opts);test('select',/material/)
const {library}=require(dir+'scripts/materials.cjs')
const material={mode:'range',reason:'创意探索',variants:variants.map((id,i)=>({
 id,ref:opts[i].aesthetic.id,direction:library[i].id,axes:library[i].axes,why:'进度',limit:'信息区',fallback:'静态数值'
}))}
fresh.material='mat.json'
put('mat.json',{...material,recent:['pace']});test('select',/隔离/)
put('mat.json',{...material,variants:material.variants.map(x=>({...x,axes:library[0].axes}))});test('select',/过近/)
put('mat.json',material);test('select',/使用场景/)
const routes=[
 {scene:'选晚餐',read:['成品','用时'],path:['开做'],layout:'叠放',body:[0,0,390,844],entry:[236,647,130,54]},
 {scene:'核对库存',read:['物件','用量'],path:['勾选'],layout:'网格',body:[20,293,350,508],entry:[20,293,169,161]},
 {scene:'接着做',read:['步骤','要点'],path:['定位第二步'],layout:'顺序轴',body:[22,299,365,507],entry:[22,512,365,147]}
].map(x=>({...x,cost:'验证取舍',feedback:'验证结果'}))
function tryRoute(changes,reason){
 put('opt.json',opts.map((o,i)=>i<3?{...o,route:{...routes[i],...(i===2?changes:{})}}:o))
 test('select',reason)
}
tryRoute({scene:routes[0].scene},/情境重复/)
tryRoute({read:['成品','用时！'],path:[' 开做 ']},/操作路径重复/)
tryRoute({entry:[300,800,100,80]},/不在原画板/)
tryRoute({layout:'网格',body:routes[1].body},/B \/ C 构图过近/)
tryRoute({body:routes[1].body,entry:routes[1].entry},/构图过近/)
opts[3].focus=opts[0].focus;opts[3].action=opts[0].action
tryRoute({})
put('mat.json',{...material,reason:'changed'});test('verify',/证据发生变化/)
put('mat.json',material)
const visual=fill('balance rhythm color type',{result:'相当',observation:'mock'}),master={id:'A',screen:'screens/A.png',stateScreen:'screens/s.png',visual,...fill('first second gap adjustment recheck','test'),blockers:[],verdict:'通过'}
png(master.screen,7);png(master.stateScreen,8)
function scoreFixture(s){
 s.modern={reviewer:'fixture',comparison:'fixture only',inventory:[s.screen,s.stateScreen],frames:[s.screen,s.stateScreen].map((file,i)=>({file,role:i?'key':'main',sha256:require('node:crypto').createHash('sha256').update(fs.readFileSync(file)).digest('hex'),state:'test',first:'test',reason:'test',score:9}))}
 require('./blind-test-fixture.cjs')(work,s.modern,(file,data)=>fs.writeFileSync(file,typeof data==='string'||Buffer.isBuffer(data)?data:JSON.stringify(data)))
}
scoreFixture(master)
{
 const {checkModern,appSurface}=require(dir+'scripts/check-design.cjs'),{appScores}=require(dir+'scripts/compare-interactions.cjs')
 const assess=r=>checkModern(r,work,{main:master.screen,key:master.stateScreen})
 assert.ok(appSurface('iOS')&&appSurface('Android')&&appSurface('手机')&&!appSurface('Desktop Web'))
 const pass=structuredClone(master.modern)
 pass.frames[0].score=10;
 assert.equal(assess(pass),9)
 const missingExtra=structuredClone(pass)
 missingExtra.inventory.push('screens/extra.png')
 assert.throws(()=>assess(missingExtra),/漏评/)
 const veto=structuredClone(pass);veto.frames[1].veto=true
 assert.throws(()=>assess(veto),/否决/)
 for(const score of [8.99,11,undefined,'9',NaN,null]){
   for(const field of ['score','independentScore']){
     const r=structuredClone(pass);r.frames[1][field]=score;assert.throws(()=>assess(r),/9\/10/)
   }
 }
 for(const corrupt of [r=>r.frames.pop(),r=>r.frames[1].sha256='old',r=>r.frames[0].file=master.stateScreen,r=>r.independent=r.reviewer]){
  const r=structuredClone(pass);corrupt(r);assert.throws(()=>assess(r),/现代感/)
 }
 const model={root:work,d:{research:'r.json',profiles:'p.json',researchAudit:'independent.json',viewport:{input:'touch',width:400}},app:'app-v1'}
 assert.throws(()=>appScores(model),/现代感/)
 const other={screen:'screens/test2.png',stateScreen:master.stateScreen};png(other.screen,6);scoreFixture(other)
 const hash=require('node:crypto').createHash('sha256').update(model.app).digest('hex')
 model.d.modern={prototypeSha256:hash,A:pass,B:pass};assert.throws(()=>appScores(model),/A\/B/)
 model.d.modern.B=other.modern;assert.deepEqual(appScores(model),{A:9,B:9})
 model.app+='changed';assert.throws(()=>appScores(model),/原型/)
}
const review={researchAudit:'independent.json',mode:'fresh',task,platform:'Android',variants,baseline:'baseline.json',guide:'task.json',references:Object.values(fresh.images).map(image=>({image,...fill('source region takeaway','test')})),master,fresh:'f.json',research:'r.json',profiles:'p.json'}
review.material=fresh.material
put('review.json',review)
assert.equal(checkDesign('--master','review.json').status,'invalid')
master.materialReview='母稿核对'
review.industry='custom'
review.context='test'
review.references.forEach((x,i)=>Object.assign(x,{candidateId:'c'+i,kind:i===1?'product':'style',product:'Sample',source:'https://s'+i+'.example.org/c'+i}))
const benchmark={status:'clear',product:'c1',...fill('observed tradeoff test','mock')}
Object.assign(review.references[1],{extent:'screen',platform:'Android',state:'detail'});
master.wholeScreen={ref:'c1',match:'detail',firstLook:'name',choice:'secondary shortcut',pass:true};
put('review.json',review)
assert.equal(checkDesign('--master','review.json').status,'invalid')
master.benchmark=benchmark
const open={...review,mode:'open',options:'opt.json',functions:['查看详情'],references:review.references.map((r,i)=>({...r,candidateId:'c'+i}))}
const revision={...open,mode:'revision',scopeReason:'限定原图'}
for(const r of [open,revision]){
 put('mode.json',{...r,options:undefined})
 assert.equal(checkDesign('--master','mode.json').status,'invalid')
 put('mode.json',r)
 assert.equal(checkDesign('--master','mode.json').status,'ready')
 png('sketch/4.png',29)
 assert.equal(checkDesign('--verify-master','mode.json').status,'invalid')
 png('sketch/4.png',4)
}
put('open.json',open)
assert.equal(checkDesign('--master','open.json').status,'ready')
put('open.json',{...open,material:undefined})
assert.equal(checkDesign('--master','open.json').status,'invalid')
put('review.json',review)
assert.equal(checkDesign('--master','review.json').status,'ready')
fresh.review='review.json'
fresh.finals=Object.fromEntries(variants.map((id,i)=>{let image='screens/'+id+'.png';png(image,7+i);return [id,{image,option:'sk'+i,scale:1,visible:'mock'}]}))
png(master.screen,18);test('seal',/重新验收母稿/);png(master.screen,7)
const digest=test('seal')
review.delivery={boards:'out.json',screens:variants.map(id=>({id,screen:fresh.finals[id].image,visual,verdict:'通过',...fill('action iconReview difference','mock')}))}
review.delivery.screens.forEach((s,i)=>{if(i){s.stateScreen='screens/key'+i+'.png';png(s.stateScreen,32+i);scoreFixture(s)}})
review.delivery.screens.forEach((s,i)=>s.observed={...routes[i],access:{查看详情:'首屏'}})
review.delivery.pairs=['AB','AC','BC'].map(k=>({ids:[...k],silhouette:'差异'+k,tradeoff:'代价',verdict:'不同'}))
put('out.json',{artboards:artboards.map(b=>({...b,output:{...target,png:fresh.finals[b.id].image},content:{reachable:true,firstVisible:true,checked:'test'}}))});put('review.json',review)
const check=()=>{put('f.json',fresh);const x=checkDesign('--delivery','review.json');if(process.env.UIPICKS_DEBUG)console.log(x.errors);return x.status}
assert.equal(check(),'invalid')
fresh.comparison='compare.json'
const comparison=variants.map(id=>({id,previous:'screens/'+({A:'B',B:'C',C:'A'})[id]+'.png',against:{A:'a',B:'b',C:'c'},scale:1,...fill('before after cost','mock'),verdict:'different',digest}))
put('compare.json',comparison);assert.equal(check(),'invalid')
comparison.forEach((r,i)=>{r.previous='old'+i+'.png';png(r.previous,30+i)})
delete comparison[1].against.C
put('compare.json',comparison);assert.equal(check(),'invalid')
comparison[1].against.C='different'
put('compare.json',comparison);assert.equal(check(),'invalid')
review.delivery.screens.forEach(s=>{s.materialReview='检查差异及降级';s.benchmark=benchmark;s.wholeScreen=master.wholeScreen})
review.delivery.screens[1].benchmark={...benchmark,status:'reworked',before:'screens/B.png',fix:'test',recheck:'test'}
put('review.json',review);assert.equal(check(),'invalid')
review.delivery.screens[1].benchmark.before='old1.png'
put('review.json',review);assert.equal(check(),'ready')
function wrong(edit,msg){
 const d=structuredClone(review)
 edit(d.delivery)
 put('review.json',d)
 const result=checkDesign('--delivery','review.json')
 assert.equal(result.status,'invalid')
 assert.match(result.errors.join(' '),msg)
}
wrong(d=>d.pairs.pop(),/三个组合/)
wrong(d=>d.pairs[2].ids=['A','B'],/B \/ C/)
wrong(d=>d.pairs[0].verdict='同构',/同构/)
wrong(d=>delete d.screens[2].observed.access.查看详情,/缺少实际入口/)
wrong(d=>d.screens[1].observed.path=['收藏'],/偏离选稿/)
wrong(d=>d.screens[2].observed.entry=routes[1].entry,/B \/ C 构图过近/)
put('review.json',review)
png('screens/B.png',10);assert.equal(check(),'invalid')
console.log('Fresh workflow checks passed')
const {preferences,library:sectors}=require(dir+'scripts/critique.cjs')
const signal={page:'unit-test',axis:'layout',feature:'aligned',evidence:'1',reason:'compare',vote:'keep'}
const record={project:'alpha',consent:true,signals:[signal,signal,{...signal,page:'other'}]}
const pref=()=>preferences(record,'alpha','unit-test','open')
assert.equal(new Set(sectors.map(s=>s.id)).size,sectors.length)
for(const id of ['finance','health','sport','education','social','shop','audio','recipe','knowledge','creative','operations'])assert(sectors.some(s=>s.id===id),id)
assert.equal(pref()[0].examples,1)
assert.equal(pref()[0].decision,'keep')
assert.throws(()=>preferences(record,'beta','unit-test','open'))
assert.throws(()=>preferences(record,'alpha','unit-test','fresh'))
record.signals.push({...signal,vote:'avoid',evidence:'2'})
assert.equal(pref()[0].decision,'conflict')
record.consent=false
assert.throws(pref)
console.log('Preference checks passed')
