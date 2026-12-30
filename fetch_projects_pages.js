/** 抓取 2027冬季短学期 9 个分类的全部项目（分页） -> data/projects_all.json */
const fs = require('fs');
const path = require('path');
const { post } = require('./api');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const DIR = path.join(__dirname, 'data');

(async () => {
  const plans = JSON.parse(fs.readFileSync(path.join(DIR, 'plan_11670.json'), 'utf8')).data.list;
  const all = [];
  for (const p of plans) {
    let page = 1;
    let maxPage = 1;
    let total = 0;
    let count = 0;
    while (page <= maxPage) {
      let ok = false;
      for (let attempt = 1; attempt <= 3 && !ok; attempt++) {
        try {
          const r = await post(
            'practice/student/practiceplan/loadPlanProject.action',
            { planId: p.id, page, pageSize: 50, moduleId: '', joinType: '', projectName: '', adviserName: '' },
            { timeout: 30000 }
          );
          if (r.code !== '200') {
            console.log(`  [${p.id}] p${page} ${r.code} ${r.msg} retry`);
            await sleep(2500);
            continue;
          }
          const d = r.data;
          maxPage = d.maxPage || 1;
          total = d.total || 0;
          for (const it of d.list || []) {
            all.push({ ...it, _planId: p.id, _planName: p.name });
          }
          count += (d.list || []).length;
          ok = true;
        } catch (e) {
          console.log(`  [${p.id}] p${page} ERR ${e.message} retry`);
          await sleep(2500);
        }
      }
      if (!ok) {
        console.log(`  [${p.id}] p${page} FAILED`);
      }
      page++;
      await sleep(1400);
    }
    console.log(`plan [${p.id}] ${p.name} -> fetched ${count}/${total}`);
  }
  fs.writeFileSync(path.join(DIR, 'projects_all.json'), JSON.stringify(all, null, 2));
  console.log('saved data/projects_all.json, projects:', all.length);
})();
