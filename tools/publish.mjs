#!/usr/bin/env node
/* 上架：掃描 courses/<年度>/<代號>/course.js，重建 courses/registry.js（平台的課程清單）。
   用法：node tools/publish.mjs            先跑格式檢查，全部通過才更新清單
   同時產生每門課的分享網址頁 courses/<年度>/<代號>/index.html。
   課程 course.js 內若有 status: 'draft' 則不上架。 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
try {
  execFileSync('node', [path.join(ROOT, 'tools/validate.mjs')], { stdio: 'inherit' });
} catch (e) {
  console.error('\n格式檢查未通過，未更新課程清單。');
  process.exit(1);
}
const list = [];
const base = path.join(ROOT, 'courses');
for (const y of fs.readdirSync(base).sort()) {
  const yd = path.join(base, y);
  if (!fs.statSync(yd).isDirectory()) continue;
  for (const id of fs.readdirSync(yd).sort()) {
    const file = path.join(yd, id, 'course.js');
    if (!fs.existsSync(file)) continue;
    const ctx = { window: {} };
    vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(file, 'utf8'), ctx);
    const c = ctx.window.COURSES[id];
    const lines = c.units.reduce((n, u) => n + u.scenes.reduce((m, s) => m + s.lines.length, 0), 0);
    const voiced = fs.existsSync(path.join(yd, id, 'voice', 'voice.js'));
    list.push({ id: c.id, year: c.year, type: c.type, title: c.title, subtitle: c.subtitle, emoji: c.emoji, hours: c.hours, audience: c.audience,
      level: c.level, summary: c.summary, units: c.units.length, lines, questions: c.quiz.questions.length, voiced, status: c.status || 'ready' });
  }
}
/* 每門課一個獨立網址（分享用）：courses/<年度>/<代號>/ → 帶著 ?t=<企業> 轉到平台的課程介紹頁 */
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
for (const c of list) {
  const page = path.join(base, String(c.year), c.id, 'index.html');
  if (c.status === 'draft') { fs.rmSync(page, { force: true }); continue; }
  const desc = `${c.subtitle}｜${c.hours} 小時｜${c.summary}`;
  fs.writeFileSync(page, `<!DOCTYPE html>
<!-- 自動產生：node tools/publish.mjs。課程的分享網址，請勿手動修改。 -->
<html lang="zh-Hant-TW">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(c.title)}｜資安學堂</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="資安學堂｜企業資安教育訓練平台">
<meta property="og:title" content="${esc(c.emoji + ' ' + c.title)}">
<meta property="og:description" content="${esc(desc)}">
<script>location.replace('../../../' + location.search + '#course/${c.id}');</script>
</head>
<body style="font-family:sans-serif;padding:24px;line-height:1.7">
<h1>${esc(c.emoji + ' ' + c.title)}</h1>
<p>${esc(c.subtitle)}</p>
<p><a href="../../../#course/${c.id}">前往課程 →</a></p>
</body>
</html>
`);
}
const order = { onboarding: 0, annual: 1, pro: 2 };
list.sort((a, b) => b.year - a.year || order[a.type] - order[b.type] || a.id.localeCompare(b.id));
fs.writeFileSync(path.join(base, 'registry.js'),
  '/* 自動產生：node tools/publish.mjs。課程清單（平台依此上架），請勿手動修改。 */\nwindow.COURSE_REGISTRY = ' + JSON.stringify(list, null, 1) + ';\n');
console.log(`\n已上架 ${list.filter((c) => c.status !== 'draft').length} 門課 → courses/registry.js`);
list.forEach((c) => console.log(`  ${c.id}  ${c.title}  ${c.voiced ? '🔊' : '（尚未配音）'}`));
