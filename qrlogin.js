#!/usr/bin/env node
/**
 * 校友邦「扫码登录」终端版
 * 流程来源：/sub/ 登录页 chunk (subAssets/js/81255.*.js)
 *   1. POST login/scan/sessionMd5Detail.action  -> scanCodeKey
 *   2. codeUuid = 32位随机 hex
 *   3. 二维码内容 = {"code":"<codeUuid>","key":"<scanCodeKey>"}
 *   4. 轮询 POST login/scan/scanCode.action {code} -> scanOver / success / cancelScan
 *   5. POST login/login.action {loginType:"SCANCODE", code, userType:"PERSON"}
 * 用手机上的「校友邦」App / 学生端小程序 扫码确认。
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const qrcode = require('qrcode-terminal');
const { sign } = require('./sign');

const BASE = 'https://www.xybsyw.com/';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const USER_TYPE = process.argv[2] === 'SCHOOL' ? 'SCHOOL' : 'PERSON'; // PERSON=学生端, SCHOOL=教师端

let cookieJar = {};
function cookieHeader() {
  return Object.entries(cookieJar)
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}
function absorbCookies(res) {
  const list = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  for (const c of list) {
    const [pair] = c.split(';');
    const idx = pair.indexOf('=');
    if (idx > 0) cookieJar[pair.slice(0, idx).trim()] = pair.slice(idx + 1).trim();
  }
}

async function post(p, data = {}) {
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(data)) {
    body.append(k, v === null || v === undefined ? '' : String(v));
  }
  const s = sign(data);
  const headers = {
    Accept: 'application/json, text/plain, */*',
    'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
    Origin: 'https://www.xybsyw.com',
    Referer: 'https://www.xybsyw.com/sub/',
    'User-Agent': UA,
    n: s.n,
    m: s.m,
    t: s.t,
    s: s.s,
    v: s.v,
  };
  const ck = cookieHeader();
  if (ck) headers.Cookie = ck;
  const res = await fetch(BASE + p, { method: 'POST', headers, body: body.toString() });
  absorbCookies(res);
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* ignore */
  }
  return json || { code: String(res.status), msg: text.slice(0, 200) };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  // 1. 取得扫码 key
  const keyRes = await post('login/scan/sessionMd5Detail.action', {});
  if (keyRes.code !== '200' || !keyRes.data) {
    console.error('获取扫码 key 失败:', JSON.stringify(keyRes));
    process.exit(1);
  }
  const scanCodeKey = keyRes.data;
  const codeUuid = crypto.randomUUID().replace(/-/g, '');

  const qrText = JSON.stringify({ code: codeUuid, key: scanCodeKey });
  console.log('\n================ 校友邦扫码登录 ================');
  console.log('登录类型:', USER_TYPE === 'PERSON' ? '学生端 (PERSON)' : '教师端 (SCHOOL)');
  console.log('请用手机「校友邦」App / 小程序 扫描下方二维码:\n');
  qrcode.generate(qrText, { small: true });
  console.log('\n二维码内容:', qrText);
  console.log('等待扫码中... (120 秒内有效, Ctrl+C 退出)\n');

  // 2. 轮询扫码状态
  let scanned = false;
  const deadline = Date.now() + 120 * 1000;
  let loginData = null;
  while (Date.now() < deadline) {
    await sleep(1500);
    const st = await post('login/scan/scanCode.action', { code: codeUuid });
    if (st.code !== '200' || !st.data) {
      console.error('轮询异常:', JSON.stringify(st).slice(0, 200));
      continue;
    }
    const d = st.data;
    if (!scanned && d.scanOver) {
      scanned = true;
      console.log('>> 已扫描，请在手机上点击确认...');
    }
    if (d.scanOver && d.cancelScan) {
      console.log('>> 已在手机上取消登录');
      process.exit(2);
    }
    if (d.success) {
      console.log('>> 扫码确认成功，正在登录...');
      const loginRes = await post('login/login.action', {
        loginType: 'SCANCODE',
        code: codeUuid,
        userType: USER_TYPE,
      });
      if (loginRes.code !== '200') {
        console.error('登录失败:', JSON.stringify(loginRes).slice(0, 300));
        process.exit(3);
      }
      loginData = loginRes.data || {};
      break;
    }
  }

  if (!loginData) {
    console.error('超时未完成扫码登录');
    process.exit(4);
  }

  // 3. 保存会话
  const session = {
    userType: USER_TYPE,
    sessionId: loginData.sessionId,
    loginerId: loginData.loginerId,
    schoolId: loginData.schoolId || null,
    cookie: cookieHeader() || (loginData.sessionId ? `JSESSIONID=${loginData.sessionId}` : ''),
    savedAt: new Date().toISOString(),
  };
  const out = path.join(__dirname, 'session.json');
  fs.writeFileSync(out, JSON.stringify(session, null, 2), 'utf8');
  console.log('\n登录成功！');
  console.log('  loginerId :', session.loginerId);
  console.log('  sessionId :', session.sessionId);
  console.log('  已保存到  :', out);
  console.log('  返回数据  :', JSON.stringify(loginData).slice(0, 300));
})();
