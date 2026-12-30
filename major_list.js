/** 可报名专业相关项目，过滤掉“名额小”的项目（默认名额>=10），并按关键词匹配 */
const fs = require('node:fs');
const path = require('node:path');

const MIN_ACCEPT = Number(process.argv[2]) || 10;
const rec = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'recommendations.json'), 'utf8'));

const STRONG = [
  '软件','程序','编程','代码','开发','系统','网站','小程序','APP','App','Web','Python','Java','C++','C语言',
  '算法','人工智能','AI','大模型','机器学习','深度学习','神经网络','数据','数据分析','爬虫','前端','后端',
  '数据库','服务器','网络安全','嵌入式','物联网','机器人','无人机','三维','仿真','数字孪生','区块链',
  '云计算','鸿蒙','安卓','测试','运维','unity','Unity','UE','ROS','图像','视觉','人脸','语音',
];
const textOf = (p) => [p.name, p.content, p.requirement].filter(Boolean).join(' ');

const list = [];
for (const p of rec) {
  if ((p.accept || 0) < MIN_ACCEPT) continue;
  const hits = STRONG.filter((k) => textOf(p).includes(k));
  if (!hits.length) continue;
  list.push({ ...p, hits });
}
list.sort((a, b) => (b.score || 0) - (a.score || 0) || b.accept - a.accept);

const byPlan = {};
for (const p of list) (byPlan[p.planName] ||= []).push(p);

function esc(x) {
  return '"' + String(x == null ? '' : x).replace(/"/g, '""').replace(/\r?\n/g, ' ') + '"';
}
const header = ['分类','项目名称','名额','指导教师','项目开始','项目结束','报名截止','命中关键词','内容简介','要求','项目ID'];
const rows = list.map((p) =>
  [p.planName, p.name, p.accept, p.advisers.join('、'), p.startDate, p.endDate, p.signupEnd, p.hits.join('/'), p.content, p.requirement, p.id]
    .map(esc).join(',')
);
fs.writeFileSync(path.join(__dirname, 'data', `major_sw_min${MIN_ACCEPT}.csv`), '\uFEFF' + [header.join(','), ...rows].join('\n'), 'utf8');

let md = `# 专业相关 · 可报名项目（名额 >= ${MIN_ACCEPT}）\n\n共 ${list.length} 个\n\n`;
for (const [plan, arr] of Object.entries(byPlan)) {
  md += `## ${plan}（${arr.length}）\n\n`;
  arr.forEach((p, i) => {
    md += `${i + 1}. **${p.name}** — 名额${p.accept} | 导师${p.advisers.join('/') || '-'} | 截止${p.signupEnd} | 命中:${p.hits.join(',')}\n`;
  });
  md += '\n';
}
fs.writeFileSync(path.join(__dirname, 'data', `major_sw_min${MIN_ACCEPT}.md`), md, 'utf8');

console.log(`名额>=${MIN_ACCEPT} 的专业相关可报名项目: ${list.length}`);
console.log('分类分布:', Object.fromEntries(Object.entries(byPlan).map(([k, v]) => [k.replace(/（.*?）/, ''), v.length])));
console.log('\n=== 全量列表 ===');
list.forEach((p, i) => {
  console.log(
    `${i + 1}. ${p.name} | ${p.planName.replace(/（.*?）/, '')} | 名额${p.accept} | 导师${p.advisers.slice(0, 3).join('/') || '-'}`
  );
});
