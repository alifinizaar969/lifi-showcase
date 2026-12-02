"""Li-Fi — asisten proaktif pribadi raka.

Ringkasan Pagi & Ringkasan Malam (+ catatan "Bilang ke Li-Fi", waktu kosong, musik, langkah).
Cara pakai: python3 scripts/lifi.py pagi | malam

Mode Privasi (PRIVASI=ketat, bawaan): AI hanya menerima data yang disamarkan
(tanpa nominal, nama toko, nama tagihan, nama lengkap, lokasi pasti). Angka
asli disusun oleh kode ini sendiri, tidak pernah dikirim ke AI.
"""

import json, os, sys, time, urllib.parse, urllib.request
from datetime import date, datetime, timedelta, timezone

# log langsung tampil di GitHub Actions (tidak tertahan buffer)
sys.stdout.reconfigure(line_buffering=True)
sys.stderr.reconfigure(line_buffering=True)

# ---------------------------------------------------------------- konfigurasi
WIB = timezone(timedelta(hours=7))
NOTION_TOKEN = os.environ["NOTION_TOKEN"]
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")
# gemini-2.5-flash sudah tidak tersedia untuk pengguna baru (HTTP 404) -> pakai generasi terbaru
_model_env = [m.strip() for m in os.environ.get("GEMINI_MODEL", "").split(",") if m.strip()]
GEMINI_MODELS = []
for _m in ["gemini-3.8-flash", "gemini-flash-lite-latest"] + _model_env + ["gemini-flash-latest"]:
    if _m not in GEMINI_MODELS and _m != "gemini-2.5-flash":
        GEMINI_MODELS.append(_m)
GCAL_ICS_URL = os.environ.get("GCAL_ICS_URL", "")
PRIVASI_KETAT = os.environ.get("PRIVASI", "ketat").strip().lower() != "off"

# ID database/halaman Notion dibaca dari environment (lihat .env.example)
_env = lambda k: os.environ.get(k, "").strip()
DB_TUGAS = _env("NOTION_DB_TUGAS")
DB_TAGIHAN = _env("NOTION_DB_TAGIHAN")
DB_TRANSAKSI = _env("NOTION_DB_TRANSAKSI")
DB_BUDGETING = _env("NOTION_DB_BUDGETING")
DB_ARSIP = _env("NOTION_DB_ARSIP")
DB_TEMPAT = _env("NOTION_DB_TEMPAT")
PAGE_PROFIL = _env("NOTION_PAGE_PROFIL")
PAGE_KALENDER_AKADEMIK = _env("NOTION_PAGE_KALENDER_AKADEMIK")

IBADAH_ICS_URL = os.environ.get("IBADAH_ICS_URL", "").strip()
# kode wilayah adm4 BMKG (desa/kelurahan) untuk prakiraan cuaca: domisili & kampung halaman
BMKG_ADM4 = _env("BMKG_ADM4")
BMKG_ADM4_WANASARI = _env("BMKG_ADM4_KAMPUNG")
STATUS_FILE = "memori/status.json"
RIWAYAT_FILE = "memori/riwayat.json"

HARI = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"]
BULAN = ["", "Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli",
         "Agustus", "September", "Oktober", "November", "Desember"]
BULAN_PENDEK = {"jan": 1, "feb": 2, "mar": 3, "apr": 4, "mei": 5, "jun": 6, "jul": 7,
                "agu": 8, "agt": 8, "sep": 9, "okt": 10, "nov": 11, "des": 12}

catatan_error = []


# ---------------------------------------------------------------- utilitas
def http_json(url, method="GET", body=None, headers=None, timeout=40):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method,
                                 headers={"User-Agent": "lifi", **(headers or {})})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.load(r)


def http_text(url, timeout=40):
    req = urllib.request.Request(url, headers={"User-Agent": "lifi"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode("utf-8")


def aman(nama, fungsi, cadangan):
    """Jalankan satu pengumpul data; kalau gagal, Li-Fi tetap jalan tanpa bagian itu."""
    try:
        return fungsi()
    except Exception as e:  # noqa: BLE001
        catatan_error.append(f"{nama}: {e}")
        print(f"[peringatan] {nama} gagal: {e}", file=sys.stderr)
        return cadangan


def sekarang_wib():
    return datetime.now(WIB)


SINGKATAN = {"Rekayasa Perangkat Lunak": "RPL", "Pemrograman Berorientasi Objek": "PBO",
             "Sistem Informasi Manajemen": "SIM", "Analisis dan Perancangan Sistem": "APS"}


def rupiah_singkat(n):
    n = int(round(n or 0))
    if n >= 1_000_000:
        return f"Rp{n / 1_000_000:.1f}jt".replace(".0jt", "jt").replace(".", ",")
    return f"Rp{round(n / 1000)}rb" if n >= 1000 else f"Rp{n}"


def rupiah(n):
    return "Rp" + f"{int(round(n or 0)):,}".replace(",", ".")


def tgl_indo(d, dengan_hari=True):
    s = f"{d.day} {BULAN[d.month]} {d.year}"
    return f"{HARI[d.weekday()]}, {s}" if dengan_hari else s


def kapan(selisih):
    if selisih < 0:
        return f"telat {-selisih} hari"
    return {0: "hari ini", 1: "besok", 2: "lusa"}.get(selisih, f"{selisih} hari lagi")


# ---------------------------------------------------------------- Notion
def notion(method, path, body=None):
    return http_json("https://api.notion.com/v1" + path, method, body, {
        "Authorization": "Bearer " + NOTION_TOKEN,
        "Notion-Version": "2022-06-28",
        "Content-Type": "application/json"})


def query_db(db_id, filter_=None, sorts=None):
    hasil, cursor = [], None
    while True:
        body = {"page_size": 100}
        if filter_:
            body["filter"] = filter_
        if sorts:
            body["sorts"] = sorts
        if cursor:
            body["start_cursor"] = cursor
        data = notion("POST", f"/databases/{db_id}/query", body)
        hasil += data["results"]
        if not data.get("has_more"):
            return hasil
        cursor = data["next_cursor"]


def teks(prop):
    if not prop:
        return ""
    t = prop.get("type")
    if t in ("title", "rich_text"):
        return "".join(x["plain_text"] for x in prop[t]).strip(" \t\n\u3164")  # ㅤ dari Shortcut lama
    if t == "select":
        return prop["select"]["name"] if prop["select"] else ""
    if t == "number":
        return prop["number"]
    if t == "checkbox":
        return prop["checkbox"]
    if t == "date":
        return prop["date"]["start"] if prop["date"] else ""
    if t == "relation":
        return [r["id"] for r in prop["relation"]]
    return ""


def ke_tanggal(s):
    return date.fromisoformat(s[:10]) if s else None


def anak_blok(block_id):
    hasil, cursor = [], None
    while True:
        q = "?page_size=100" + (f"&start_cursor={cursor}" if cursor else "")
        data = notion("GET", f"/blocks/{block_id}/children{q}")
        hasil += data["results"]
        if not data.get("has_more"):
            return hasil
        cursor = data["next_cursor"]


def teks_blok(b):
    isi = b.get(b["type"], {})
    return "".join(x["plain_text"] for x in isi.get("rich_text", [])).strip()


# ---------------------------------------------------------------- pengumpul data
def ambil_profil():
    """Teks Profil Saya; bagian Identitas dilewati saat Mode Privasi."""
    baris, bagian = [], ""
    for b in anak_blok(PAGE_PROFIL):
        t = teks_blok(b)
        if b["type"].startswith("heading"):
            bagian = t
            if not (PRIVASI_KETAT and bagian.lower().startswith("identitas")):
                baris.append(f"## {t}")
            continue
        if PRIVASI_KETAT and bagian.lower().startswith("identitas"):
            continue
        if t:
            baris.append(f"- {t}")
    return "\n".join(baris)


def parse_tgl_akademik(s):
    bagian = s.strip().split()
    if len(bagian) != 3:
        return None
    try:
        return date(int(bagian[2]), BULAN_PENDEK[bagian[1][:3].lower()], int(bagian[0]))
    except (KeyError, ValueError):
        return None


def ambil_kalender_akademik():
    agenda = []
    for b in anak_blok(PAGE_KALENDER_AKADEMIK):
        if b["type"] != "table":
            continue
        for row in anak_blok(b["id"]):
            sel = ["".join(x["plain_text"] for x in c).strip() for c in row["table_row"]["cells"]]
            if len(sel) < 3:
                continue
            mulai, selesai = parse_tgl_akademik(sel[1]), parse_tgl_akademik(sel[2])
            if mulai and selesai:
                agenda.append({"kegiatan": sel[0], "mulai": mulai, "selesai": selesai})
    return agenda


def ambil_tugas(hari_ini):
    data = query_db(DB_TUGAS, {"property": "Status", "select": {"does_not_equal": "Selesai"}})
    tugas = []
    for p in data:
        pr = p["properties"]
        dl = ke_tanggal(teks(pr.get("Deadline")))
        tugas.append({
            "id": p["id"],
            "nama": teks(pr.get("Nama Tugas")),
            "kategori": teks(pr.get("Kategori")),
            "matkul": teks(pr.get("Mata Kuliah")),
            "jenis": teks(pr.get("Jenis")),
            "status": teks(pr.get("Status")),
            "prioritas": teks(pr.get("Prioritas")),
            "deadline": dl,
            "sisa": (dl - hari_ini).days if dl else None,
        })
    tugas.sort(key=lambda x: (x["sisa"] is None, x["sisa"] if x["sisa"] is not None else 999))
    return tugas


def ambil_tagihan(hari_ini, sampai):
    data = query_db(DB_TAGIHAN, {"and": [
        {"property": "Lunas", "checkbox": {"equals": False}},
        {"property": "Jatuh Tempo", "date": {"on_or_before": sampai.isoformat()}}]},
        [{"property": "Jatuh Tempo", "direction": "ascending"}])
    hasil = []
    for p in data:
        pr = p["properties"]
        jt = ke_tanggal(teks(pr.get("Jatuh Tempo")))
        if not jt:
            continue
        hasil.append({"id": p["id"], "nama": teks(pr.get("Nama Tagihan")), "jumlah": teks(pr.get("Jumlah")) or 0,
                      "jenis": teks(pr.get("Jenis")), "jatuh_tempo": jt, "sisa": (jt - hari_ini).days})
    return hasil


def ambil_transaksi(dari, sampai):
    kategori = {p["id"]: teks(p["properties"].get("Name")) for p in query_db(DB_BUDGETING)}
    data = query_db(DB_TRANSAKSI, {"and": [
        {"property": "Jenis Transaksi", "select": {"equals": "Pengeluaran"}},
        {"property": "Date", "date": {"on_or_after": dari.isoformat()}},
        {"property": "Date", "date": {"on_or_before": sampai.isoformat()}}]})
    hasil = []
    for p in data:
        pr = p["properties"]
        tgl = ke_tanggal(teks(pr.get("Date")))
        kat = [kategori.get(i, "Lainnya") for i in (teks(pr.get("Kategori")) or [])]
        hasil.append({"tanggal": tgl, "nama": teks(pr.get("Name")), "jumlah": teks(pr.get("Jumlah")) or 0,
                      "kategori": kat[0] if kat else "Lainnya"})
    return hasil


def ambil_tempat():
    return [{"nama": teks(p["properties"].get("Nama")), "jenis": teks(p["properties"].get("Jenis"))}
            for p in query_db(DB_TEMPAT)]


def ambil_acara_ics(url, mulai, selesai):
    import icalendar, recurring_ical_events  # dipasang di workflow
    cal = icalendar.Calendar.from_ical(http_text(url))
    acara = []
    for e in recurring_ical_events.of(cal).between(mulai, selesai):
        dt = e["DTSTART"].dt
        seharian = not isinstance(dt, datetime)
        if not seharian:
            dt = (dt if dt.tzinfo else dt.replace(tzinfo=WIB)).astimezone(WIB)
        akhir = e.get("DTEND")
        akhir = akhir.dt if akhir else None
        if akhir is not None and isinstance(akhir, datetime):
            akhir = (akhir if akhir.tzinfo else akhir.replace(tzinfo=WIB)).astimezone(WIB)
        acara.append({"judul": str(e.get("SUMMARY", "")).strip(), "mulai": dt, "selesai": akhir,
                      "seharian": seharian, "lokasi": str(e.get("LOCATION", "")).strip()})
    acara.sort(key=lambda a: (not a["seharian"], a["mulai"] if not a["seharian"] else datetime.min.replace(tzinfo=WIB)))
    return acara


def baca_status():
    try:
        with open(STATUS_FILE, encoding="utf-8") as f:
            return json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        return {}


def slot_kosong(acara, tanggal, jam_mulai=8, jam_selesai=21, minimal=90):
    """Celah waktu kosong (tanpa acara Google Kalender) minimal `minimal` menit pada tanggal itu."""
    awal = datetime(tanggal.year, tanggal.month, tanggal.day, jam_mulai, tzinfo=WIB)
    akhir = datetime(tanggal.year, tanggal.month, tanggal.day, jam_selesai, tzinfo=WIB)
    sibuk = sorted((a["mulai"], a["selesai"] if isinstance(a.get("selesai"), datetime) else a["mulai"] + timedelta(hours=1))
                   for a in acara if not a["seharian"])
    hasil, kursor = [], awal
    for m, s in sibuk + [(akhir, akhir)]:
        ujung = min(m, akhir)
        if (ujung - kursor).total_seconds() / 60 >= minimal:
            hasil.append((kursor, ujung))
        kursor = max(kursor, s)
        if kursor >= akhir:
            break
    return hasil


def catatan_aktif(status, tanggal):
    """Catatan & pengingat dari 'Bilang ke Li-Fi' yang masih berlaku pada tanggal itu."""
    iso = tanggal.isoformat()
    hasil = [c["teks"] for c in status.get("catatan", []) if c.get("sampai", "") >= iso and c.get("dibuat", "")[:10] <= iso]
    hasil += [f"pengingat {p['waktu'][11:16]}: {p['teks']}" for p in status.get("pengingat", []) if p.get("waktu", "")[:10] == iso]
    return hasil


def artis_teratas(status, n=3):
    """Artis yang paling sering muncul di lagu terakhir diputar (dikirim Shortcut 'Kirim Data iPhone')."""
    hitung = {}
    for a in status.get("iphone", {}).get("artis", []):
        hitung[a] = hitung.get(a, 0) + 1
    return sorted(hitung, key=hitung.get, reverse=True)[:n]


def ambil_cuaca(tanggal, adm4=None):
    data = http_json(f"https://api.bmkg.go.id/publik/prakiraan-cuaca?adm4={adm4 or BMKG_ADM4}")
    slot = []
    for kelompok in data["data"][0]["cuaca"]:
        for c in kelompok:
            waktu = datetime.fromisoformat(c["local_datetime"])
            if waktu.date() == tanggal:
                slot.append({"jam": waktu.hour, "desc": c.get("weather_desc", ""), "suhu": c.get("t")})
    return slot


def ringkas_cuaca(slot):
    if not slot:
        return []
    bagian = [("pagi", 5, 11), ("siang", 11, 15), ("sore", 15, 18), ("malam", 18, 24)]
    def bobot(d):
        d = d.lower()
        return 3 if "petir" in d else 2 if "hujan" in d else 1 if "berawan" in d or "kabut" in d else 0
    hasil = []
    for nama, a, b in bagian:
        isi = [s for s in slot if a <= s["jam"] < b]
        if not isi:
            continue
        terberat = max(isi, key=lambda s: bobot(s["desc"]))
        teks_ = terberat["desc"].lower()
        if bobot(terberat["desc"]) >= 2:
            teks_ += f" ±{terberat['jam']:02d}.00"
        hasil.append(f"{nama} {teks_}")
    return hasil


def suhu_rentang(slot):
    s = [x["suhu"] for x in slot if isinstance(x.get("suhu"), (int, float))]
    if not s:
        return ""
    return f"{min(s)}°C" if min(s) == max(s) else f"{min(s)}–{max(s)}°C"


# ---------------------------------------------------------------- AI (Gemini)
def tanya_gemini(prompt):
    if not GEMINI_API_KEY:
        raise RuntimeError("GEMINI_API_KEY belum diisi")
    batas = time.time() + 240  # total waktu maksimal untuk AI
    terakhir = None
    # Gemini gratis sering penuh (HTTP 503) di jam ramai, mis. 21.00: semua model dicoba, lalu diulang setelah jeda
    for ronde in range(3):
        if ronde:
            jeda = 20 * ronde
            if time.time() + jeda > batas:
                break
            print(f"[info] semua model AI gagal, coba lagi dalam {jeda} detik")
            time.sleep(jeda)
        for model in GEMINI_MODELS:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
            config = {"temperature": 0.9, "responseMimeType": "application/json", "maxOutputTokens": 1500}
            config["thinkingConfig"] = {"thinkingLevel": "low"}  # berpikir singkat: cepat & hemat kuota
            body = {"contents": [{"role": "user", "parts": [{"text": prompt}]}], "generationConfig": config}
            for coba in range(3):
                if time.time() > batas:
                    raise RuntimeError(f"waktu AI habis; terakhir: {terakhir}")
                mulai = time.time()
                try:
                    data = http_json(url, "POST", body, {"x-goog-api-key": GEMINI_API_KEY,
                                                         "Content-Type": "application/json"}, timeout=25)
                    isi = data["candidates"][0]["content"]["parts"][0]["text"]
                    print(f"[info] AI berhasil: {model} ({time.time() - mulai:.0f} detik)")
                    return json.loads(isi)
                except urllib.error.HTTPError as e:
                    pesan_err = e.read().decode()[:300]
                    terakhir = f"{model}: HTTP {e.code} {pesan_err}"
                    print(f"[peringatan] AI {terakhir}", file=sys.stderr)
                    if e.code == 400 and "thinking" in pesan_err.lower() and "thinkingConfig" in config:
                        config.pop("thinkingConfig")  # model ini tidak mendukung pengaturan berpikir
                        continue
                    if e.code in (429, 500) and coba == 0:
                        time.sleep(5)
                        continue
                    break  # 503 (server penuh) / error lain: langsung pindah ke model berikutnya
                except Exception as e:  # noqa: BLE001
                    terakhir = f"{model}: {type(e).__name__} {e}"
                    print(f"[peringatan] AI {terakhir}", file=sys.stderr)
                    break
    raise RuntimeError(terakhir)


GAYA = """Kamu adalah Li-Fi, asisten pribadi raka. Kamu menulis notifikasi singkat di iPhone-nya.
Tulis seperti teman dekat yang mengabari lewat chat: wajar, santai, langsung ke inti. Dia santri yang mengabdi
di pesantren sekaligus mahasiswa; hormati nilai-nilai pesantren.
Gaya (WAJIB):
- Kalimat pertama langsung isi pokoknya (apa, kapan, di mana). Tanpa basa-basi pembuka.
- JANGAN membuka dengan sapaan atau nama ("Pagi raka!", "Hai", "Aman, raka!"). Nama boleh dipakai
  paling banyak sesekali, tidak di setiap pesan.
- Jangan memaksakan slang/gaul ("gas", "vibes", "santuy", "skena", "nih", "yuk", "mantap jiwa", "gaskeun", "wkw").
- Hindari klise AI: "jangan lupa", "semangat ya!", "pas banget buat", "biar makin", "siap-siap", "cuss",
  kalimat motivasi kosong, tanda seru beruntun. Maksimal satu tanda seru di seluruh pesan.
- Tanpa emoji di dalam teks.
- Bahasa Indonesia sehari-hari yang rapi; angka dan jam ditulis jelas (mis. 10.00).
Aturan isi:
- Jangan mengarang fakta. Hanya pakai data yang diberikan.
- Jangan menulis nominal uang, nama toko, atau nama tagihan (tidak diberikan kepadamu).
- Jangan mengulang kalimat atau ide yang mirip dengan riwayat pesan sebelumnya.
- Saran (musik dari band favorit, tempat favorit, pulang ke Wanasari saat libur panjang) hanya kalau benar-benar cocok
  dengan situasinya, dan cukup satu.
"""


# Gaya tulisan notifikasi yang bisa dipilih lewat chat/jadwal (setelan "gaya"). Kunci harus sama dengan GAYA_NOTIF di pwa/src/jadwal.js.
GAYA_NOTIF = {
    "singkat": "Padat: tulis sependek mungkin (satu kalimat pendek), langsung ke inti, tanpa sapaan dan tanpa saran tambahan.",
    "semangat": "Hangat dan menyemangati: nada positif, apresiasi yang sudah beres, dorongan kecil yang membuat ingin mulai. Boleh 1 emoji.",
    "santri": "Sopan dan tenang, bahasa Indonesia santai tapi halus, tanpa slang. Nuansa pesantren secukupnya (mis. bismillah, semoga lancar). Tidak berlebihan.",
    "skena": "Gen Z skena: kalcer, akrab, slang skena secukupnya (gigs, gas, santuy), boleh bercanda ringan. Tetap jelas isinya.",
}
_KONFIG_CACHE = {}


def gaya_tambahan(kunci, konfig=None):
    """Instruksi gaya yang dipilih di aplikasi untuk jadwal `kunci` ('' kalau bawaan atau tidak terbaca)."""
    try:
        if konfig is None:
            if "k" not in _KONFIG_CACHE:
                import kabar
                _KONFIG_CACHE["k"] = kabar.konfig_jadwal()
            konfig = _KONFIG_CACHE["k"]
        pilihan = ((konfig.get(kunci) or {}).get("setelan") or {}).get("gaya", "bawaan")
    except Exception:  # noqa: BLE001
        return ""
    # pelajaran agent Li-Fi (tahap 3) untuk notifikasi
    pelajaran = [str(x)[:300] for x in (((konfig.get("_pelajaran") or {}).get("setelan") or {}).get("daftar") or [])][:10]
    tambahan = ("\nPELAJARAN DARI PENGALAMAN (ikuti kalau relevan; format JSON dan batas kata tetap berlaku): "
                + " | ".join(pelajaran) + "\n") if pelajaran else ""
    uraian = GAYA_NOTIF.get(pilihan)
    if not uraian:
        return tambahan
    return ("\nGAYA PILIHAN untuk notifikasi ini (menimpa gaya di atas kalau bertentangan; format JSON, isi data, "
            f"dan batas kata tetap berlaku): {pilihan.upper()} — {uraian}\n") + tambahan


def susun_prompt(mode, fakta, riwayat):
    tugas = ("Tulis bagian pembuka dan saran untuk RINGKASAN PAGI: semangati memulai hari, tentukan SATU "
             "prioritas utama hari ini berdasarkan data, dan beri saran yang relevan dengan konteks hari ini."
             if mode == "pagi" else
             "Tulis bagian pembuka dan saran untuk RINGKASAN MALAM: refleksi singkat hari ini, persiapan "
             "besok, dan saran kegiatan malam ini yang cocok (istirahat, cicil tugas, ibadah, dengerin "
             "musik, dll.) sesuai konteks. Ingat dia biasanya tidur ±24.00.")
    return f"""{GAYA}{gaya_tambahan("ringkasan_" + mode)}
TUGAS: {tugas}

DATA SITUASI (JSON):
{json.dumps(fakta, ensure_ascii=False, indent=1, default=str)}

RIWAYAT PESAN LI-FI SEBELUMNYA (jangan diulang; perhatikan umpan_balik 👍 = disukai, 👎 = tidak disukai,
sesuaikan gaya dan jenis saranmu):
{json.dumps(riwayat[-8:], ensure_ascii=False, default=str)}

Balas HANYA JSON dengan format:
{{"judul": "maks 5 kata: inti hari itu (mis. 'RPL jam 10, sore kosong'), tanpa emoji, tanpa kata 'Li-Fi'",
"notif": "1–2 kalimat, MAKS 35 kata: hal terpenting hari itu (kelas/tugas/tagihan/puasa) dengan jam/tempatnya, lalu boleh satu saran singkat yang benar-benar berguna",
"pembuka": "1 kalimat sapaan maks 20 kata (untuk arsip)",
"saran": "1–3 kalimat saran konkret (untuk arsip)"}}

Contoh gaya "notif" yang diinginkan:
"RPL jam 10.00 di R. 301, lalu sore kosong. Waktu yang pas untuk mencicil rangkuman Basis Data sebelum Maghrib."
"Besok Puasa Kamis, sahur sekitar 04.00. Tugas SIM tenggatnya Jumat, tinggal bagian penutup."
"""


# ---------------------------------------------------------------- arsip & notifikasi
def simpan_arsip(judul, jenis, ringkasan, baris, waktu):
    anak = []
    for b in baris:
        konten = b[:1900]
        if not konten.strip():
            continue
        anak.append({"object": "block", "type": "paragraph",
                     "paragraph": {"rich_text": [{"type": "text", "text": {"content": konten}}]}})
    page = notion("POST", "/pages", {
        "parent": {"database_id": DB_ARSIP},
        "properties": {
            "Judul": {"title": [{"text": {"content": judul[:200]}}]},
            "Waktu": {"date": {"start": waktu.isoformat()}},
            "Jenis": {"select": {"name": jenis}},
            "Ringkasan": {"rich_text": [{"text": {"content": ringkasan[:1900]}}]},
        },
        "children": anak[:90]})
    return page.get("url", ""), page.get("id", "")


def tombol(label, **perintah):
    """Tombol notifikasi yang dijalankan aplikasi Li-Fi sendiri (lunas, selesai, umpan)."""
    return {"label": label[:40], "perintah": {k: str(v) for k, v in perintah.items()}}


def kirim_ntfy(judul, pesan, klik="", prioritas=3, tag="sparkles", aksi=None):
    """Nama lama dipertahankan; sekarang dikirim ke aplikasi Li-Fi (lihat scripts/kabar.py)."""
    import kabar
    kabar.kirim(judul, pesan, klik=klik, prioritas=prioritas, tag=tag, aksi=aksi)


def ambil_riwayat_arsip():
    """Pesan Li-Fi terakhir + umpan balik 👍/👎 dari Arsip, supaya AI belajar dan tidak mengulang."""
    data = notion("POST", f"/databases/{DB_ARSIP}/query", {
        "page_size": 10, "sorts": [{"property": "Waktu", "direction": "descending"}]})
    hasil = []
    for p in reversed(data["results"]):
        pr = p["properties"]
        hasil.append({"waktu": teks(pr.get("Waktu")), "jenis": teks(pr.get("Jenis")),
                      "judul": teks(pr.get("Judul")), "isi": teks(pr.get("Ringkasan")),
                      "umpan_balik": teks(pr.get("Umpan balik")) or "-"})
    return hasil


def baca_riwayat():
    try:
        with open(RIWAYAT_FILE, encoding="utf-8") as f:
            return json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        return []


def tulis_riwayat(riwayat):
    os.makedirs(os.path.dirname(RIWAYAT_FILE), exist_ok=True)
    with open(RIWAYAT_FILE, "w", encoding="utf-8") as f:
        json.dump(riwayat[-30:], f, ensure_ascii=False, indent=1)


# ---------------------------------------------------------------- penyusun ringkasan
def fase_akademik(agenda, hari):
    sedang = [a["kegiatan"] for a in agenda if a["mulai"] <= hari <= a["selesai"]]
    dekat = [f"{a['kegiatan']} mulai {tgl_indo(a['mulai'], False)} ({(a['mulai'] - hari).days} hari lagi)"
             for a in agenda if 0 < (a["mulai"] - hari).days <= 21
             and not a["kegiatan"].lower().startswith(("konsultasi", "pembayaran", "batas", "awal", "akhir"))]
    return sedang, dekat


def kelompok_ibadah(acara):
    hasil = {"hijriah": "", "puasa": [], "hari_besar": [], "libur": [], "sholat": {}}
    for a in acara:
        j = a["judul"]
        if j.startswith("📅"):
            hasil["hijriah"] = j.replace("📅", "").strip()
        elif j.startswith("🌙"):
            hasil["puasa"].append(j.replace("🌙", "").strip())
        elif j.startswith("⭐"):
            hasil["hari_besar"].append(j.replace("⭐", "").strip())
        elif j.startswith(("🇮🇩", "🏖")):
            hasil["libur"].append(j)
        elif j.startswith("🕌") and not a["seharian"]:
            hasil["sholat"][j.replace("🕌", "").strip()] = a["mulai"].strftime("%H.%M")
    return hasil


def baris_jadwal(acara):
    out = []
    for a in acara:
        if a["seharian"]:
            out.append(f"• {a['judul']} (seharian)")
        else:
            jam = a["mulai"].strftime("%H.%M")
            if a["selesai"] and isinstance(a["selesai"], datetime):
                jam += "–" + a["selesai"].strftime("%H.%M")
            out.append(f"• {jam} {a['judul']}")
    return out


def jalankan(mode):
    sekarang = sekarang_wib()
    hari_ini = sekarang.date()
    target = hari_ini if mode == "pagi" else hari_ini + timedelta(days=1)  # hari yang disiapkan
    hari_uang = hari_ini - timedelta(days=1) if mode == "pagi" else hari_ini

    # --- kumpulkan data (masing-masing boleh gagal tanpa menggagalkan semuanya)
    profil = aman("Profil", ambil_profil, "")
    agenda = aman("Kalender Akademik", ambil_kalender_akademik, [])
    tugas = aman("Tugas", lambda: ambil_tugas(hari_ini), [])
    tagihan = aman("Daftar Tagihan", lambda: ambil_tagihan(hari_ini, hari_ini + timedelta(days=3)), [])
    transaksi = aman("Transaksi", lambda: ambil_transaksi(hari_ini - timedelta(days=14), hari_ini), [])
    tempat = aman("Tempat Favorit", ambil_tempat, [])
    awal = datetime.combine(target, datetime.min.time(), WIB)
    jadwal = aman("Google Kalender", lambda: ambil_acara_ics(GCAL_ICS_URL, awal, awal + timedelta(days=1))
                  if GCAL_ICS_URL else [], [])
    ibadah_acara = aman("Kalender Ibadah", lambda: ambil_acara_ics(IBADAH_ICS_URL, awal, awal + timedelta(days=1)), [])
    libur_dekat = aman("Libur 14 hari", lambda: [a for a in ambil_acara_ics(
        IBADAH_ICS_URL, awal, awal + timedelta(days=15)) if a["judul"].startswith(("🇮🇩", "🏖"))], [])
    status = baca_status()
    di_wanasari = status.get("mode") == "wanasari"
    if di_wanasari and BMKG_ADM4_WANASARI:
        cuaca_slot = aman("Cuaca BMKG", lambda: ambil_cuaca(target, BMKG_ADM4_WANASARI), [])
    elif di_wanasari:
        cuaca_slot = []  # kode desa Wanasari belum diisi
    else:
        cuaca_slot = aman("Cuaca BMKG", lambda: ambil_cuaca(target), [])

    ibadah = kelompok_ibadah(ibadah_acara)
    cuaca = ringkas_cuaca(cuaca_slot)
    sedang, dekat = fase_akademik(agenda, target)

    # --- keuangan
    keluar_hari = [t for t in transaksi if t["tanggal"] == hari_uang]
    total_hari = sum(t["jumlah"] for t in keluar_hari)
    hari_lalu = [hari_uang - timedelta(days=i) for i in range(1, 15)]
    rata = sum(t["jumlah"] for t in transaksi if t["tanggal"] in hari_lalu) / 14
    per_kat = {}
    for t in keluar_hari:
        per_kat[t["kategori"]] = per_kat.get(t["kategori"], 0) + t["jumlah"]
    kat_teratas = max(per_kat, key=per_kat.get) if per_kat else ""
    if not keluar_hari:
        status_uang = "belum ada pengeluaran tercatat"
    elif rata and total_hari > rata * 1.5:
        status_uang = "lebih tinggi dari biasanya"
    elif rata and total_hari < rata * 0.6:
        status_uang = "lebih hemat dari biasanya"
    else:
        status_uang = "normal"

    # --- tugas & tagihan yang relevan
    tugas_mendesak = [t for t in tugas if t["sisa"] is not None and t["sisa"] <= 3][:3]
    tugas_lain = [t for t in tugas if t not in tugas_mendesak and t["sisa"] is not None and t["sisa"] <= 7]
    tagihan_tampil = tagihan[:3]

    # --- isi pesan (angka asli disusun di sini, bukan oleh AI)
    kepala = tgl_indo(target)
    if ibadah["hijriah"]:
        kepala += f" · {ibadah['hijriah']}"
    bagian = []
    if mode == "malam":
        uang = (f"💸 Pengeluaran hari ini: {rupiah(total_hari)}" + (f" (terbanyak: {kat_teratas})" if kat_teratas else "")
                if keluar_hari else "💸 Belum ada pengeluaran tercatat hari ini. Ada yang kelewat?")
        bagian.append(uang)
        bagian.append(f"\n🔜 BESOK — {kepala}")
    else:
        bagian.append(f"📅 {kepala}")
    if sedang:
        bagian.append("🎓 Periode akademik: " + ", ".join(sedang))
    if jadwal:
        bagian.append("📚 Jadwal:\n" + "\n".join(baris_jadwal(jadwal)))
    if tugas_mendesak:
        bagian.append("📝 Tugas mendesak:\n" + "\n".join(
            f"⚠️ {t['nama']}{label_tugas(t)} – {kapan(t['sisa'])}" for t in tugas_mendesak))
    if tagihan_tampil:
        bagian.append("💳 Tagihan:\n" + "\n".join(
            f"⚠️ {t['nama']} – {rupiah(t['jumlah'])} – {kapan(t['sisa'])}" for t in tagihan_tampil))
    if cuaca:
        bagian.append("🌤️ Cuaca: " + ", ".join(cuaca) + (f" ({suhu_rentang(cuaca_slot)})" if suhu_rentang(cuaca_slot) else ""))
    for p in ibadah["puasa"]:
        bagian.append(f"🌙 {p}")
    for h in ibadah["hari_besar"]:
        bagian.append(f"⭐ {h}")
    for l in ibadah["libur"]:
        bagian.append(l)
    if mode == "pagi" and keluar_hari:
        bagian.append(f"💸 Pengeluaran kemarin: {rupiah(total_hari)}" + (f" (terbanyak: {kat_teratas})" if kat_teratas else ""))
    if dekat:
        bagian.append("🗓️ Segera: " + "; ".join(dekat))
    ubah_kuliah = [k for k in status.get("kuliah_ubah", []) if k.get("tanggal") == target.isoformat()]
    for k in ubah_kuliah:
        bagian.append(f"🔄 {k.get('matkul', 'Kuliah')}: {k.get('status', '')} {k.get('catatan', '')}".strip())
    catatan = catatan_aktif(status, target)
    if catatan:
        bagian.append("📌 Catatanmu:\n" + "\n".join(f"• {c}" for c in catatan))
    slot = slot_kosong(jadwal, target)
    if slot:
        bagian.append("🕳️ Waktu kosong: " + ", ".join(f"{a:%H.%M}–{b:%H.%M}" for a, b in slot))
    iphone = status.get("iphone", {})
    langkah_hari = iphone.get("langkah") if iphone.get("tanggal") == hari_ini.isoformat() else None
    riwayat_langkah = [v for k, v in status.get("langkah_riwayat", {}).items() if k < hari_ini.isoformat()]
    rata_langkah = round(sum(riwayat_langkah) / len(riwayat_langkah)) if riwayat_langkah else None
    if mode == "malam" and langkah_hari is not None:
        bagian.insert(1, f"👟 Langkah hari ini: {langkah_hari:,}".replace(",", ".")
                      + (f" (rata-rata {rata_langkah:,})".replace(",", ".") if rata_langkah else ""))

    # --- fakta untuk AI (disamarkan bila Mode Privasi)
    fakta = {
        "mode": mode,
        "sekarang": f"{tgl_indo(hari_ini)} pukul {sekarang.strftime('%H.%M')} WIB",
        "hari_yang_dibahas": tgl_indo(target),
        "hijriah": ibadah["hijriah"],
        "lokasi": ("di rumah Wanasari (mode pulang)" if di_wanasari else
                   f"terakhir {status.get('lokasi', {}).get('arah', '')} {status.get('lokasi', {}).get('tempat', '')}".strip()
                   if status.get("lokasi") else "pesantren (Jogja)"),
        "catatan_kuliah_hari_ini": status.get("kuliah", {}).get(hari_ini.isoformat(), ""),
        "fase_akademik_sekarang": sedang,
        "agenda_akademik_dekat": dekat,
        "jadwal": [{"jam": a["mulai"].strftime("%H.%M") if not a["seharian"] else "seharian", "acara": a["judul"]} for a in jadwal],
        "waktu_sholat": ibadah["sholat"],
        "puasa_sunnah": ibadah["puasa"],
        "hari_besar": ibadah["hari_besar"],
        "libur_14_hari_ke_depan": [f"{a['mulai'] if a['seharian'] else a['mulai'].date()}: {a['judul']}" for a in libur_dekat],
        "tugas_mendesak": [{"tugas": t["nama"], "kategori": t.get("kategori"), "matkul": t["matkul"], "jenis": t["jenis"], "status": t["status"], "deadline": kapan(t["sisa"])} for t in tugas_mendesak],
        "tugas_minggu_ini": [{"tugas": t["nama"], "kategori": t.get("kategori"), "matkul": t["matkul"], "deadline": kapan(t["sisa"])} for t in tugas_lain],
        "cuaca": cuaca,
        "tempat_favorit": [t["nama"] for t in tempat if t["jenis"] != "Minimarket"],
        "perubahan_kuliah_dari_raka": ubah_kuliah,
        "catatan_dari_raka": catatan,
        "waktu_kosong": [f"{a:%H.%M}–{b:%H.%M}" for a, b in slot],
        "musik": {"band_tambahan": status.get("musik_tambahan", []), "artis_sering_diputar_akhir_ini": artis_teratas(status)},
        "profil": profil,
    }
    if mode == "malam" and langkah_hari is not None:
        fakta["langkah_hari_ini"] = {"langkah": langkah_hari, "rata_rata_harian": rata_langkah}
    if PRIVASI_KETAT:
        fakta["keuangan"] = {"status_pengeluaran": status_uang, "kategori_terbanyak": kat_teratas}
        fakta["tagihan"] = {"jumlah_tagihan_dekat": len(tagihan_tampil),
                            "ada_yang_hari_ini_atau_telat": any(t["sisa"] <= 0 for t in tagihan_tampil)}
    else:
        fakta["keuangan"] = {"total": total_hari, "rata_rata_harian": round(rata), "per_kategori": per_kat}
        fakta["tagihan"] = [{"nama": t["nama"], "jumlah": t["jumlah"], "kapan": kapan(t["sisa"])} for t in tagihan_tampil]

    riwayat = baca_riwayat()
    riwayat_ai = aman("Riwayat Arsip", ambil_riwayat_arsip, riwayat[-6:])
    try:
        ai = tanya_gemini(susun_prompt(mode, fakta, riwayat_ai))
        judul_ai, pembuka, saran = ai.get("judul", ""), ai.get("pembuka", ""), ai.get("saran", "")
        notif_ai = ai.get("notif", "")
    except Exception as e:  # noqa: BLE001
        catatan_error.append(f"AI: {e}")
        judul_ai, pembuka, saran, notif_ai = "", "", "", ""
    # bersihkan judul dari awalan yang mungkin ikut ditiru AI
    for buang in ("🌅", "🌙", "Li-Fi"):
        judul_ai = judul_ai.replace(buang, "")
    judul_ai = judul_ai.strip(" ·-:")

    if mode == "pagi":
        judul = judul_ai or 'Ringkasan pagi'
        pembuka = pembuka or "Rangkuman jadwal dan urusan hari ini."
        jenis = "Ringkasan Pagi"
    else:
        judul = judul_ai or 'Ringkasan malam'
        pembuka = pembuka or "Rekap hari ini dan persiapan untuk besok."
        jenis = "Ringkasan Malam"

    # --- versi lengkap (arsip Notion)
    baris = [pembuka, ""] + bagian
    if saran:
        baris += ["", f"💡 {saran}"]
    # AI hanya menulis kalimat pembuka/saran; kegagalannya tidak perlu diumumkan ke pengguna (tercatat di log Actions)
    tak_terbaca = [c.split(":")[0] for c in catatan_error if not c.startswith("AI:")]
    if tak_terbaca:
        baris += ["", "ℹ️ Sebagian data tidak terbaca: " + "; ".join(tak_terbaca)]
    lengkap = "\n".join(baris)

    # --- versi notifikasi: super singkat (maks 3 baris) — detail lengkap ada di arsip
    def pendek(teks_, n=26):
        teks_ = SINGKATAN.get(teks_, teks_)
        return teks_ if len(teks_) <= n else teks_[:n - 1].rstrip() + "…"
    besok = "besok " if mode == "malam" else ""
    sorotan = []
    for t in tagihan_tampil:
        if t["sisa"] <= (0 if mode == "pagi" else 1):
            sorotan.append(f"⚠️ {pendek(t['nama'], 18)} {rupiah_singkat(t['jumlah'])} {kapan(t['sisa'])}")
    for t in tugas_mendesak:
        if t["sisa"] <= (1 if mode == "pagi" else 2):
            sorotan.append(f"📝 {pendek(t['nama'], 22)} {kapan(t['sisa'])}")
    if jadwal:
        a_ = jadwal[0]
        jam = "" if a_["seharian"] else a_["mulai"].strftime("%H.%M") + " "
        lagi = f" +{len(jadwal) - 1}" if len(jadwal) > 1 else ""
        sorotan.append(f"📚 {besok}{jam}{pendek(a_['judul'])}{lagi}")
    hujan = [c for c in cuaca if "hujan" in c]
    if hujan:
        sorotan.append(f"🌧️ {besok}{hujan[0]}")
    if ibadah["puasa"]:
        sorotan.append(f"🌙 {besok}{ibadah['puasa'][0].lower()}")
    if mode == "malam" and not keluar_hari:
        sorotan.append("💸 belum catat pengeluaran hari ini")
    # notifikasi = pesan akrab dari AI; kalau AI gagal, pakai sorotan singkat
    pesan = notif_ai.strip() if notif_ai else "\n".join([pembuka] + sorotan[:3])
    print(judul)
    print(pesan)
    print("--- versi lengkap ---")
    print(lengkap)

    url, arsip_id = aman("Arsip Notion", lambda: simpan_arsip(judul, jenis, (pembuka + " " + saran).strip(),
                                                               lengkap.split("\n"), sekarang), ("", ""))

    # --- tombol aksi (maks. 3)
    aksi = []
    for t in tagihan_tampil:
        if t["sisa"] <= 1 and len(aksi) < 2:
            aksi.append(tombol(f"✅ Lunas: {t['nama']}", aksi="lunas", id=t["id"]))
    for t in tugas_mendesak:
        if len(aksi) < 2:
            aksi.append(tombol(f"📝 Selesai: {t['nama']}", aksi="selesai", id=t["id"]))
    if arsip_id:
        if len(aksi) < 3:
            aksi.append(tombol("👍", aksi="umpan", nilai="suka", arsip=arsip_id))
        if len(aksi) < 3:
            aksi.append(tombol("👎", aksi="umpan", nilai="tidak", arsip=arsip_id))
    kirim_ntfy(judul, pesan, klik=url, tag="sunrise" if mode == "pagi" else "crescent_moon", aksi=aksi)

    riwayat.append({"waktu": sekarang.isoformat(timespec="minutes"), "mode": mode,
                    "judul": judul_ai, "pembuka": pembuka, "saran": saran})
    tulis_riwayat(riwayat)
    if catatan_error:
        print("\n".join(catatan_error), file=sys.stderr)


# ---------------------------------------------------------------- Rekap Mingguan (Minggu malam)
def label_tugas(t):
    """' (BD)' untuk tugas kuliah, ' (Pondok)' untuk kategori lain, kosong bila keduanya tidak ada."""
    isi = SINGKATAN.get(t.get("matkul"), t.get("matkul")) or t.get("kategori") or ""
    return f" ({isi})" if isi else ""


def ambil_tugas_selesai(sejak):
    """Tugas berstatus Selesai yang terakhir diubah sejak tanggal itu (Tugas Kuliah tidak punya kolom tanggal selesai)."""
    data = query_db(DB_TUGAS, {"and": [
        {"property": "Status", "select": {"equals": "Selesai"}},
        {"timestamp": "last_edited_time", "last_edited_time": {"on_or_after": sejak.isoformat()}}]})
    return [{"nama": teks(p["properties"].get("Nama Tugas")), "matkul": teks(p["properties"].get("Mata Kuliah")),
             "kategori": teks(p["properties"].get("Kategori"))}
            for p in data]


def ambil_anggaran():
    hasil = {}
    for p in query_db(DB_BUDGETING):
        nilai = teks(p["properties"].get("Nilai Budget"))
        # kategori Pemasukan juga punya Nilai Budget (perkiraan pemasukan) sejak Tahap 2; anggaran hanya Pengeluaran
        if isinstance(nilai, (int, float)) and nilai > 0 and teks(p["properties"].get("Select")) == "Pengeluaran":
            hasil[teks(p["properties"].get("Name"))] = nilai
    return hasil


def rekap_mingguan():
    sekarang = sekarang_wib()
    hari_ini = sekarang.date()
    senin = hari_ini - timedelta(days=hari_ini.weekday())
    awal_bulan = hari_ini.replace(day=1)
    status = baca_status()

    selesai = aman("Tugas selesai", lambda: ambil_tugas_selesai(senin), [])
    tugas = aman("Tugas", lambda: ambil_tugas(hari_ini), [])
    tugas_depan = [t for t in tugas if t["sisa"] is not None and 0 <= t["sisa"] <= 7]
    tugas_telat = [t for t in tugas if t["sisa"] is not None and t["sisa"] < 0]
    anggaran = aman("Budgeting", ambil_anggaran, {})
    trans_bulan = aman("Transaksi", lambda: ambil_transaksi(min(awal_bulan, senin), hari_ini), [])
    trans_minggu = [t for t in trans_bulan if t["tanggal"] and t["tanggal"] >= senin]
    minggu_kat, bulan_kat = {}, {}
    for t in trans_minggu:
        minggu_kat[t["kategori"]] = minggu_kat.get(t["kategori"], 0) + t["jumlah"]
    for t in trans_bulan:
        if t["tanggal"] and t["tanggal"] >= awal_bulan:
            bulan_kat[t["kategori"]] = bulan_kat.get(t["kategori"], 0) + t["jumlah"]
    total_minggu = sum(minggu_kat.values())
    langkah = [v for k, v in status.get("langkah_riwayat", {}).items() if k >= senin.isoformat()]
    rata_langkah = round(sum(langkah) / len(langkah)) if langkah else None
    ubah = [k for k in status.get("kuliah_ubah", []) if senin.isoformat() <= k.get("tanggal", "") <= hari_ini.isoformat()]

    # --- versi lengkap (angka asli, disusun kode)
    baris = [f"📆 Rekap {tgl_indo(senin, False)} – {tgl_indo(hari_ini, False)}", ""]
    baris.append(f"✅ Tugas selesai ({len(selesai)}):" if selesai else "✅ Belum ada tugas yang ditandai selesai minggu ini.")
    baris += [f"• {t['nama']}{label_tugas(t)}" for t in selesai]
    if tugas_telat:
        baris.append(f"⚠️ Lewat deadline ({len(tugas_telat)}):")
        baris += [f"• {t['nama']} – {kapan(t['sisa'])}" for t in tugas_telat]
    baris.append(f"📝 Deadline 7 hari ke depan ({len(tugas_depan)}):" if tugas_depan else "📝 Tidak ada deadline 7 hari ke depan.")
    baris += [f"• {t['nama']} – {kapan(t['sisa'])}" for t in tugas_depan]
    baris.append(f"💸 Pengeluaran minggu ini: {rupiah(total_minggu)}")
    baris += [f"• {k}: {rupiah(v)}" for k, v in sorted(minggu_kat.items(), key=lambda x: -x[1])]
    if anggaran:
        baris.append("📊 Budget bulan ini (terpakai / batas):")
        baris += [f"• {k}: {rupiah(bulan_kat.get(k, 0))} / {rupiah(v)} ({round(bulan_kat.get(k, 0) / v * 100)}%)"
                  for k, v in anggaran.items()]
    if rata_langkah is not None:
        baris.append(f"👟 Rata-rata langkah: {rata_langkah:,}/hari".replace(",", "."))
    for k in ubah:
        baris.append(f"🔄 {k.get('tanggal')}: {k.get('matkul')} {k.get('status')} {k.get('catatan', '')}".strip())

    # --- untuk AI (disamarkan: tanpa nominal)
    fakta = {
        "minggu": f"{tgl_indo(senin, False)} – {tgl_indo(hari_ini, False)}",
        "tugas_selesai": [t["nama"] for t in selesai],
        "tugas_lewat_deadline": [t["nama"] for t in tugas_telat],
        "deadline_7_hari_ke_depan": [{"tugas": t["nama"], "kapan": kapan(t["sisa"])} for t in tugas_depan],
        "budget_bulan_ini": {k: f"{round(bulan_kat.get(k, 0) / v * 100)}% terpakai" for k, v in anggaran.items()},
        "kategori_pengeluaran_terbesar_minggu_ini": max(minggu_kat, key=minggu_kat.get) if minggu_kat else "",
        "rata_langkah_per_hari": rata_langkah,
        "perubahan_kuliah": ubah,
    }
    riwayat_ai = aman("Riwayat Arsip", ambil_riwayat_arsip, [])
    prompt = f"""{GAYA}{gaya_tambahan("rekap_mingguan")}
TUGAS: Tulis REKAP MINGGUAN untuk raka (Minggu malam): refleksi singkat minggu ini (apresiasi yang sudah
beres, jujur soal yang keteteran), lalu SATU fokus utama minggu depan berdasarkan deadline.

DATA (JSON):
{json.dumps(fakta, ensure_ascii=False, indent=1, default=str)}

RIWAYAT PESAN SEBELUMNYA (jangan diulang; 👍 disukai, 👎 tidak):
{json.dumps(riwayat_ai[-6:], ensure_ascii=False, default=str)}

Balas HANYA JSON: {{"judul": "maks 4 kata, tanpa emoji dan tanpa kata 'Li-Fi'",
"notif": "1–2 kalimat, MAKS 40 kata: hasil minggu ini (angka konkret) + satu fokus minggu depan",
"fokus": "1 kalimat fokus minggu depan"}}"""
    try:
        ai = tanya_gemini(prompt)
    except Exception as e:  # noqa: BLE001
        catatan_error.append(f"AI: {e}")
        ai = {}
    judul_ai = str(ai.get("judul", "")).replace("Li-Fi", "").strip(" ·-:") or "Rekap Mingguan"
    fokus = str(ai.get("fokus", "")).strip()
    pesan = str(ai.get("notif", "")).strip() or (
        f"Minggu ini {len(selesai)} tugas beres, pengeluaran {rupiah_singkat(total_minggu)}. "
        + (f"Fokus minggu depan: {tugas_depan[0]['nama']} ({kapan(tugas_depan[0]['sisa'])})." if tugas_depan else "Minggu depan masih lega."))
    if fokus:
        baris += ["", f"🎯 Fokus minggu depan: {fokus}"]
    if catatan_error:
        baris += ["", "ℹ️ Sebagian data tidak terbaca: " + "; ".join(c.split(":")[0] for c in catatan_error)]
    judul = judul_ai
    print(judul, "\n", pesan, "\n--- versi lengkap ---\n" + "\n".join(baris))
    url, arsip_id = aman("Arsip Notion", lambda: simpan_arsip(judul, "Rekap Mingguan", pesan, baris, sekarang), ("", ""))
    aksi = []
    if arsip_id:
        aksi = [tombol("👍", aksi="umpan", nilai="suka", arsip=arsip_id), tombol("👎", aksi="umpan", nilai="tidak", arsip=arsip_id)]
    kirim_ntfy(judul, pesan, klik=url, tag="bar_chart", aksi=aksi)
    if catatan_error:
        print("\n".join(catatan_error), file=sys.stderr)


if __name__ == "__main__":
    mode = (sys.argv[1] if len(sys.argv) > 1 else "pagi").strip().lower()
    if mode == "rekap":
        rekap_mingguan()
        sys.exit(0)
    if mode not in ("pagi", "malam"):
        sys.exit("Mode harus 'pagi', 'malam', atau 'rekap'")
    jalankan(mode)
