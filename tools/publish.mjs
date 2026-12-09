#!/usr/bin/env node
/* 上架：掃描 courses/<年度>/<代號>/course.js，重建 courses/registry.js（平台的課程清單）。
   用法：node tools/publish.mjs            先跑格式檢查，全部通過才更新清單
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
const order = { onboarding: 0, annual: 1, pro: 2 };
list.sort((a, b) => b.year - a.year || order[a.type] - order[b.type] || a.id.localeCompare(b.id));
fs.writeFileSync(path.join(base, 'registry.js'),
  '/* 自動產生：node tools/publish.mjs。課程清單（平台依此上架），請勿手動修改。 */\nwindow.COURSE_REGISTRY = ' + JSON.stringify(list, null, 1) + ';\n');
console.log(`\n已上架 ${list.filter((c) => c.status !== 'draft').length} 門課 → courses/registry.js`);
list.forEach((c) => console.log(`  ${c.id}  ${c.title}  ${c.voiced ? '🔊' : '（尚未配音）'}`));
