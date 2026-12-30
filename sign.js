/**
 * 校友邦 (xybsyw) 请求签名实现 —— 复刻自 www/practice SPA 包 app.5c48c7ef.js
 * 每个请求需带 header: n / m / t / s / v(版本号)
 */
const crypto = require('node:crypto');

const CHARS = 'ZsE4rGnjI9PkHqAz2WseDc4RF8Uh7YgVMb5Ke48NemJ4saA6XcQ821fFT061pC';
const VERSION = '1.6.40';

// 前端正则：值里出现这些特殊字符的字段不参与签名
const SPECIAL =
  /[`~!@#$%^&*()+=|{}':;',\[\].<>/?~！@#￥%…&*（）——+|{}【】‘；：”“’。，、？]/;

// 前端基础排除字段（nocheckArrs 的核心名单）
const BASE_EXCLUDE = [
  'content',
  'practicePurpose',
  'practiceContent',
  'practiceRequirement',
  'otherRequirement',
  'practiceDescript',
  'securityBook',
  'responsibilities',
  'selfAppraisal',
  'uploadJson',
  'file',
  'image',
  'images',
  'deviceName',
  'keyWord',
  'blogBody',
  'blogTitle',
  'getType',
  'street',
  'text',
  'reason',
  'searchvalue',
  'key',
  'answers',
  'leaveReason',
  'personRemark',
  'imgUrl',
  'wxname',
  'deviceId',
  'avatarTempPath',
  'model',
  'brand',
  'system',
  'platform',
  'code',
  'openId',
  'unionid',
  'clockDeviceToken',
  'clockDevice',
];

const md5 = (s) => crypto.createHash('md5').update(s, 'utf8').digest('hex');

/** 清洗字符串：去掉零宽字符并 trim；对象则递归清洗（对应前端 h(e)） */
function cleanValue(v) {
  if (typeof v === 'string') return v.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
  if (Array.isArray(v)) return v.map(cleanValue);
  if (v && typeof v === 'object') {
    const out = {};
    for (const k of Object.keys(v)) out[k] = cleanValue(v[k]);
    return out;
  }
  return v;
}

function excludedKeys(data) {
  const excluded = BASE_EXCLUDE.slice();
  for (const k of Object.keys(data || {})) {
    const val = data[k] === null || data[k] === undefined ? '' : String(data[k]);
    if (val && SPECIAL.test(val) && !excluded.includes(k)) excluded.push(k);
  }
  return excluded;
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** 生成签名 headers */
function sign(data = {}) {
  const excluded = excludedKeys(data);
  const cleaned = cleanValue(data) || {};

  // 从 0..61 随机取 20 个索引，映射到字符表
  const pool = Array.from({ length: 62 }, (_, i) => String(i));
  const idx = shuffle(pool).slice(-20);
  const randStr = idx.map((i) => CHARS[Number(i)]).join('');
  const t = Math.floor(Date.now() / 1000);

  let raw = '';
  for (const k of Object.keys(cleaned).sort()) {
    const val = cleaned[k];
    if (excluded.includes(k)) continue;
    if (val === null || val === undefined || val === '' || val === '""') continue;
    if (SPECIAL.test(String(val))) continue;
    raw += val;
  }
  raw += t;
  raw += randStr;

  raw = raw
    .replace(/\s+/g, '')
    .replace(/\n+/g, '')
    .replace(/\r+/g, '')
    .replace(/</g, '')
    .replace(/>/g, '')
    .replace(/&/g, '')
    .replace(/-/g, '')
    .replace(/\uD83C[\uDF00-\uDFFF]|\uD83D[\uDC00-\uDE4F]/g, '');

  const m = md5(encodeURIComponent(raw));
  return {
    n: excluded.join(','),
    m,
    t: String(t),
    s: idx.join('_'),
    v: VERSION,
  };
}

module.exports = { sign, VERSION };
