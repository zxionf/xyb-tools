/** 分析 + 生成推荐（基于 2027冬季短学期 9 大分类 965 个项目） */
const fs = require('node:fs');
const path = require('node:path');

const DIR = path.join(__dirname, 'data');
const all = JSON.parse(fs.readFileSync(path.join(DIR, 'projects_all.json'), 'utf8'));

const KEYWORDS = [
  // 高相关
  ['软件', 6], ['程序', 6], ['编程', 6], ['代码', 6], ['开发', 5], ['系统', 4], ['网站', 5], ['小程序', 5],
  ['APP', 4], ['App', 4], ['Web', 5], ['Python', 6], ['Java', 5], ['C++', 5], ['C语言', 5], ['算法', 6],
  ['人工智能', 7], ['AI', 6], ['大模型', 7], ['机器学习', 7], ['深度学习', 7], ['神经网络', 6], ['数据', 4],
  ['数据分析', 6], ['爬虫', 6], ['前端', 6], ['后端', 6], ['数据库', 5], ['服务器', 4], ['网络安全', 5],
  ['安全', 3], ['嵌入式', 5], ['物联网', 5], ['机器人', 5], ['无人机', 4], ['三维', 3], ['仿真', 4],
  ['数字孪生', 4], ['区块链', 4], ['云计算', 4], ['鸿蒙', 6], ['安卓', 6], ['测试', 4], ['运维', 4],
  // 一般/加分
  ['创新', 2], ['创业', 2], ['竞赛', 2], ['智能', 3], ['技术', 2], ['工程', 2],
  // 偏软工弱相关
  ['设计', 1], ['调研', 1], ['社会', 1], ['志愿', 0], ['教学', 0], ['培训', 0],
];

function daysBetween(a, b) {
  return Math.round((new Date(b) - new Date(a)) / 86400000);
}

function text(p) {
  return [p.name, p.practiceContent, p.practicePurpose, p.practiceRequirement, p.otherRequirement]
    .filter(Boolean)
    .join(' ');
}

function scoreProject(p) {
  const t = text(p);
  let s = 0;
  const hits = [];
  for (const [kw, w] of KEYWORDS) {
    if (t.includes(kw)) {
      s += w;
      hits.push(kw);
    }
  }
  // 名额加成：名额多更容易中
  const dates = (p.dates || []).filter((d) => d.canApply);
  const accept = dates.reduce((a, d) => a + (d.acceptNum || 0), 0);
  if (accept >= 30) s += 3;
  else if (accept >= 10) s += 2;
  else if (accept >= 5) s += 1;
  else if (accept === 1) s -= 1;
  // 简历要求？需求描述齐全加分
  if (p.practiceContent) s += 1;
  if (p.practiceRequirement) s += 1;
  return { s, hits, accept };
}

// 1. 清洗 + 去重
const seen = new Set();
const clean = [];
for (const p of all) {
  const key = p.id;
  if (seen.has(key)) continue;
  seen.add(key);
  const dates = p.dates || [];
  const okDates = dates.filter((d) => d.canApply);
  const accept = dates.reduce((a, d) => a + (d.acceptNum || 0), 0);
  // applyDesc 含义: 1 报名时间已过 / 2 参与人数已满 / 3 参与项目数已达上限
  const reason = okDates.length ? '' : (dates.find((d) => d.applyDesc) || {}).applyDesc || '';
  clean.push({
    id: p.id,
    name: p.name,
    planId: p._planId,
    planName: p._planName,
    canApply: okDates.length > 0,
    expireSignUp: !!p.expireSignUp,
    reason,
    accept,
    startDate: okDates.length ? okDates[0].startDate : (dates[0] && dates[0].startDate) || '',
    endDate: okDates.length ? okDates[0].endDate : (dates[0] && dates[0].endDate) || '',
    advisers: (okDates.length ? okDates[0] : dates[0])?.optionalAdvisers?.list?.map((x) => x.name) || [],
    signupStart: p.signupStartDate || '',
    signupEnd: p.signupEndDate || '',
    signupRemainDays: p.signupEnd ? daysBetween(new Date(), p.signupEnd.replace(/\./g, '-')) : null,
    needAudit: p.needAudit,
    needSignUp: p.needSignUp,
    joinType: p.joinType,
    content: p.practiceContent || '',
    purpose: p.practicePurpose || '',
    requirement: p.practiceRequirement || '',
    otherRequirement: p.otherRequirement || '',
  });
}

const canApply = clean.filter((p) => p.canApply);
console.log('总项目:', clean.length, '当前可报名:', canApply.length);

// 2. 分类统计
const byPlan = {};
for (const p of clean) {
  const b = (byPlan[p.planName] ||= { total: 0, canApply: 0, accept: 0 });
  b.total++;
  if (p.canApply) {
    b.canApply++;
    b.accept += p.accept;
  }
}
console.log('\n=== 分类统计 ===');
for (const [k, v] of Object.entries(byPlan)) {
  console.log(`${k}: 共${v.total} / 可报${v.canApply} / 名额${v.accept}`);
}

// 3. 打分推荐
for (const p of canApply) {
  const r = scoreProject(p);
  p._score = r.s;
  p._hits = r.hits;
}
canApply.sort((a, b) => b._score - a._score || b.accept - a.accept);

// 4. 导出 CSV（全量）
function csvEscape(x) {
  return '"' + String(x == null ? '' : x).replace(/"/g, '""').replace(/\r?\n/g, ' ') + '"';
}
const header = ['分类', '项目名称', '可报名', '名额', '指导教师', '项目开始', '项目结束', '报名开始', '报名截止', '内容简介', '要求', '链接ID'];
const rows = clean.map((p) =>
  [
    p.planName,
    p.name,
    p.canApply ? '是' : '否',
    p.accept,
    p.advisers.join('、'),
    p.startDate,
    p.endDate,
    p.signupStart,
    p.signupEnd,
    p.content,
    p.requirement,
    p.id,
  ]
    .map(csvEscape)
    .join(',')
);
fs.writeFileSync(path.join(DIR, 'projects_all.csv'), '\uFEFF' + [header.join(','), ...rows].join('\n'), 'utf8');
console.log('\nCSV 已保存 data/projects_all.csv');

// 5. 控制台打印 Top 25 推荐
console.log('\n=== 专业相关推荐 Top 25 ===');
const top = canApply.slice(0, 25);
for (let i = 0; i < top.length; i++) {
  const p = top[i];
  console.log(
    `${i + 1}. [${p._score}分] ${p.name} | ${p.planName.replace(/（.*?）/g, '')} | 名额${p.accept} | 导师:${p.advisers.slice(0, 4).join('/') || '-'} | 截止:${p.signupEnd} | 命中:${p._hits.join(',')}`
  );
}

// 保存推荐结果 + 精简数据
const slim = canApply.map((p) => ({
  id: p.id,
  name: p.name,
  planId: p.planId,
  planName: p.planName,
  accept: p.accept,
  advisers: p.advisers,
  startDate: p.startDate,
  endDate: p.endDate,
  signupStart: p.signupStart,
  signupEnd: p.signupEnd,
  score: p._score,
  hits: p._hits,
  content: p.content,
  requirement: p.requirement,
}));
fs.writeFileSync(path.join(DIR, 'recommendations.json'), JSON.stringify(slim, null, 2), 'utf8');
console.log('\n推荐数据已保存 data/recommendations.json');
