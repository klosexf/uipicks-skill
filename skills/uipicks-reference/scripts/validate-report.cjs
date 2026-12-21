'use strict';

const {reviewSources}=require('./review-sources.cjs');
// Read-only structural checks. No network, image recognition or model calls.
function validateReport(input, {designPreflight = false, profiles, crossSite = false} = {}) {
  const errors=[], warnings=[];
  const issue=(code,at,message)=>errors.push({code,path:at,message});
  const warn=(code,message)=>warnings.push({code,message});
  const object=value=>value!==null && typeof value==='object' && !Array.isArray(value);
  const text=value=>typeof value==='string' && value.trim().length>0;
  const list=(value,at)=>{
    if (!Array.isArray(value)) {issue('shape',at,'必须为数组');return [];}
    return value;
  };
  const strings=(value,at)=>{
    const items=list(value,at);
    if (items.some(item=>!text(item))) issue('shape',at,'数组项必须为非空字符串');
    return items.filter(text);
  };
  const url=(value,at,allowLocal=false)=>{
    if (allowLocal && text(value) && (/^\/(?!\/)/.test(value) || /^[A-Za-z]:[\\/]/.test(value))) return value;
    try {
      const parsed=new URL(value);
      if (!['http:','https:'].includes(parsed.protocol) || parsed.username || parsed.password) throw new Error();
      if (!/^#!?\//.test(parsed.hash)) parsed.hash='';
      return parsed.href.replace(/\/$/,'');
    } catch {issue('url',at,'须为无凭据的 HTTP(S) URL；证据另允许本地绝对路径');return '';}
  };
  const index=(items,at)=>{
    const result=new Map();
    items.forEach((item,i)=>{
      if (!object(item) || !text(item.id)) {issue('shape',`${at}[${i}]`,'条目须有非空 id');return;}
      if (result.has(item.id)) issue('duplicate-id',`${at}[${i}].id`,'id 重复');
      else result.set(item.id,item);
    });
    return result;
  };
  const report=object(input)?input:{};
  if (!object(input)) issue('shape','$','记录必须为 JSON 对象');
  if (report.schemaVersion!==1) issue('shape','schemaVersion','只支持 schemaVersion=1');
  const request=object(report.request)?report.request:{};
  if (!text(request.text)) issue('request','request.text','保留用户原话');
  const assumptions=strings(request.assumptions,'request.assumptions');
  const conditions=list(request.hardConditions,'request.hardConditions');
  if (!conditions.length) issue('request','request.hardConditions','至少定义一个可检查的硬条件');
  const conditionById=index(conditions,'request.hardConditions');
  const provenance=(item,at)=>{
    if (!object(item) || !text(item.text) || !text(item.basis) || !['explicit','inferred'].includes(item.origin)) {
      issue('provenance',at,'需填写 text、origin（explicit/inferred）及 basis');return;
    }
    if (item.origin==='explicit' && (!text(request.text) || !request.text.includes(item.basis))) issue('provenance',at,'explicit 的 basis 必须摘自用户原话');
    if (item.origin==='inferred' && !assumptions.includes(item.basis)) issue('provenance',at,'inferred 的依据必须同时列入 assumptions 披露');
  };
  conditions.forEach((item,i)=>{
    provenance(item,`request.hardConditions[${i}]`);
    if (!['visual','access','implementation'].includes(item?.kind)) issue('request',`request.hardConditions[${i}].kind`,'条件类型须为 visual/access/implementation');
  });
  list(request.preferences,'request.preferences').forEach((item,i)=>provenance(item,`request.preferences[${i}]`));

  const scope=object(report.scope)?report.scope:{};
  if (!text(scope.description) || !text(scope.budget) || !text(scope.stopDetail) || scope.claim!=='within-reviewed-scope') issue('scope','scope','需声明搜索范围、预算、停止说明及 within-reviewed-scope');
  if (!['scope-exhausted','no-better-found','budget-reached','access-limited'].includes(scope.stopReason)) issue('stop-reason','scope.stopReason','停止原因无效');
  const gaps=strings(scope.gaps,'scope.gaps');
  if (['budget-reached','access-limited'].includes(scope.stopReason) && !gaps.length) issue('scope','scope.gaps','预算或访问受限时必须披露缺口');

  const searches=list(report.searches,'searches'), searchById=index(searches,'searches');
  searches.forEach((search,i)=>{
    if (!object(search)) return;
    if (!text(search.sourceId) || !text(search.query) || !text(search.note) || !['initial','challenge'].includes(search.round) || !['ok','blocked'].includes(search.status)) issue('search',`searches[${i}]`,'填写来源、实际查询/分类路径、轮次、状态及观察');
    url(search.url,`searches[${i}].url`);
  });
  const candidates=list(report.candidates,'candidates'), candidateById=index(candidates,'candidates');
  const canonicalCases=new Set(), evidenceIds=new Set();
  let viewedCandidates=0;
  candidates.forEach((candidate,i)=>{
    if (!object(candidate)) return;
    const at=`candidates[${i}]`;
    if (!text(candidate.title) || !text(candidate.reason) || !['recommend','reject','alternative','unverified'].includes(candidate.decision)) issue('candidate',at,'候选需名称、结论和具体理由');
    const canonical=url(candidate.canonicalUrl,at+'.canonicalUrl');
    if (canonical && canonicalCases.has(canonical)) issue('duplicate-case',at+'.canonicalUrl','同一原始案例只能记录一次；转载发现路径记入检索记录');
    canonicalCases.add(canonical);
    const search=searchById.get(candidate.searchId);
    if (!search || search.sourceId!==candidate.sourceId || search.status!=='ok') issue('search-reference',at+'.searchId','候选须关联同一来源的成功检索记录');
    const evidence=list(candidate.evidence,at+'.evidence'), evidenceById=index(evidence,at+'.evidence');
    evidence.forEach((item,j)=>{
      if (!object(item)) return;
      if (evidenceIds.has(item.id)) issue('duplicate-id',`${at}.evidence[${j}].id`,'证据 id 在整份记录中须唯一');
      evidenceIds.add(item.id);
      if (!['image','page','interaction','code'].includes(item.kind) || !text(item.toolRef) || !text(item.observation)) issue('evidence',`${at}.evidence[${j}]`,'证据需类型、实际工具引用及可观察描述');
      url(item.location,`${at}.evidence[${j}].location`,true);
    });
    if (evidence.some(item=>object(item) && item.kind==='image' && text(item.toolRef) && text(item.observation))) viewedCandidates++;
    const displayed=strings(candidate.displayEvidenceIds,at+'.displayEvidenceIds');
    for (const id of displayed) {
      if (evidenceById.get(id)?.kind!=='image') issue('display-image',at+'.displayEvidenceIds','交付画面须引用本候选的图片证据');
    }
    const checks=list(candidate.checks,at+'.checks'), checkById=new Map();
    checks.forEach((check,j)=>{
      if (!object(check)) {issue('shape',`${at}.checks[${j}]`,'检查须为对象');return;}
      if (checkById.has(check.conditionId)) issue('duplicate-check',at+'.checks','同一硬条件不可重复检查以掩盖失败');
      else checkById.set(check.conditionId,check);
      if (!conditionById.has(check.conditionId) || !['pass','fail','unknown'].includes(check.status)) issue('hard-condition',`${at}.checks[${j}]`,'硬条件引用或检查状态无效');
      const proof=strings(check.evidenceIds,`${at}.checks[${j}].evidenceIds`);
      if (check.status!=='unknown' && !proof.length) issue('evidence-reference',`${at}.checks[${j}]`,'通过或失败均需实际证据；未核验使用 unknown');
      for (const id of proof) if (!evidenceById.has(id)) issue('evidence-reference',`${at}.checks[${j}]`,'不得引用其他候选或不存在的证据');
    });
    for (const [id,condition] of conditionById) {
      const check=checkById.get(id);
      if (!check) issue('hard-condition',at+'.checks','每个硬条件均须记录 pass/fail/unknown');
      if (candidate.decision!=='recommend') continue;
      if (!check || check.status!=='pass') issue('hard-condition',at+'.checks','主推荐的全部硬条件须通过');
      if (condition.kind==='visual' && (!Array.isArray(check?.evidenceIds) || !check.evidenceIds.length || check.evidenceIds.some(proof=>!displayed.includes(proof) || evidenceById.get(proof)?.kind!=='image'))) issue('display-condition',at+'.checks','视觉硬条件须由交付图或配套上下文图证明');
    }
    if (candidate.decision==='recommend' && !displayed.some(id=>evidenceById.get(id)?.kind==='image')) issue('display-image',at+'.displayEvidenceIds','主推荐必须交付实际看过的图片');
    if (candidate.decision==='recommend') {
      const original=object(candidate.originalCheck)?candidate.originalCheck:{};
      if (!['opened','blocked','not-checked'].includes(original.status) || !text(original.note)) issue('original-check',at+'.originalCheck','主推荐须记录免费匿名原站访问结果，或工具/访问限制');
      const proof=strings(original.evidenceIds,at+'.originalCheck.evidenceIds');
      if (original.status==='not-checked' && proof.length) issue('original-check',at+'.originalCheck','未访问原站不得填写已执行证据');
      if (['opened','blocked'].includes(original.status) && (!proof.length || proof.some(id=>{
        const item=evidenceById.get(id);
        return item?.kind!=='page' || url(item.location,at+'.originalCheck.location')!==canonical;
      }))) issue('original-check',at+'.originalCheck','原站访问结果须关联该原始案例 URL 的页面或失败响应证据');
      if (original.status!=='opened') warn('original-limited','有主推荐未完成原站核验，须逐项披露限制。');
    }
  });

  const recommendations=list(report.recommendations,'recommendations'), recommendedIds=new Set();
  recommendations.forEach((item,i)=>{
    if (!object(item)) {issue('recommendation',`recommendations[${i}]`,'推荐须为对象');return;}
    if (recommendedIds.has(item.candidateId) || candidateById.get(item.candidateId)?.decision!=='recommend' || !text(item.reason) || !text(item.tradeoff)) issue('recommendation',`recommendations[${i}]`,'推荐须唯一、与候选结论一致，且有理由及取舍');
    recommendedIds.add(item.candidateId);
    const unverified=strings(item.unverified,`recommendations[${i}].unverified`);
    const original=candidateById.get(item.candidateId)?.originalCheck;
    if (original && original.status!=='opened' && !unverified.includes(original.note)) issue('original-check',`recommendations[${i}].unverified`,'原站未核验时须原样披露 originalCheck.note');
  });
  for (const [id,candidate] of candidateById) if (candidate.decision==='recommend' && !recommendedIds.has(id)) issue('recommendation','recommendations','入选候选未列入交付清单');
  const challenge=object(report.challenge)?report.challenge:{};
  const challengeSearches=strings(challenge.searchIds,'challenge.searchIds');
  const challengeCandidates=strings(challenge.candidateIds,'challenge.candidateIds');
  if (!['completed','not-performed'].includes(challenge.status) || !text(challenge.reason)) issue('challenge','challenge','须说明补查执行情况与理由');
  if (challenge.status==='completed') {
    if (!challengeSearches.length || !['kept','replaced','no-candidate'].includes(challenge.outcome)) issue('challenge','challenge','完成补查须有实际检索记录与结论');
    if (new Set(challengeSearches).size!==challengeSearches.length || new Set(challengeCandidates).size!==challengeCandidates.length) issue('challenge','challenge','补查引用不可重复');
    for (const id of challengeSearches) {
      const search=searchById.get(id);
      if (search?.round!=='challenge' || search.status!=='ok') issue('challenge','challenge.searchIds','补查只能引用实际成功的 challenge 轮检索');
    }
    const searchKey=search=>JSON.stringify([search.sourceId,url(search.url,'challenge.searchUrl'),String(search.query).trim().replace(/\s+/g,' ').toLowerCase()]);
    const initialKeys=new Set(searches.filter(search=>object(search)&&search.round==='initial'&&search.status==='ok').map(searchKey));
    if (!challengeSearches.some(id=>searchById.has(id)&&!initialKeys.has(searchKey(searchById.get(id))))) issue('challenge','challenge.searchIds','仅重复成功初查路径不能充当新增覆盖；普通重试留在 searches 如实记录');
    for (const id of challengeCandidates) if (!challengeSearches.includes(candidateById.get(id)?.searchId)) issue('challenge','challenge.candidateIds','补查候选须来自本次补查路径');
    for (const [id,search] of searchById) if (search.round==='challenge' && search.status==='ok' && !challengeSearches.includes(id)) issue('challenge','challenge.searchIds','完成摘要不得遗漏已成功的补查路径');
    for (const [id,candidate] of candidateById) if (challengeSearches.includes(candidate.searchId) && !challengeCandidates.includes(id)) issue('challenge','challenge.candidateIds','完成摘要不得隐藏已发现的补查候选');
    if ((challenge.outcome==='no-candidate')!==(!challengeCandidates.length)) issue('challenge','challenge.outcome','没有新候选须写 no-candidate，不能假装比较过');
    if (challenge.outcome==='replaced' && !challengeCandidates.some(id=>recommendedIds.has(id))) issue('challenge','challenge.outcome','替换后须有补查候选进入推荐');
    if (challenge.outcome==='kept' && challengeCandidates.some(id=>recommendedIds.has(id))) issue('challenge','challenge.outcome','有补查候选进入主推荐时须记录 replaced');
  } else if (challengeSearches.length || challengeCandidates.length || challenge.outcome!=='not-performed') issue('challenge','challenge','未完成补查不得填写完成结论');
  if (['no-better-found','scope-exhausted'].includes(scope.stopReason) && challenge.status!=='completed') issue('stop-reason','scope.stopReason','未完成补查不能声称已比较完或未找到更好的');
  if (challenge.status!=='completed' || gaps.length || ['budget-reached','access-limited'].includes(scope.stopReason)) warn('coverage-limited','覆盖存在缺口，请在交付摘要披露补查、预算或访问限制。');
  let visualPool;
  if (scope.visualPool !== undefined) {
    const pool = scope.visualPool || {};
    if (recommendedIds.size && challenge.status !== 'completed') {
      const attempted = searches.some(search => search?.round === 'challenge' && search.status === 'blocked');
      if (!attempted || !gaps.length || !['access-limited','budget-reached'].includes(scope.stopReason))
        issue('first-search-depth','challenge','首次精选前须主动换路径补查；补查受阻时记录实际尝试、停止原因和缺口');
    }
    const works = new Set(), originals = new Set(), qualifying = new Set(), links = new Set();
    const resultSets = new Map();
    const qualifiedBySource = new Map();
    let raw = 0;
    for (const search of searches) {
      if (!search || search.resultUrls === undefined) continue;
      const found = strings(search.resultUrls, 'searches.resultUrls').map(value => url(value, 'searches.resultUrls'));
      if (search.status !== 'ok' && found.length) issue('visual-pool','searches.resultUrls','失败路径不能计入已见结果');
      raw += found.length;
      resultSets.set(search.id, new Set(found));
      for (const link of found) if (link) links.add(link);
    }
    const noAccessibleResults = !candidates.length && scope.stopReason === 'access-limited' &&
      gaps.length > 0 && searches.every(search => search?.status === 'blocked');
    if (!resultSets.size && !noAccessibleResults) issue('visual-pool','searches','记录实际作品列表的 resultUrls，零命中填空数组');
    const visualConditions = conditions.filter(item => item?.kind === 'visual');
    if (!visualConditions.length) issue('visual-pool','request.hardConditions','看图比较需要可观察的入选条件');
    for (const candidate of candidates.filter(object)) {
      const review = candidate.visualReview;
      if (!review) {
        if (candidate.decision === 'recommend' || candidate.evidence?.some(e => e?.kind === 'image'))
          issue('visual-pool','candidates.visualReview','有画面证据的作品需登记核图层级和同款设计标识');
        continue;
      }
      const evidence = candidate.evidence?.find(e => e?.id === review.imageId && e.kind === 'image');
      const discovered = url(review.resultUrl || candidate.canonicalUrl, 'visualReview.resultUrl');
      if (!evidence || !text(review.designKey) || !['thumbnail','original'].includes(review.level) ||
          !resultSets.get(candidate.searchId)?.has(discovered)) {
        issue('visual-pool','candidates.visualReview','核图记录须关联本次检索的作品链接、本作品图片、同款设计标识和查看层级');
        continue;
      }
      works.add(review.designKey);
      if (candidate.decision === 'recommend' && (review.level !== 'original' || !candidate.displayEvidenceIds?.includes(review.imageId)))
        issue('visual-pool','candidates.visualReview','深查推荐需要交付已放大核对的画面');
      if (review.level !== 'original') continue;
      originals.add(review.designKey);
      const reviewedImages = new Set([review.imageId]);
      if (review.supportingImageIds !== undefined) {
        for (const id of strings(review.supportingImageIds, 'visualReview.supportingImageIds')) {
          if (!candidate.evidence.some(item => item?.id === id && item.kind === 'image')) {
            issue('visual-pool','visualReview.supportingImageIds','配套状态图须引用实际核对的本作品图片');
          } else {
            reviewedImages.add(id);
          }
        }
      }
      const passed = visualConditions.every(condition => candidate.checks?.some(check =>
        check?.conditionId === condition.id && check.status === 'pass' &&
        check.evidenceIds?.some(id => reviewedImages.has(id))));
      if (candidate.decision === 'recommend' && !passed)
        issue('visual-pool','candidates.visualReview','每项视觉条件须能对应已核对的主图或配套状态图');
      const allPassed = conditions.every(condition => candidate.checks?.some(check =>
        check?.conditionId === condition?.id && check.status === 'pass'));
      if (passed && allPassed && ['alternative','recommend'].includes(candidate.decision)) {
        qualifying.add(review.designKey);
        if (!qualifiedBySource.has(candidate.sourceId)) qualifiedBySource.set(candidate.sourceId, new Set());
        qualifiedBySource.get(candidate.sourceId).add(review.designKey);
      }
    }
    if (!Number.isInteger(pool.target) || pool.target < 1) issue('visual-pool','scope.visualPool.target','填写本次希望放大核对的不同设计数量');
    visualPool = {resultRows:raw,distinctUrls:links.size,viewedDesigns:works.size,originalDesigns:originals.size,qualifiedDesigns:qualifying.size,
      qualifiedBySource:Object.fromEntries([...qualifiedBySource].map(([id, designs]) => [id, designs.size]))};
    if (originals.size < pool.target) {
      if (!text(pool.shortfall)) issue('visual-pool','scope.visualPool.shortfall','未达到本次核图目标，需说明具体缺口');
      warn('visual-pool-shortfall','实际放大查看的不同设计少于本次目标');
    }
  }
  const sources=new Set(searches.filter(item=>object(item)&&item.status==='ok'&&text(item.sourceId)).map(item=>item.sourceId)).size;
  if (sources<3) warn('below-target','成功检索的来源不足三个，交付时说明实际覆盖和限制。');
  if (!recommendations.length) warn('no-recommendations','当前没有可交付主推荐，请说明需求或工具缺口。');
  const cross=(designPreflight||crossSite) && reviewSources(report,profiles);
  if(cross) errors.push(...cross.problems);
  let preflight;
  if (designPreflight) {
    const selected = new Set();
    const finalists = new Set();
    for (const id of recommendedIds) {
      const candidate = candidateById.get(id);
      if (!candidate) continue;
      const review = candidate.visualReview;
      if (review?.level !== 'original' || !text(review.designKey)) continue;
      if (selected.has(review.designKey)) issue('duplicate-design','recommendations','相同设计不能重复入选');
      selected.add(review.designKey);
      if (candidate.originalCheck?.status === 'opened') finalists.add(review.designKey);
    }
    const comparedOut = Math.max(0, (visualPool?.originalDesigns ?? 0) - selected.size);
    if (!visualPool) issue('design-preflight', 'scope.visualPool', '出图前须记录实际查看的候选池。');
    if (challenge.status !== 'completed') issue('design-preflight', 'challenge', '出图前须完成独立补查并记录取舍。');
    if (finalists.size < 3) issue('design-preflight', 'recommendations', '出图前至少精选 3 个不同设计，每个都须打开原始出处并放大看图。');
    if (comparedOut < 1) issue('design-preflight', 'candidates', '候选池须至少有 1 个放大比较过但未入选的不同设计。');

    const style = report.designBasis?.style;
    const mode = style?.mode ?? 'explore';
    if (['project','supplied'].includes(mode)) {
      url(style.selectedGuide, 'designBasis.style.selectedGuide', true);
      if (!text(style.reason)) issue('design-style','designBasis.style.reason','须注明继承或指定的范围');
    } else {
    if (mode !== 'explore') issue('design-style','designBasis.style.mode','未知风格模式');
    const guides = new Set(), products = new Set();
    for (const option of Array.isArray(style?.options) ? style.options : []) {
      if (!text(option?.product) || !text(option.decision)) {
        issue('design-style', 'designBasis.style.options', '每个风格候选须说明产品和取舍。');
        continue;
      }
      products.add(option.product.trim().toLowerCase());
      const guide = url(option.guide, 'designBasis.style.options.guide');
      if (guide) guides.add(guide);
    }
    const selectedGuide = style?.selectedGuide && url(style.selectedGuide, 'designBasis.style.selectedGuide');
    if (!text(style?.sourceId) || guides.size < 2 || products.size < 2 || !guides.has(selectedGuide)) {
      issue('design-style', 'designBasis.style', '须记录 UIPicks 来源，并从至少两份产品 DESIGN.md 中选定主风格。');
    }
    }
    if (!Array.isArray(style?.rules) || !style.rules.length || style.rules.some(rule =>
      !text(rule?.section) || !text(rule.element) || !text(rule.implementation))) {
      issue('design-style', 'designBasis.style.rules', '须记录具体章节、影响的区域和本稿实现。');
    }

    if(report.designBasis?.areas !== undefined){
      const areas=strings(report.designBasis.areas,'designBasis.areas');
      if(!areas.length || areas.some(area=>!Array.isArray(style?.rules)||!style.rules.some(rule=>rule?.element===area)))
        issue('design-style','designBasis.areas','逐一关联本次实际改变的区域');
    }
    const icons = report.designBasis?.icons;
    if (icons?.mode === 'library') {
      url(icons.sourceUrl, 'designBasis.icons.sourceUrl', true);
      url(icons.licenseUrl, 'designBasis.icons.licenseUrl', true);
      if (!text(icons.sourceId) || !text(icons.set) || !text(icons.convention) ||
          !Array.isArray(icons.items) || !icons.items.length) {
        issue('design-icons', 'designBasis.icons', '须记录图标库、图标规范和实际使用清单。');
      }
      for (const item of Array.isArray(icons.items) ? icons.items : []) {
        if (!text(item?.name) || !text(item.control)) {
          issue('design-icons', 'designBasis.icons.items', '每个图标须记录官方名称和使用位置或状态。');
        }
        url(item?.original, 'designBasis.icons.items.original', true);
      }
    } else if (icons?.mode !== 'none' || !text(icons.reason)) {
      issue('design-icons', 'designBasis.icons', '须记录图标库出处；确实无需图标时须说明原因。');
    }
    preflight = {ready:errors.length===0, shortlistedDesigns:finalists.size, comparedOutDesigns:comparedOut};
  }
  return {valid:errors.length===0,errors,warnings,...(cross?{crossSite:cross}:{}),...(visualPool ? {visualPool} : {}),...(preflight ? {designPreflight:preflight} : {}),counts:{sources,searches:searches.length,candidates:candidates.length,viewedCandidates,recommendations:recommendations.length},
    limitations:['结构与关联校验，不验证图片内容、工具记录真实性或全网最优。','需求是否完整、审美和排序质量仍需实际看图与人工任务评测。']};
}

// Compare the claimed review universe against the actual snapshot used for this task.
function validateCoverage(report, profiles) {
  const eligibleIds=new Set(profiles.sources.filter(s=>s.eligible===true).map(s=>s.id));
  const coverage=report.coverage, errors=[], counts={}, seen=new Set();
  const add=message=>errors.push({code:'source-coverage',path:'coverage',message});
  if (!coverage || !Array.isArray(coverage.rows)) {
    add('缺少逐来源覆盖清单'); return {errors,counts};
  }
  if (!eligibleIds.size || coverage.checkedAt!==profiles.checkedAt) add('来源快照日期或可用来源集合不匹配');
  if (!['sampled','exhausted-in-scope'].includes(coverage.conclusion)) add('需写明抽样或范围内穷尽');
  const statuses=['outside-task','pending','source-opened','case-reviewed','access-limited'];
  const searches=new Map((report.searches || []).map(s=>[s.id,s]));
  const candidates=new Map((report.candidates || []).map(c=>[c.id,c]));
  const text=value=>typeof value==='string' && value.trim().length>0;
  const refs=(value, id)=>{
    if (value===undefined) return [];
    if (!Array.isArray(value) || value.some(v=>!text(v)) || new Set(value).size!==value.length) {
      add('证据列表无效或有重复：'+id); return [];
    }
    return value;
  };
  for (const row of coverage.rows) {
    if (!row || typeof row!=='object') {add('无效来源记录');continue;}
    if (!eligibleIds.has(row.id) || seen.has(row.id)) add('来源重复或不属于目录：'+row.id);
    seen.add(row.id);
    if (!statuses.includes(row.status) || !text(row.reason)) add('缺少有效状态或原因：'+row.id);
    counts[row.status]=(counts[row.status] || 0)+1;
    const searchIds=refs(row.searchIds,row.id), caseIds=refs(row.caseIds,row.id);
    const visited=['case-reviewed','source-opened','access-limited'].includes(row.status);
    if (searchIds.some(id=>searches.get(id)?.sourceId!==row.id) || caseIds.some(id=>candidates.get(id)?.sourceId!==row.id)) add('跨站或无效的证据引用：'+row.id);
    for (const [id,search] of searches) if (search.sourceId===row.id && !searchIds.includes(id)) add('遗漏实际查找：'+id);
    for (const [id,candidate] of candidates) if (candidate.sourceId===row.id && !caseIds.includes(id)) add('遗漏实际候选：'+id);
    if (visited!==Boolean(searchIds.length)) add('来源状态与实际查找不符：'+row.id);
    const viewed=caseIds.some(id=>candidates.get(id)?.evidence?.some(e=>e.kind==='image'));
    if (row.status==='case-reviewed' && !viewed) add('已看具体画面需要图片证据：'+row.id);
    if (viewed && !['case-reviewed','access-limited'].includes(row.status)) add('有画面观察却被归为未看：'+row.id);
    if (coverage.conclusion==='exhausted-in-scope' && row.status!=='outside-task' &&
        (!['case-reviewed','source-opened'].includes(row.status) || row.pagination!=='exhausted' || !text(row.stopEvidence))) add('有未查来源或分页未穷尽：'+row.id);
  }
  for (const id of eligibleIds) if (!seen.has(id)) add('遗漏目录来源：'+id);
  if (coverage.conclusion==='exhausted-in-scope' &&
      (report.challenge?.status!=='completed' || !report.searches?.some(s=>eligibleIds.has(s.sourceId) && s.status==='ok'))) add('缺少库内实际检索或独立补查记录');
  if ((coverage.conclusion==='exhausted-in-scope') !== (report.scope?.stopReason==='scope-exhausted')) add('覆盖结论与停止原因不一致');
  return {errors,counts};
}

function validateTask(report,snapshot,{designPreflight=false,requirePool=false}={}){
    const coverageMode=!!snapshot;
    const result=validateReport(report, {designPreflight,profiles:snapshot,crossSite:requirePool&&coverageMode&&report.coverage?.rows?.some(r=>r?.role==='core'||r?.role==='adjacent')});
    if(requirePool && !result.visualPool) {
      result.errors.push({code:'visual-pool',path:'scope.visualPool',message:'本次深查缺少作品池记录'});
      result.valid=false;
    }
    if(designPreflight && !coverageMode) {
      result.errors.push({code:'coverage-required',path:'coverage',message:'开放出图缺少来源快照，只能提供受限草案'});
    }
    if(coverageMode){

      if(designPreflight){
        for(const key of ['style','icons']){
          const basis=report.designBasis?.[key];
          if(!basis || (key==='style' && ['project','supplied'].includes(basis.mode)) || (key==='icons' && basis.mode==='none'))continue;
          if(!snapshot.sources.some(s=>s.eligible===true && s.id===basis.sourceId) && !(typeof basis.externalReason==='string' && basis.externalReason.trim()) && !(key==='icons' && basis.sourceId==='project')) {
            result.errors.push({code:'design-source',path:'designBasis.'+key,message:'来源须在可用快照中，站外补充写 externalReason'});
          }
        }
      }
      const coverage=validateCoverage(report,snapshot);
      result.errors.push(...coverage.errors);result.valid=result.errors.length===0;result.sourceCoverage=coverage.counts;
      if (result.designPreflight) result.designPreflight.ready=result.valid;
    }
    if(designPreflight){
      if(!Array.isArray(report.designBasis?.areas) || !report.designBasis.areas.length) result.errors.push({code:'design-style',path:'designBasis.areas',message:'列出实际改变的区域'});
      if(report.scope?.visualPool?.target<50 && !report.scope.visualPool.targetReason?.trim())result.errors.push({code:'target-reason',path:'scope.visualPool.targetReason',message:'目标低于常见题材基准须注明范围或用户要求'});
      result.valid=!result.errors.length;
      result.designPreflight.ready=result.valid;
      const restricted=result.errors.every(e=>['coverage-required','design-preflight'].includes(e.code)) &&
        result.designPreflight.shortlistedDesigns>0 && (report.scope?.gaps?.length || !coverageMode);
      result.status=result.valid?'ready':restricted?'limited':'invalid';
    }
    if(result.crossSite){
      const structural=result.errors.some(e=>!result.crossSite.problems.includes(e)&&!['design-preflight','first-search-depth'].includes(e.code));
      if(result.valid)result.status='ready';
      else if(!structural&&result.crossSite.problems.length)result.status=result.crossSite.status;
      else if(!result.status)result.status='invalid';
    }
    return result;
}

if (require.main===module) {
  let result;
  try {
    const args=process.argv.slice(2);
    const designPreflight=args.at(-1)==='--design-preflight';
    const requirePool=args.at(-1)==='--visual-pool';
    if (requirePool || designPreflight) args.pop();
    const coverageMode=args.length===3 && args[1]==='--coverage';
    if (args.length!==1 && !coverageMode) throw new Error('用法：node validate-report.cjs report.json [--coverage profiles.json] [--visual-pool | --design-preflight]');
    const fs=require('node:fs'), file=args[0];
    if (fs.statSync(file).size>2*1024*1024) throw new Error('记录超过 2 MiB，请保留本次必要证据。');
    const report=JSON.parse(fs.readFileSync(file,'utf8'));
    const snapshot=coverageMode?JSON.parse(fs.readFileSync(args[2],'utf8')):undefined;
    result=validateTask(report,snapshot,{designPreflight,requirePool});
  } catch (error) {result={valid:false,errors:[{code:'input',path:'$',message:error instanceof SyntaxError?'JSON 格式无效。':error.message}]};}
  process.stdout.write(JSON.stringify(result,null,2)+'\n');
  if (!result.valid) process.exitCode=1;
}
module.exports={validateReport,validateCoverage,validateTask};
