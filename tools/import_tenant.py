#!/usr/bin/env python3
"""把企業的「資訊安全管理手冊」與「員工資訊安全作業規範（員工資安守則）」Word 檔轉成平台用的設定檔。

用法：
  python3 tools/import_tenant.py --id acme --name "某某股份有限公司" --short "某某" \
      --rules 員工資訊安全作業規範.docx --manual 資訊安全管理手冊.docx

輸出：
  tenants/<id>/policy.js   政策與守則（每次重新產生，覆寫）
  tenants/<id>/tenant.js   企業基本設定（不存在時才建立樣板，之後請手動維護）
並在 tenants/registry.js 登錄（已登錄則略過）。

守則章節以標題關鍵字對應到平台的 10 個主題（TOPIC_RULES）；對不到的章節會列在最後請人工確認。
需要 pandoc（讀內文）與 python-docx（讀「十要十不要」表格）。
"""
import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# 主題代號：(標題關鍵字, 顯示名稱, 圖示)；由上往下比對，第一個符合的採用
TOPIC_RULES = [
    ('violation', r'違規|懲處|罰則', '違規處理', '⚖️'),
    ('leave', r'離職|異動|調職', '離職與異動', '👋'),
    ('ip', r'智慧財產|著作權|授權|版權', '智慧財產與軟體', '©️'),
    ('remote', r'遠距|居家|場所外|出差|行動辦公', '遠距與出差', '🧳'),
    ('physical', r'實體|桌面|螢幕淨空|門禁|環境', '實體安全與桌面螢幕淨空', '🚪'),
    ('mail', r'郵件|網際網路|上網|即時通訊|社群', '電子郵件與上網', '📧'),
    ('endpoint', r'端點|裝置|電腦|設備|行動|媒體', '電腦與行動裝置', '💻'),
    ('account', r'帳號|密碼|通行碼|鑑別|權限', '帳號與密碼', '🔑'),
    ('info', r'資訊之處理|資料|分級|個資|個人資料|AI|機密', '資訊處理與 AI 工具', '🗂️'),
    ('basic', r'基本|責任|一般|總則|義務', '基本責任', '🤝'),
]
PLACEHOLDERS = [
    (r'【資安通報信箱[／/]分機】', '{{contact}}'),
    (r'【核准清單】', '{{aiTools}}'),
    (r'【P12[：:]\s*(\d+)】', '{{lockMinutes}}'),
    (r'【XX公司】', '{{company}}'),
    (r'【P\d+[：:]\s*([^】]+)】', r'\1'),
]


def docx_text(path):
    return subprocess.run(['pandoc', str(path), '-t', 'plain', '--wrap=none'], check=True, capture_output=True, text=True).stdout


def clean(s):
    for pat, rep in PLACEHOLDERS:
        s = re.sub(pat, rep, s)
    return re.sub(r'\s+', ' ', s).strip()


def parse_rules(path):
    text = docx_text(path)
    m = re.search(r'^\s*文件編號\s+(\S+)', text, re.M)
    doc_no = m.group(1) if m else ''
    m = re.search(r'^\s*文件名稱\s+(\S+)', text, re.M)
    title = m.group(1) if m else '員工資訊安全作業規範'
    m = re.search(r'^\s*版\s*本\s+(\S+)', text, re.M)
    version = m.group(1) if m else ''
    lock = re.search(r'【P12[：:]\s*(\d+)】', text)

    sections, cur = [], None
    for raw in text.splitlines():
        line = raw.strip()
        it = re.match(r'^(\d+\.\d+\.\d+)\s+(.+)$', line)
        if it and cur:
            cur['items'].append({'no': it.group(1), 'text': clean(it.group(2))})
            continue
        hd = re.match(r'^(\d+\.\d+)\s+(\S.{0,30})$', line)
        if hd and not re.search(r'[。；]', hd.group(2)):
            cur = {'no': hd.group(1), 'title': hd.group(2).strip(), 'items': []}
            sections.append(cur)
            continue
        if re.match(r'^\d+\.\s+\S', line):  # 新的一章
            cur = None
    sections = [s for s in sections if s['items']]

    topics, unmapped = {}, []
    for s in sections:
        key = next((k for k, pat, _, _ in TOPIC_RULES if re.search(pat, s['title']) and k not in topics), None)
        if not key:
            unmapped.append(s)
            continue
        meta = next(t for t in TOPIC_RULES if t[0] == key)
        topics[key] = {'no': s['no'], 'title': s['title'], 'emoji': meta[3], 'items': s['items']}

    dos, donts = [], []
    try:
        import docx
        for tb in docx.Document(str(path)).tables:
            head = [c.text.strip() for c in tb.rows[0].cells]
            if len(head) >= 2 and head[0] == '要' and head[1].startswith('不要'):
                for r in tb.rows[1:]:
                    a, b = r.cells[0].text.strip(), r.cells[1].text.strip()
                    if a:
                        dos.append(a)
                    if b:
                        donts.append(b)
    except Exception as e:  # 沒有 python-docx 或沒有這張表
        print('  （略過十要十不要表格：%s）' % e)
    return {'docNo': doc_no, 'title': title, 'version': version, 'topics': topics,
            'dosdonts': {'dos': dos, 'donts': donts}}, unmapped, (lock.group(1) if lock else None)


def parse_manual(path):
    text = docx_text(path)
    flat = re.sub(r'\s+', ' ', text)
    m = re.search(r'資訊安全政策為[：:]\s*「(.+?)」', flat)
    statement = m.group(1) if m else ''
    commits = []
    m = re.search(r'本公司承諾[：:]\s*(.+?)(?=\s\d+\.\d+\.\d+\s)', flat)
    if m:
        commits = [clean(x).rstrip('；。') for x in re.split(r'\([a-z]\)', m.group(1)) if x.strip()]
    no = re.search(r'文件編號\s+(\S+)', flat)
    ver = re.search(r'版\s*本\s+(\S+)', flat)
    return {'docNo': no.group(1) if no else '', 'title': '資訊安全政策', 'version': ver.group(1) if ver else '',
            'statement': statement, 'commitments': commits}


TENANT_TEMPLATE = """/* 企業基本設定：請手動維護。政策與守則在 policy.js（由 tools/import_tenant.py 從 Word 檔產生）。 */
window.TENANTS = window.TENANTS || {};
window.TENANTS[%(id)s] = Object.assign(window.TENANTS[%(id)s] || {}, {
  id: %(id)s,
  name: %(name)s,
  short: %(short)s,
  logo: '🏢',
  /* 守則條文中 {{…}} 會換成這裡的值 */
  params: {
    company: %(short)s,
    contact: '資安聯絡窗口（請填信箱／分機）',
    lockMinutes: %(lock)s,
    aiTools: '請洽資安聯絡窗口取得核准之 AI 工具清單'
  },
  contact: {
    name: '資安聯絡窗口',
    email: '',
    phone: '',
    hours: '上班時間；重大事件不分時段',
    steps: ['發現異常，先不要自行處理、不要關機重灌', '立刻通報資安聯絡窗口，說明看到什麼、何時、哪一台設備', '依指示斷網或保留現場，配合後續調查']
  },
  nda: {
    docNo: '',
    title: '保密切結書',
    points: ['任職期間與離職後，對業務上知悉的機密資訊負保密義務', '機密資訊僅用於執行職務，不得洩漏、交付或提供第三人', '離職或異動時歸還所有資料、設備與識別證，不得複製或攜出', '違反者依公司規定懲處，造成損害或觸法者依法追究'],
    note: '以上為重點摘要，實際權利義務以您簽署的保密切結書正本為準。'
  },
  /* 紀錄後端（Google 試算表）：依 backend/README.md 部署後把網址貼在這裡；留空則紀錄只存在學員自己的瀏覽器 */
  backend: { url: '' },
  /* 管理區進入碼：只是避免誤入，不是安全機制 */
  adminPin: '0000',
  /* 年度訓練計畫與場次：可在平台「里長辦公室」編輯後匯出貼回這裡 */
  plans: {}
});
"""


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--id', required=True, help='企業代號（英數小寫，用於網址 ?t=<id>）')
    ap.add_argument('--name', help='企業全名')
    ap.add_argument('--short', help='企業簡稱')
    ap.add_argument('--rules', help='員工資安守則 .docx')
    ap.add_argument('--manual', help='資訊安全管理手冊（含資訊安全政策）.docx')
    a = ap.parse_args()
    if not re.fullmatch(r'[a-z0-9][a-z0-9-]{1,30}', a.id):
        sys.exit('企業代號只能用英數小寫與連字號')
    out = ROOT / 'tenants' / a.id
    out.mkdir(parents=True, exist_ok=True)

    data, lock = {}, None
    if a.manual:
        data['policy'] = parse_manual(a.manual)
        print('政策：', data['policy']['statement'][:40] or '（找不到「資訊安全政策為：「…」」，請手動填入 policy.js）')
    if a.rules:
        data['rules'], unmapped, lock = parse_rules(a.rules)
        t = data['rules']['topics']
        print('守則：對應到 %d 個主題：%s' % (len(t), '、'.join('%s=%s' % (k, v['no']) for k, v in t.items())))
        missing = [k for k, *_ in TOPIC_RULES if k not in t]
        if missing:
            print('  △ 尚未對應的主題：', '、'.join(missing), '（課程中該主題的黑板會顯示「本公司未另訂」）')
        for s in unmapped:
            print('  △ 無法對應的章節：%s %s（請手動併入 policy.js 的某個主題）' % (s['no'], s['title']))
    if data:
        js = ('/* 自動產生：python3 tools/import_tenant.py。來源為企業提供的 Word 文件，請勿手動修改條文內容。 */\n'
              'window.TENANTS = window.TENANTS || {};\n'
              'window.TENANTS[%s] = Object.assign(window.TENANTS[%s] || {}, %s);\n'
              % (json.dumps(a.id), json.dumps(a.id), json.dumps(data, ensure_ascii=False, indent=1)))
        (out / 'policy.js').write_text(js, encoding='utf-8')
        print('已寫入', out / 'policy.js')

    tj = out / 'tenant.js'
    if not tj.exists():
        name = a.name or a.id
        tj.write_text(TENANT_TEMPLATE % dict(id=json.dumps(a.id), name=json.dumps(name, ensure_ascii=False),
                                             short=json.dumps(a.short or name, ensure_ascii=False), lock=lock or 10), encoding='utf-8')
        print('已建立樣板', tj, '← 請補上通報窗口、保密切結書重點、紀錄後端網址')

    reg = ROOT / 'tenants' / 'registry.js'
    cur = reg.read_text(encoding='utf-8') if reg.exists() else '/* 企業清單：網址 ?t=<id> 切換。新增企業請用 tools/import_tenant.py */\nwindow.TENANT_LIST = [\n];\n'
    if ("'%s'" % a.id) not in cur:
        cur = cur.replace('];', "  '%s',\n];" % a.id)
        reg.write_text(cur, encoding='utf-8')
        print('已登錄到', reg)


if __name__ == '__main__':
    main()
