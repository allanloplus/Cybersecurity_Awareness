#!/usr/bin/env python3
"""產生 Allan 顧問與阿拉蕾的課程語音（edge-tts，沿用 ISO 27001 系列課程與個案研究室的聲音，不可更換）。

配音範圍：課程每個場景的對話台詞（units[].scenes[].lines），以及各企業政策與守則頁「聽 Allan 朗讀政策」的政策聲明。
網站依「角色|台詞文字」找語音；台詞改了而沒重新產生時，該句改用瀏覽器語音（不會播錯）。

用法：
  pip install edge-tts
  python3 tools/build_voice.py              # 所有課程
  python3 tools/build_voice.py 2027-A1      # 指定課程
  python3 tools/build_voice.py tenants      # 所有企業的政策朗讀（新增企業或改政策、改 tenant.js 參數後執行）

輸出：courses/<年度>/<課程代號>/voice/*.mp3 與 voice/voice.js（台詞對應的音檔清單）
      tenants/<企業>/voice/*.mp3 與 voice/voice.js
檔名依「聲音設定＋唸法」雜湊，只有改過的台詞會重新合成；不再使用的音檔會刪除。
讀取 course.js 需要 node。
"""
import asyncio
import hashlib
import json
import os
import re
import ssl
import subprocess
import sys
from pathlib import Path

import edge_tts
import edge_tts.communicate as _comm

ROOT = Path(__file__).resolve().parent.parent

# 與既有課程相同：Allan 台灣男聲、阿拉蕾台灣女聲（語調調高）
VOICES = {
    'allan': dict(voice='zh-TW-YunJheNeural', rate='+6%', pitch='+0Hz'),
    'arale': dict(voice='zh-TW-HsiaoYuNeural', rate='+12%', pitch='+28Hz'),
}

# 英文縮寫與編號的唸法（新的縮寫加在這裡）
SPOKEN = [
    (r'ISO/IEC 27001', 'ISO 兩七零零一'), (r'ISO 27001', 'ISO 兩七零零一'),
    (r'ISO/IEC 27701', 'ISO 兩七七零一'), (r'ISO 27701', 'ISO 兩七七零一'),
    (r'ISO/IEC 42001', 'ISO 四二零零一'), (r'ISO 42001', 'ISO 四二零零一'),
    (r'TWCERT/CC', 'TW CERT CC'),
    (r'Log4Shell', 'Log 4 Shell'), (r'Log4j', 'Log 4 J'),
    (r'SolarWinds', 'Solar Winds'), (r'XZ Utils', 'X Z Utils'),
    (r'3-2-1-1-0', '三二一一零'), (r'3-2-1', '三二一'),
    (r'\bVibe Coding\b', 'Vibe Coding'),
    (r'\bOWASP\b', 'O WASP'), (r'\bLLM\b', 'L L M'),
    (r'\bCI/CD\b', 'C I C D'), (r'\bDevSecOps\b', 'Dev Sec Ops'),
    (r'\bSBOM\b', 'S B O M'), (r'\bSCA\b', 'S C A'), (r'\bSAST\b', 'S A S T'), (r'\bDAST\b', 'D A S T'),
    (r'\bCISA\b', 'C I S A'), (r'\bKEV\b', 'K E V'), (r'\bCVE\b', 'C V E'), (r'\bCVSS\b', 'C V S S'),
    (r'\bEDR\b', 'E D R'), (r'\bMDR\b', 'M D R'), (r'\bXDR\b', 'X D R'), (r'\bSIEM\b', 'S I E M'), (r'\bSOC\b', 'S O C'),
    (r'\bRDP\b', 'R D P'), (r'\bVPN\b', 'V P N'), (r'\bAPI\b', 'A P I'), (r'\bSSO\b', 'S S O'),
    (r'\bPAM\b', 'P A M'), (r'\bIAM\b', 'I A M'), (r'\bOTP\b', 'O T P'), (r'\bSIM\b', 'SIM'),
    (r'\bFIDO2\b', 'FIDO 2'), (r'\bMCP\b', 'M C P'), (r'\bRAG\b', 'R A G'),
    (r'\bRTO\b', 'R T O'), (r'\bRPO\b', 'R P O'), (r'\bBCP\b', 'B C P'), (r'\bDRP\b', 'D R P'),
    (r'\bPDCA\b', 'P D C A'), (r'\bDLP\b', 'D L P'), (r'\bCMDB\b', 'C M D B'),
    (r'\bISMS\b', 'I S M S'), (r'\bPIMS\b', 'P I M S'), (r'\bAIMS\b', 'A I M S'),
    (r'\bWAF\b', 'W A F'), (r'\bNAS\b', 'N A S'), (r'\bAD\b', 'A D'), (r'\bCIA\b', 'C I A'),
    (r'\bMFA\b', 'M F A'), (r'\bBEC\b', 'B E C'), (r'\bNDA\b', 'N D A'), (r'\bBYOD\b', 'B Y O D'),
    (r'\bUSB\b', 'U S B'), (r'\bIT\b', 'I T'), (r'\bOT\b', 'O T'), (r'\bIP\b', 'I P'), (r'\bQR\b', 'Q R'),
    (r'\bPOS\b', 'P O S'), (r'\bHR\b', 'H R'), (r'\bPII\b', 'P I I'), (r'\bURL\b', 'U R L'),
    (r'\bSaaS\b', '沙斯'), (r'\bLINE\b', 'Line'), (r'\bWi-Fi\b', 'WiFi'),
    (r'\bAI\b', 'A I'),
]
DIGITS = '零一二三四五六七八九'

# 雲端環境需透過代理與其 CA；本機執行時不受影響
_ca = os.environ.get('TTS_CA_BUNDLE', '/root/.ccr/ca-bundle.crt')
if os.path.exists(_ca):
    _comm._SSL_CTX = ssl.create_default_context(cafile=_ca)
PROXY = os.environ.get('HTTPS_PROXY') or None

NODE_DUMP = r"""
const vm = require('vm'), fs = require('fs');
const [file, id] = process.argv.slice(1);
const ctx = { window: {} };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(file, 'utf8'), ctx);
const c = ctx.window.COURSES[id];
const lines = [];
c.units.forEach((u) => u.scenes.forEach((s) => s.lines.forEach((l) => lines.push([l[0], l[2]]))));
console.log(JSON.stringify(lines));
"""


NODE_TENANT = r"""
const vm = require('vm'), fs = require('fs'), path = require('path');
const [dir, id] = process.argv.slice(1);
const ctx = { window: {} };
vm.createContext(ctx);
['tenant.js', 'policy.js'].forEach((f) => { const p = path.join(dir, f); if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), ctx); });
const t = (ctx.window.TENANTS || {})[id] || {};
const params = t.params || {};
/* 與 core.js 的 App.fill 相同 */
const fill = (s) => String(s ?? '').replace(/\{\{(\w+)\}\}/g, (m, k) => (params[k] !== undefined && params[k] !== '' ? params[k] : '（待設定）'));
const lines = [];
if (t.policy && t.policy.statement) lines.push(['allan', fill(t.policy.statement)]);
console.log(JSON.stringify(lines));
"""


def course_dir(cid):
    return ROOT / 'courses' / cid[:4] / cid


def all_courses():
    return sorted(p.parent.name for p in (ROOT / 'courses').glob('*/*/course.js'))


def spoken(text):
    for pat, rep in SPOKEN:
        text = re.sub(pat, rep, text)
    # A.5.24 / 5.24 → 五點二四（控制措施編號逐字唸）
    text = re.sub(r'A\.(?=\d)', 'A ', text)
    text = re.sub(r'(?<![\d.])(\d)\.(\d{1,2})(?![\d.])',
                  lambda m: DIGITS[int(m.group(1))] + '點' + ''.join(DIGITS[int(d)] for d in m.group(2)), text)
    return text


def file_name(who, text):
    key = hashlib.sha1(json.dumps([VOICES[who], spoken(text)], ensure_ascii=False).encode()).hexdigest()[:12]
    return f'{who}_{key}.mp3'


async def synth_all(jobs):
    sem = asyncio.Semaphore(6)

    async def one(who, text, path):
        if path.exists() and path.stat().st_size > 0:
            return
        v = VOICES[who]
        tmp = path.with_suffix('.tmp')
        async with sem:
            for attempt in range(5):
                try:
                    await edge_tts.Communicate(spoken(text), v['voice'], rate=v['rate'], pitch=v['pitch'], proxy=PROXY).save(str(tmp))
                    os.replace(tmp, path)
                    return
                except Exception as e:  # 網路偶發錯誤重試
                    print('  retry', attempt, e)
                    await asyncio.sleep(2 ** attempt)
            raise RuntimeError('TTS failed: ' + text)

    await asyncio.gather(*(one(*j) for j in jobs))


def write_voice(vd, lines, label, var, key):
    vd.mkdir(exist_ok=True)
    manifest, jobs = {}, []
    for who, text in lines:
        name = file_name(who, text)
        manifest[who + '|' + text] = name
        jobs.append((who, text, vd / name))
    new = sum(1 for j in jobs if not j[2].exists())
    print(f'{label}: {len(manifest)} 句台詞，需合成 {new} 句')
    asyncio.run(synth_all(jobs))
    keep = set(manifest.values())
    for f in vd.glob('*.mp3'):
        if f.name not in keep:
            f.unlink()
            print('  removed', f.name)
    for f in vd.glob('*.tmp'):
        f.unlink()
    js = ('/* 自動產生：python3 tools/build_voice.py。台詞（角色|文字）對應的語音檔 */\n'
          f'window.{var} = window.{var} || {{}};\n'
          f'window.{var}[{json.dumps(key)}] = ' + json.dumps(manifest, ensure_ascii=False, indent=1) + ';\n')
    (vd / 'voice.js').write_text(js, encoding='utf-8')


def build(cid):
    d = course_dir(cid)
    out = subprocess.run(['node', '-e', NODE_DUMP, str(d / 'course.js'), cid], check=True, capture_output=True, text=True).stdout
    write_voice(d / 'voice', json.loads(out), cid, 'COURSE_VOICE', cid)


def build_tenant(tid):
    d = ROOT / 'tenants' / tid
    out = subprocess.run(['node', '-e', NODE_TENANT, str(d), tid], check=True, capture_output=True, text=True).stdout
    write_voice(d / 'voice', json.loads(out), '企業 ' + tid, 'TENANT_VOICE', tid)


def all_tenants():
    return sorted(p.parent.name for p in (ROOT / 'tenants').glob('*/tenant.js'))


def main():
    args = sys.argv[1:]
    for a in (args or all_courses() + ['tenants']):
        if a == 'tenants':
            for tid in all_tenants():
                build_tenant(tid)
        else:
            build(a)


if __name__ == '__main__':
    main()
