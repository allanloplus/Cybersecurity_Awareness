#!/usr/bin/env node
/* 檢查課程教材格式：node tools/validate.mjs [課程代號…]（不給代號則檢查全部） */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FACES = {
  allan: ['smile', 'laugh', 'think', 'trouble', 'surprise', 'point', 'wink', 'shock'],
  arale: ['laugh', 'think', 'surprise', 'confused', 'explain', 'cry', 'thumb', 'cheer']
};
const BGS = ['office', 'meeting', 'server', 'alert', 'night', 'darkweb', 'city', 'home', 'cafe', 'classroom'];
const HOWS = ['簽到', '動畫', '講授', '討論', '遊戲', '演練', '休息', '測驗'];
const TOPICS = ['basic', 'info', 'account', 'endpoint', 'mail', 'physical', 'remote', 'ip', 'leave', 'violation'];
const SHOWS = ['policy', 'commit', 'rules', 'dosdonts', 'contact', 'nda'];
const BANNED_OPT = /以上皆|以上都|皆是$|皆非$|^[A-D]\s*(和|與|及)\s*[A-D]$/;
const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

function findCourses() {
  const out = [];
  const base = path.join(ROOT, 'courses');
  for (const y of fs.readdirSync(base)) {
    const yd = path.join(base, y);
    if (!fs.statSync(yd).isDirectory()) continue;
    for (const id of fs.readdirSync(yd)) if (fs.existsSync(path.join(yd, id, 'course.js'))) out.push(id);
  }
  return out;
}
function load(id) {
  const file = path.join(ROOT, 'courses', id.slice(0, 4), id, 'course.js');
  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(file, 'utf8'), ctx, { filename: file });
  return ctx.window.COURSES && ctx.window.COURSES[id];
}

function check(id) {
  const errs = [], warns = [];
  const E = (m) => errs.push(m), W = (m) => warns.push(m);
  let c;
  try { c = load(id); } catch (e) { return { errs: ['無法載入：' + e.message], warns }; }
  if (!c) return { errs: [`course.js 沒有定義 window.COURSES['${id}']`], warns };
  const need = (o, keys, where) => keys.forEach((k) => (o[k] === undefined || o[k] === '' ) && E(`${where} 缺少 ${k}`));
  need(c, ['id', 'year', 'type', 'title', 'subtitle', 'emoji', 'hours', 'audience', 'level', 'summary', 'objectives', 'controls', 'agenda', 'units', 'quiz', 'takeaways', 'credits'], '課程');
  if (c.id !== id) E(`id「${c.id}」與資料夾名稱不符`);
  if (!['onboarding', 'annual', 'pro'].includes(c.type)) E('type 必須是 onboarding / annual / pro');
  const onb = c.type === 'onboarding';
  const sum = (c.agenda || []).reduce((s, a) => s + (a.min || 0), 0);
  if (sum !== Math.round(c.hours * 60)) E(`agenda 合計 ${sum} 分鐘，應為 ${c.hours * 60}`);
  (c.agenda || []).forEach((a, i) => HOWS.includes(a.how) || E(`agenda[${i}].how「${a.how}」不在 ${HOWS.join('/')}`));
  const units = c.units || [];
  if (units.length !== (onb ? 5 : 6)) W(`單元數 ${units.length}（建議 ${onb ? 5 : 6}）`);
  const seen = new Map();
  const kinds = new Set();
  let nLines = 0, nChars = 0;
  const text = (s, where, max) => {
    if (typeof s !== 'string' || !s.trim()) return E(`${where} 必須是文字`);
    if (max && [...s].length > max) W(`${where} 過長（${[...s].length} 字 > ${max}）`);
  };
  units.forEach((u, ui) => {
    const U = `單元 ${u.id || ui + 1}`;
    need(u, ['id', 'title', 'minutes', 'goal', 'scenes', 'check', 'activity'], U);
    const sc = u.scenes || [];
    if (sc.length < 4 || sc.length > 7) W(`${U} 場景數 ${sc.length}（建議 5～6）`);
    sc.forEach((s, si) => {
      const S = `${U} 場景 ${si + 1}`;
      if (!BGS.includes(s.bg)) E(`${S} bg「${s.bg}」無效`);
      text(s.title, `${S} title`, 16);
      const b = s.board;
      if (!b || !b.kind) E(`${S} 缺少 board`);
      else {
        const bk = { bullets: ['items'], compare: ['left', 'right'], steps: ['items'], stat: ['value', 'label'], case: ['title', 'facts', 'lesson'], mail: ['from', 'subject', 'body', 'flags'], chat: ['messages', 'flags'], quote: ['text'], table: ['head', 'rows'], tenant: ['show'] }[b.kind];
        if (!bk) E(`${S} board.kind「${b.kind}」無效`);
        else need(b, bk, `${S} board(${b.kind})`);
        if (b.kind === 'tenant') {
          if (!SHOWS.includes(b.show)) E(`${S} tenant.show「${b.show}」無效`);
          if (b.show === 'rules' && !TOPICS.includes(b.topic)) E(`${S} tenant.topic「${b.topic}」無效`);
        }
        if (b.kind === 'steps') (b.items || []).forEach((x) => (x && x.t && x.d) || E(`${S} steps 每項需 {t,d}`));
        if (b.kind === 'chat') (b.messages || []).forEach((x) => (x && x.who && x.text) || E(`${S} chat 訊息需 {who,text}`));
        for (const k of ['items', 'facts', 'body', 'flags']) if (b[k] && b.kind !== 'steps' && !(Array.isArray(b[k]) && b[k].every((x) => typeof x === 'string'))) E(`${S} board.${k} 必須是文字陣列`);
      }
      const ls = s.lines || [];
      if (ls.length < 2 || ls.length > 6) W(`${S} 台詞 ${ls.length} 句（建議 3～5）`);
      ls.forEach((l, li) => {
        const L = `${S} 台詞 ${li + 1}`;
        if (!Array.isArray(l) || l.length !== 3) return E(`${L} 格式應為 [角色, 表情, 台詞]`);
        const [who, face, t] = l;
        if (!FACES[who]) return E(`${L} 角色「${who}」無效`);
        if (!FACES[who].includes(face)) E(`${L} ${who} 沒有表情「${face}」`);
        text(t, L);
        if (typeof t !== 'string') return;
        const n = [...t].length;
        if (n > 80) E(`${L} 太長（${n} 字，上限 80）`);
        if (n < 6) W(`${L} 太短（${n} 字）`);
        if (/\{\{|\*\*|https?:|[（(]/.test(t)) E(`${L} 不可含 {{}}、**、網址或括號：${t}`);
        if (EMOJI.test(t)) E(`${L} 不可含表情符號`);
        const key = who + '|' + t;
        if (seen.has(key)) W(`${L} 與 ${seen.get(key)} 重複`);
        seen.set(key, L);
        nLines += 1; nChars += n;
      });
    });
    const q = u.check;
    if (q) quizItem(q, `${U} 隨堂小考`, false);
    const a = u.activity;
    if (a) {
      kinds.add(a.kind);
      const A = `${U} 互動`;
      if (a.kind === 'scenario') {
        (a.rounds || []).length >= 2 || E(`${A} scenario 至少 2 回合`);
        (a.rounds || []).forEach((r, ri) => {
          text(r.situation, `${A} 回合 ${ri + 1} situation`);
          (r.options || []).length >= 2 || E(`${A} 回合 ${ri + 1} 至少 2 個選項`);
          (r.options || []).forEach((o) => (o.text && o.feedback && [0, 1, 2].includes(o.score)) || E(`${A} 回合 ${ri + 1} 選項需 {text, score(0-2), feedback}`));
          (r.options || []).some((o) => o.score === 2) || E(`${A} 回合 ${ri + 1} 沒有 score 2 的選項`);
        });
      } else if (a.kind === 'sort') {
        (a.bins || []).length >= 2 || E(`${A} sort 至少 2 個桶`);
        (a.cards || []).length >= 4 || E(`${A} sort 至少 4 張卡`);
        (a.cards || []).forEach((k) => (k.text && k.why && k.bin >= 0 && k.bin < (a.bins || []).length) || E(`${A} 卡片需 {text, bin, why}：${k.text}`));
      } else if (a.kind === 'match') {
        (a.pairs || []).length >= 4 || E(`${A} match 至少 4 組`);
        (a.pairs || []).forEach((p) => (p.a && p.b) || E(`${A} 配對需 {a,b}`));
      } else if (a.kind === 'discuss') {
        (a.questions || []).length >= 1 || E(`${A} discuss 至少 1 題`);
        (a.questions || []).forEach((x) => (x.q && x.hint && Array.isArray(x.points)) || E(`${A} 討論題需 {q, hint, points[]}`));
      } else E(`${A} kind「${a.kind}」無效`);
      text(a.title, `${A} title`);
    }
  });
  function quizItem(q, where, needUnit) {
    text(q.q, `${where} q`);
    if (!Array.isArray(q.options) || q.options.length !== 4) return E(`${where} 必須 4 個選項`);
    q.options.forEach((o) => { text(o, `${where} 選項`); if (BANNED_OPT.test(String(o).trim())) E(`${where} 不可用「${o}」這類選項`); });
    if (new Set(q.options).size !== 4) E(`${where} 選項重複`);
    if (![0, 1, 2, 3].includes(q.answer)) E(`${where} answer 必須 0～3`);
    text(q.why, `${where} why`);
    if (needUnit && !units.some((u) => u.id === q.unit)) E(`${where} unit「${q.unit}」不存在`);
  }
  const qs = (c.quiz && c.quiz.questions) || [];
  const minQ = onb ? 15 : 20;
  if (qs.length < minQ) E(`題庫 ${qs.length} 題，至少 ${minQ} 題`);
  if (c.quiz && (c.quiz.draw > qs.length || !c.quiz.pass)) E('quiz.draw / pass 設定有誤');
  qs.forEach((q, i) => quizItem(q, `測驗第 ${i + 1} 題`, true));
  const pos = [0, 0, 0, 0];
  qs.forEach((q) => pos[q.answer] !== undefined && pos[q.answer]++);
  if (qs.length && Math.max(...pos) > qs.length * 0.45) W(`正確答案位置分布不均 ${pos.join('/')}`);
  units.forEach((u) => qs.filter((q) => q.unit === u.id).length >= 2 || W(`單元 ${u.id} 的測驗題少於 2 題`));
  if (new Set(qs.map((q) => q.q)).size !== qs.length) E('測驗題目重複');
  if (!onb && kinds.size < 3) W(`互動種類只有 ${kinds.size} 種（建議至少 3 種）`);
  if ((c.takeaways || []).length < 3) W('takeaways 太少');
  return { errs, warns, stat: `${units.length} 單元、${nLines} 句台詞（${nChars} 字，約 ${Math.round(nChars / 4.3 / 60)} 分鐘語音）、${qs.length} 題` };
}

const ids = process.argv.slice(2).length ? process.argv.slice(2) : findCourses();
let bad = 0;
for (const id of ids) {
  const r = check(id);
  console.log(`\n■ ${id}  ${r.stat || ''}`);
  r.errs.forEach((m) => console.log('  ✗ ' + m));
  r.warns.forEach((m) => console.log('  △ ' + m));
  if (!r.errs.length) console.log('  ✓ 格式正確' + (r.warns.length ? `（${r.warns.length} 個提醒）` : ''));
  bad += r.errs.length;
}
process.exit(bad ? 1 : 0);
