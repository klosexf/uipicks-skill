'use strict';

// Node 18+. Only "test" needs an existing Playwright installation.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const ids = ['A','B'];
const read = f => fs.readFileSync(f,'utf8');
const json = f => JSON.parse(read(f));
const hash = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
const normalize = s => s.replace(/\s+/g,' ').trim();
const key = s => typeof s==='string' && /^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/.test(s);
function requireThat(ok, message) { if(!ok) throw new Error(message); }
function text(obj, names, label='') {
  for (const k of names.split(' ')) requireThat(typeof obj?.[k]==='string' && obj[k].trim(), label+' 缺少 '+k);
}
function proof(checks, context) {
  requireThat(checks && Object.keys(checks).length && Object.entries(checks).every(([k,v])=>key(k)&&typeof v==='string'&&v.trim()),context+' 需要非空的可见结果');
}
function load(file) {
  const d=json(file), root=fs.realpathSync(path.dirname(file));
  function local(name, ext) {
    requireThat(typeof name==='string' && !path.isAbsolute(name) && ext.test(name),'需使用任务目录内的相对文件名');
    const f=fs.realpathSync(path.resolve(root,name));
    requireThat(f.startsWith(root+path.sep) && ext.test(f) && fs.statSync(f).isFile(),'文件超出任务目录');
    return f;
  }
  text(d,'title start variable constants goal limits');
  text(d.decision,'pick why switchWhen risk');
  requireThat(['A','B','tie','pending'].includes(d.decision.pick),'pick 可选 A、B、tie、pending');
  requireThat(Array.isArray(d.acceptance)&&d.acceptance.length&&d.acceptance.every(x=>typeof x==='string'&&x.trim()),'缺少验收条件');
  const {width,height,input}=d.viewport||{};
  const min=d.viewport?.minTarget;
  const compact=d.viewport?.compactWidth;
  if(compact!==undefined)requireThat(input==='touch'&&min&&width<=500&&Number.isInteger(compact)&&compact>=300&&compact<=500,'compactWidth 需要触屏画板、minTarget 和 300–500 的对照页宽度');
  if(min!==undefined) requireThat(input==='touch'&&Number.isInteger(min)&&min>0&&min<=Math.min(width,height),'minTarget 需要触屏画板内的正整数');
  requireThat(Number.isInteger(width)&&Number.isInteger(height)&&width>=240&&height>=240&&width<=3840&&height<=3840&&['touch','mouse'].includes(input),'需要有效的 viewport 和 touch 或 mouse');
  requireThat(Array.isArray(d.sources),'sources 须为数组');
  if(!d.sources.length) text(d,'sourceGap');
  for(const s of d.sources) {
    text(s,'name url evidence');
    const url=new URL(s.url);
    requireThat(['https:','http:'].includes(url.protocol)&&!url.username&&!url.password,'来源必须是公开网址');
  }
  for(const id of ids) text(d.variants?.[id],'name benefit cost',id);
  requireThat(d.variants.A.name!==d.variants.B.name,'请说明两方案的差异');
  const app=read(local(d.prototype,/\.html$/i));
  requireThat(/<head[\s>]/i.test(app)&&/data-act/.test(app)&&/data-proof/.test(app),'原型需有 head、data-act 操作和 data-proof 结果');
  proof(d.initial,'起点');
  requireThat(Array.isArray(d.tasks)&&d.tasks.length,'缺少任务');
  const seen=new Set();
  for(const t of d.tasks) {
    text(t,'id kind title instruction');
    requireThat(['primary','risk','recovery','alternate'].includes(t.kind)&&key(t.id)&&!seen.has(t.id),'任务 id 重复或类型无效');
    seen.add(t.id);
    requireThat(Array.isArray(t.stages)&&t.stages.length,t.id+' 缺少动作');
    for (const stage of t.stages) {
      proof(stage.expect,t.id);
      for(const id of ids) {
        const ops=stage[id];
        requireThat(Array.isArray(ops)&&ops.length,t.id+' 缺少 '+id+' 路径');
        const previous=t.stages[t.stages.indexOf(stage)-1]?.expect||d.initial;
        const unchanged=Object.entries(stage.expect).every(([k,v])=>previous[k]!==undefined&&normalize(v)===normalize(previous[k]));
        if(unchanged)requireThat(ops.some(op=>op.expect&&Object.entries(op.expect).some(([k,v])=>previous[k]===undefined||normalize(v)!==normalize(previous[k]))),t.id+' '+id+' 返回原状态须先检查可见的中间变化');
        for(const op of ops) {
          requireThat(key(op)||(key(op?.target)&&(op.type==='click'||(typeof op.value==='string'&&['fill','press'].includes(op.type)))),t.id+' 操作格式无效');
          if(op.expect) proof(op.expect,t.id+' '+id+' 局部结果');
        }
      }
    }
  }
  for(const kind of ['primary','risk','recovery']) requireThat(d.tasks.some(t=>t.kind===kind),'缺少 '+kind+' 任务');
  const shell=read(path.join(__dirname,'../assets/interaction-comparison.html'));
  // Replaying a measured design requires the same visual coverage, even if a row and
  // its matching score are deleted together. Changing a grade still runs checkModern.
  const inventory=ids.map(id=>d.modern?.[id]?.inventory);
  const fingerprint=hash([app,shell,inventory,read(__filename),d.viewport,d.start,d.goal,d.variable,d.constants,d.initial,d.tasks,d.variants.A.name,d.variants.B.name]);
  let prior;
  if(d.previous) {
    text(d.previous,'title note image');
    const image=local(d.previous.image,/\.(png|jpe?g|webp)$/i);
    const type=path.extname(image).slice(1).toLowerCase().replace('jpg','jpeg');
    prior={...d.previous,image:'data:image/'+type+';base64,'+fs.readFileSync(image).toString('base64')};
  }
  return {d,app,shell,fingerprint,prior,root};
}

function evaluate(model, data, secondary=false) {
  if(!data) return {status:'draft',runs:[]};
  const {fingerprint,d}=model;
  requireThat(data.fingerprint===fingerprint,'原型、任务、画面清单或执行器发生了变化，请重新实测');
  text(data,'environment date');
  requireThat(['browser','dom'].includes(data.method),'需声明浏览器或 DOM 逻辑验证方式');
  requireThat(Array.isArray(data.runs)&&data.runs.length===2*d.tasks.length,'两侧都需要完整记录');
  const runs=[];
  for (const t of d.tasks) for (const id of ids) {
    const run=data.runs.find(r=>r.task===t.id&&r.id===id);
    requireThat(run&&Array.isArray(run.trace)&&Array.isArray(run.snapshots),'缺少 '+t.id+' / '+id);
    const ops=t.stages.flatMap(s=>s[id]);
    const checks=[d.initial,...t.stages.flatMap(s=>[...s[id].filter(op=>op.expect).map(op=>op.expect),s.expect])];
    requireThat(run.trace.length<=ops.length&&run.trace.every((x,i)=>x.label?.trim()&&hash(x.op)===hash(ops[i])),'操作记录和计划不一致');
    const passed=!run.error&&run.trace.length===ops.length&&run.snapshots.length===checks.length&&
      checks.every((expected,i)=>Object.entries(expected).every(([k,v])=>run.snapshots[i]?.[k]===normalize(v)));
    requireThat(passed||typeof run.error==='string'&&run.error.trim(),'实测值与预期不符，重新运行以记录失败步骤');
    runs.push({...run,passed,count:passed?run.trace.length:null});
  }
  if(d.viewport.compactWidth&&!secondary&&data.method==='browser'){
    requireThat(data.narrow?.width===d.viewport.compactWidth&&data.narrow.method==='browser','缺窄屏回放，请重新实测');
    const narrow=evaluate(model,data.narrow,true);
    for(let i=0;i<runs.length;i++)if(!narrow.runs[i].passed){
      const row=runs[i];row.error=[row.error,'窄屏 '+narrow.runs[i].error].filter(Boolean).join(' / ');row.passed=false;row.count=null;
    }
  }
  return {status:runs.every(r=>r.passed)?(data.method==='dom'?'simulated':'verified'):'failed',method:data.method,environment:data.environment,date:data.date,runs};
}

function appScores(model){
  const {appSurface,checkModern}=require('./check-design.cjs');
  const {d,root,app}=model;
  if(!(d.modern||d.surface==='app'||appSurface(d.platform)||(d.viewport.input==='touch'&&d.viewport.width<=500)))return;
  const digest=crypto.createHash('sha256').update(app).digest('hex');
  requireThat(d.modern?.prototypeSha256===digest,'App 现代感未验或原型有变化，请逐屏复评至 9 分');
  const scores=Object.fromEntries(ids.map(id=>[id,checkModern(d.modern[id],root)]));
  const main=id=>d.modern[id].frames.find(f=>f.role==='main').sha256;
  if(main('A')===main('B')){
    const key=id=>d.modern[id].frames.find(f=>f.role==='key').sha256;
    requireThat(key('A')!==key('B'),'A/B 不得复用完全相同的首屏和关键状态评分证据');
  }
  model.researchGate=require('./app-research.cjs').inspect(d,root);
  return scores;
}
function render(model, results) {
  const {d,app,shell,prior}=model;
  if(results)appScores(model);
  const {modern,research,researchAudit,profiles,userScope,...plan}=d;
  const payload=JSON.stringify({plan:{...plan,previous:prior},app,results:evaluate(model,results)}).replace(/</g,'\\u003c');
  return shell.replace('/*UIPICKS_DATA*/null',()=>payload);
}

async function measure(model, channel, compact=false) {
  let pw;
  for(const name of ['playwright','playwright-core']) {
    try { pw=require(require.resolve(name,{paths:[process.cwd(),__dirname]}));break; } catch(e) { if(e.code!=='MODULE_NOT_FOUND') throw e; }
  }
  requireThat(pw,'未找到 Playwright。使用已有浏览器手测并说明范围，或生成未验收预览。');
  const {d}=model, {width,height,input}=d.viewport;
  const browser=await pw.chromium.launch({headless:true,args:['--renderer-process-limit=1'],...(channel?{channel}:{})});
  try {
    const report={method:'browser',fingerprint:model.fingerprint,date:new Date().toISOString(),environment:'Chromium '+browser.version()+' · '+width+' × '+height+' · '+(input==='touch'?'触屏模拟':'鼠标'),runs:[]};
    const html=render(model);
    if(compact)report.width=d.viewport.compactWidth;
    const page=await browser.newPage({viewport:{width:compact?d.viewport.compactWidth:Math.max(1260,width+40),height:height+(compact?760:240)},hasTouch:input==='touch',reducedMotion:'reduce'});
    page.setDefaultTimeout(3500);
    await page.route('**/*',route=>route.abort());
    await page.setContent(html,{waitUntil:'load',timeout:15000});
    for (const t of d.tasks) for (const id of ids) {
      const run={id,task:t.id,trace:[],snapshots:[]};
      report.runs.push(run);
      try {
        await page.evaluate(({task,side})=>window.openComparison(task,side),{task:t.id,side:id});
        const frame=page.frameLocator('#frame'+id);
        const probe=async expected=>{
          const actual={};
          run.snapshots.push(actual);
          // Read all fields from the active layer at the same instant, including when a dialog animates.
          const until=Date.now()+1900;
          let bad;
          do{
            const sample=await frame.locator('html').evaluate((_,expected)=>window.__uipicksSample(expected),expected);
            bad=Object.keys(expected).find(k=>sample[k]!==normalize(expected[k]));
            if(!bad||Date.now()>=until){Object.assign(actual,sample);break}
            await page.waitForTimeout(55);
          }while(true);
          requireThat(!bad,bad+' 预期「'+expected[bad]+'」，实际「'+(actual[bad]??'当前层无唯一可见结果')+'」');
          // Measure inside the product, independently of any zoom on the comparison page.
          const issue=await frame.locator('html').evaluate(async (root,min)=>{
            const visible=el=>el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden';
            for(const el of root.querySelectorAll('[data-art]')){
              if(!visible(el)) continue;
              const name=el.dataset.art||el.tagName;
              let image=el;
              if(!(el instanceof HTMLImageElement)){
                const bg=getComputedStyle(el).backgroundImage.match(/url\("([^"]+)"\)/);
                if(!bg) return name+' 缺少背景图';
                image=new Image();
                image.src=bg[1];
              }
              try{
                await image.decode();
                if(!image.naturalWidth||!el.clientWidth||!el.clientHeight) return name+' 图片或容器为空';
              }catch{return name+' 图片未能解码';}
            }
            if(min){
              for(const zone of root.querySelectorAll('dialog[open],[aria-modal="true"],[data-uipicks-modal]')){
                if(!visible(zone))continue;
                const bound=zone.getBoundingClientRect();
                for(const item of zone.querySelectorAll('[data-act]')){
                  if(!visible(item)||item.closest('[data-horizontal-scroll]'))continue;
                  const rect=item.getBoundingClientRect();
                  if(rect.left<bound.left-1||rect.right>bound.right+1)return item.dataset.act+' 超出弹层边界';
                  for(let p=item.parentElement;p&&p!==zone;p=p.parentElement){
                    if(getComputedStyle(p).display==='flex'&&p.querySelectorAll('[data-act]').length>1&&p.scrollWidth>p.clientWidth+1&&p.clientWidth)return item.dataset.act+' 所在行横向溢出 '+(p.scrollWidth-p.clientWidth)+'px';
                  }
                }
              }
              if(root.scrollWidth>root.clientWidth+1) return '页面横向溢出 '+(root.scrollWidth-root.clientWidth)+'px';
              for(const el of root.querySelectorAll('[data-act]')){
                if(!visible(el)) continue;
                const r=el.getBoundingClientRect();
                if(Math.min(r.width,r.height)<min) return el.dataset.act+' 触区 '+r.width+' × '+r.height+'，要求至少 '+min+' × '+min;
              }
            }
            return '';
          },d.viewport.minTarget);
          requireThat(!issue,issue);
        };
        await probe(d.initial);
        const size=await frame.locator('html').evaluate(()=>[innerWidth,innerHeight]);
        const expectedWidth=compact?await page.locator('#frame'+id).evaluate(el=>el.parentElement.clientWidth):width;
        requireThat(size[0]===expectedWidth&&size[1]===height,'实际画板不一致 '+size);
        if(compact)run.productWidth=size[0];
        for(const stage of t.stages) {
          for(const op of stage[id]) {
            const target=typeof op==='string'?op:op.target;
            const control=frame.locator('[data-act="'+target+'"]:visible');
            await control.waitFor({state:'visible'});
            const label=await control.evaluate(e=>e.getAttribute('aria-label')||e.innerText.trim()||e.getAttribute('placeholder')||e.dataset.act);
            if(op.type==='fill') await control.fill(op.value);
            else if(op.type==='press') await control.press(op.value);
            else if(input==='touch') await control.tap();
            else await control.click();
            run.trace.push({op,label:normalize(label)+(op.type==='press'?' ⌨ '+op.value:op.type==='fill'?' · 输入':'')});
            if(op.expect) await probe(op.expect);
          }
          await probe(stage.expect);
        }
        const progress=await frame.locator('html').evaluate(()=>window.__uipicksJourney());
        requireThat(progress.done,'页面进度与操作轨迹不一致，检查第 '+(progress.index+1)+' 步');
      } catch(e) { run.error=String(e.message).split('\n')[0].slice(0,240); }
    }
    return report;
  } finally {await browser.close();}
}

async function main([cmd,plan,dest,extra]) {
  requireThat(plan&&['test','build','check'].includes(cmd),'用法：test 计划.json 实测.json [chrome] | build 计划.json 对比.html [实测.json] | check 计划.json [实测.json]');
  const model=load(plan);
  if(cmd==='check') {
    const result=evaluate(model,dest?json(dest):undefined);
    console.log(JSON.stringify({status:result.status,tasks:model.d.tasks.length,modernScores:dest&&result.status!=='failed'?appScores(model):undefined}));
    if(result.status==='failed') process.exitCode=1;
    return;
  }
  requireThat(dest&&dest.endsWith(cmd==='test'?'.json':'.html'),'请指定新的输出文件');
  requireThat(!fs.existsSync(dest),'输出已存在，请另选文件名');
  if(cmd==='build') {
    if(!extra)appScores(model);
    fs.writeFileSync(dest,render(model,extra?json(extra):undefined),{flag:'wx'});
    return;
  }
  const data=await measure(model,extra);
  if(model.d.viewport.compactWidth){
    data.narrow=await measure(model,extra,true);
    data.environment+=' · 另测 '+data.narrow.width+'px 窄屏';
  }
  fs.writeFileSync(dest,JSON.stringify(data,null,2)+'\n',{flag:'wx'});
  const result=evaluate(model,data);
  for(const run of result.runs)console.log(run.task,run.id,run.passed?run.count:run.error);
  if(result.status==='failed')process.exitCode=1;
}
module.exports={load,render,evaluate,measure,appScores};
if(require.main===module)main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1});
