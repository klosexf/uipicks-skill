'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const fixture = require('./reference-report-fixture.cjs');
const script = path.resolve(__dirname, '../skills/uipicks-reference/scripts/validate-report.cjs');
const {validateReport,validateCoverage} = require(script);

test('valid record returns derived counts and does not certify image truth', () => {
  const result = validateReport(fixture());
  assert.equal(result.valid, true, JSON.stringify(result.errors));
  assert.deepEqual(result.counts, {sources:1,searches:2,candidates:2,viewedCandidates:2,recommendations:1});
  assert.ok(result.limitations.includes('结构与关联校验，不验证图片内容、工具记录真实性或全网最优。'));
});

const invalid = (name, change, code) => test(name, () => {
  const report = fixture(); change(report);
  const result = validateReport(report);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(item => item.code === code), JSON.stringify(result.errors));
});
invalid('unknown hard condition cannot enter recommendations', r => {r.candidates[0].checks[1].status='unknown';}, 'hard-condition');
invalid('failed hard condition cannot be compensated by aesthetics', r => {r.candidates[0].checks[1].status='fail';}, 'hard-condition');
invalid('omitted hard condition is rejected', r => {r.candidates[0].checks.pop();}, 'hard-condition');
invalid('duplicate passing checks cannot hide a failing check', r => {r.candidates[0].checks.push({...r.candidates[0].checks[1],status:'fail'});}, 'duplicate-check');
invalid('unseen image cannot support a recommendation', r => {r.candidates[0].evidence[0].toolRef='';}, 'evidence');
invalid('page text cannot stand in for a delivered image', r => {r.candidates[0].evidence[0].kind='page';}, 'display-image');
invalid('passing a different screenshot cannot prove delivered screenshot', r => {r.candidates[0].displayEvidenceIds=[];}, 'display-image');
invalid('hard condition proof must occur in delivered images or companion context', r => {
  r.candidates[0].evidence.push({id:'crop',kind:'image',location:'/tmp/crop.png',toolRef:'fixture:crop',observation:'仅裁切出标题'});
  r.candidates[0].displayEvidenceIds=['crop'];
}, 'display-condition');
invalid('evidence from another candidate is not proof', r => {r.candidates[0].checks[1].evidenceIds=['b-image'];}, 'evidence-reference');
invalid('duplicate canonical cases cannot inflate coverage', r => {r.candidates[1].canonicalUrl=r.candidates[0].canonicalUrl+'#screenshot';}, 'duplicate-case');
invalid('candidate search source must agree with its search', r => {r.candidates[0].sourceId='other';}, 'search-reference');
invalid('initial searches cannot be reported as challenge searches', r => {r.challenge.searchIds=['s1'];}, 'challenge');
invalid('an unseen initial candidate cannot be reported as a challenge finding', r => {r.challenge.candidateIds=['a'];}, 'challenge');
invalid('a discovered challenger cannot be hidden behind no-candidate', r => {r.challenge.candidateIds=[];r.challenge.outcome='no-candidate';}, 'challenge');
invalid('a completed challenge must account for every successful challenge path', r => {
  r.searches.push({...r.searches[1],id:'s3',url:'https://example.org/chat?page=3'});
}, 'challenge');
invalid('a newly recommended challenger cannot be described as kept', r => {
  r.candidates[1].decision='recommend';r.candidates[1].checks[1].status='pass';
  r.candidates[1].displayEvidenceIds=['b-image'];
  r.recommendations.push({...r.recommendations[0],candidateId:'b'});
}, 'challenge');
invalid('no better found requires a completed challenge', r => {r.challenge.status='not-performed';r.challenge.searchIds=[];r.challenge.candidateIds=[];}, 'stop-reason');
invalid('global best claim is not accepted', r => {r.scope.claim='global-best';}, 'scope');
invalid('repeating only an initial search does not count as new coverage', r => {
  r.searches[1]={...r.searches[0],id:'s2',round:'challenge'};
  r.candidates.pop();r.challenge.candidateIds=[];r.challenge.outcome='no-candidate';
}, 'challenge');
invalid('main recommendation requires an original-page attempt or disclosed limitation', r => {delete r.candidates[0].originalCheck;}, 'original-check');
invalid('original page success needs page evidence from that case', r => {r.candidates[0].originalCheck.evidenceIds=['a-image'];}, 'original-check');
invalid('blocked original pages must be disclosed in the recommendation', r => {r.candidates[0].originalCheck.status='blocked';}, 'original-check');
invalid('explicit requirements must quote actual user text', r => {r.request.hardConditions[0].basis='必须深色';}, 'provenance');
invalid('inferred hard requirements need a disclosed assumption', r => {r.request.hardConditions[0].origin='inferred';}, 'provenance');
invalid('rejected cases must retain a reason', r => {r.candidates[1].reason='';}, 'candidate');
invalid('credentials and executable URL schemes are rejected', r => {r.candidates[0].canonicalUrl='https://user:secret@example.org/';}, 'url');
invalid('empty recommendation reasons cannot pass', r => {r.recommendations[0].reason='';}, 'recommendation');
invalid('recommend list and candidate decisions must agree', r => {r.recommendations=[];}, 'recommendation');

test('budget-limited search may produce honest partial results with warnings', () => {
  const report=fixture();
  report.scope.stopReason='budget-reached';
  report.scope.stopDetail='用户要求快速查找，当前预算已用完，未补查。';
  report.challenge={status:'not-performed',searchIds:[],candidateIds:[],outcome:'not-performed',reason:'预算耗尽'};
  report.searches.pop();report.candidates.pop();
  const result=validateReport(report);
  assert.equal(result.valid,true,JSON.stringify(result.errors));
  assert.ok(result.warnings.some(item=>item.code==='coverage-limited'));
});
test('no image tools can return zero results without inventing evidence', () => {
  const report=fixture();
  report.scope.stopReason='access-limited';report.scope.stopDetail='当前没有看图工具';
  report.scope.gaps=['所有候选均未完成视觉核验'];
  report.searches=[];report.candidates=[];report.recommendations=[];
  report.challenge={status:'not-performed',searchIds:[],candidateIds:[],outcome:'not-performed',reason:'无看图工具'};
  assert.equal(validateReport(report).valid,true);
});
test('distinct SPA hash routes are distinct cases', () => {
  const report=fixture();
  report.candidates[0].canonicalUrl='https://example.org/#/cases/a';
  report.candidates[0].evidence[1].location=report.candidates[0].canonicalUrl;
  report.candidates[1].canonicalUrl='https://example.org/#/cases/b';
  assert.equal(validateReport(report).valid,true);
});
test('original-page tool absence allows preview-only results with explicit disclosure', () => {
  const report=fixture();
  report.candidates[0].originalCheck={status:'not-checked',evidenceIds:[],note:'无原站浏览工具，仅有已查看的公开预览'};
  report.recommendations[0].unverified.push(report.candidates[0].originalCheck.note);
  const result=validateReport(report);
  assert.equal(result.valid,true,JSON.stringify(result.errors));
  assert.ok(result.warnings.some(item=>item.code==='original-limited'));
});
test('a replacement followed by a further empty challenge can stop honestly', () => {
  const report=fixture();
  report.candidates[1].decision='recommend';report.candidates[1].checks[1].status='pass';
  report.candidates[1].displayEvidenceIds=['b-image'];
  report.candidates[1].evidence.push({id:'b-page',kind:'page',location:report.candidates[1].canonicalUrl,toolRef:'fixture:B-page',observation:'虚构公开详情页'});
  report.candidates[1].originalCheck={status:'opened',evidenceIds:['b-page'],note:'虚构原站已读取'};
  report.recommendations.push({...report.recommendations[0],candidateId:'b'});
  report.searches.push({...report.searches[1],id:'s3',url:'https://example.org/chat?page=3',note:'虚构后续补查没有新候选'});
  report.challenge.searchIds.push('s3');report.challenge.outcome='replaced';
  report.challenge.reason='第一轮加入 B，后续第三页没有新候选。';
  report.scope.stopDetail='最后一轮没有更合适候选；整个补查阶段曾更新推荐。';
  assert.equal(validateReport(report).valid,true);
});
test('malformed records yield errors instead of uncaught exceptions', () => {
  for (const value of [null,[],1,'x',{}, {request:[]}, {...fixture(),candidates:[null,1,[]]}, {...fixture(),challenge:[]}, {...fixture(),searches:[null]}, {...fixture(),recommendations:[null]}]) {
    assert.equal(validateReport(value).valid,false);
  }
});
test('CLI reads JSON without modifying it, exits nonzero on invalid records', () => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'uipicks-report-'));
  try {
    const file=path.join(dir,'report.json'), content=JSON.stringify(fixture());fs.writeFileSync(file,content);
    const run=spawnSync(process.execPath,[script,file],{encoding:'utf8'});
    assert.equal(run.status,0,run.stderr);assert.equal(JSON.parse(run.stdout).valid,true);
    assert.equal(fs.readFileSync(file,'utf8'),content);
    fs.writeFileSync(file,'{}');
    assert.equal(spawnSync(process.execPath,[script,file],{encoding:'utf8'}).status,1);
    fs.writeFileSync(file,'{');
    const broken=spawnSync(process.execPath,[script,file],{encoding:'utf8'});
    assert.equal(broken.status,1);assert.equal(JSON.parse(broken.stdout).valid,false);
  } finally {fs.rmSync(dir,{recursive:true,force:true});}
});

test('coverage reconciles the entire snapshot, actual visits and the stopping claim', () => {
  const snapshot={checkedAt:'2026-12-07',sources:[{id:'gallery',eligible:true},{id:'other',eligible:true}]};
  const report={scope:{stopReason:'budget-reached'},challenge:{status:'completed'},searches:[{id:'lookup',sourceId:'gallery',status:'ok'}],
    candidates:[{id:'look',sourceId:'gallery',evidence:[{kind:'image'}]}],coverage:{checkedAt:snapshot.checkedAt,conclusion:'sampled',rows:[
      {id:'gallery',status:'case-reviewed',reason:'核对原图',searchIds:['lookup'],caseIds:['look']},
      {id:'other',status:'pending',reason:'还有相关分类待查'}]}};
  const check=r=>validateCoverage(r,snapshot).errors;
  assert.deepEqual(check(report),[]);
  for (const mutate of [r=>r.coverage.rows.pop(), r=>r.coverage.rows.push(r.coverage.rows[0]),
    r=>{r.coverage.rows[0].caseIds=[];}, r=>{r.coverage.rows[0].status='outside-task';},
    r=>{r.scope.stopReason='scope-exhausted';}, r=>{r.coverage.conclusion='exhausted-in-scope';r.scope.stopReason='scope-exhausted';}]) {
    const copy=structuredClone(report);mutate(copy);assert.ok(check(copy).length);
  }
});

test('deep visual search separates raw hits, repeated works, thumbnails and verified designs', () => {
  const r = fixture();
  const [a, b] = r.candidates;
  r.scope.visualPool = {target: 2};
  r.searches[0].resultUrls = [a.canonicalUrl];
  r.searches[1].resultUrls = [a.canonicalUrl, b.canonicalUrl];
  a.visualReview = {level:'original', designKey:'layout', imageId:'a-image'};
  b.visualReview = {level:'thumbnail', designKey:'layout', imageId:'b-image'};
  assert.equal(validateReport(r).valid, false);
  r.scope.visualPool.shortfall = '另一项只是相同布局的缩略图';
  const result = validateReport(r);
  assert.equal(result.valid, true, JSON.stringify(result.errors));
  assert.deepEqual(result.visualPool, {resultRows:3,distinctUrls:2,viewedDesigns:1,originalDesigns:1,qualifiedDesigns:1,qualifiedBySource:{[a.sourceId]:1}});
  a.visualReview.level = 'thumbnail';
  assert.equal(validateReport(r).valid, false);
  a.visualReview.level = 'original';
  a.visualReview.resultUrl = 'https://example.org/never-seen';
  assert.equal(validateReport(r).valid, false);
});

test('explicit deep mode rejects a shallow legacy report', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uipicks-deep-test-'));
  try {
    const file = path.join(dir, 'report.json');
    fs.writeFileSync(file, JSON.stringify(fixture()));
    const res = spawnSync(process.execPath, [script,file,'--visual-pool'], {encoding:'utf8'});
    assert.equal(res.status, 1);
    assert.equal(JSON.parse(res.stdout).errors.at(-1).code,'visual-pool');
  } finally {fs.rmSync(dir, {recursive:true});}
});

test('unrestricted design preflight requires a verified shortlist and an original that lost the comparison', () => {
  const report = fixture();
  const [first, backup] = report.candidates;
  report.scope.visualPool = {target:4};
  for (const candidate of report.candidates) {
    candidate.visualReview = {level:'original', designKey:candidate.id, imageId:candidate.id+'-image'};
  }
  for (const id of ['c', 'd']) {
    const variant = structuredClone(first);
    variant.id = id;
    variant.canonicalUrl = 'https://example.org/cases/'+id;
    variant.evidence[0] = {...variant.evidence[0], id:id+'-image', location:'https://example.org/'+id+'.png'};
    variant.evidence[1] = {...variant.evidence[1], id:id+'-page', location:variant.canonicalUrl};
    variant.originalCheck.evidenceIds = [id+'-page'];
    variant.visualReview = {level:'original', designKey:id, imageId:id+'-image'};
    variant.displayEvidenceIds = [id+'-image'];
    variant.checks.forEach(check => {check.evidenceIds = [id+'-image'];});
    report.candidates.push(variant);
    report.recommendations.push({...report.recommendations[0], candidateId:id});
  }
  for (const search of report.searches) {
    search.resultUrls = report.candidates.filter(item=>item.searchId===search.id).map(item=>item.canonicalUrl);
  }
  report.designBasis = {
    style: {
      sourceId:'example-library',
      selectedGuide:'https://example.org/style-a/DESIGN.md',
      options:[
        {product:'Style A', guide:'https://example.org/style-a/DESIGN.md', decision:'采用照片和中性背景的分工'},
        {product:'Style B', guide:'https://example.org/style-b/DESIGN.md', decision:'高密度布局与本次场景不符'}
      ],
      rules:[{section:'Surface',element:'路线正文',implementation:'奶油底与无影表面'}]
    },
    icons:{
      mode:'library', sourceId:'example-icons', set:'Example Icons',
      sourceUrl:'https://example.org/icons', licenseUrl:'https://example.org/license',
      convention:'24×24 矢量网格，统一圆端描边',
      items:[{name:'bookmark',control:'收藏按钮',original:'https://example.org/icons/bookmark'}]
    }
  };

  const check = record => validateReport(record, {designPreflight:true});
  assert.deepEqual(check(report).designPreflight, {ready:false, shortlistedDesigns:3, comparedOutDesigns:1});
  assert.equal(check(report).crossSite.status,'retry');

  const ungrounded = structuredClone(report);
  ungrounded.designBasis.style.selectedGuide = 'https://example.org/unknown-guide.md';
  delete ungrounded.designBasis.icons.items[0].original;
  const errors = check(ungrounded).errors;
  assert.ok(errors.some(error=>error.code==='design-style'));
  assert.ok(errors.some(error=>error.path==='designBasis.icons.items.original'));
  assert.equal(validateReport(ungrounded).valid, true);

  const one = structuredClone(report);
  one.recommendations = one.recommendations.slice(0,1);
  one.candidates.filter(item=>['c','d'].includes(item.id)).forEach(item=>{item.decision='alternative';});
  assert.equal(validateReport(one).valid, true);
  assert.deepEqual(check(one).designPreflight, {ready:false, shortlistedDesigns:1, comparedOutDesigns:3});

  const aliases = structuredClone(report);
  aliases.candidates.filter(item=>item.decision==='recommend').forEach(item=>{item.visualReview.designKey='same';});
  aliases.scope.visualPool.shortfall='同一布局的重复画面已合并';
  assert.equal(validateReport(aliases).valid, true);
  assert.equal(check(aliases).designPreflight.shortlistedDesigns, 1);
  assert.equal(check(aliases).valid, false);

  backup.visualReview.level = 'thumbnail';
  report.scope.visualPool.shortfall = '备选仅看了缩略图';
  assert.equal(validateReport(report).valid, true);
  assert.deepEqual(check(report).designPreflight, {ready:false, shortlistedDesigns:3, comparedOutDesigns:0});
});

test('first request for three references uses the shipped deep-search template before any preference feedback', () => {
  const template = require('../skills/uipicks-reference/references/report-template.json');
  const {researchProtocol} = require('../skills/uipicks-reference/assets/sources.json').policy;
  const report = fixture();
  report.request.text += '给我三个参考。';
  report.scope.visualPool = {...template.scope.visualPool, shortfall:'模拟来源只提供一份可核对的原图'};
  assert.equal(researchProtocol.coverage.defaultDepth, 'deep');
  assert.equal(report.scope.visualPool.target, researchProtocol.coverage.targetCandidates);
  assert.ok(report.scope.visualPool.target > 3);
  report.scope.stopReason = 'budget-reached';
  report.searches = report.searches.slice(0,1);
  report.candidates = report.candidates.slice(0,1);
  const [a] = report.candidates;
  report.searches[0].resultUrls = [a.canonicalUrl];
  a.visualReview = {level:'original',imageId:'a-image',designKey:'layout'};
  report.challenge = {status:'not-performed', reason:'等用户看过再决定是否扩大检索',
    searchIds:[],candidateIds:[],outcome:'not-performed'};
  assert.ok(validateReport(report).errors.some(error => error.code === 'first-search-depth'));
  const second = {id:'other',sourceId:'other-library',url:'https://example.org/templates',
    query:'多轮消息界面模板',round:'challenge',status:'ok',note:'另一个模板分类没有新线索',resultUrls:[]};
  report.searches.push(second);
  report.challenge = {status:'completed',reason:second.note,searchIds:[second.id],candidateIds:[],outcome:'no-candidate'};
  assert.equal(validateReport(report).valid, true);
  second.status = 'blocked';
  second.note = '模拟模板分类不能匿名访问';
  report.challenge = {status:'not-performed',reason:second.note,searchIds:[],candidateIds:[],outcome:'not-performed'};
  report.scope.stopReason = 'access-limited';
  report.scope.gaps = [second.note];
  assert.equal(validateReport(report).valid, true);
});

test('a first search with no accessible sources can report zero images honestly', () => {
  const r = fixture();
  r.scope = {...r.scope,stopReason:'access-limited',gaps:['原站预览不可读'],
    visualPool:{target:50,shortfall:'原站预览不可读'}};
  r.candidates = []; r.recommendations = [];
  r.searches = [{...r.searches[0],status:'blocked',note:'原站预览不可读'}];
  r.challenge = {status:'not-performed',reason:'原站预览不可读',searchIds:[],candidateIds:[],outcome:'not-performed'};
  const result = validateReport(r);
  assert.equal(result.valid,true,JSON.stringify(result.errors));
  assert.equal(result.visualPool.originalDesigns,0);
  assert.ok(result.warnings.some(warning=>warning.code==='visual-pool-shortfall'));
});

test('multiple states of one component count as one reviewed design and must use its own images', () => {
  const r = fixture();
  r.request.text = '找多选器，要看到展开列表和选中后的标签。';
  r.request.hardConditions = ['展开列表','选中后的标签'].map((basis, i) => ({
    id:['open','selected'][i], text:basis, kind:'visual', origin:'explicit', basis
  }));
  r.request.preferences = [];
  r.scope.visualPool = {target:1};
  const [a, b] = r.candidates;
  r.searches[0].resultUrls = [a.canonicalUrl];
  r.searches[1].resultUrls = [b.canonicalUrl];
  a.evidence[0].observation = '模拟展开列表画面';
  a.evidence.push({id:'selected-state',kind:'image',location:'https://example.org/selected.png',
    toolRef:'fixture:selected',observation:'模拟选中两个标签的画面'});
  a.checks = [{conditionId:'open',status:'pass',evidenceIds:['a-image']},
    {conditionId:'selected',status:'pass',evidenceIds:['selected-state']}];
  a.displayEvidenceIds = ['a-image','selected-state'];
  a.visualReview = {level:'original',imageId:'a-image',supportingImageIds:['selected-state'],designKey:'picker'};
  b.checks = r.request.hardConditions.map(({id}) => ({conditionId:id,status:'unknown',evidenceIds:[]}));
  b.visualReview = {level:'thumbnail',imageId:'b-image',designKey:'other'};
  const result = validateReport(r);
  assert.equal(result.valid, true, JSON.stringify(result.errors));
  assert.equal(result.visualPool.qualifiedDesigns, 1);
  assert.equal(result.visualPool.originalDesigns, 1);
  for (const ids of [[], ['b-image'], ['a-page']]) {
    a.visualReview.supportingImageIds = ids;
    const invalid = validateReport(r);
    assert.ok(invalid.errors.some(error => error.code === 'visual-pool'));
    assert.equal(invalid.visualPool.qualifiedDesigns, 0);
  }
});

// Exercise the standalone installed workflow, including cases a dimension-only check misses.
const {checkDesign}=require(path.join(path.dirname(script),'check-design.cjs'));
function designFixture(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'uipicks-master-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const write=(file,data)=>fs.writeFileSync(path.join(dir,file),typeof data==='string'||Buffer.isBuffer(data)?data:JSON.stringify(data));
 const name=path.join(dir,'review.json'), size={width:1,height:1};
 const board={id:'D',variant:'B',origin:'existing',kind:'fixed',state:'Default',baseline:size,target:size};
 const visual=Object.fromEntries(['type','color','rhythm','balance'].map(k=>[k,{result:'相当',observation:k}]));
 const b={screen:'A.png',id:'B',verdict:'通过',visual};
 const r={task:'Route profile',platform:'iOS',mode:'revision',scopeReason:'fixed direction',baseline:'before.json',guide:'guide.md',sharedFiles:['theme.css'],variants:['B'],
 references:[{source:'example',image:'original.png',region:'header',takeaway:'placement',extent:'screen',candidateId:'ref',kind:'product',platform:'iOS',state:'before hike'}],
 master:{...b,wholeScreen:{ref:'ref',match:'trail',firstLook:'name',choice:'map second',pass:true},stateScreen:'state.png',first:'name',second:'route',gap:'bad wrap',adjustment:'group',recheck:'fits',blockers:[]},delivery:{boards:'after.json',screens:[]}};
 const ios={environment:'test fixture',textScale:'125%'};
 for (const k of ['bottom','text','sheet','icons'])ios[k]={result:'通过',operation:k,evidence:'record.txt'};
 const final={...b,difference:'hierarchy',action:'plan',iconReview:'bookmark',ios};
 const after={artboards:[{...board,output:{...size,png:b.screen},content:{checked:'route',reachable:true,firstVisible:true}}]};
 write('before.json',{artboards:[board]});
 for (const file of ['theme.css','guide.md','record.txt','original.png','state.png'])write(file,file);
 write('A.png',Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9DvVQAAAAASUVORK5CYII=','base64'));
 write('state.png',Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64'));
 r.master.modern={reviewer:'fixture',comparison:'fixture',inventory:['A.png','state.png'],frames:['A.png','state.png'].map((file,i)=>({file,role:i?'key':'main',state:file,first:'fixture',reason:'fixture',score:9,sha256:require('crypto').createHash('sha256').update(fs.readFileSync(path.join(dir,file))).digest('hex')}))};
 require('./blind-test-fixture.cjs')(dir,r.master.modern,write);
 r.appearanceChange=false;
 r.userScope={request:'只改标题间距',quote:'只改标题间距',kind:'local',keep:'地图和路线',change:'间距'};
 function run(stage){write('review.json',r);write('after.json',after);return checkDesign('--'+stage,name)}
 return {r,after,final,write,run,pass(){assert.equal(run('master').status,'ready');r.delivery.screens=[final];assert.equal(run('delivery').status,'ready')}};
}
test('局部图、宣传图和未确认的旧示例不能作整屏对标',t=>{
 const {r,run}=designFixture(t),ref=r.references[0];
 ref.extent='detail'; assert.equal(run('master').status,'invalid');
 ref.extent='screen';ref.kind='promo';assert.equal(run('master').status,'invalid');
 ref.kind='approved';assert.equal(run('master').status,'invalid');
 ref.approval='user chose this view';assert.equal(run('master').status,'ready');
});
test('视觉返工拒绝未留试排、成稿自比与未解决问题',t=>{
 const {r,run}=designFixture(t),v=r.master.wholeScreen;
 v.pass=false;assert.equal(run('master').status,'invalid');v.pass=true;
 r.appearanceChange=true;assert.equal(run('master').status,'invalid');
 v.trial='A.png';assert.equal(run('master').status,'invalid');
 v.trial='state.png';assert.equal(run('master').status,'invalid');
});
test('交付只给实际复核的图片输出摘要',t=>{
 const f=designFixture(t);f.pass();const result=f.run('delivery');
 assert.equal(result.wholeScreen,1);assert.match(result.approvedScreens[0].sha256,/^[a-f0-9]{64}$/);
 f.r.master.wholeScreen.firstLook='changed';assert.equal(f.run('delivery').approvedScreens,undefined);
});
test('缺少四项对标或有关键退步时不形成母稿凭据',t=>{
 const {r,run}=designFixture(t);const color=r.master.visual.color;
 delete r.master.visual.color; assert.equal(run('master').status,'invalid');
 r.master.visual.color={...color,result:'退步'};assert.equal(run('master').status,'invalid');
 Object.assign(r.master.visual.color,{critical:false,tradeoff:'less contrast on decoration'});
 r.master.blockers=['hidden']; assert.equal(run('master').status,'invalid');
 r.master.blockers=[];assert.equal(run('master').status,'ready');
});
test('拒绝母稿和压力图用同一个文件，拒绝尺寸错误',t=>{
 const {r,run}=designFixture(t);
 r.master.stateScreen=r.master.screen;assert.equal(run('master').status,'invalid');
 r.master.stateScreen='state.png';r.master.scale=2;assert.equal(run('master').status,'invalid');
});
test('不能绕过母稿验收或在通过后偷换样式',t=>{
 const f=designFixture(t);f.r.delivery.screens=[f.final];assert.equal(f.run('delivery').status,'invalid');
 f.r.delivery.screens=[];f.pass();f.write('theme.css','new');assert.equal(f.run('delivery').status,'invalid');
});
test('首屏被遮挡、清单漏项或重写目标时阻止交付',t=>{
 const f=designFixture(t);f.pass();const a=f.after.artboards[0];
 a.content.firstVisible=false;assert.equal(f.run('delivery').status,'invalid');a.content.firstVisible=true;
 a.target={width:1,height:2};assert.equal(f.run('delivery').status,'invalid');
 f.after.artboards=[];assert.equal(f.run('delivery').status,'invalid');
});
test('逐项保留 iOS 未核验、失败、无证据及缺稿结果',t=>{
 const f=designFixture(t);f.pass();const x=f.final.ios.sheet;
 x.result='未核验';assert.deepEqual(f.run('delivery').unverified,['B sheet']);assert.equal(f.run('delivery').status,'limited');
 x.result='失败';assert.equal(f.run('delivery').status,'invalid');
 x.result='通过';x.evidence='missing';assert.equal(f.run('delivery').status,'invalid');
 f.r.delivery.screens=[];assert.equal(f.run('delivery').status,'invalid');
});

const {reviewSources,plan:sourcePlan}=require('../skills/uipicks-reference/scripts/review-sources.cjs');
function openResearchFixture(){
  const snapshot={checkedAt:'2026-12-13',sources:Array.from({length:9},(_,i)=>({
    id:'s'+i,url:'https://s'+i+'.example/',eligible:true,materials:i===8?['icons']:['screens'],platforms:['ios']
  }))};
  const report={coverage:sourcePlan(snapshot,'ios'),candidates:[],searches:[],recommendations:[],challenge:{}};
  report.coverage.rows.forEach((row,i)=>{
    row.status='case-reviewed';
    const search={id:'q'+i,sourceId:row.id,url:snapshot.sources[i].url+'maps/',status:'ok',depth:'results',round:i<4?'initial':'challenge',resultUrls:[]};
    report.searches.push(search);
    for(let n=0;n<14;n++){
      const id='i'+i+'x'+n,location=search.url+n+'.png';
      search.resultUrls.push(location);
      const decision=n===0?'recommend':n===1?'alternative':'reject';
      const c={id,sourceId:row.id,searchId:search.id,evidence:[{kind:'image',id,location}],decision,
        visualReview:{imageId:id,designKey:id,level:n<7?'original':'thumbnail'},checks:[{status:n<2?'pass':'fail'}],
        assessments:{functional:{result:'pass',reason:'位置对应'},aesthetic:{result:'pass',reason:'色彩层级'}}};
      report.candidates.push(c);
      if(n===0&&i<8)report.recommendations.push({candidateId:id,track:i%2?'functional':'aesthetic',region:'地图'});
      if(i===8)c.decision='reject';
    }
  });
  return {snapshot,report};
}
test('开放设计只计真实图库，同域入口合并，图标不计',()=>{
  const {report,snapshot}=openResearchFixture();
  const valid=reviewSources(report,snapshot);
  assert.equal(valid.status,'ready');
  assert.deepEqual(valid.counts,{searched:8,libraries:8,images:112,designs:56,qualified:16});
  snapshot.sources[0].url=snapshot.sources[1].url;
  report.searches[0].url=report.searches[1].url;
  assert.equal(reviewSources(report,snapshot).counts.searched,7);
  assert.equal(reviewSources(report,snapshot).status,'retry');
});
test('有入口而无实际作品则指定回查站点，文档不能替代图库',()=>{
  const {report,snapshot}=openResearchFixture();
  report.searches[1].depth='entry';
  const result=reviewSources(report,snapshot);
  assert.equal(result.status,'retry');assert.equal(result.next[0].id,'s1');
  assert.equal(result.counts.libraries,7);
  report.coverage.rows[8].role='core';
  assert.ok(reviewSources(report,snapshot).problems.some(e=>e.code==='wrong-source'));
});
test('功能与审美须分别给出取舍，同时要有未入选对手',()=>{
  const {report,snapshot}=openResearchFixture();
  report.candidates[2].assessments.aesthetic.reason='位置对应';
  assert.ok(reviewSources(report,snapshot).problems.some(e=>e.code==='separate-review'));
  for(const c of report.candidates.filter(c=>c.decision==='alternative'))c.assessments.aesthetic.result='reject';
  assert.ok(reviewSources(report,snapshot).problems.some(e=>e.code==='compare-track'));
  report.candidates[0].assessments.aesthetic.result='reject';
  assert.ok(reviewSources(report,snapshot).problems.some(e=>e.code==='track-mismatch'));
});
test('同站翻页、全重复图片、缺少新图库不能算独立补查',()=>{
  const {report,snapshot}=openResearchFixture();
  for(const c of report.candidates.slice(56))c.visualReview.designKey=report.candidates[1].id;
  const review=reviewSources(report,snapshot);
  assert.equal(review.counts.designs,28);
  assert.ok(review.problems.some(p=>p.code==='new-gallery'));
  assert.ok(review.problems.some(p=>p.code==='duplicate-source'));
});
test('集中度超过四成须有异站核图和比较结论，未完成不放行',()=>{
  const {report,snapshot}=openResearchFixture();
  for(let i=0;i<70;i++){
    const c=structuredClone(report.candidates[4]);
    c.id=c.visualReview.designKey='extra'+i;c.evidence[0].location+='?extra='+i;report.candidates.push(c);
  }
  const review=reviewSources(report,snapshot);
  assert.equal(review.status,'retry');
  assert.ok(review.dominant.includes('s0.example'));
  report.challenge.concentration={'s0.example':'独立比较了地图、图表与同类布局，新来源缺少对应状态'};
  assert.equal(reviewSources(report,snapshot).status,'ready');
});
test('确有阻碍时仅允许有限说明，不能给缺独立判断的记录放行',()=>{
  const {report,snapshot}=openResearchFixture();
  report.scope={stopReason:'access-limited',limitEvidence:'访问限制详见 q4 至 q7',gaps:['其他站无法打开']};
  for(const s of report.searches.slice(4)){s.status='blocked';s.note='受限';}
  assert.equal(reviewSources(report,snapshot).status,'limited');
  delete report.candidates[0].assessments;
  assert.equal(reviewSources(report,snapshot).status,'retry');
});

test('原有方向或 scopeReason 无法豁免 App 深查',t=>{
 const f=designFixture(t),r=f.r,scope=r.userScope;
 delete r.userScope;
 assert.match(f.run('master').errors.join(),/检索复核/);
 r.userScope={...scope,quote:'与用户要求无关'};
 assert.match(f.run('master').errors.join(),/逐字/);
 r.userScope=scope;r.appearanceChange=true;
 assert.match(f.run('master').errors.join(),/整屏/);
 r.appearanceChange=false;r.userScope={...scope,kind:'sources'};
 assert.match(f.run('master').errors.join(),/限定来源/);
 r.userScope={kind:'sources',request:'只使用 A 的图',quote:'只使用 A 的图',keep:'地图',change:'间距',sources:['A']};
 f.pass();
});
