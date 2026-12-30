# 校友邦（xybsyw）短学期实践项目抓取与推荐

用 Node.js 复刻校友邦网页学生端的**请求签名 + 扫码登录**，把「实习报名 → 短学期实践项目」下所有分类的项目抓下来，按专业关键词和名额筛选，输出推荐清单与 CSV。

本仓库内容均来自本人账号可见的数据，仅供个人选项目参考，请勿用于批量签到/代打卡等违规用途。

---

## 目录结构

```
xyb/
├── sign.js                  # 请求签名（n / m / t / s / v）
├── api.js                   # 带签名+Cookie 的 POST 封装（学生端接口）
├── qrlogin.js               # 终端二维码扫码登录，成功后写入 session.json
├── fetch_plans.js           # 抓「我的实习计划」（=短学期分类），按学期遍历
├── fetch_projects_pages.js  # 按分类分页抓项目明细 -> data/projects_all.json
├── analyze.js               # 统计 + 关键词打分 + 导出 CSV/推荐
├── major_list.js            # 按专业关键词 + 名额阈值筛选，导出清单
├── data/                    # 本地抓取结果与导出（已 .gitignore，不上传）
│   ├── plan_11670.json      # 2027冬季短学期 9 个分类原始数据
│   ├── projects_all.json    # 965 个项目全字段
│   ├── projects_all.csv     # 全量表格
│   ├── recommendations.json # 839 个可报名项目 + 打分
│   ├── major_sw_projects.*  # 专业相关（407 个）
│   └── major_sw_min10.*     # 专业相关且名额 >= 10（145 个）
├── package.json
└── README.md
```

## 快速开始

```bash
cd xyb
npm install

# 1) 扫码登录（终端会打印二维码，用手机「校友邦」App/小程序扫码并确认）
node qrlogin.js

# 2) 抓取「我的实习计划」（即学期下的分类）
node fetch_plans.js

# 3) 抓取每个分类下的项目明细（分页）
node fetch_projects_pages.js

# 4) 统计 + 打分 + 导出
node analyze.js
node major_list.js 10     # 名额 >= 10；参数可换成 15/20
```

登录态保存在 `session.json`（已被 `.gitignore` 排除，**不要提交/外传**）。登录态失效（返回 205/701）时重新执行 `node qrlogin.js`。

## 抓取结果（2027 冬季短学期，2026-12 抓取）

- 学期：`2026-2027 冬季学期`（termId = `11670`），9 个分类、**965 个项目**
- 当前可报名 **839**（其余 126 个：`applyDesc=2` 参与人数已满）
- 报名窗口：`2026-12-30 00:00 ~ 2027-01-10 23:59`，项目时间约 `2027-01-11 ~ 01-22/27`，均需审核
- 9 个分类：
  科技创新类（学科竞赛 / 创新创业 / 课题研究）、实习实训类（非常规专业实践 / 常规教学实习 / 职业技能培训）、社会实践类（研究社会 / 融入社会 / 了解社会）

## 技术原理

### 1. 学生端入口

- 学生端（新版）：`https://www.xybsyw.com/personal/`，前端 `static.xybsyw.com/studentAssets/*`（Vite 构建）
- 大部分接口前缀是 `https://www.xybsyw.com/`，路径形如：
  - `login/*.action`（登录、个人信息、学籍、学期等）
  - `practice/student/practiceplan/*.action`（实习计划/项目/报名等）

### 2. 请求签名（网页端）

每个 POST 都要带 5 个请求头，由 `sign.js` 生成：

| 头 | 含义 |
|---|---|
| `n` | 不参与签名的字段名列表（逗号拼接） |
| `m` | md5 签名 |
| `t` | 秒级时间戳 |
| `s` | 20 个随机索引，下划线拼接（`12_5_33_...`） |
| `v` | 版本号，当前 `1.6.40` |

算法（复刻自前端 JS）：

1. 参数按 key 排序，过滤掉「排除字段」和值里含特殊字符的参数；
2. 依次拼接参数值 + `t` + 20 个字符（从 62 字符表中按随机索引取）；
3. 去掉空白、`\n\r<>&-`、emoji；
4. `encodeURIComponent` → MD5。

> ⚠️ 62 字符表是经过混淆还原的；直接抄前端数组里未还原的原始顺序**不对**。当前可用表见 `sign.js` 的 `CHARS`（`ZsE4r...pC`）。签名或版本不匹配时服务端会返回 `604 校友邦已优化升级，请刷新`。

### 3. 扫码登录流程

来自 `/sub/` 登录页前端：

1. `POST login/scan/sessionMd5Detail.action` → `data` 是 `scanCodeKey`
2. 本地生成 32 位 hex 的 `codeUuid`
3. 二维码内容 = `{"code":"<codeUuid>","key":"<scanCodeKey>"}`
4. 轮询 `POST login/scan/scanCode.action {code}` → 直到 `scanOver && success`
5. `POST login/login.action {loginType:"SCANCODE", code, userType:"PERSON"}`（教师端为 `SCHOOL`）
6. 服务端返回的 `Set-Cookie`（`JSESSIONID` + `encryptCheckValue`）即为登录态

### 4. 抓数据用到的接口

| 步骤 | 接口 | 参数 |
|---|---|---|
| 学期 | `common/plugin/term/loadTerms.action` | `{type: 25}` |
| 我的实习计划（分类） | `practice/student/practiceplan/loadStudentPlan.action` | `{schoolTermId, page, pageSize, planName}` |
| 分类下项目（分页） | `practice/student/practiceplan/loadPlanProject.action` | `{planId, page, pageSize, moduleId, joinType, projectName, adviserName}` |
| 计划详情 | `practice/student/practiceplan/loadPlanDetail.action` | `{planId}` |
| 学生信息 | `login/personalLoginerInfo.action` | `{}` |
| 学籍（专业） | `center/person/schoolroll/loadSchoolRoll.action` | `{}` |

`loadPlanProject` 返回的项目字段里重要的有：

- `dates[].canApply`：当前是否可报名
- `dates[].applyDesc`：不可报名原因（`1` 时间已过、`2` 人数已满、`3` 参与项目数达上限）
- `dates[].acceptNum`：名额
- `dates[].optionalAdvisers.list[]`：可选导师 `{id, name}`
- `signupStartDate` / `signupEndDate`、`practiceContent` / `practiceRequirement`、`needAudit` 等

## 踩坑与经验

1. **必须带 `Origin: https://www.xybsyw.com`**：不带会返回 `701 校友邦安全校验已升级…请重新登录③`，即使签名正确、Cookie 正确。加上 `Referer` 更稳。
2. **版本头 `v` 与字符表要配套**：错误组合会得到 `604`。实测当前 `v=1.6.40` + 本仓库 `sign.js` 的字符表可用。
3. **接口路径必须一模一样**：`centralized/loadProjects.action`、`doublechoice/projectDetail.action` 等在当前部署返回 404（Tomcat 404 页面），实际用 `loadPlanProject.action` 一次拿整页项目。
4. **一定要限速**：不要一口气发几十个请求（我一次遍历 47 个学期后会话被作废/请求超时）。请求间隔建议 ≥ 0.8–1.5s，带 10–30s 超时，失败间隔 2s 重试。
5. **会话失效表现**：`code: "205" 未登录` 或 `701`；此时重新扫码即可。`session.json` 里的 Cookie 不要手改。
6. **Cookie 可能会被服务端轮换**：`api.js` 已处理响应 `Set-Cookie` 合并；抓取中途别并发，别同时开多个脚本用同一个 Cookie。
7. **未登录时也会返回 `200`**（如 `personalLoginerInfo` 无 cookie 返回 `data:null`），判断是否登录要看 `data` 是否有人名/学号。
8. **小程序（xcx.xybsyw.com）2026-12 起签名已升级**：HAR 里可见新的请求头 `encryptvalue / devicecode / n / v:1.7.10`，表单里带 `st / ts / fp`（不再是网页那套 `n/m/t/s`）。复刻旧签名会返回 `202 不安全的请求②`。
9. **小程序私信**：只能对已有 `conversationId` 的会话发消息，消息列表里是以前带过你的老师，不能按姓名/ID 直接给陌生导师开会话；报名审核通过后可能才会出现对应的导师会话。
10. **小程序包在本机的路径**（Windows 微信 4.x，可用来看接口逻辑，但 `*.wxapkg` 是加密的 `V1MMWX`）：
    `%APPDATA%\Tencent\xwechat\radium\users\<用户ID>\applet\packages\wx9f1c2e0bbc10673c\<版本>\*.wxapkg`
11. **抓包工具**：Windows 上用 Reqable（GUI，自动装证书）或 mitmproxy；过滤域名 `xcx.xybsyw.com`，导出 HAR/cURL 即可分析。**HAR 含登录 Cookie，属于敏感信息，不要外传。**
12. **数据里的小细节**：`acceptNum=1` 的项目有 485 个（可能是内定/小圈子项目），名额 >= 10 的明显更“公开”；筛选时建议加上名额阈值。

## 筛选/推荐逻辑

- 专业相关：项目名称/内容/要求里命中软工关键词（开发、算法、Python、Java、大模型、后端、数据库、嵌入式、测试等）
- 排序：关键词加权分 + 名额加成（名额越多越靠前）
- `major_list.js` 支持传入名额阈值：`node major_list.js 10` / `15` / `20`

## 安全与合规

- `session.json`、`*.har`、抓包文件都可能含登录态/个人学籍信息，已被 `.gitignore` 忽略；**不要提交到 git，也不要发给别人**。
- 只抓取本人账号在平台上正常能看到的项目信息；低频请求；不做签到/定位伪造/代打卡等操作。
- 数据仅用于本人选项目参考，不公开分发、不二次发布。
