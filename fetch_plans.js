/** 遍历近期学期，抓取“实习报名”下所有分类与项目，保存原始 JSON */
const fs = require('fs');
const path = require('path');
const { post } = require('./api');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const DIR = path.join(__dirname, 'data');
fs.mkdirSync(DIR, { recursive: true });

const TERMS = [
  [11669, '2026-2027 秋季'],
  [11670, '2026-2027 冬季'],
  [11671, '2026-2027 春季'],
  [9244, '2025-2026 秋季'],
  [9245, '2025-2026 冬季'],
  [9246, '2025-2026 春季'],
  [9247, '2025-2026 夏季(短学期)'],
];

(async () => {
  for (const [id, label] of TERMS) {
    const file = path.join(DIR, `plan_${id}.json`);
    if (fs.existsSync(file)) {
      console.log(id, label, 'skip(exists)');
      continue;
    }
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const r = await post(
          'practice/student/practiceplan/loadStudentPlan.action',
          { schoolTermId: id, planName: '', page: 1, pageSize: 100 },
          { timeout: 45000 }
        );
        if (r.code !== '200') {
          console.log(id, label, `attempt${attempt} ->`, r.code, r.msg);
          await sleep(1500);
          continue;
        }
        fs.writeFileSync(file, JSON.stringify(r, null, 2));
        const list = r.data.list || [];
        console.log(`\n== ${id} ${label} total=${r.data.total} 分类数=${list.length}`);
        for (const p of list) {
          console.log(
            `   [${p.id}] ${p.name} | 集中:${(p.centerProjectList || []).length} 自主:${(p.indProjectList || []).length} signStatus=${p.signStatus} joinStatus=${p.joinStatus} ${p.startDate}~${p.endDate}`
          );
        }
        break;
      } catch (e) {
        console.log(id, label, `attempt${attempt} ERR`, e.message);
        await sleep(2000);
      }
    }
    await sleep(1500);
  }
})();
