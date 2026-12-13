'use strict';

const fs = require('node:fs');
const path = require('node:path');

const pngSignature = Buffer.from('89504e470d0a1a0a', 'hex');
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
const positive = value => Number.isFinite(value) && value > 0;
const size = value => positive(value?.width) && positive(value?.height);
const equalSize = (a, b) => a.width === b.width && a.height === b.height;
const dimensions = value => `${value.width} × ${value.height}`;

function checkMeasurement(value, label, directory, errors) {
  if (!size(value)) {
    errors.push(`${label}须记录正数宽高`);
    return false;
  }
  if (value.png === undefined) return true;

  const scale = value.scale ?? 1;
  if (!nonempty(value.png) || !positive(scale)) {
    errors.push(`${label}须提供有效 PNG 路径与导出倍率`);
    return false;
  }
  try {
    const png = fs.readFileSync(path.resolve(directory, value.png));
    if (png.length < 33 || !png.subarray(0, 8).equals(pngSignature) || png.toString('ascii', 12, 16) !== 'IHDR') {
      throw new Error('文件缺少 PNG 尺寸头');
    }
    const actual = {width: png.readUInt32BE(16), height: png.readUInt32BE(20)};
    const expected = {width: Math.round(value.width * scale), height: Math.round(value.height * scale)};
    if (!equalSize(actual, expected)) {
      errors.push(`${label}的 PNG 为 ${dimensions(actual)}，预期 ${dimensions(expected)}`);
    }
  } catch (error) {
    errors.push(`${label}的 PNG 无法读取尺寸（${error.message}）`);
  }
  return true;
}

function checkArtboards(record, stage, directory) {
  const errors = [];
  const ids = new Set();
  const boards = record?.artboards;
  if (!Array.isArray(boards) || boards.length === 0) return ['须列出至少一个画板或视口'];

  for (const entry of boards) {
    if (!nonempty(entry?.id) || ids.has(entry.id)) {
      errors.push('画板 ID 须存在且唯一');
      continue;
    }
    ids.add(entry.id);
    const {id, kind, state, origin, target, baseline, output, resizeReason} = entry;
    if (!['fixed', 'viewport'].includes(kind) || !nonempty(state) || !['existing', 'new'].includes(origin)) {
      errors.push(`${id} 须记录画板类型、状态和来源`);
    }
    if (!size(target)) {
      errors.push(`${id} 须记录目标宽高`);
      continue;
    }
    if (origin === 'existing' || baseline !== undefined) {
      if (checkMeasurement(baseline, `${id} 原稿`, directory, errors) &&
          !equalSize(baseline, target) && !nonempty(resizeReason)) {
        errors.push(`${id} 原稿为 ${dimensions(baseline)}，目标为 ${dimensions(target)}，须沿用原尺寸或记录用户明确授权`);
      }
    }
    if (stage === 'delivery' && checkMeasurement(output, `${id} 成稿`, directory, errors) &&
        !equalSize(output, target)) {
      errors.push(`${id} 成稿为 ${dimensions(output)}，预期 ${dimensions(target)}`);
    }
  }
  return errors;
}

function compareManifest(before, after) {
  const equal = require('node:util').isDeepStrictEqual;
  const frozen = new Map(before.artboards.map(b => [b.id, b]));
  const errors = [];
  for (const board of after.artboards) {
    const previous = frozen.get(board.id);
    if (!previous) {errors.push('未冻结的画板 '+board.id);continue;}
    for (const key of ['variant','kind','origin','state','viewport','target','baseline','resizeReason']) {
      if (!equal(previous[key], board[key])) errors.push(board.id+' 改动了基线 '+key);
    }
    frozen.delete(board.id);
  }
  for (const id of frozen.keys()) errors.push('缺少画板 '+id);
  return errors;
}

if (require.main === module) {
  try {
    const [flag, filename, ...extra] = process.argv.slice(2);
    if (!filename || !(flag === '--before' && !extra.length || flag === '--delivery' && extra.length === 2 && extra[0] === '--baseline')) {
      throw new Error('用法：node check-artboards.cjs --before 原稿.json 或 --delivery 成稿.json --baseline 原稿.json');
    }
    const record = JSON.parse(fs.readFileSync(filename, 'utf8'));
    const errors = checkArtboards(record, flag.slice(2), path.dirname(path.resolve(filename)));
    if (flag === '--delivery') {
      if (fs.realpathSync(filename) === fs.realpathSync(extra[1])) throw Error('原稿清单必须独立保留');
      const original=JSON.parse(fs.readFileSync(extra[1],'utf8'));
      errors.push(...checkArtboards(original,'before',path.dirname(path.resolve(extra[1]))));
      if (!errors.length) errors.push(...compareManifest(original,record));
    }
    console.log(JSON.stringify({valid: errors.length === 0, errors}, null, 2));
    process.exitCode = errors.length === 0 ? 0 : 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = {checkArtboards,compareManifest};
