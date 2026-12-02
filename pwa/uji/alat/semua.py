"""Jalankan SEMUA uji Li-Fi dari keadaan bersih, lalu ringkas hasilnya.
Pakai (dari mana saja):  python3 pwa/uji/alat/semua.py          -> satu putaran
                         python3 pwa/uji/alat/semua.py 2        -> dua putaran (mencari uji yang kadang lolos kadang gagal)
                         python3 pwa/uji/alat/semua.py 1 uji_agent.py uji_geser.py   -> hanya uji tertentu (nama berkas saja)
Susunan: unit/ (node, tanpa server), api/ & ui/ (Python, butuh server tiruan + wrangler), scripts/uji/ (skrip GitHub Actions).
Tiap putaran: matikan server lama, hapus D1 lokal (8787 & 8788) dan berkas sisa mock, hidupkan ulang semuanya.
Butuh pwa/.dev.vars (lihat .dev.vars.uji.contoh, dengan LIFI_UJI=1)."""
import os, re, subprocess, sys, time, json, urllib.request

DIR = os.path.dirname(os.path.abspath(__file__))  # pwa/uji/alat
UJI = os.path.dirname(DIR)                          # pwa/uji: skrip uji dijalankan dari sini (path ../.dev.vars dsb.)
PWA = os.path.dirname(UJI)
REPO = os.path.dirname(PWA)
STATE_B = '/tmp/lifi-agent-state'
SISA = ['/tmp/lifi-uji/gcal-gagal-post', '/tmp/lifi-uji/notion-429', '/tmp/lifi-uji/agent-tugas.json', '/tmp/lifi-uji/agent-ai-gagal', '/tmp/mock-log.jsonl', '/tmp/lifi-uji/push-log.jsonl', '/tmp/lifi-uji/push-sub.json']

# skrip Python GitHub Actions (tanpa jaringan, tanpa server)
SKRIP = ['scripts/uji/uji_berita.py', 'scripts/uji/uji_gemini.py', 'scripts/uji/uji_hujan.py', 'scripts/uji/uji_kejadian_lokasi.py', 'scripts/uji/uji_pulang.py']
UNIT = ['uji_agent_unit.mjs', 'uji_belajar_unit.mjs', 'uji_geser_unit.mjs', 'uji_kabar_ibu.mjs', 'uji_netral.mjs',
        'uji_penjaga_unit.mjs', 'uji_profil_unit.mjs', 'uji_tugas.mjs', 'uji_kategori.mjs', 'uji_rumah_unit.mjs', 'uji_jalur_unit.mjs', 'uji_jadwal_unit.mjs']
UNIT = ['unit/' + f for f in UNIT]
# 8787 (wrangler utama) lalu 8788 (kalender tiruan, D1 terpisah). Urutan tetap supaya hasil bisa dibandingkan antar putaran.
# uji_teman_* sebelum uji_jadwal_teman: uji itu memancing Gemini tiruan menolak "pencarian + alat", dan Worker mengingat
# penolakan itu sampai dimuat ulang (disengaja), sehingga uji teman sesudahnya melihat pencarian mati.
A = ['ui/regresi_ui.py', 'api/uji_bobol.py', 'api/uji_tes_notif.py', 'api/uji_batas_waktu.py', 'ui/uji_struk_gagal.py', 'api/uji_teman_api.py',
     'ui/uji_teman_ui.py', 'api/uji_pasangan_api.py', 'ui/uji_pasangan_ui.py', 'api/uji_ibu_pasangan_api.py', 'ui/uji_ibu_pasangan_ui.py', 'ui/uji_rumah_tamu.py', 'api/uji_ajakan.py', 'ui/uji_ajakan_ui.py', 'ui/uji_folder.py', 'ui/uji_format_md.py', 'ui/uji_gaya_notif.py',
     'ui/uji_gaya_skill.py', 'ui/uji_ibu.py', 'api/uji_jadwal_teman.py', 'ui/uji_jadwal_ui.py', 'api/uji_kenal_orang.py', 'ui/uji_konteks.py',
     'ui/uji_netral.py', 'api/uji_pratinjau_api.py', 'ui/uji_pratinjau_ui.py', 'api/uji_ubah_anggaran.py',
     'api/uji_alat_bersama.py', 'ui/uji_alat_bersama_ui.py', 'ui/uji_struk_kaca_ui.py', 'ui/uji_kolom_ketik.py', 'ui/uji_geser_lembar.py', 'ui/uji_tarik_isi.py', 'ui/uji_rumah_lifi.py', 'ui/uji_jalur_rumah.py', 'ui/uji_halaman_rumah.py']
B = ['api/uji_agent.py', 'api/uji_rumah_api.py', 'api/uji_belajar.py', 'api/uji_penjaga.py', 'api/uji_geser.py', 'ui/uji_geser_ui.py', 'api/uji_hapus_acara.py',
     'api/uji_chat_cerdas.py', 'ui/uji_chat_cerdas_ui.py', 'api/uji_pagu_sonnet.py', 'api/uji_ngobrol.py', 'ui/uji_ngobrol_ui.py', 'api/uji_lunasi.py']
# pengukur, bukan lulus/gagal: api/uji_subrequest.py (jalankan sendiri). Uji mutu AI asli: ../mutu (GitHub Actions).

def sh(cmd, **kw):
    return subprocess.run(cmd, shell=True, capture_output=True, text=True, **kw)

def tunggu(port):
    for _ in range(90):
        try: urllib.request.urlopen(f'http://localhost:{port}/api/sesi', timeout=2); return True
        except Exception: time.sleep(1)
    return False

def siapkan():
    sh('pkill -f "[w]rangler dev"; pkill -f "[m]ock.py"; pkill -f "[m]ockpush.py"; pkill -f "[w]orkerd"'); time.sleep(3)
    sh(f'rm -rf {PWA}/.wrangler/state {STATE_B} ' + ' '.join(SISA))
    os.makedirs('/tmp/lifi-uji', exist_ok=True)
    if not os.path.exists('/tmp/lifi-uji/agent.env'):  # kunci Google palsu untuk kalender tiruan
        sh('openssl genrsa -out /tmp/lifi-uji/sa.pem 2048')
        sa = json.dumps({'client_email': 'uji@uji.iam', 'private_key': open('/tmp/lifi-uji/sa.pem').read(), 'token_uri': 'http://localhost:8790/token'})
        open('/tmp/lifi-uji/agent.env', 'w').write(f"GOOGLE_SA_JSON='{sa}'\nGCAL_ID=uji@kalender\nGCAL_BASE=http://localhost:8790\n")
    sh(f'cd {DIR} && (setsid nohup python3 mock.py > /tmp/mock.log 2>&1 < /dev/null &)')
    sh(f'cd {DIR} && (setsid nohup python3 mockpush.py > /tmp/mockpush.log 2>&1 < /dev/null &)')
    sh(f'cd {PWA} && npx wrangler d1 migrations apply DB --local < /dev/null')
    sh(f'cd {PWA} && npx wrangler d1 migrations apply lifi-db --local --persist-to {STATE_B} < /dev/null')
    sh(f'cd {PWA} && (setsid nohup npx wrangler dev --port 8787 --test-scheduled > /tmp/wrangler.log 2>&1 < /dev/null &)')
    if not tunggu(8787): sys.exit('Server 8787 tidak hidup; lihat /tmp/wrangler.log')  # berurutan: dua wrangler sekaligus berebut port internal
    sh(f'cd {PWA} && (setsid nohup npx wrangler dev --port 8788 --persist-to {STATE_B} --env-file .dev.vars --env-file /tmp/lifi-uji/agent.env > /tmp/wrangler2.log 2>&1 < /dev/null &)')
    if not (tunggu(8787) and tunggu(8788)): sys.exit('Server uji tidak hidup; lihat /tmp/wrangler.log dan /tmp/wrangler2.log')

def nilai(nama, kode, keluar):
    """Lulus bila keluar 0, tanpa Traceback, dan tanpa baris gagal (pola yang dipakai skrip-skrip uji)."""
    if kode != 0 or 'Traceback' in keluar: return False
    for l in keluar.splitlines():
        s = l.strip()
        if re.match(r'^GAGAL\b', s) and not re.match(r'^GAGAL:?\s*\[\]', s): return False
        if re.match(r'^errors \[.+\]', s): return False
    return True

def jalan(daftar):
    hasil = {}
    for f in daftar:
        if f.endswith('.mjs'): tempat, cmd = PWA, f'node --experimental-detect-module uji/{f}'  # uji_rumah_unit.mjs mengimpor klasifikasi server (.js) secara langsung
        elif f.startswith('scripts/'): tempat, cmd = REPO, f'env NOTION_TOKEN=x GEMINI_API_KEY=x python3 {f}'
        else: tempat, cmd = UJI, f'python3 {f}'
        t0 = time.time()
        r = sh(f'cd {tempat} && timeout 900 {cmd}')
        keluar = (r.stdout + r.stderr)
        ok = nilai(f, r.returncode, keluar)
        hasil[f] = {'ok': ok, 'detik': round(time.time() - t0), 'ekor': keluar.strip().splitlines()[-(6 if ok else 40):]}
        print(('OK    ' if ok else 'GAGAL ') + f'{f} ({hasil[f]["detik"]} dtk)', flush=True)
        if not ok: print('      ' + '\n      '.join(hasil[f]['ekor']), flush=True)
    return hasil

putaran = int(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1].isdigit() else 1
pilih = [a for a in sys.argv[1:] if not a.isdigit()]
semua = []
for i in range(putaran):
    print(f'=== Putaran {i + 1}: menyiapkan keadaan bersih', flush=True)
    siapkan()
    daftar = [f for f in SKRIP + UNIT + A + B if not pilih or os.path.basename(f) in pilih or f in pilih]
    semua.append(jalan(daftar))
gagal = sorted({f for h in semua for f, v in h.items() if not v['ok']})
goyah = sorted({f for f in gagal if any(h.get(f, {}).get('ok') for h in semua)})
print('\n=== Ringkasan')
print(f'Putaran: {putaran}, uji: {len(semua[0])}')
print('Gagal  :', gagal or '-')
print('Goyah (kadang lolos):', goyah or '-')
json.dump(semua, open('/tmp/hasil-semua-uji.json', 'w'), ensure_ascii=False, indent=1)
sys.exit(1 if gagal else 0)
