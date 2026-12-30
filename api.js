/**
 * 校友邦学生端 API 封装（带签名 + 扫码登录拿到的 Cookie）
 */
const fs = require('node:fs');
const path = require('node:path');
const { sign } = require('./sign');

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function loadSession() {
  const p = path.join(__dirname, 'session.json');
  if (!fs.existsSync(p)) throw new Error('没有 session.json，请先运行 node qrlogin.js 扫码登录');
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

let COOKIE = null;
function setCookie(c) {
  COOKIE = c;
  const s = loadSession();
  s.cookie = c;
  fs.writeFileSync(path.join(__dirname, 'session.json'), JSON.stringify(s, null, 2), 'utf8');
}

/** 发起一次带签名的 POST 请求 */
async function post(pathname, data = {}, opts = {}) {
  if (COOKIE === null) COOKIE = loadSession().cookie || '';
  const base = opts.base || 'https://www.xybsyw.com/';
  const p = pathname.replace(/^\//, '');
  const s = sign(data);
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(data)) {
    body.append(k, v === null || v === undefined ? '' : String(v));
  }
  const headers = {
    Accept: 'application/json, text/plain, */*',
    'Accept-Language': 'zh-CN,zh;q=0.9',
    'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
    Origin: 'https://www.xybsyw.com',
    Referer: 'https://www.xybsyw.com/personal/',
    'User-Agent': UA,
    Cookie: COOKIE,
    n: s.n,
    m: s.m,
    t: s.t,
    s: s.s,
    v: s.v,
  };
  const res = await fetch(base + p, { method: 'POST', headers, body: body.toString(), signal: AbortSignal.timeout(opts.timeout || 12000) });
  const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  let changed = false;
  if (setCookies.length) {
    const parts = new Map(
      COOKIE.split(';')
        .map((x) => x.trim())
        .filter(Boolean)
        .map((x) => {
          const i = x.indexOf('=');
          return [x.slice(0, i), x.slice(i + 1)];
        })
    );
    for (const c of setCookies) {
      const pair = c.split(';')[0];
      const i = pair.indexOf('=');
      if (i > 0) {
        parts.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
        changed = true;
      }
    }
    if (changed) {
      COOKIE = [...parts].map(([k, v]) => `${k}=${v}`).join('; ');
      const sess = loadSession();
      sess.cookie = COOKIE;
      fs.writeFileSync(path.join(__dirname, 'session.json'), JSON.stringify(sess, null, 2), 'utf8');
    }
  }
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* ignore */
  }
  return json || { code: String(res.status), msg: text.slice(0, 300) };
}

module.exports = { post, loadSession, setCookie, COOKIE };
