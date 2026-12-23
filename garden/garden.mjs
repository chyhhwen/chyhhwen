// 後花園的圖：把這半年的 GitHub 貢獻種成一塊浮在天上的田，再畫一道「會用的工具」磚牆。
//
//   node garden/garden.mjs      要有 GITHUB_TOKEN，在 Actions 裡會自動給
//
// 會重畫 farm-day.svg（淺色主題看到的）、farm-night.svg（深色主題）、stack.svg。
// 田的背景和作物是事先用 chyhhwen.github.io 的 3D 花園拍好的圖（art/），這裡只負責種、寫字。
// 沒有用任何套件。
import { readFileSync, writeFileSync } from 'node:fs';

/** 會用的工具：[名字, 磚塊的顏色]。加一行、刪一行，push 上去就會自己重畫 */
const STACK = [
  ['C', '#5b6472'], ['C++', '#e0457b'], ['Java', '#b07219'], ['Python', '#3572a5'], ['Rust', '#c8602c'], ['HTML', '#e34c26'], ['CSS', '#7a4bb0'],
  ['JavaScript', '#f0c22b'], ['Node.js', '#4b9a44'], ['PHP', '#5a68a8'], ['MySQL', '#2f7f9e'], ['Linux', '#3a3c4a'], ['npm', '#cb3837'], ['Git', '#f05032'],
];

/** 一天幾次貢獻，種出什麼：1 小苗、3 高麗菜、6 小麥、10 南瓜、20 貓坐在南瓜上 */
const LEVELS = [1, 3, 6, 10, 20];
const WEEKS = 26;

const here = (path) => new URL(path, import.meta.url);
const picture = (name) => `data:image/webp;base64,${readFileSync(here(`art/${name}.webp`)).toString('base64')}`;
const { glyphs } = JSON.parse(readFileSync(here('art/glyphs.json'), 'utf8'));
const n = (v) => String(+v.toFixed(2));

/* ── 像素字：k 是一個點多大，(x, y) 是基線的左邊 ─────────────────────────────── */
const width = (text, k) => [...text].reduce((sum, c) => sum + (glyphs[c]?.[0] ?? 13) * k, 0);
function write(text, x, y, k, attrs = '') {
  let out = '';
  for (const c of text) {
    const g = glyphs[c];
    if (g?.[1]) out += `<path transform="translate(${n(x)} ${n(y)}) scale(${n(k)})" d="${g[1]}"/>`;
    else if (!g) out += `<text x="${n(x)}" y="${n(y)}" font-size="${12 * k}" font-family="sans-serif">${c}</text>`; // 字表裡沒有的字
    x += (g?.[0] ?? 13) * k;
  }
  return `<g ${attrs}>${out}</g>`;
}
/** 四個角各缺一格 */
const notch = (x, y, w, h, p) => `M${x} ${y + p}h${p}v-${p}h${w - 2 * p}v${p}h${p}v${h - 2 * p}h-${p}v${p}h-${w - 2 * p}v-${p}h-${p}z`;
/** 固定的亂數：每次重畫長得一樣 */
const hash = (a, b = 0) => {
  let h = Math.imul(a + 11, 374761393) ^ Math.imul(b + 7, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const CALM = '@media (prefers-reduced-motion:reduce){*{animation:none!important}}';

/* ── 資料 ─────────────────────────────────────────────────────────────────── */
async function calendar(login) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `bearer ${process.env.GITHUB_TOKEN}`, 'content-type': 'application/json', 'user-agent': login },
    body: JSON.stringify({
      query: 'query($login:String!){user(login:$login){contributionsCollection{contributionCalendar{weeks{contributionDays{date contributionCount}}}}}}',
      variables: { login },
    }),
  });
  const body = await res.json();
  const weeks = body.data?.user?.contributionsCollection?.contributionCalendar?.weeks;
  if (!weeks) throw new Error(`GitHub 沒有給資料（${res.status}）：${JSON.stringify(body.errors ?? body.message ?? body)}`);
  return weeks.slice(-WEEKS).map((w) => w.contributionDays);
}

/** 3–5 月春、6–8 月夏、9–11 月秋、12–2 月冬，照台灣的日期（跟網站的 sky.js 一樣） */
function seasonNow() {
  const month = new Date(Date.now() + 8 * 3600e3).getUTCMonth() + 1;
  return ['spring', 'summer', 'autumn', 'winter'][Math.floor(((month + 9) % 12) / 3)];
}

/* ── commit 田 ────────────────────────────────────────────────────────────── */
const W = 1200;
const H = 600;
// 第 c 週、星期 r 那塊田在圖上的位置和大小；數字是照拍照的鏡頭算的，跟背景一起換
const plot = (c, r) => {
  const w = 1 + -0.0084014 * r;
  return { x: (31.77395 * c + -5.04082 * r + 200.1778) / w, y: (17.8589 * r + 305.1232) / w, k: (1 + -0.0084014 * 3) / w };
};
const CELL = { w: 72, h: 84, x: 36, y: 64 }; // 作物的圖一格多大、根在哪裡
const CROPS = ['sprout', 'cabbage', 'wheat', 'pumpkin', 'grey', 'orange', 'tuxedo', 'cream'];

function farm(weeks, season, night) {
  const when = night ? 'night' : 'day';
  const days = weeks.flat();
  const total = days.reduce((sum, d) => sum + d.contributionCount, 0);
  const best = days.reduce((a, b) => (b.contributionCount > a.contributionCount ? b : a));
  const [, month, day] = best.date.split('-').map(Number);

  let plants = '';
  let cats = 0;
  for (let r = 0; r < 7; r++) {
    weeks.forEach((week, c) => {
      const count = week[r]?.contributionCount ?? 0;
      let level = LEVELS.filter((least) => count >= least).length - 1;
      if (level < 0) return;
      if (level === 4) level += cats++ % 4; // 四種毛色輪流
      const { x, y, k } = plot(c, r);
      const sway = level === 2 ? ` class="wheat" style="animation-delay:${n(c * 0.14 - 4)}s"` : '';
      plants += `<g transform="translate(${n(x)} ${n(y)}) scale(${n(k)})"><use href="#${CROPS[level]}"${sway}/></g>`;
    });
  }

  // 月份寫在燈籠前面的草地上，對齊那個月的第一週
  let months = '';
  let next = -9;
  weeks.forEach((week, c) => {
    const m = +week[0].date.split('-')[1];
    const before = c ? +weeks[c - 1][0].date.split('-')[1] : 0;
    if (m === before || c > WEEKS - 2 || (c === 0 && +weeks[2][0].date.split('-')[1] !== m) || c < next) return;
    const { x, y } = plot(c, 8.9);
    months += write(`${m}月`, x - 13, y, 2);
    next = c + 3;
  });

  const [colors, count, across] = {
    spring: [['#ffc2d6', '#ff9dbd', '#ffd9e6'], 18, 190], summer: [['#f7ff9a'], night ? 14 : 0, 0],
    autumn: [['#e8572c', '#f5bd3d', '#d8452e'], 16, 210], winter: [['#ffffff', '#ffffff', '#dfe8ff'], 34, 90],
  }[season];
  const air = Array.from({ length: count }, (_, i) => {
    const [x, size] = [Math.round(hash(i, 1) * (W + 60)) - 60, 5 + (i % 3)];
    return season === 'summer'
      ? `<rect x="${x}" y="${Math.round(150 + hash(i, 2) * 330)}" width="5" height="5" style="animation-delay:-${n(hash(i, 3) * 3)}s"/>`
      : `<rect x="${x}" y="-10" width="${size}" height="${size}" fill="${colors[i % colors.length]}" style="animation-duration:${n(8 + hash(i, 2) * 5)}s;animation-delay:-${n(hash(i, 3) * 13)}s"/>`;
  }).join('');
  const airMove = season === 'summer' ? '3s step-end infinite}@keyframes air{0%{opacity:0}30%{opacity:1}45%{opacity:.6;transform:translate(5px,-5px)}70%{opacity:0}}' : `9s steps(72) infinite}@keyframes air{to{transform:translate(${across}px,${H + 20}px)}}`;

  const bob = [0, -1, -2, -4, -6, -7, -8, -7, -6, -4, -2, -1];
  const css = `.island{animation:bob 7s step-end infinite}@keyframes bob{${bob.map((v, i) => `${n((i / 12) * 100)}%{transform:translateY(${v}px)}`).join('')}}`
    + '.sky{animation:sky 60s steps(120) infinite alternate}@keyframes sky{to{transform:translateX(60px)}}'
    + '.wheat{animation:wind 4s step-end infinite}@keyframes wind{0%{transform:none}12%{transform:translateX(1px)}20%{transform:translateX(2px)}36%{transform:translateX(1px)}48%{transform:none}}'
    + `.air rect{animation:air ${airMove}${CALM}`;
  const cells = CROPS.map((name, i) => `<symbol id="${name}" overflow="visible"><svg x="${-CELL.x}" y="${-CELL.y}" width="${CELL.w}" height="${CELL.h}" viewBox="${i * CELL.w} 0 ${CELL.w} ${CELL.h}"><use href="#crops"/></svg></symbol>`).join('');
  const ink = night ? '#f6f1e6' : '#16202e';
  const [chalk, edge] = season === 'winter' ? ['#3a2618', '#ffffff'] : ['#fff3dc', '#3a2618']; // 冬天地上是雪，字要換深色
  const title = `這半年種了 ${total} 次`;
  const busiest = total ? `，最忙的是 ${month} 月 ${day} 日，${best.contributionCount} 次` : '';
  const about = `浮在天上的田，一格是一天，GitHub 上做越多事長得越好。這半年 ${total} 次${busiest}。`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="t"><title id="t">${about}</title>`
    + '<!-- 貓的美術授權跟程式不同，見 garden/art/LICENSE.md。Required Notice: Copyright chyhhwen (https://github.com/chyhhwen) -->'
    + `<style>${css}</style><defs><image id="crops" href="${picture(`crops-${when}`)}" width="${CELL.w * CROPS.length}" height="${CELL.h}"/>${cells}<clipPath id="card"><path d="${notch(0, 0, W, H, 8)}"/></clipPath></defs>`
    + `<g clip-path="url(#card)"><image class="sky" href="${picture(`sky-${when}`)}" x="-60" width="1260" height="${H}"/>`
    + `<g class="island"><image href="${picture(`farm-${season}-${when}`)}" width="${W}" height="${H}"/>${plants}`
    + `<g fill="none" stroke="${edge}" stroke-width="1.2" opacity=".8">${months}</g><g fill="${chalk}">${months}</g></g>`
    + `<g class="air"${season === 'summer' ? ' fill="#f7ff9a"' : ''}>${air}</g>`
    + `<g fill="${ink}">${write(title, 44, 82, 4)}${write(`一格是一天${busiest}`, 48, 122, 2)}</g></g></svg>\n`;
}

/* ── 工具牆：一塊磚一個工具，貓在上面睡覺 ─────────────────────────────────── */
const GREY = { O: '#262530', F: '#808a9c', D: '#5c6577', W: '#f1eee8', P: '#e79aa5', G: '#9fcf6e', E: '#262530' };
const ORANGE = { ...GREY, F: '#e39a52', D: '#b66d2e', W: '#fbf1e2' };
// 姿勢來自 Yarncat 的 loafPose、sleepPose：[本體（會描邊）, 細節]，每個長方形是 [x, y, 寬, 高, 顏色]
const LOAF = [[[-12, -6, 19, 6, 'F'], [-11, -8, 17, 2, 'F'], [-9, -9, 12, 1, 'F'], [1, -14, 8, 7, 'F'], [1, -16, 2, 2, 'F'], [6, -16, 2, 2, 'F'], [-11, -2, 17, 2, 'D'], [5, -3, 2, 2, 'D']],
  [[-7, -9, 1, 3, 'D'], [-4, -9, 1, 3, 'D'], [-1, -9, 1, 2, 'D'], [5, -7, 2, 3, 'W'], [5, -10, 4, 3, 'W'], [8, -10, 1, 1, 'P'], [2, -15, 1, 1, 'P'], [7, -15, 1, 1, 'P'], [6, -12, 2, 1, 'G'], [6, -11, 2, 1, 'E']]];
const SLEEP = [[[-10, -8, 17, 8, 'F'], [3, -11, 8, 7, 'F'], [3, -13, 2, 2, 'F'], [8, -13, 2, 2, 'F'], [-10, -2, 16, 2, 'D']],
  [[-6, -8, 1, 3, 'D'], [-2, -8, 1, 3, 'D'], [7, -8, 2, 1, 'E'], [7, -7, 3, 2, 'W'], [10, -7, 1, 1, 'P']]];
const cat = ([parts, details], coat, x, y, flip = false) => {
  const rect = ([a, b, w, h, c]) => `<rect x="${a}" y="${b}" width="${w}" height="${h}" fill="${coat[c]}"/>`;
  return `<g transform="translate(${x} ${y}) scale(${flip ? -4 : 4} 4)">${parts.map(([a, b, w, h]) => rect([a - 1, b - 1, w + 2, h + 2, 'O'])).join('')}${[...parts, ...details].map(rect).join('')}</g>`;
};
const blend = (hex, to, t) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - t) + to * t).toString(16).padStart(2, '0')).join('');
const bright = (hex) => [0.299, 0.587, 0.114].reduce((sum, k, i) => sum + k * parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16), 0) / 255;

function wall() {
  const [TALL, LID, GAP, K] = [60, 16, 0, 3];
  const bricks = STACK.map(([name, color]) => ({ name, color, w: Math.ceil((width(name, K) + 44) / 4) * 4 }));
  // 分兩排：下面那排比較長，才站得穩
  const all = bricks.reduce((sum, b) => sum + b.w, 0);
  let cut = 0;
  for (let sum = 0; cut < bricks.length && sum + bricks[cut].w <= all * 0.49; cut++) sum += bricks[cut].w;
  const rows = [bricks.slice(cut), bricks.slice(0, cut)]; // 先畫下面那排，上面那排蓋在它的頂面上
  const top = 92;
  let out = '';
  let roof = null;
  rows.forEach((row, i) => {
    const y = top + LID + (1 - i) * TALL;
    let x = Math.round((W - row.reduce((sum, b) => sum + b.w + GAP, -GAP)) / 8) * 4;
    if (i === 1) roof = { left: x, right: x + row.reduce((sum, b) => sum + b.w, 0), y: y - LID };
    row.forEach((b, j) => {
      const { name, color, w } = b;
      const speck = Array.from({ length: Math.round(w / 14) }, (_, s) => {
        const [a, c] = [hash(s * 31 + name.length, j * 7 + i), hash(s * 17 + j, name.charCodeAt(0))];
        return `<rect x="${x + 4 + Math.floor(a * (w / 4 - 2)) * 4}" y="${y + 4 + Math.floor(c * (TALL / 4 - 2)) * 4}" width="4" height="4" fill="${blend(color, s % 2 ? 255 : 0, 0.13)}"/>`;
      }).join('');
      out += `<path fill="${blend(color, 255, 0.34)}" d="M${x} ${y - LID}h${w}v${LID}h-${w}z"/><path fill="${blend(color, 255, 0.46)}" d="M${x} ${y - LID}h${w}v4h-${w}z"/>`
        + `<path fill="${color}" d="M${x} ${y}h${w}v${TALL}h-${w}z"/>${speck}`
        + `<path fill="${blend(color, 0, 0.26)}" d="M${x} ${y + TALL - 4}h${w - 4}v-${TALL - 4}h4v${TALL}h-${w}z"/><path fill="${blend(color, 255, 0.24)}" d="M${x} ${y}h${w - 4}v4h-${w - 8}v${TALL - 8}h-4z"/>`
        + write(name, x + (w - width(name, K)) / 2, y + 41, K, `fill="${bright(color) > 0.62 ? '#16202e' : '#fffaf0'}"`);
      x += w;
    });
  });
  const ground = top + LID + TALL * 2;
  let grass = '';
  for (let i = 8; i < W / 8 - 8; i++) {
    const h = hash(i, 5);
    if (h < 0.36) grass += `<rect x="${i * 8}" y="${ground - (h < 0.1 ? 16 : 8)}" width="8" height="${h < 0.1 ? 16 : 8}" fill="${h < 0.2 ? '#478f3a' : '#64b04c'}"/>`;
  }
  const height = ground + 4;
  const zzz = `<g transform="translate(${roof.right - 232} ${roof.y - 58}) scale(4)"><path class="z" fill="#8693a4" d="M0 0h4v1h-4zM2 1h1v1h-1zM1 2h1v1h-1zM0 3h4v1h-4z"/></g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${height}" width="${W}" height="${height}" role="img" aria-labelledby="t"><title id="t">會用的工具：${STACK.map(([name]) => name).join('、')}。磚牆上面趴著兩隻貓</title>`
    + '<!-- 貓的造型來自毛球貓 YarnCat。Required Notice: Copyright chyhhwen (https://github.com/chyhhwen)，PolyForm Noncommercial 1.0.0 -->'
    + `<style>.z{animation:z 3.2s step-end infinite}@keyframes z{0%{opacity:0}12%{opacity:1}32%{opacity:1;transform:translate(1px,-2px)}52%{opacity:.75;transform:translate(0,-4px)}72%{opacity:.4;transform:translate(1px,-6px)}88%{opacity:0}}${CALM}</style>`
    + `<g shape-rendering="crispEdges">${out}${cat(LOAF, GREY, roof.left + 150, roof.y + 8)}${cat(SLEEP, ORANGE, roof.right - 170, roof.y + 8, true)}${zzz}${grass}</g></svg>\n`;
}

/* ── 畫 ───────────────────────────────────────────────────────────────────── */
const weeks = await calendar(process.env.GITHUB_REPOSITORY_OWNER ?? 'chyhhwen');
const season = seasonNow();
writeFileSync(here('farm-day.svg'), farm(weeks, season, false));
writeFileSync(here('farm-night.svg'), farm(weeks, season, true));
writeFileSync(here('stack.svg'), wall());
console.log(`重畫好了：${season}，${weeks.length} 週，${weeks.flat().reduce((sum, d) => sum + d.contributionCount, 0)} 次`);
