"""Li-Fi Kejadian — semua yang terjadi di luar Ringkasan Pagi/Malam.

Tahap 4: kejadian lokasi, mode Wanasari, deteksi jadwal kuliah berubah.
Tahap 5: radar hujan (peringatan dini + prakiraan BMKG), penjaga uang (budget & jatah harian).
Tahap 6: "Bilang ke Li-Fi" (teks/Siri bebas), data iPhone (langkah & musik), pengingat.
Tahap 7: saran waktu kosong + musik, saran pulang Wanasari saat libur panjang, pecah tugas yang ditunda.

Dipanggil workflow 'Li-Fi · Kejadian' (lifi-kejadian.yml):
- dari Shortcut 'Lapor Lokasi' (repository_dispatch), payload contoh:
    {"jenis": "lokasi", "arah": "tiba", "tempat": "Kampus"}
    {"jenis": "posisi", "lat": "-7.77", "lon": "110.33"}
- dari tombol notifikasi lewat perantara Cloudflare:
    {"jenis": "mode", "nilai": "wanasari"}  /  {"jenis": "kuliah", "status": "libur", "acara": "..."}
- dari Shortcut 'Bilang ke Li-Fi':  {"jenis": "bilang", "teks": "kuliah APS besok libur"}
- dari Shortcut 'Kirim Data iPhone': {"jenis": "data", "langkah": "8123", "artis": "FSTVLST\nDongker"}
- dari jadwal patroli tiap 30 menit: {"jenis": "patroli"}

Status tersimpan di memori/status.json (ikut di-commit oleh workflow).
"""

import json, math, os, random, re, sys, urllib.error, urllib.parse, urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone

sys.path.insert(0, os.path.dirname(__file__))
import lifi  # noqa: E402  (memakai fungsi pengumpul data & notifikasi yang sama)
import kabar  # noqa: E402

# Setelan jadwal dari aplikasi Li-Fi (tab Pengingat), dibaca sekali di main()
KONFIG = {}


def nyala(kunci):
    return (KONFIG.get(kunci) or {}).get("aktif", True) is not False


def setelan(kunci, nama, bawaan):
    return ((KONFIG.get(kunci) or {}).get("setelan") or {}).get(nama, bawaan)


def sudah_jam(sekarang, hhmm):
    """True kalau jam sekarang sudah melewati HH:MM."""
    try:
        h, m = (int(x) for x in str(hhmm).split(":"))
    except ValueError:
        return True
    return (sekarang.hour, sekarang.minute) >= (h, m)

STATUS_FILE = "memori/status.json"
def _koordinat(nama, bawaan):
    """Baca "lat,lon" dari environment; bawaan = titik contoh (bukan lokasi asli)."""
    try:
        lat, lon = (float(x) for x in os.environ.get(nama, "").split(","))
        return (lat, lon)
    except ValueError:
        return bawaan
DOMISILI = _koordinat("LOKASI_DOMISILI", (-7.7829, 110.3671))  # contoh: pusat kota Yogyakarta
WANASARI = _koordinat("LOKASI_KAMPUNG", (-7.5000, 110.0000))    # contoh: titik fiktif "Wanasari"
CATAT_UANG_SHORTCUT = os.environ.get("CATAT_UANG_SHORTCUT", "Catat Uang V2")
MATKUL = ["Rekayasa Perangkat Lunak", "Basis Data", "Pemrograman Berorientasi Objek",
          "Sistem Informasi Manajemen", "Analisis dan Perancangan Sistem"]
TEMPAT_BELANJA = {"Toko Contoh", "Minimarket Contoh"}
TEMPAT_NONGKRONG = {"Kopi Lentera Contoh", "Kafe Contoh"}
PUTAR_SHORTCUT = os.environ.get("PUTAR_SHORTCUT", "Putar Lagu")
JENIS_TUGAS = ["Individu", "Kelompok", "Kuis", "UTS", "UAS", "Praktikum"]
RSS_NOWCAST = "https://www.bmkg.go.id/alerts/nowcast/id/rss.xml"
# kecamatan yang dipantau peringatan dini BMKG (pisahkan koma di env; bawaan = contoh)
_kec = lambda k, b: [x.strip() for x in os.environ.get(k, "").split(",") if x.strip()] or b
AREA_JOGJA = {"provinsi": "Yogyakarta", "kecamatan": _kec("BMKG_KECAMATAN_DOMISILI", ["Gondokusuman", "Jetis"]), "nama": "Jogja"}
AREA_WANASARI = {"provinsi": "Jawa Tengah", "kecamatan": _kec("BMKG_KECAMATAN_KAMPUNG", ["Wanasari Tengah"]), "nama": "rumah Wanasari"}


# ---------------------------------------------------------------- status
def baca_status():
    try:
        with open(STATUS_FILE, encoding="utf-8") as f:
            return json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        return {"mode": "jogja", "lokasi": {}, "posisi": {}, "terkirim": {}, "kuliah": {}}


def tulis_status(st):
    # bersihkan catatan "sudah dikirim" yang lebih tua dari 3 hari
    batas = (lifi.sekarang_wib() - timedelta(days=3)).isoformat()
    st["terkirim"] = {k: v for k, v in st.get("terkirim", {}).items() if v >= batas}
    os.makedirs(os.path.dirname(STATUS_FILE), exist_ok=True)
    with open(STATUS_FILE, "w", encoding="utf-8") as f:
        json.dump(st, f, ensure_ascii=False, indent=1)


def sudah(st, kunci):
    return kunci in st.setdefault("terkirim", {})


def tandai(st, kunci):
    st.setdefault("terkirim", {})[kunci] = lifi.sekarang_wib().isoformat()


# ---------------------------------------------------------------- utilitas
def jarak_km(a, b):
    (la1, lo1), (la2, lo2) = a, b
    p = math.pi / 180
    h = (math.sin((la2 - la1) * p / 2) ** 2
         + math.cos(la1 * p) * math.cos(la2 * p) * math.sin((lo2 - lo1) * p / 2) ** 2)
    return 12742 * math.asin(math.sqrt(h))


def tombol_worker(label, **data):
    """Tombol laporan: aplikasi Li-Fi meneruskannya ke workflow ini (repository_dispatch lifi-kejadian)."""
    return {"label": label[:40], "perintah": {"aksi": "lapor", "data": data}}


def tombol_buka(label, url):
    return {"action": "view", "label": label[:40], "url": url, "clear": True}


def kirim(judul, pesan, tag="bell", aksi=None, prioritas=3):
    aksi = [a for a in (aksi or []) if a]
    lifi.kirim_ntfy(judul, pesan, prioritas=prioritas, tag=tag, aksi=aksi)


def hujan_dekat(jam_ke_depan=2, adm4=None):
    """Prakiraan hujan BMKG (bawaan lokasi domisili) dari 1,5 jam lalu s.d. beberapa jam ke depan."""
    sekarang = lifi.sekarang_wib()
    data = lifi.http_json(f"https://api.bmkg.go.id/publik/prakiraan-cuaca?adm4={adm4 or lifi.BMKG_ADM4}")
    for kelompok in data["data"][0]["cuaca"]:
        for c in kelompok:
            waktu = datetime.fromisoformat(c["local_datetime"]).replace(tzinfo=lifi.WIB)
            selisih = (waktu - sekarang).total_seconds() / 3600
            if -1.5 <= selisih <= jam_ke_depan and "hujan" in c.get("weather_desc", "").lower():
                return {"desc": c["weather_desc"]}, waktu
    return None, None


def acara_hari_ini():
    if not lifi.GCAL_ICS_URL:
        return []
    awal = datetime.combine(lifi.sekarang_wib().date(), datetime.min.time(), lifi.WIB)
    return [a for a in lifi.ambil_acara_ics(lifi.GCAL_ICS_URL, awal, awal + timedelta(days=1)) if not a["seharian"]]


def nama_matkul(judul):
    for m in MATKUL:
        if m.lower() in judul.lower() or lifi.SINGKATAN.get(m, "#").lower() == judul.lower().strip():
            return m
    return None


def transaksi_baru(menit=40):
    """True kalau sudah ada transaksi yang dicatat dalam beberapa menit terakhir."""
    sejak = (lifi.sekarang_wib() - timedelta(minutes=menit)).isoformat()
    data = lifi.query_db(lifi.DB_TRANSAKSI, {"timestamp": "created_time", "created_time": {"on_or_after": sejak}})
    return bool(data)


def baca_teks_lokasi(teks_):
    """Pahami teks bebas dari otomatisasi, mis. 'pergi dari pesantren', 'keluar pondok', 'tiba di kampus'."""
    t = teks_.lower()
    if any(k in t for k in ("tiba", "sampai", "datang", "masuk")):
        arah = "tiba"
    elif any(k in t for k in ("pergi", "keluar", "berangkat", "cabut", "meninggalkan")):
        arah = "pergi"
    else:
        arah = t.split()[0] if t.split() else ""
    if "kampus" in t:
        return arah, "Kampus"
    if any(k in t for k in ("pesantren", "pondok", "ponpes")):
        return arah, "Pesantren"
    if "wanasari" in t or "rumah" in t:
        return arah, "Rumah Wanasari"
    for nama in sorted(TEMPAT_BELANJA | TEMPAT_NONGKRONG | {"Kos teman"}, key=len, reverse=True):
        if nama.lower() in t:
            return arah, nama
    sisa = [w for w in teks_.split()[1:] if w.lower() not in ("dari", "ke", "di")]
    return arah, " ".join(sisa)


# ---------------------------------------------------------------- penangan kejadian
def catat_lokasi(st, tempat, arah):
    """Simpan lokasi terakhir + 5 laporan terakhir (dibaca PWA untuk Kabar Ibu dan chat)."""
    st["lokasi"] = {"tempat": tempat, "arah": arah, "waktu": lifi.sekarang_wib().isoformat(timespec="minutes")}
    st["lokasi_riwayat"] = (st.get("lokasi_riwayat") or [])[-4:] + [st["lokasi"]]


def kejadian_lokasi(st, arah, tempat):
    sekarang = lifi.sekarang_wib()
    catat_lokasi(st, tempat, arah)
    if tempat == "Kampus" and arah == "tiba":
        kuliah_st = st.setdefault("kuliah", {})
        kuliah_st.setdefault(sekarang.date().isoformat(), "hadir")

    # 1) Baru keluar dari minimarket / coffee shop -> tawarkan catat pengeluaran
    if arah == "pergi" and (tempat in TEMPAT_BELANJA or tempat in TEMPAT_NONGKRONG) and nyala("catat_belanja"):
        if not lifi.aman("cek transaksi", lambda: transaksi_baru(40), False):
            kata = random.choice(["Abis dari", "Baru cabut dari", "Habis mampir ke"])
            url = "shortcuts://run-shortcut?name=" + urllib.parse.quote(CATAT_UANG_SHORTCUT)
            kirim(f"Belanja di {tempat}?",
                  f"{kata} {tempat}. Kalau tadi ada pengeluaran, catat sekarang supaya rekap malam akurat.",
                  tag="moneybag", aksi=[tombol_buka("💸 Catat sekarang", url)])

    # 2) Mau berangkat ke mana pun -> cek hujan 2 jam ke depan
    if arah == "pergi" and nyala("hujan_berangkat"):
        s, waktu = lifi.aman("cuaca", hujan_dekat, (None, None))
        if s:
            kunci = f"hujan-{waktu:%Y%m%d%H}"
            if not sudah(st, kunci):
                tandai(st, kunci)
                kapan_ = "lagi turun" if waktu <= sekarang else f"±{waktu:%H.%M}"
                kirim("Hujan sebentar lagi",
                      f"BMKG: {s['desc'].lower()} {kapan_} di sekitar domisili. "
                      "Bawa jas hujan atau payung.", tag="umbrella", prioritas=4)

    # 3) Tiba di kampus -> kuliah terdekat + waktu sholat yang mepet
    if arah == "tiba" and tempat == "Kampus" and nyala("tiba_kampus"):
        acara = lifi.aman("Google Kalender", acara_hari_ini, [])
        kuliah = [a for a in acara if nama_matkul(a["judul"]) and 0 <= (a["mulai"] - sekarang).total_seconds() <= 7200]
        if kuliah and not sudah(st, f"kampus-{sekarang:%Y%m%d}"):
            tandai(st, f"kampus-{sekarang:%Y%m%d}")
            k = kuliah[0]
            m = nama_matkul(k["judul"])
            tugas = [t for t in lifi.aman("Tugas", lambda: lifi.ambil_tugas(sekarang.date()), [])
                     if t["matkul"] == m and t["sisa"] is not None and t["sisa"] <= 2]
            ekstra = f" Btw tugas \"{tugas[0]['nama']}\" {lifi.kapan(tugas[0]['sisa'])}." if tugas else ""
            kirim(f"{lifi.SINGKATAN.get(m, m)} jam {k['mulai']:%H.%M}",
                  f"Kuliah terdekat: {lifi.SINGKATAN.get(m, m)}, mulai {k['mulai']:%H.%M}.{ekstra}", tag="mortar_board")

    # 4) Tiba di kos teman -> tugas kelompok yang masih terbuka
    if arah == "tiba" and tempat == "Kos teman" and nyala("tiba_kos_teman"):
        kelompok = [t for t in lifi.aman("Tugas", lambda: lifi.ambil_tugas(sekarang.date()), [])
                    if t["jenis"] == "Kelompok"][:3]
        if kelompok and not sudah(st, f"kelompok-{sekarang:%Y%m%d}"):
            tandai(st, f"kelompok-{sekarang:%Y%m%d}")
            daftar = "; ".join(f"{t['nama']} ({lifi.SINGKATAN.get(t['matkul'], t['matkul'])}, {lifi.kapan(t['sisa']) if t['sisa'] is not None else 'tanpa deadline'})" for t in kelompok)
            kirim("Tugas kelompok", f"Mumpung kumpul, ini yang masih terbuka: {daftar}.", tag="busts_in_silhouette")


def kejadian_posisi(st, lat, lon):
    sekarang = lifi.sekarang_wib()
    try:
        pos = (float(str(lat).replace(",", ".")), float(str(lon).replace(",", ".")))
    except (TypeError, ValueError):
        print(f"[peringatan] koordinat tidak valid: {lat}, {lon}")
        return
    st["posisi"] = {"lat": pos[0], "lon": pos[1], "waktu": sekarang.isoformat(timespec="minutes")}
    if not nyala("mode_wanasari"):  # deteksi Jogja/Wanasari otomatis dimatikan di aplikasi
        return
    rumah = tuple(st.get("rumah_wanasari") or WANASARI)
    jauh_jogja = jarak_km(pos, DOMISILI)
    dekat_wanasari = jarak_km(pos, rumah)

    if st.get("mode") == "wanasari" and jauh_jogja < 15:
        st["mode"] = "jogja"
        kirim("Kembali ke Jogja", "Cuaca dan jadwal sekarang pakai lokasi Jogja lagi.",
              tag="wave")
    elif st.get("mode", "jogja") == "jogja" and jauh_jogja > 25 and dekat_wanasari < 20:
        kunci = f"tanya-wanasari-{sekarang:%Y%m%d}"
        if not sudah(st, kunci):
            tandai(st, kunci)
            kirim("Lagi di Wanasari?",
                  "Posisimu terdeteksi jauh dari Jogja. Sedang di rumah Wanasari?",
                  tag="house", aksi=[tombol_worker("🏡 Iya, di rumah", jenis="mode", nilai="wanasari", lat=lat, lon=lon),
                                     tombol_worker("Bukan", jenis="mode", nilai="jogja")])


def kejadian_mode(st, nilai, lat=None, lon=None):
    st["mode"] = "wanasari" if nilai == "wanasari" else "jogja"
    if nilai == "wanasari" and lat and lon:
        try:
            st["rumah_wanasari"] = [float(str(lat).replace(",", ".")), float(str(lon).replace(",", "."))]
        except ValueError:
            pass
    if nilai == "wanasari":
        kirim("Mode Wanasari aktif",
              "Selama di rumah, ringkasan dan peringatan cuaca pakai lokasi Wanasari.", tag="house")


def kejadian_kuliah(st, status, acara):
    hari = lifi.sekarang_wib().date().isoformat()
    st.setdefault("kuliah", {})[hari] = f"{acara}: {status}"
    if status == "libur":  # supaya ringkasan & patroli ikut tahu
        st.setdefault("kuliah_ubah", []).append({"matkul": acara, "tanggal": hari, "status": "libur", "catatan": ""})
    pesan = {"libur": f"Oke, {acara} hari ini libur. Slot kosongnya bisa buat nyicil tugas atau istirahat 😌",
             "telat": f"Santai, catat dulu ya. Hati-hati di jalan ke {acara}, jangan ngebut 🙏"}.get(status, "Noted!")
    kirim("Dicatat", pesan, tag="memo", prioritas=2)


def cek_kuliah(st):
    """Deteksi kuliah yang mungkin pindah/libur (jadwal ada, tapi kamu tidak di kampus)."""
    sekarang = lifi.sekarang_wib()
    lok = st.get("lokasi", {})
    # hanya aktif kalau Lapor Lokasi sudah benar-benar dipakai (ada laporan dalam 3 hari terakhir)
    if not lok.get("waktu") or lok["waktu"] < (sekarang - timedelta(days=3)).isoformat():
        print("[info] patroli: belum ada data lokasi terbaru, deteksi jadwal dilewati")
        return
    if st.get("mode") == "wanasari":
        return
    for a in lifi.aman("Google Kalender", acara_hari_ini, []):
        m = nama_matkul(a["judul"])
        if not m or kuliah_diubah(st, m, sekarang.date()):
            continue
        menit = (sekarang - a["mulai"]).total_seconds() / 60
        di_kampus = lok.get("tempat") == "Kampus" and lok.get("arah") == "tiba" and lok["waktu"][:10] == sekarang.date().isoformat()
        kunci = f"kuliah-{a['mulai']:%Y%m%d%H%M}"
        if 10 <= menit <= 70 and not di_kampus and not sudah(st, kunci):
            tandai(st, kunci)
            singkat = lifi.SINGKATAN.get(m, m)
            kirim(f"{singkat} jadi?",
                  f"{singkat} harusnya mulai {a['mulai']:%H.%M}, tapi kamu belum terdeteksi di kampus. Ada perubahan?",
                  tag="thinking", aksi=[tombol_buka("🔄 Pindah (buka Kalender)", "calshow://"),
                                        tombol_worker("🚫 Libur", jenis="kuliah", status="libur", acara=singkat),
                                        tombol_worker("🏃 Telat", jenis="kuliah", status="telat", acara=singkat)])


def kuliah_diubah(st, matkul, tanggal):
    """True kalau raka sudah bilang kuliah ini libur/pindah pada tanggal itu."""
    singkat = lifi.SINGKATAN.get(matkul, matkul).lower()
    for k in st.get("kuliah_ubah", []):
        if k.get("tanggal") == tanggal.isoformat() and k.get("status") in ("libur", "pindah"):
            nama = str(k.get("matkul", "")).lower()
            if nama in (singkat, matkul.lower()) or (nama and nama in matkul.lower()):
                return True
    return False


def url_notion(page_id):
    return "https://www.notion.so/" + page_id.replace("-", "")


def url_putar(artis):
    return ("shortcuts://run-shortcut?name=" + urllib.parse.quote(PUTAR_SHORTCUT)
            + "&input=text&text=" + urllib.parse.quote(artis, safe=""))


def url_peta(tempat):
    return "maps://?q=" + urllib.parse.quote(f"{tempat} Yogyakarta")


def ai_json(tugas, data, kunci=None):
    """Minta AI menyusun teks pendek (format JSON). Mengembalikan {} kalau AI gagal."""
    gaya = lifi.gaya_tambahan(kunci, KONFIG) if kunci else ""
    prompt = f"""{lifi.GAYA}{gaya}
TUGAS: {tugas}

DATA (JSON):
{json.dumps(data, ensure_ascii=False, indent=1, default=str)}
"""
    try:
        hasil = lifi.tanya_gemini(prompt)
        return hasil if isinstance(hasil, dict) else {}
    except Exception as e:  # noqa: BLE001
        print(f"[peringatan] AI gagal, pakai teks cadangan: {e}", file=sys.stderr)
        return {}


def angka(s):
    """'8.123' / '8123,0' / 8123.0 -> 8123"""
    s = str(s or "").strip()
    s = re.sub(r"[.,]\d{1,2}$", "", s)
    d = re.sub(r"\D", "", s)
    return int(d) if d else None


# ================================================================ TAHAP 5 — radar hujan
def area_sekarang(st):
    if st.get("mode") == "wanasari":
        return AREA_WANASARI, lifi.BMKG_ADM4_WANASARI
    return AREA_JOGJA, lifi.BMKG_ADM4


def ambil_xml(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (Li-Fi pribadi)"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return ET.fromstring(r.read())


def peringatan_dini(area):
    """Peringatan dini (nowcast) BMKG yang menyebut kecamatan di sekitar raka."""
    ns = {"c": "urn:oasis:names:tc:emergency:cap:1.2"}
    hasil = []
    for item in ambil_xml(RSS_NOWCAST).iter("item"):
        judul, link = item.findtext("title") or "", item.findtext("link") or ""
        if area["provinsi"].lower() not in judul.lower():
            continue
        cap = ambil_xml(link)  # detail berisi daftar kecamatan & batas waktu
        info = cap.find("c:info", ns)
        if info is None:
            continue
        desk = (info.findtext("c:description", "", ns) or item.findtext("description") or "").lower()
        kena = [k for k in area["kecamatan"] if re.search(r"\b" + re.escape(k.lower()) + r"\b", desk)]
        if not kena:
            continue
        sampai = info.findtext("c:expires", "", ns)
        try:
            sampai = datetime.fromisoformat(sampai).astimezone(lifi.WIB)
        except ValueError:
            sampai = None
        if sampai and sampai < lifi.sekarang_wib():
            continue
        hasil.append({"kode": link.rsplit("/", 1)[-1].replace("_alert.xml", ""),
                      "kejadian": info.findtext("c:event", "", ns) or judul, "kecamatan": kena, "sampai": sampai})
    return hasil


def radar_hujan(st):
    area, adm4 = area_sekarang(st)
    sekarang = lifi.sekarang_wib()
    peringatan = lifi.aman("Peringatan dini BMKG", lambda: peringatan_dini(area), [])
    for p in peringatan:
        kunci = f"nowcast-{p['kode']}"
        if sudah(st, kunci):
            continue
        tandai(st, kunci)
        sampai = f" sampai ±{p['sampai']:%H.%M}" if p["sampai"] else ""
        kirim("Peringatan dini BMKG",
              f"{p['kejadian'].capitalize()} di {', '.join(p['kecamatan'])}{sampai}. "
              "Kalau belum berangkat, sebaiknya tunda dulu.",
              tag="cloud_with_lightning_and_rain", prioritas=4)
    if peringatan:
        return
    # prakiraan 3-jaman: kabari hanya saat hujan BARU mulai (bukan lanjutan slot sebelumnya)
    s, waktu = lifi.aman("Cuaca BMKG", lambda: hujan_dekat(1, adm4), (None, None))
    if not s:
        return
    kunci = f"hujan-{waktu:%Y%m%d%H}"
    # slot BMKG bisa per jam atau per 3 jam: hujan dianggap lanjutan kalau 1–3 jam sebelumnya sudah tercatat hujan
    lanjutan = any(sudah(st, f"hujan-{waktu - timedelta(hours=h):%Y%m%d%H}") for h in (1, 2, 3))
    if sudah(st, kunci) or lanjutan:
        tandai(st, kunci)
        return
    tandai(st, kunci)
    kapan_ = "lagi turun" if waktu <= sekarang else f"±{waktu:%H.%M}"
    kirim("Hujan sebentar lagi",
          f"Prakiraan BMKG: {s['desc'].lower()} {kapan_} di sekitar {area['nama']}. "
          "Kalau mau keluar, bawa jas hujan atau payung.", tag="umbrella", prioritas=3)


# ================================================================ TAHAP 5 — penjaga uang
def ambil_anggaran():
    hasil = {}
    for p in lifi.query_db(lifi.DB_BUDGETING):
        nilai = lifi.teks(p["properties"].get("Nilai Budget"))
        # kategori Pemasukan juga punya Nilai Budget (perkiraan pemasukan) sejak Tahap 2; anggaran hanya Pengeluaran
        if isinstance(nilai, (int, float)) and nilai > 0 and lifi.teks(p["properties"].get("Select")) == "Pengeluaran":
            hasil[lifi.teks(p["properties"].get("Name"))] = nilai
    return hasil


def penjaga_uang(st):
    hari = lifi.sekarang_wib().date()
    awal_bulan = hari.replace(day=1)
    akhir_bulan = (awal_bulan + timedelta(days=32)).replace(day=1) - timedelta(days=1)
    anggaran = ambil_anggaran()
    if not anggaran:
        print("[info] penjaga uang: Nilai Budget belum diisi")
        return
    transaksi = lifi.ambil_transaksi(awal_bulan, hari)
    per_kat = {}
    for t in transaksi:
        per_kat[t["kategori"]] = per_kat.get(t["kategori"], 0) + t["jumlah"]
    u = st.setdefault("uang", {})
    if u.get("bulan") != f"{hari:%Y-%m}":
        u.clear()
        u.update({"bulan": f"{hari:%Y-%m}", "level": {}})
    sisa_hari = (akhir_bulan - hari).days + 1

    # 1) budget per kategori: kabari saat menembus 80% dan 100% (sekali per level per bulan)
    for kat, batas in anggaran.items():
        pakai = per_kat.get(kat, 0)
        persen = pakai / batas
        level = 100 if persen >= 1 else 80 if persen >= 0.8 else 0
        if level and u["level"].get(kat, 0) < level:
            u["level"][kat] = level
            if level == 100:
                kirim(f"Budget {kat} terlewati", f"Bulan ini sudah {lifi.rupiah(pakai)} dari "
                      f"{lifi.rupiah(batas)}, padahal masih {sisa_hari} hari lagi.",
                      tag="rotating_light", prioritas=4)
            else:
                kirim(f"Budget {kat} tinggal sedikit", f"Sudah terpakai {round(persen * 100)}% "
                      f"({lifi.rupiah(pakai)} dari {lifi.rupiah(batas)}). Sisa {lifi.rupiah(batas - pakai)} "
                      f"untuk {sisa_hari} hari.", tag="warning")

    # 2) jatah aman harian = (total budget - terpakai sebelum hari ini) / sisa hari
    #    (tagihan tidak dihitung: di Budgeting tidak ada kategori tagihan, dibayar dari sumber lain)
    terpakai_budget = sum(v for kat, v in per_kat.items() if kat in anggaran)
    terpakai_hari_ini = sum(t["jumlah"] for t in transaksi if t["tanggal"] == hari and t["kategori"] in anggaran)
    hari_ini = terpakai_hari_ini
    jatah = (sum(anggaran.values()) - (terpakai_budget - terpakai_hari_ini)) / sisa_hari
    u["jatah_harian"] = round(jatah)
    if hari_ini > 0 and hari_ini > max(jatah, 0) and u.get("harian") != hari.isoformat():
        u["harian"] = hari.isoformat()
        if jatah <= 0:
            pesan = (f"Pengeluaran hari ini {lifi.rupiah(hari_ini)}, padahal budget bulan ini udah habis. "
                     "Sebaiknya tahan jajan dulu.")
        else:
            pesan = (f"Pengeluaran hari ini {lifi.rupiah(hari_ini)}, udah lewat jatah aman harian "
                     f"±{lifi.rupiah_singkat(jatah)} (sisa budget dibagi {sisa_hari} hari). "
                     "Sisa hari ini mending hemat dulu 🙏")
        kirim("Jatah harian terlewati", pesan, tag="money_with_wings", prioritas=3)


# ================================================================ Google Calendar (hanya MENAMBAH acara pengganti; tidak pernah mengedit/menghapus)
GCAL_API = "https://www.googleapis.com/calendar/v3"
HARI_ID = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"]


def id_kalender():
    """ID kalender dari secret GCAL_ID, atau dibaca dari alamat iCal rahasia (…/ical/<id>/private-…/basic.ics)."""
    if os.environ.get("GCAL_ID", "").strip():
        return os.environ["GCAL_ID"].strip()
    m = re.search(r"/ical/([^/]+)/", lifi.GCAL_ICS_URL or "")
    return urllib.parse.unquote(m.group(1)) if m else ""


def token_google():
    from google.auth import crypt, jwt  # pip install google-auth
    info = json.loads(os.environ["GOOGLE_SA_JSON"])
    sekarang = int(datetime.now().timestamp())
    klaim = {"iss": info["client_email"], "scope": "https://www.googleapis.com/auth/calendar.events",
             "aud": info.get("token_uri", "https://oauth2.googleapis.com/token"), "iat": sekarang, "exp": sekarang + 3600}
    tanda = jwt.encode(crypt.RSASigner.from_service_account_info(info), klaim)
    data = urllib.parse.urlencode({"grant_type": "urn:ietf:params:oauth:grant-type:jwt-bearer",
                                   "assertion": tanda.decode() if isinstance(tanda, bytes) else tanda}).encode()
    req = urllib.request.Request(klaim["aud"], data=data, headers={"Content-Type": "application/x-www-form-urlencoded"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)["access_token"]


def gcal(token, method, path, body=None):
    return lifi.http_json(GCAL_API + path, method, body, {"Authorization": "Bearer " + token,
                                                         "Content-Type": "application/json"}, timeout=30)


def waktu_gcal(nilai):
    return datetime.fromisoformat(nilai["dateTime"].replace("Z", "+00:00")).astimezone(lifi.WIB)


def pindah_kuliah(st, a):
    """Buat SATU acara baru (tidak berulang) untuk kuliah pengganti. Jadwal lama tidak disentuh, hanya dicatat Li-Fi.
    Mengembalikan teks hasil untuk notifikasi."""
    asal, baru = tanggal_valid(a.get("tanggal_asal")), tanggal_valid(a.get("tanggal_baru"))
    jam = re.match(r"^(\d{1,2})[:.](\d{2})$", str(a.get("jam_baru", "")).strip())
    hari = lifi.sekarang_wib().date()
    if not (asal and baru and jam):
        return "Aku belum nangkep tanggal/jam penggantinya. Coba tulis lengkap, mis. \"kuliah hari ini diganti Rabu 12.40\"."
    if not (hari - timedelta(days=1) <= asal <= hari + timedelta(days=14)) or not (hari <= baru <= hari + timedelta(days=30)):
        return "Tanggalnya kejauhan, jadi kalender nggak aku ubah. Coba sebut tanggalnya lebih jelas ya."
    if not os.environ.get("GOOGLE_SA_JSON", "").strip() or not id_kalender():
        return "Akses Google Calendar belum dipasang, jadi acara pengganti belum bisa aku buat."
    cal = urllib.parse.quote(id_kalender(), safe="")
    token = token_google()
    awal = datetime(asal.year, asal.month, asal.day, tzinfo=lifi.WIB)
    q = urllib.parse.urlencode({"timeMin": awal.isoformat(), "timeMax": (awal + timedelta(days=1)).isoformat(),
                                "singleEvents": "true", "orderBy": "startTime", "maxResults": 50})
    acara = [e for e in gcal(token, "GET", f"/calendars/{cal}/events?{q}").get("items", [])
             if e.get("status") != "cancelled" and "dateTime" in e.get("start", {})
             and nama_matkul(e.get("summary", "")) and "pengganti" not in e.get("summary", "").lower()]
    diminta = nama_matkul(str(a.get("matkul", ""))) if a.get("matkul") else None
    if diminta:
        acara = [e for e in acara if nama_matkul(e["summary"]) == diminta]
    tgl_asal = f"{HARI_ID[asal.weekday()]} {asal.day} {lifi.BULAN[asal.month][:3]}"
    if not acara:
        return f"Aku nggak nemu jadwal kuliah {('' if not diminta else lifi.SINGKATAN.get(diminta, diminta) + ' ')}di {tgl_asal}, jadi kalender nggak aku ubah."
    if len(acara) > 1:
        daftar = ", ".join(f"{lifi.SINGKATAN.get(nama_matkul(e['summary']), e['summary'])} {waktu_gcal(e['start']):%H.%M}" for e in acara)
        return f"Di {tgl_asal} ada {len(acara)} kuliah ({daftar}). Yang diganti yang mana? Kirim lagi sambil sebut matkulnya ya."
    e = acara[0]
    m = nama_matkul(e["summary"])
    singkat = lifi.SINGKATAN.get(m, m)
    mulai_lama, selesai_lama = waktu_gcal(e["start"]), waktu_gcal(e["end"])
    mulai = datetime(baru.year, baru.month, baru.day, int(jam.group(1)), int(jam.group(2)), tzinfo=lifi.WIB)
    selesai = mulai + (selesai_lama - mulai_lama)
    jam_baru = f"{mulai:%H.%M}–{selesai:%H.%M}"
    tgl_baru = f"{HARI_ID[baru.weekday()]} {baru.day} {lifi.BULAN[baru.month][:3]}"
    kunci = f"{m}|{asal.isoformat()}|{mulai.isoformat()}"
    dibuat = st.setdefault("pengganti_dibuat", [])
    if kunci not in dibuat:  # kalau laporan dikirim dua kali, acara tidak dibuat dobel
        gcal(token, "POST", f"/calendars/{cal}/events", {
            "summary": f"{e['summary']} (pengganti)",
            "location": e.get("location", ""),
            "description": f"Kuliah pengganti untuk pertemuan {tgl_asal} {mulai_lama:%H.%M}. Dibuat otomatis oleh Li-Fi.",
            "start": {"dateTime": mulai.isoformat(), "timeZone": "Asia/Jakarta"},
            "end": {"dateTime": selesai.isoformat(), "timeZone": "Asia/Jakarta"}})
        dibuat.append(kunci)
        del dibuat[:-30]
        st.setdefault("kuliah_ubah", []).append({"matkul": m, "tanggal": asal.isoformat(), "status": "pindah",
                                                 "catatan": f"diganti {tgl_baru} {jam_baru}"})
        st["kuliah_ubah"].append({"matkul": m, "tanggal": baru.isoformat(), "status": "pengganti",
                                  "catatan": f"{jam_baru}, ganti pertemuan {tgl_asal}"})
        return (f"Beres! Aku bikin acara baru \"{singkat} (pengganti)\" {tgl_baru} {jam_baru} di Google Calendar 📅 "
                f"Jadwal {tgl_asal} tetap ada di kalender, tapi aku catat sebagai pindah.")
    return f"{singkat} pengganti {tgl_baru} {jam_baru} udah ada di kalender dari laporan sebelumnya, jadi nggak aku bikin dobel."


# ================================================================ TAHAP 6 — Bilang ke Li-Fi
def jadwal_ai(a):
    """Satu acara kalender untuk AI: tanggal, jam mulai, jam selesai, dan durasi."""
    if a["seharian"]:
        return {"tanggal": str(a["mulai"]), "acara": a["judul"], "seharian": True}
    isi = {"tanggal": a["mulai"].date().isoformat(), "mulai": a["mulai"].strftime("%H.%M"), "acara": a["judul"]}
    if isinstance(a.get("selesai"), datetime):
        menit = int((a["selesai"] - a["mulai"]).total_seconds() // 60)
        isi["selesai"] = a["selesai"].strftime("%H.%M")
        isi["durasi"] = (f"{menit // 60} jam" if menit >= 60 else "") + (f" {menit % 60} menit" if menit % 60 else "")
        isi["durasi"] = isi["durasi"].strip()
    return isi


def konteks_bilang(st):
    sekarang = lifi.sekarang_wib()
    awal = datetime.combine(sekarang.date(), datetime.min.time(), lifi.WIB)
    acara = lifi.aman("Google Kalender", lambda: lifi.ambil_acara_ics(lifi.GCAL_ICS_URL, awal, awal + timedelta(days=7))
                      if lifi.GCAL_ICS_URL else [], [])
    tugas = lifi.aman("Tugas", lambda: lifi.ambil_tugas(sekarang.date()), [])
    return {
        "sekarang": f"{lifi.tgl_indo(sekarang.date())} pukul {sekarang:%H.%M} WIB (tanggal ISO {sekarang.date().isoformat()})",
        "mode_lokasi": st.get("mode", "jogja"),
        "jadwal_7_hari": [jadwal_ai(a) for a in acara],
        "perubahan_kuliah": st.get("kuliah_ubah", []),
        "bulan_hijriah": lifi.aman("Hijriah", lambda: daftar_bulan_hijriah(peta_hijriah(sekarang.date())), []),
        "rutinitas_aktif": [{"judul": r["judul"], "hari": teks_hari(r["hari"]), "jam": f"{r['jam_mulai']}–{r['jam_selesai']}",
                             "sampai": r["sampai"]} for r in st.get("rutinitas", [])],
        "draf_rutinitas_menunggu_persetujuan": st.get("rutinitas_draf"),
        "mata_kuliah": [f"{m} ({lifi.SINGKATAN[m]})" if m in lifi.SINGKATAN else m for m in MATKUL],
        "tugas_belum_selesai": [{"no": i, "tugas": t["nama"], "matkul": t["matkul"],
                                 "deadline": t["deadline"].isoformat() if t["deadline"] else ""} for i, t in enumerate(tugas[:15])],
        "catatan_aktif": [c["teks"] for c in st.get("catatan", [])],
        "pengingat_aktif": st.get("pengingat", []),
    }, tugas[:15]


PERINTAH_BILANG = """raka baru saja bilang ke kamu (lewat teks): "{teks}"
Pahami maksudnya, tentukan aksi yang perlu dilakukan, lalu balas singkat.
Jenis aksi yang tersedia (boleh lebih dari satu, atau kosong kalau cuma ngobrol/bertanya):
- {{"tipe":"mode","nilai":"wanasari"|"jogja"}}  -> dia pulang ke rumah Wanasari / balik ke Jogja
- {{"tipe":"pindah_kuliah","matkul":"nama/singkatan matkul yang dipindah, atau kosong kalau dia tidak menyebut","tanggal_asal":"YYYY-MM-DD (jadwal lama)","tanggal_baru":"YYYY-MM-DD","jam_baru":"HH:MM"}}
   -> kuliah DIGANTI/DIPINDAH ke hari & jam baru (mis. "hari ini nggak ada kuliah, diganti Rabu 12.40"); sistem akan
      membuat acara pengganti di kalender. Isi matkul dari
      jadwal_7_hari kalau di tanggal_asal cuma ada satu kuliah; kalau ada lebih dari satu dan dia tidak menyebut, kosongkan.
- {{"tipe":"kuliah","matkul":"singkatan atau nama matkul","tanggal":"YYYY-MM-DD","status":"libur"|"pindah"|"telat","catatan":"..."}}
   -> hanya MENCATAT (libur, telat, atau pindah yang hari/jam barunya belum jelas)
- {{"tipe":"tugas_baru","nama":"...","matkul":"nama lengkap persis dari daftar mata_kuliah atau kosong","deadline":"YYYY-MM-DD atau kosong","jenis":"Individu|Kelompok|Kuis|UTS|UAS|Praktikum atau kosong"}}
- {{"tipe":"tugas_selesai","no":nomor dari tugas_belum_selesai}}
- {{"tipe":"ingat","teks":"hal yang perlu diingat Li-Fi","sampai":"YYYY-MM-DD (kapan catatan ini tidak berlaku lagi)"}}
- {{"tipe":"pengingat","teks":"...","waktu":"YYYY-MM-DDTHH:MM"}}  -> kalau dia minta diingatkan pada jam tertentu
- {{"tipe":"musik","band":"nama band/penyanyi yang dia suka"}}
- {{"tipe":"rutinitas_rencana","nama":"mis. Rutinitas Ramadan","mulai":"YYYY-MM-DD","sampai":"YYYY-MM-DD","acara":[{{"judul":"...","hari":"setiap hari" atau ["Senin","Jumat"],"jam_mulai":"HH:MM","jam_selesai":"HH:MM"}}]}}
   -> dia mengirim rutinitas/jadwal kebiasaan baru, ATAU merevisi draf_rutinitas_menunggu_persetujuan (kirim daftar
      LENGKAP setelah revisi). Untuk rutinitas bulan Islam pakai tanggal dari bulan_hijriah. Jam kira-kira ("ba'da Subuh")
      ubah ke jam nyata (pakai perkiraan wajar). Rutinitas BELUM dibuat sampai dia setuju.
- {{"tipe":"rutinitas_setuju"}}  -> dia menyetujui draf ("oke", "gas", "setuju") DAN draf_rutinitas_menunggu_persetujuan ada
- {{"tipe":"rutinitas_batal"}}  -> dia membatalkan draf
- {{"tipe":"rutinitas_ubah","judul":"judul persis dari rutinitas_aktif","jam_mulai":"HH:MM (opsional)","jam_selesai":"HH:MM (opsional)","hari":"opsional"}}
- {{"tipe":"rutinitas_hapus","judul":"judul persis dari rutinitas_aktif"}}
Hitung tanggal relatif ("besok", "Kamis depan") dari data "sekarang". Kalau dia bertanya (mis. "besok ada kuliah apa?"),
jawab di "balasan" berdasarkan data, tanpa aksi. Jawab pertanyaannya LANGSUNG dan TEPAT (mis. jam mulai, jam selesai,
durasi dari jadwal_7_hari; perhatikan perubahan_kuliah). Setelah itu boleh tambahkan SATU pengingat atau saran santai
yang relevan sebagai penutup.
Balas HANYA JSON: {{"aksi":[...], "balasan":"maks 30 kata, wajar, konfirmasi apa yang kamu lakukan atau jawab pertanyaannya (soal pindah_kuliah & rutinitas tidak perlu dibahas, hasilnya dilaporkan sistem)"}}"""


def tanggal_valid(s):
    try:
        return datetime.strptime(str(s)[:10], "%Y-%m-%d").date()
    except ValueError:
        return None


def buat_tugas(a):
    nama = str(a.get("nama", "")).strip()[:200]
    if not nama:
        return None
    props = {"Nama Tugas": {"title": [{"text": {"content": nama}}]},
             "Status": {"select": {"name": "Belum Dikerjakan"}}}
    matkul = next((m for m in MATKUL if m.lower() == str(a.get("matkul", "")).lower()
                   or lifi.SINGKATAN.get(m, "").lower() == str(a.get("matkul", "")).lower()), None)
    if matkul:
        props["Mata Kuliah"] = {"select": {"name": matkul}}
        props["Kategori"] = {"select": {"name": "Kuliah"}}
    dl = tanggal_valid(a.get("deadline"))
    if dl:
        props["Deadline"] = {"date": {"start": dl.isoformat()}}
    if a.get("jenis") in JENIS_TUGAS:
        props["Jenis"] = {"select": {"name": a["jenis"]}}
    lifi.notion("POST", "/pages", {"parent": {"database_id": lifi.DB_TUGAS}, "properties": props})
    return nama


def tugas_selesai(page_id):
    page = lifi.notion("GET", f"/pages/{page_id}")
    if page.get("parent", {}).get("database_id", "").replace("-", "") != lifi.DB_TUGAS:
        raise ValueError("bukan halaman Tugas")
    lifi.notion("PATCH", f"/pages/{page_id}", {"properties": {"Status": {"select": {"name": "Selesai"}}}})


def bilang_cadangan(teks_):
    """Kalau AI gagal: pahami beberapa kalimat umum, sisanya disimpan sebagai catatan 2 hari."""
    t = teks_.lower()
    besok = (lifi.sekarang_wib().date() + timedelta(days=2)).isoformat()
    if "wanasari" in t and any(k in t for k in ("pulang", "mudik", "di rumah", "sampai", "tiba")):
        return {"aksi": [{"tipe": "mode", "nilai": "wanasari"}], "balasan": "Oke, mode Wanasari aktif. Hati-hati di jalan!"}
    if "jogja" in t and any(k in t for k in ("balik", "kembali", "sampai", "tiba")):
        return {"aksi": [{"tipe": "mode", "nilai": "jogja"}], "balasan": "Sip, mode Jogja aktif lagi."}
    return {"aksi": [{"tipe": "ingat", "teks": teks_, "sampai": besok}],
            "balasan": "Noted! Udah aku simpan sebagai catatan buat ringkasan berikutnya."}


def kejadian_bilang(st, teks_):
    teks_ = str(teks_ or "").strip()[:500]
    if not teks_:
        return
    konteks, tugas = konteks_bilang(st)
    hasil = ai_json(PERINTAH_BILANG.format(teks=teks_), konteks) or bilang_cadangan(teks_)
    hari = lifi.sekarang_wib().date()
    gagal, hasil_kalender = [], []
    judul_balas = "Siap"
    for a in hasil.get("aksi", []) if isinstance(hasil.get("aksi"), list) else []:
        tipe = a.get("tipe") if isinstance(a, dict) else None
        try:
            if tipe == "mode" and a.get("nilai") in ("wanasari", "jogja"):
                st["mode"] = a["nilai"]
            elif tipe == "pindah_kuliah":
                hasil_kalender.append(pindah_kuliah(st, a))
            elif tipe == "rutinitas_rencana":
                draf, masalah = rapikan_draf(a)
                if draf:
                    st["rutinitas_draf"] = draf
                    judul_balas = "Cek rutinitas dulu"
                    hasil_kalender.append(teks_draf(draf) + (f"\n(Catatan: {masalah})" if masalah else ""))
                else:
                    hasil_kalender.append(f"Rutinitasnya belum bisa aku susun: {masalah}. Coba tulis lagi lebih lengkap ya.")
            elif tipe == "rutinitas_setuju":
                hasil_kalender.append(rutinitas_buat(st))
            elif tipe == "rutinitas_batal":
                st.pop("rutinitas_draf", None)
                hasil_kalender.append("Oke, draf rutinitasnya aku batalkan.")
            elif tipe == "rutinitas_ubah":
                hasil_kalender.append(rutinitas_ubah(st, a))
            elif tipe == "rutinitas_hapus":
                hasil_kalender.append(rutinitas_hapus(st, a))
            elif tipe == "kuliah" and tanggal_valid(a.get("tanggal")):
                st.setdefault("kuliah_ubah", []).append({k: str(a.get(k, ""))[:120] for k in ("matkul", "tanggal", "status", "catatan")})
            elif tipe == "tugas_baru":
                if not buat_tugas(a):
                    gagal.append("tugas baru")
            elif tipe == "tugas_selesai" and isinstance(a.get("no"), int) and 0 <= a["no"] < len(tugas):
                tugas_selesai(tugas[a["no"]]["id"])
            elif tipe == "ingat" and a.get("teks"):
                sampai = tanggal_valid(a.get("sampai")) or hari + timedelta(days=3)
                st.setdefault("catatan", []).append({"teks": str(a["teks"])[:200], "sampai": sampai.isoformat(),
                                                    "dibuat": hari.isoformat()})
            elif tipe == "pengingat" and a.get("teks"):
                waktu = datetime.strptime(str(a.get("waktu", ""))[:16], "%Y-%m-%dT%H:%M")
                st.setdefault("pengingat", []).append({"teks": str(a["teks"])[:200], "waktu": waktu.isoformat(timespec="minutes")})
            elif tipe == "musik" and a.get("band"):
                band = str(a["band"]).strip()[:60]
                daftar = st.setdefault("musik_tambahan", [])
                if band.lower() not in (b.lower() for b in daftar):
                    daftar.append(band)
                    del daftar[:-15]
        except Exception as e:  # noqa: BLE001
            print(f"[peringatan] aksi {a} gagal: {e}", file=sys.stderr)
            gagal.append({"pindah_kuliah": "pindah jadwal di Google Calendar"}.get(tipe, "rutinitas di kalender")
                         if str(tipe).startswith(("pindah", "rutinitas")) else str(tipe))
    rapikan_status(st)
    balasan = str(hasil.get("balasan", "")).strip() or "Noted!"
    if hasil_kalender:  # hasil pindah kuliah dilaporkan apa adanya (bukan karangan AI)
        balasan = "\n".join(hasil_kalender)
    if gagal:
        balasan += f" (Tapi ada yang gagal: {', '.join(gagal)}. Coba ulangi ya.)"
    kirim(judul_balas, balasan, tag="speech_balloon", prioritas=3)


def rapikan_status(st):
    hari = lifi.sekarang_wib().date().isoformat()
    kemarin = (lifi.sekarang_wib() - timedelta(days=1)).replace(tzinfo=None).isoformat(timespec="minutes")
    seminggu = (lifi.sekarang_wib().date() - timedelta(days=7)).isoformat()
    st["catatan"] = [c for c in st.get("catatan", []) if c.get("sampai", "") >= hari][-20:]
    st["pengingat"] = [p for p in st.get("pengingat", []) if p.get("waktu", "") >= kemarin][-20:]
    st["kuliah_ubah"] = [k for k in st.get("kuliah_ubah", []) if k.get("tanggal", "") >= seminggu][-20:]
    st["rutinitas"] = [r for r in st.get("rutinitas", []) if r.get("sampai", "") >= hari]
    draf = st.get("rutinitas_draf")
    if draf and draf.get("dibuat", "") < (lifi.sekarang_wib() - timedelta(days=3)).isoformat():
        st.pop("rutinitas_draf")  # draf yang tidak disetujui dalam 3 hari dibuang


def kirim_pengingat(st):
    sekarang = lifi.sekarang_wib()
    batas = (sekarang + timedelta(minutes=20)).replace(tzinfo=None).isoformat(timespec="minutes")
    sisa = []
    for p in st.get("pengingat", []):
        if p.get("waktu", "") <= batas:
            kirim("Pengingat", f"{p['teks']} (diminta untuk jam {p['waktu'][11:16].replace(':', '.')})",
                  tag="alarm_clock", prioritas=4)
        else:
            sisa.append(p)
    st["pengingat"] = sisa


# ================================================================ TAHAP 6 — data iPhone
def kejadian_data(st, data):
    hari = lifi.sekarang_wib().date().isoformat()
    langkah = angka(data.get("langkah"))
    teks_artis = str(data.get("artis", "") or "")
    artis = list(dict.fromkeys(a.strip() for a in re.split(r"[\n;]+", teks_artis) if a.strip()))[:25]  # tanpa duplikat
    iphone = {"tanggal": hari, "waktu": lifi.sekarang_wib().strftime("%Y-%m-%d %H:%M WIB")}
    if langkah is not None:
        iphone["langkah"] = langkah
        riwayat = st.setdefault("langkah_riwayat", {})
        riwayat[hari] = langkah
        for k in sorted(riwayat)[:-14]:
            riwayat.pop(k)
    iphone["artis"] = artis or st.get("iphone", {}).get("artis", [])
    st["iphone"] = iphone
    print(f"[info] data iPhone diterima: langkah={langkah}, {len(artis)} artis")


# ================================================================ TAHAP 7 — saran waktu kosong + musik
def daftar_band(st):
    band = list(st.get("musik_tambahan", [])) + lifi.artis_teratas(st)
    for b in ["FSTVLST", "Dongker", "Alkateri", "The Panturas"]:
        if b not in band:
            band.append(b)
    return band


def saran_waktu_kosong(st):
    sekarang = lifi.sekarang_wib()
    if st.get("mode") == "wanasari":
        return
    acara = lifi.aman("Google Kalender", acara_hari_ini, [])
    for mulai, selesai in lifi.slot_kosong(acara, sekarang.date(), 8, 18, 90):
        sudah_jalan = (sekarang - mulai).total_seconds() / 60
        sisa = (selesai - sekarang).total_seconds() / 60
        kunci = f"slot-{mulai:%Y%m%d%H%M}"
        if not (0 <= sudah_jalan <= 45 and sisa >= 75) or sudah(st, kunci):
            continue
        tandai(st, kunci)
        awal = datetime.combine(sekarang.date(), datetime.min.time(), lifi.WIB)
        ibadah = lifi.aman("Kalender Ibadah", lambda: lifi.ambil_acara_ics(lifi.IBADAH_ICS_URL, awal, awal + timedelta(days=1)), [])
        sholat = [f"{a['judul'].replace('🕌', '').strip()} {a['mulai']:%H.%M}" for a in ibadah
                  if a["judul"].startswith("🕌") and not a["seharian"] and sekarang <= a["mulai"] <= selesai]
        cuaca = [c for c in lifi.aman("Cuaca", lambda: lifi.ambil_cuaca(sekarang.date()), [])
                 if sekarang.hour - 1 <= c["jam"] <= selesai.hour]
        tugas = [t for t in lifi.aman("Tugas", lambda: lifi.ambil_tugas(sekarang.date()), [])
                 if t["sisa"] is None or t["sisa"] <= 7][:3]
        tempat = [t["nama"] for t in lifi.aman("Tempat", lifi.ambil_tempat, []) if t["jenis"] != "Minimarket"] \
            or sorted(TEMPAT_NONGKRONG)
        budget_tipis = [k for k, v in st.get("uang", {}).get("level", {}).items() if v >= 80]
        band = daftar_band(st)
        data = {"waktu_kosong": f"{mulai:%H.%M}–{selesai:%H.%M} (sisa ±{int(sisa // 60)} jam {int(sisa % 60)} menit)",
                "waktu_sholat_di_rentang_ini": sholat,
                "cuaca": [f"{c['jam']:02d}.00 {c['desc']}" for c in cuaca],
                "tugas": [{"tugas": t["nama"], "matkul": t["matkul"], "jenis": t["jenis"],
                           "deadline": lifi.kapan(t["sisa"]) if t["sisa"] is not None else "tanpa deadline"} for t in tugas],
                "tempat_favorit": tempat, "budget_kategori_menipis": budget_tipis,
                "band_dan_artis_yang_dia_suka": band}
        ai = ai_json("Ada waktu kosong sekarang. Sarankan cara memakainya: tugas mana yang dicicil (kalau ada), "
                     "boleh di tempat favorit mana (kecuali hujan atau budget makan/minum menipis -> sarankan di "
                     "pesantren/kampus saja), ingatkan sholat kalau ada di rentang itu, dan pilih SATU band/artis "
                     "dari daftar untuk menemani. Balas HANYA JSON: {\"notif\":\"1–2 kalimat, maks 30 kata\", "
                     "\"tempat\":\"nama persis dari tempat_favorit atau kosong\", \"artis\":\"nama persis dari daftar band\"}", data, kunci="waktu_kosong")
        artis = ai.get("artis") if ai.get("artis") in band else random.choice(band[:4])
        tempat_pilih = ai.get("tempat") if ai.get("tempat") in tempat else ""
        pesan = str(ai.get("notif", "")).strip()
        if not pesan:
            pesan = f"Ada waktu kosong sampai {selesai:%H.%M}."
            if tugas:
                pesan += f" Pas buat nyicil \"{tugas[0]['nama']}\" ({data['tugas'][0]['deadline']})."
            if sholat:
                pesan += f" Jangan lupa {sholat[0]}."
            pesan += f" Temenin pakai {artis} 🎧"
        aksi = [tombol_buka(f"▶️ Putar {artis}", url_putar(artis))]
        if tempat_pilih:
            aksi.append(tombol_buka(f"🗺️ {tempat_pilih}", url_peta(tempat_pilih)))
        if tugas:
            aksi.append(tombol_buka("📝 Buka tugas", url_notion(tugas[0]["id"])))
        kirim("Ada waktu kosong", pesan, tag="hourglass_flowing_sand", aksi=aksi)
        return


# ================================================================ TAHAP 7 — saran pulang Wanasari
def jendela_libur(hari, libur, agenda, n_hari=14):
    """Rentang hari bebas berturut-turut (akhir pekan + libur nasional + libur/minggu tenang akademik)."""
    def bebas(d):
        if d.weekday() >= 5 or d in libur:
            return True
        return any(a["mulai"] <= d <= a["selesai"] and any(k in a["kegiatan"].lower() for k in ("libur", "tenang", "cuti"))
                   for a in agenda)
    hasil, mulai = [], None
    for i in range(1, n_hari + 1):
        d = hari + timedelta(days=i)
        if bebas(d) and mulai is None:
            mulai = d
        if not bebas(d) and mulai is not None:
            hasil.append((mulai, d - timedelta(days=1)))
            mulai = None
    if mulai is not None:
        hasil.append((mulai, hari + timedelta(days=n_hari)))
    return hasil


def saran_pulang(st):
    sekarang = lifi.sekarang_wib()
    hari = sekarang.date()
    if not sudah_jam(sekarang, setelan("saran_pulang", "mulai", "16:00")) or st.get("mode") == "wanasari" or sudah(st, f"cek-pulang-{hari:%Y%m%d}"):
        return
    tandai(st, f"cek-pulang-{hari:%Y%m%d}")
    awal = datetime.combine(hari, datetime.min.time(), lifi.WIB)
    acara_libur = [a for a in lifi.aman("Kalender Ibadah", lambda: lifi.ambil_acara_ics(
        lifi.IBADAH_ICS_URL, awal, awal + timedelta(days=16)), []) if a["judul"].startswith(("🇮🇩", "🏖")) and a["seharian"]]
    libur = {a["mulai"]: a["judul"] for a in acara_libur}
    agenda = lifi.aman("Kalender Akademik", lifi.ambil_kalender_akademik, [])
    sudah_disarankan = st.setdefault("pulang_disarankan", [])
    for mulai, selesai in jendela_libur(hari, set(libur), agenda):
        panjang = (selesai - mulai).days + 1
        if panjang < 3 or not (2 <= (mulai - hari).days <= 10) or mulai.isoformat() in sudah_disarankan:
            continue
        sudah_disarankan.append(mulai.isoformat())
        del sudah_disarankan[:-10]
        alasan = [libur[d] for d in sorted(libur) if mulai <= d <= selesai]
        alasan += [a["kegiatan"] for a in agenda if a["mulai"] <= selesai and a["selesai"] >= mulai
                   and any(k in a["kegiatan"].lower() for k in ("libur", "tenang", "cuti"))]
        tugas = [t for t in lifi.aman("Tugas", lambda: lifi.ambil_tugas(hari), [])
                 if t["deadline"] and t["deadline"] <= selesai + timedelta(days=1)][:3]
        data = {"libur": f"{lifi.tgl_indo(mulai)} – {lifi.tgl_indo(selesai)} ({panjang} hari)",
                "mulai_dalam": f"{(mulai - hari).days} hari lagi", "alasan_libur": alasan or ["akhir pekan"],
                "tugas_yang_deadline_sebelum_atau_saat_libur": [{"tugas": t["nama"], "deadline": lifi.tgl_indo(t["deadline"])} for t in tugas]}
        ai = ai_json("Ada libur panjang mendatang. Sarankan raka pulang ke rumah Wanasari, plus persiapan "
                     "singkat (tugas yang sebaiknya dikelarin dulu kalau ada). Balas HANYA JSON: {\"notif\":\"1–2 kalimat, maks 30 kata\"}", data, kunci="saran_pulang")
        pesan = str(ai.get("notif", "")).strip() or (
            f"Ada libur {panjang} hari mulai {lifi.tgl_indo(mulai)}. Bisa jadi waktu untuk pulang ke Wanasari."
            + (f" Kelarin dulu \"{tugas[0]['nama']}\" ya." if tugas else ""))
        kirim(f"Libur {panjang} hari", pesan, tag="house", aksi=[tombol_buka("📅 Buka Kalender", "calshow://")])
        return
    # Kamis sore kini ditangani agent Li-Fi (cek agenda akhir pekan) bila agent menyala
    if not (nyala("agent") and nyala("cek_akhir_pekan")):
        saran_pulang_pekan(st, hari)


def saran_pulang_pekan(st, hari):
    """Kamis sore: kalau Sabtu–Minggu ini kosong di kalender (tanpa konser/acara), sarankan pulang ke Wanasari."""
    if hari.weekday() != 3 or not lifi.GCAL_ICS_URL:
        return
    sabtu = hari + timedelta(days=2)
    kunci = f"pulang-pekan-{sabtu:%Y%m%d}"
    if sudah(st, kunci):
        return
    awal = datetime.combine(sabtu, datetime.min.time(), lifi.WIB)
    acara = lifi.aman("Google Kalender", lambda: lifi.ambil_acara_ics(lifi.GCAL_ICS_URL, awal, awal + timedelta(days=2)), None)
    if acara is None or acara:  # kalender tidak terbaca (jangan menebak) atau akhir pekan sudah ada acara
        return
    tandai(st, kunci)
    ai = ai_json("Sabtu–Minggu ini kalendernya kosong (tidak ada konser/acara). Sarankan raka pulang ke rumah Wanasari "
                 "akhir pekan ini, santai, tanpa memaksa. Balas HANYA JSON: {\"notif\":\"1–2 kalimat, maks 30 kata\"}",
                 {"sabtu": lifi.tgl_indo(sabtu), "minggu": lifi.tgl_indo(sabtu + timedelta(days=1))}, kunci="saran_pulang")
    pesan = str(ai.get("notif", "")).strip() or "Sabtu–Minggu ini kalendermu kosong. Mau sekalian pulang ke Wanasari?"
    kirim("Akhir pekan kosong", pesan, tag="house", aksi=[tombol_buka("📅 Buka Kalender", "calshow://")])


# ================================================================ TAHAP 7 — pecah tugas yang ditunda
def pecah_tugas(st):
    sekarang = lifi.sekarang_wib()
    hari = sekarang.date()
    if not sudah_jam(sekarang, setelan("pecah_tugas", "mulai", "13:00")) or sudah(st, f"cek-tunda-{hari:%Y%m%d}"):
        return
    tandai(st, f"cek-tunda-{hari:%Y%m%d}")
    data = lifi.query_db(lifi.DB_TUGAS, {"property": "Status", "select": {"equals": "Belum Dikerjakan"}})
    tunda = st.setdefault("tunda", {})
    kandidat = []
    for p in data:
        dl = lifi.ke_tanggal(lifi.teks(p["properties"].get("Deadline")))
        if not dl:
            continue
        sisa = (dl - hari).days
        umur = (hari - datetime.fromisoformat(p["created_time"].replace("Z", "+00:00")).astimezone(lifi.WIB).date()).days
        if 0 <= sisa <= 5:
            tunda[p["id"]] = tunda.get(p["id"], 0) + 1  # sehari sekali: masih belum disentuh menjelang deadline
        if 0 <= sisa <= 3 and (tunda.get(p["id"], 0) >= 3 or umur >= 5) and p["id"] not in st.get("dipecah", []):
            kandidat.append((sisa, p))
    aktif = {p["id"] for p in data}
    st["tunda"] = {k: v for k, v in tunda.items() if k in aktif}
    if not kandidat:
        return
    sisa, p = min(kandidat, key=lambda x: x[0])
    st.setdefault("dipecah", []).append(p["id"])
    del st["dipecah"][:-30]
    nama = lifi.teks(p["properties"].get("Nama Tugas"))
    matkul = lifi.teks(p["properties"].get("Mata Kuliah"))
    ai = ai_json("Tugas ini dari tadi belum disentuh padahal deadline dekat. Pecah jadi 3 langkah kecil yang "
                 "bisa langsung dikerjakan (langkah pertama harus ringan, ≤25 menit). Balas HANYA JSON: "
                 "{\"notif\":\"maks 20 kata, menyemangati tanpa menghakimi\", \"langkah\":[\"maks 10 kata\", \"...\", \"...\"]}",
                 {"tugas": nama, "matkul": matkul, "jenis": lifi.teks(p["properties"].get("Jenis")), "deadline": lifi.kapan(sisa)}, kunci="pecah_tugas")
    langkah = [str(x) for x in ai.get("langkah", []) if str(x).strip()][:3] if isinstance(ai.get("langkah"), list) else []
    if not langkah:
        langkah = ["Buka soal & catat apa yang diminta (10 menit)", "Kumpulkan bahan / bikin kerangka",
                   "Kerjakan bagian paling gampang dulu"]
    pembuka = str(ai.get("notif", "")).strip() or f"\"{nama}\" tenggatnya {lifi.kapan(sisa)} dan belum dimulai. Bisa dicicil begini:"
    pesan = pembuka + "\n" + "\n".join(f"{i}. {l}" for i, l in enumerate(langkah, 1))
    kirim(f"Mulai dari yang kecil", pesan, tag="jigsaw",
          aksi=[tombol_buka("📂 Buka tugas", url_notion(p["id"])), lifi.tombol("✅ Udah selesai", aksi="selesai", id=p["id"])])


# ================================================================ KALENDER ISLAM
NAMA_BULAN_H = ["", "Muharram", "Safar", "Rabiul Awal", "Rabiul Akhir", "Jumadil Awal", "Jumadil Akhir", "Rajab",
                "Sya'ban", "Ramadan", "Syawal", "Dzulqa'dah", "Dzulhijjah"]
BULAN_ISTIMEWA = {1, 3, 7, 8, 9, 10, 11, 12}  # 4 bulan haram, Rabiul Awal, Sya'ban, Ramadan, Syawal
# (bulan, tanggal): (nama, perlu menunggu keputusan resmi?)
HARI_BESAR_H = {(1, 1): ("Tahun Baru Hijriah", False), (1, 10): ("Hari Asyura", False),
                (3, 12): ("Maulid Nabi Muhammad ﷺ", False), (7, 27): ("Isra Mi'raj", False),
                (8, 15): ("Nisfu Sya'ban", False), (9, 1): ("Awal Ramadan", True),
                (10, 1): ("Hari Raya Idul Fitri", True), (12, 9): ("Hari Arafah", False),
                (12, 10): ("Hari Raya Idul Adha", True)}
# S = sunnah berdalil, T = tradisi pesantren (disetujui raka)
AMALAN = {
    1: {"S": ["perbanyak puasa sunnah", "puasa Tasu'a (9) & Asyura (10)"],
        "T": ["doa akhir tahun & awal tahun", "santunan anak yatim di 10 Muharram"]},
    2: {"S": [], "T": ["Rebo Wekasan (doa tolak bala di Rabu terakhir Safar)"]},
    3: {"S": ["perbanyak shalawat"], "T": ["peringatan Maulid", "baca maulid (Barzanji / Diba' / Simtud Durar)"]},
    4: {"S": [], "T": []}, 5: {"S": [], "T": []}, 6: {"S": [], "T": []},
    7: {"S": ["bulan haram: perbanyak amal & jauhi maksiat"],
        "T": ["doa \"Allahumma barik lana fi Rajab wa Sya'ban\"", "peringatan Isra Mi'raj"]},
    8: {"S": ["perbanyak puasa", "qadha utang puasa sebelum Ramadan"],
        "T": ["malam Nisfu Sya'ban: Yasin 3× & doa nisfu"]},
    9: {"S": ["puasa Ramadan", "tarawih", "tadarus", "i'tikaf 10 malam terakhir", "zakat fitrah"], "T": []},
    10: {"S": ["puasa 6 hari Syawal"], "T": ["halal bihalal"]},
    11: {"S": ["bulan haram: perbanyak amal"], "T": []},
    12: {"S": ["amal saleh di 10 hari pertama", "puasa Arafah (9)", "qurban", "takbir",
               "tidak berpuasa di hari tasyrik (11–13)"], "T": ["puasa Tarwiyah (8)", "doa akhir tahun"]},
}
GAYA_ISLAM = ("Gaya: hangat dan wajar khas santri, tidak menggurui, tanpa slang. "
              " JANGAN mengarang dalil, hadis, nomor hadis, atau keutamaan yang tidak ada di data. "
              "Amalan hanya dari daftar; amalan T sebut sebagai tradisi pesantren/ulama.")


def nomor_bulan(nama):
    t = re.sub(r"[^a-z0-9]", "", nama.lower())
    m = re.search(r"bulan(\d+)", t)
    if m:
        return int(m.group(1))
    kunci = [("muharram", 1), ("muharam", 1), ("safar", 2), ("shafar", 2), ("rabiulawal", 3), ("rabiulawwal", 3),
             ("rabiulula", 3), ("rabiulakhir", 4), ("rabiultsani", 4), ("rabiulthani", 4), ("jumadilawal", 5),
             ("jumadalula", 5), ("jumadilula", 5), ("jumadilakhir", 6), ("jumadaltsaniyah", 6), ("jumadilakhirah", 6),
             ("rajab", 7), ("syaban", 8), ("shaban", 8), ("ramadan", 9), ("ramadhan", 9), ("syawal", 10),
             ("shawwal", 10), ("dzulqadah", 11), ("dzulkaidah", 11), ("zulkaidah", 11), ("dhulqadah", 11),
             ("dzulhijjah", 12), ("zulhijah", 12), ("dhulhijjah", 12), ("dzulhijah", 12)]
    for k, n in kunci:
        if k in t:
            return n
    return None


def peta_hijriah(hari_awal, n_hari=62):
    """{tanggal: (hari, bulan, tahun)} dari event 📅 Kalender Ibadah (hasil hisab, perkiraan)."""
    awal = datetime.combine(hari_awal, datetime.min.time(), lifi.WIB)
    peta = {}
    for a in lifi.ambil_acara_ics(lifi.IBADAH_ICS_URL, awal, awal + timedelta(days=n_hari)):
        m = re.match(r"📅\s*(\d+)\s+(.+?)\s+(\d{4})\s*H", a["judul"])
        if m and a["seharian"]:
            tgl = a["mulai"] if not isinstance(a["mulai"], datetime) else a["mulai"].date()
            peta[tgl] = (int(m.group(1)), nomor_bulan(m.group(2)), int(m.group(3)))
    # lengkapi nomor bulan yang tidak terbaca dari urutan tanggal (tanggal 1 = bulan berikutnya)
    tgl_urut = sorted(peta)
    for i, t in enumerate(tgl_urut):
        d, b, y = peta[t]
        if b is None and i > 0 and peta[tgl_urut[i - 1]][1]:
            pb = peta[tgl_urut[i - 1]][1]
            peta[t] = (d, pb % 12 + 1 if d == 1 else pb, y)
    return {t: v for t, v in peta.items() if v[1]}


def awal_bulan(peta):
    """{tanggal: (bulan, tahun)} untuk hari pertama setiap bulan Hijriah = hari ketika nama bulan berganti.
    (Sumber data kadang melompati tanggal 1, jadi tidak bergantung pada angka tanggal.)"""
    hasil, sebelum = {}, None
    for t in sorted(peta):
        d, b, y = peta[t]
        if sebelum is not None and b != sebelum and (t - timedelta(days=1)) in peta:
            hasil[t] = (b, y)
        sebelum = b
    return hasil


def daftar_bulan_hijriah(peta):
    """Rentang tanggal Masehi tiap bulan Hijriah yang terlihat (untuk rutinitas)."""
    awal = awal_bulan(peta)
    rentang = {}
    for t in sorted(peta):
        d, b, y = peta[t]
        r = rentang.setdefault((y, b), {"bulan": f"{NAMA_BULAN_H[b]} {y} H", "mulai": None, "sampai": t, "tebak": t - timedelta(days=d - 1)})
        r["sampai"] = t
        if t in awal:
            r["mulai"] = t
    out, kunci = [], list(rentang)
    for i, k in enumerate(kunci):
        r = rentang[k]
        mulai = r["mulai"] or r["tebak"]
        if i + 1 < len(kunci):
            sampai, perkiraan = r["sampai"], False
        else:
            sampai, perkiraan = mulai + timedelta(days=29), True
        out.append({"bulan": r["bulan"], "mulai": mulai.isoformat(), "sampai": sampai.isoformat() + (" (perkiraan)" if perkiraan else "")})
    return out


def alasan_puasa(tgl, h):
    d, m, _ = h
    if m == 9 or (m, d) == (10, 1) or (m == 12 and 10 <= d <= 13):
        return []  # Ramadan (wajib), hari raya, hari tasyrik
    r = []
    khusus = {(1, 9): "Puasa Tasu'a", (1, 10): "Puasa Asyura", (12, 8): "Puasa Tarwiyah", (12, 9): "Puasa Arafah",
              (10, 2): "mulai Puasa 6 hari Syawal"}
    if (m, d) in khusus:
        r.append(khusus[(m, d)])
    if 13 <= d <= 15:
        r.append("Puasa Ayyamul Bidh")
    if tgl.weekday() == 0:
        r.append("Puasa Senin")
    if tgl.weekday() == 3:
        r.append("Puasa Kamis")
    return r


def kirim_islam(jenis, data, judul_cadangan, pesan_cadangan, tag):
    ai = ai_json(f"Tulis notifikasi pengingat Islam ({jenis}) untuk raka. {GAYA_ISLAM} "
                 "Balas HANYA JSON: {\"judul\":\"maks 4 kata, tanpa emoji, tanpa kata Li-Fi\", "
                 "\"notif\":\"1–2 kalimat, maks 40 kata\"}", data, kunci="kalender_islam")
    judul = str(ai.get("judul", "")).replace("Li-Fi", "").strip(" ·-:") or judul_cadangan
    kirim(judul, str(ai.get("notif", "")).strip() or pesan_cadangan, tag=tag)


def teks_amalan(b):
    a = AMALAN.get(b, {"S": [], "T": []})
    bagian = a["S"] + [f"{x} (tradisi)" for x in a["T"]]
    return ", ".join(bagian) if bagian else "jaga puasa Senin-Kamis & Ayyamul Bidh"


def kalender_islam(st):
    sekarang = lifi.sekarang_wib()
    hari = sekarang.date()
    pagi = sudah_jam(sekarang, setelan("kalender_islam", "pagi", "07:00")) and not sudah(st, f"islam-pagi-{hari:%Y%m%d}")
    sore = sudah_jam(sekarang, setelan("kalender_islam", "sore", "16:00")) and not sudah(st, f"islam-sore-{hari:%Y%m%d}")
    if not (pagi or sore):
        return
    peta = peta_hijriah(hari - timedelta(days=1))
    if hari not in peta:
        print("[info] kalender Islam: tanggal Hijriah hari ini tidak ditemukan")
        return
    h_ini = peta[hari]

    if pagi:  # ucapan di hari H
        tandai(st, f"islam-pagi-{hari:%Y%m%d}")
        if hari in awal_bulan(peta) and h_ini[0] != 1:
            h_ini = (1, h_ini[1], h_ini[2])
        if (h_ini[1], h_ini[0]) in HARI_BESAR_H:
            nama, resmi = HARI_BESAR_H[(h_ini[1], h_ini[0])]
            kirim_islam("ucapan hari H", {"hari_ini": nama, "tanggal_hijriah": f"{h_ini[0]} {NAMA_BULAN_H[h_ini[1]]} {h_ini[2]} H",
                                          "catatan": "tanggal hasil hisab, ikuti keputusan resmi" if resmi else ""},
                        nama, f"Hari ini {nama}. Semoga berkah.", "star")

    if sore:
        tandai(st, f"islam-sore-{hari:%Y%m%d}")
        awal = awal_bulan(peta)
        # 1) hitung mundur hari besar (H-7 & H-1)
        for t, h in sorted(peta.items()):
            sisa = (t - hari).days
            if t in awal and h[0] != 1:  # tanggal 1 yang terlompati di data
                h = (1, h[1], h[2])
            if sisa in (7, 1) and (h[1], h[0]) in HARI_BESAR_H:
                nama, resmi = HARI_BESAR_H[(h[1], h[0])]
                kirim_islam("hitung mundur hari besar",
                            {"hari_besar": nama, "sisa_hari": sisa, "tanggal": lifi.tgl_indo(t),
                             "amalan_bulan_ini": teks_amalan(h[1]),
                             "catatan": "tanggal hasil hisab; bisa bergeser, tunggu sidang isbat/ikhbar NU" if resmi else ""},
                            nama, (f"Besok {nama}." if sisa == 1 else f"{sisa} hari lagi {nama}."),
                            "star")
        # 2) bulan baru Hijriah (H-7 & H-1)
        for t, (b, y) in sorted(awal.items()):
            sisa = (t - hari).days
            if sisa in (7, 1):
                h = (1, b, y)
                kirim_islam("menyambut bulan Hijriah baru",
                            {"bulan_baru": f"{NAMA_BULAN_H[h[1]]} {h[2]} H", "mulai": lifi.tgl_indo(t), "sisa_hari": sisa,
                             "amalan_sunnah": AMALAN[h[1]]["S"], "amalan_tradisi_pesantren": AMALAN[h[1]]["T"],
                             "ajak": "siapkan rutinitas baru (bisa dikirim lewat Bilang ke Li-Fi)"},
                            f"Menuju {NAMA_BULAN_H[h[1]]}",
                            (f"Besok 1 {NAMA_BULAN_H[h[1]]}!" if sisa == 1 else f"Seminggu lagi masuk {NAMA_BULAN_H[h[1]]}.")
                            + f" Yuk siapin rutinitas: {teks_amalan(h[1])}.", "crescent_moon")
        # 3) puasa sunnah besok
        besok = hari + timedelta(days=1)
        if besok in peta:
            h_besok = (1,) + peta[besok][1:] if besok in awal else peta[besok]
            alasan = alasan_puasa(besok, h_besok)
            if alasan:
                kirim_islam("pengingat puasa sunnah besok", {"besok": lifi.tgl_indo(besok), "puasa": alasan},
                            "Besok puasa", f"Besok {' & '.join(alasan)}. Niat dan sahur malam ini.",
                            "crescent_moon")
        # 4) pengingat mingguan bulan istimewa (tiap Kamis)
        if hari.weekday() == 3 and h_ini[1] in BULAN_ISTIMEWA:
            kirim_islam("pengingat mingguan bulan istimewa",
                        {"bulan_sekarang": f"{NAMA_BULAN_H[h_ini[1]]} {h_ini[2]} H", "tanggal_hijriah": h_ini[0],
                         "amalan_sunnah": AMALAN[h_ini[1]]["S"], "amalan_tradisi_pesantren": AMALAN[h_ini[1]]["T"],
                         "momen": "Kamis sore, menyambut malam Jumat"},
                        f"Kamis di {NAMA_BULAN_H[h_ini[1]]}",
                        f"Masih di bulan {NAMA_BULAN_H[h_ini[1]]} nih. Gaskeun: {teks_amalan(h_ini[1])}. "
                        "Malam Jumat jangan lupa Yasin & shalawat ya 🤲", "mosque")


# ================================================================ BERITA
TOPIK_BERITA = [
    ("band", '"FSTVLST" OR "Dongker" OR "Alkateri" OR "The Panturas"'),
    ("konser", 'konser Jogja OR "gigs Jogja" OR "konser Yogyakarta" OR "festival musik Jogja"'),
]
BAND = ["FSTVLST", "Dongker", "Alkateri", "The Panturas"]


def daftar_band_berita():
    band = setelan("berita", "band", BAND)
    band = [str(b).strip().replace('"', "") for b in band if str(b).strip()] if isinstance(band, list) else []
    return band or BAND


def ambil_berita(kueri):
    url = ("https://news.google.com/rss/search?" + urllib.parse.urlencode(
        {"q": kueri + " when:1d", "hl": "id", "gl": "ID", "ceid": "ID:id"}))
    hasil = []
    for item in ambil_xml(url).iter("item"):
        judul = (item.findtext("title") or "").strip()
        sumber = (item.findtext("source") or "").strip()
        if sumber and judul.endswith(" - " + sumber):
            judul = judul[: -len(sumber) - 3]
        hasil.append({"judul": judul, "sumber": sumber, "link": (item.findtext("link") or "").strip()})
    return hasil[:15]


def kunci_berita(b):
    return re.sub(r"[^a-z0-9]", "", b["judul"].lower())[:80]


def sumber_singkat(s):
    """'detikcom' / 'MetroTVNews.com' -> 'detikcom' / 'MetroTVNews' (tanpa .com/.id)"""
    return re.sub(r"\.(com|co\.id|id|net|org)$", "", (s or "").strip(), flags=re.I)


def cek_berita(st):
    """Kabar musik saja: berita band favorit (selalu) dan info konser/gigs di Jogja yang cocok seleranya."""
    baru, lihat = [], st.get("berita_lihat")
    awal = lihat is None
    lihat = set(lihat or [])
    berhasil = 0
    band = daftar_band_berita()
    topik_berita = [("band", " OR ".join(f'"{b}"' for b in band)), TOPIK_BERITA[1]]
    for topik, kueri in topik_berita:
        hasil = lifi.aman(f"berita {topik}", lambda q=kueri: ambil_berita(q), None)
        berhasil += hasil is not None
        for b in hasil or []:
            k_ = kunci_berita(b)
            if k_ and k_ not in lihat:
                lihat.add(k_)
                b["topik"] = topik
                baru.append(b)
    if awal and not berhasil:  # internet bermasalah saat pertama kali: jangan anggap sudah siap
        return
    st["berita_lihat"] = list(lihat)[-500:]
    if awal:  # pemakaian pertama: anggap semua berita lama sudah dibaca, supaya tidak banjir notifikasi
        print(f"[info] berita: inisialisasi {len(baru)} berita")
        return
    # berita band hanya kalau judulnya benar-benar menyebut band favorit
    baru = [b for b in baru if b["topik"] == "konser" or any(x.lower() in b["judul"].lower() for x in band)]
    # satu kejadian = satu notifikasi: buang yang jelas mirip dengan kabar yang sudah pernah dikirim
    terkirim = berita_terkirim(st)
    baru = [b for b in baru if not any(mirip(b["judul"], t["judul"] + " " + t["isi"]) for t in terkirim)]
    if not baru:
        return
    daftar = [{"no": i, "topik": b["topik"], "judul": b["judul"], "sumber": sumber_singkat(b["sumber"])} for i, b in enumerate(baru)]
    ai = ai_json(
        f"Ini berita musik baru. Dia suka band indie/skena lokal ({', '.join(band)}) dan nonton gigs di Jogja. "
        "sudah_dikabarkan = notifikasi yang SUDAH dia terima. ATURAN: satu kejadian hanya boleh dikabarkan SEKALI. Buang berita "
        "yang membahas kejadian yang sama dengan sudah_dikabarkan (walau judul/sumbernya beda, termasuk lanjutan/klarifikasi kejadian "
        "itu). Berita band favorit yang kejadiannya baru selalu dipilih. Dari info konser, pilih HANYA konser/gigs/festival musik di "
        "Jogja yang kemungkinan cocok seleranya; abaikan non-musik, olahraga, gosip, atau yang bukan di Jogja. Kelompokkan berita "
        "yang membahas kejadian yang sama jadi SATU notifikasi. Tiap notifikasi: judul = pokok kabarnya (maks 6 kata), isi = 1–2 "
        "kalimat MAKS 35 kata dengan bahasa sendiri, tanpa menyebut sumber. Kalau tidak ada kejadian baru, notif kosong. "
        "Balas HANYA JSON: {\"notif\":[{\"pilih\":[0,2], \"judul\":\"...\", \"isi\":\"...\"}]}",
        {"berita": daftar, "sudah_dikabarkan": [{"judul": t["judul"], "isi": t["isi"]} for t in terkirim]})
    notif = ai.get("notif") if isinstance(ai.get("notif"), list) else None
    if notif is None:  # AI gagal: tahan semuanya untuk pengecekan berikutnya, jangan kirim mentah (bisa dobel)
        tahan = {kunci_berita(b) for b in baru}
        st["berita_lihat"] = [x for x in st["berita_lihat"] if x not in tahan]
        return
    dipakai = set()
    for n in notif:
        pilih = [i for i in (n.get("pilih") or []) if isinstance(i, int) and 0 <= i < len(baru) and i not in dipakai] if isinstance(n, dict) else []
        judul = str(n.get("judul", "")).replace("Li-Fi", "").strip(" ·-:") if isinstance(n, dict) else ""
        isi = str(n.get("isi", "")).strip() if isinstance(n, dict) else ""
        if not (pilih and judul and isi):
            continue
        dipakai.update(pilih)
        terpilih = [baru[i] for i in pilih]
        sumber = list(dict.fromkeys(sumber_singkat(b["sumber"]) for b in terpilih if b["sumber"]))
        aksi = [tombol_buka(f"Baca di {sumber_singkat(b['sumber']) or 'sumber'}"[:40], b["link"]) for b in terpilih if b["link"]][:3]
        kirim(judul, isi + (" — " + ", ".join(sumber) if sumber else ""), tag="musical_note", aksi=aksi)
        terkirim.append({"judul": judul, "isi": isi, "waktu": lifi.sekarang_wib().isoformat(timespec="minutes")})
    st["berita_terkirim"] = terkirim[-40:]


def berita_terkirim(st):
    """Kabar yang sudah dikirim 14 hari terakhir (judul + isi notifikasi), untuk mencegah kejadian yang sama dikabarkan ulang."""
    batas = (lifi.sekarang_wib() - timedelta(days=14)).isoformat()
    return [t for t in st.get("berita_terkirim", []) if isinstance(t, dict) and t.get("waktu", "") >= batas]


def mirip(a, b, ambang=0.5):
    """Kemiripan kata (abaikan kata pendek): porsi kata judul a yang juga muncul di b."""
    kata = lambda x: {w for w in re.findall(r"[a-z0-9]+", x.lower()) if len(w) > 3}
    ka, kb = kata(a), kata(b)
    return bool(ka) and len(ka & kb) / len(ka) >= ambang


# ================================================================ RUTINITAS (kalender "Rutinitas")
HARI_RRULE = {"senin": "MO", "selasa": "TU", "rabu": "WE", "kamis": "TH", "jumat": "FR", "jum'at": "FR",
              "sabtu": "SA", "minggu": "SU", "ahad": "SU"}


def id_kalender_rutin():
    return os.environ.get("GCAL_RUTIN_ID", "").strip()


def norm_jam(s):
    m = re.match(r"^(\d{1,2})[:.](\d{2})$", str(s or "").strip())
    return f"{int(m.group(1)):02d}:{m.group(2)}" if m and int(m.group(1)) < 24 and int(m.group(2)) < 60 else None


def norm_hari(h):
    if isinstance(h, str) and h.strip().lower() in ("setiap hari", "tiap hari", "harian", "daily"):
        return "setiap hari"
    daftar = h if isinstance(h, list) else re.split(r"[,&/]| dan ", str(h or ""))
    kode = [HARI_RRULE[x.strip().lower()] for x in daftar if x.strip().lower() in HARI_RRULE]
    return sorted(set(kode), key=list(HARI_RRULE.values()).index) if kode else None


def teks_hari(h):
    if h == "setiap hari":
        return "tiap hari"
    nama = {v: k.capitalize() for k, v in reversed(list(HARI_RRULE.items()))}
    return ", ".join(nama[x] for x in h)


def rapikan_draf(a):
    """Validasi rencana dari AI. Mengembalikan (draf, masalah)."""
    mulai, sampai = tanggal_valid(a.get("mulai")), tanggal_valid(a.get("sampai"))
    if not (mulai and sampai) or sampai < mulai or (sampai - mulai).days > 120:
        return None, "rentang tanggalnya belum jelas (mulai–sampai, maks 4 bulan)"
    acara, masalah = [], []
    for x in a.get("acara", []) if isinstance(a.get("acara"), list) else []:
        judul, hari, jm, js = str(x.get("judul", "")).strip()[:80], norm_hari(x.get("hari")), norm_jam(x.get("jam_mulai")), norm_jam(x.get("jam_selesai"))
        if not (judul and hari and jm):
            masalah.append(judul or "?")
            continue
        if not js or js <= jm:
            js = (datetime.strptime(jm, "%H:%M") + timedelta(minutes=30)).strftime("%H:%M")
        acara.append({"judul": judul, "hari": hari, "jam_mulai": jm, "jam_selesai": js})
    if not acara:
        return None, "belum ada kegiatan yang lengkap (nama, hari, jam)"
    return {"nama": str(a.get("nama", "Rutinitas")).strip()[:60] or "Rutinitas", "mulai": mulai.isoformat(),
            "sampai": sampai.isoformat(), "acara": acara, "dibuat": lifi.sekarang_wib().isoformat(timespec="minutes")}, \
        (f"belum lengkap: {', '.join(masalah)}" if masalah else "")


def teks_draf(d):
    m, s = date_iso(d["mulai"]), date_iso(d["sampai"])
    baris = [f"Ini rencana {d['nama']} ({m.day} {lifi.BULAN[m.month][:3]} – {s.day} {lifi.BULAN[s.month][:3]}):"]
    baris += [f"{i}. {x['judul']}, {teks_hari(x['hari'])} {x['jam_mulai'].replace(':', '.')}–{x['jam_selesai'].replace(':', '.')}"
              for i, x in enumerate(d["acara"], 1)]
    baris.append("Udah pas? Balas \"oke\" lewat Bilang ke Li-Fi, atau tulis yang mau diubah.")
    return "\n".join(baris)


def date_iso(s):
    return datetime.strptime(s[:10], "%Y-%m-%d").date()


def badan_acara(x, mulai, sampai, nama):
    tgl = mulai
    if x["hari"] != "setiap hari":  # mulai dari hari pertama yang cocok
        while ["MO", "TU", "WE", "TH", "FR", "SA", "SU"][tgl.weekday()] not in x["hari"]:
            tgl += timedelta(days=1)
    jm, js = (datetime.strptime(x[k], "%H:%M").time() for k in ("jam_mulai", "jam_selesai"))
    awal = datetime.combine(tgl, jm, lifi.WIB)
    akhir = datetime.combine(tgl, js, lifi.WIB)
    sampai_utc = datetime.combine(sampai, datetime.max.time().replace(microsecond=0), lifi.WIB).astimezone(timezone.utc)
    aturan = "FREQ=DAILY" if x["hari"] == "setiap hari" else "FREQ=WEEKLY;BYDAY=" + ",".join(x["hari"])
    return {"summary": x["judul"], "description": f"{nama}. Dibuat otomatis oleh Li-Fi.",
            "start": {"dateTime": awal.isoformat(), "timeZone": "Asia/Jakarta"},
            "end": {"dateTime": akhir.isoformat(), "timeZone": "Asia/Jakarta"},
            "recurrence": [f"RRULE:{aturan};UNTIL={sampai_utc:%Y%m%dT%H%M%SZ}"]}


def kalender_rutin_siap():
    cal = id_kalender_rutin()
    if not cal or not os.environ.get("GOOGLE_SA_JSON", "").strip():
        return None, "Kalender \"Rutinitas\" belum disambungkan ke Li-Fi, jadi belum bisa aku buat. Cek panduan bagian Rutinitas ya."
    if cal == id_kalender():
        return None, "Demi keamanan, rutinitas harus di kalender terpisah (bukan kalender kuliah)."
    return urllib.parse.quote(cal, safe=""), ""


def rutinitas_buat(st):
    d = st.get("rutinitas_draf")
    if not d:
        return "Belum ada rencana rutinitas yang nunggu persetujuan. Kirim dulu rutinitasnya ya."
    cal, salah = kalender_rutin_siap()
    if not cal:
        return salah
    token = token_google()
    mulai, sampai = date_iso(d["mulai"]), date_iso(d["sampai"])
    dibuat = []
    for x in d["acara"]:
        ev = gcal(token, "POST", f"/calendars/{cal}/events", badan_acara(x, mulai, sampai, d["nama"]))
        st.setdefault("rutinitas", []).append({**x, "id": ev.get("id", ""), "nama": d["nama"], "mulai": d["mulai"], "sampai": d["sampai"]})
        dibuat.append(x["judul"])
    st.pop("rutinitas_draf", None)
    return f"Gaskeun! {d['nama']} ({len(dibuat)} kegiatan) udah masuk kalender Rutinitas: {', '.join(dibuat)} 📅"


def cari_rutin(st, judul):
    judul = str(judul or "").strip().lower()
    aktif = st.get("rutinitas", [])
    cocok = [r for r in aktif if r["judul"].lower() == judul] or [r for r in aktif if judul and judul in r["judul"].lower()]
    return cocok[0] if len(cocok) == 1 else None, len(cocok)


def rutinitas_ubah(st, a):
    r, n = cari_rutin(st, a.get("judul"))
    if not r:
        return f"Rutinitas \"{a.get('judul', '')}\" " + ("ada lebih dari satu, sebut nama persisnya ya." if n else "nggak ketemu.")
    cal, salah = kalender_rutin_siap()
    if not cal:
        return salah
    baru = dict(r)
    if norm_jam(a.get("jam_mulai")):
        durasi = datetime.strptime(r["jam_selesai"], "%H:%M") - datetime.strptime(r["jam_mulai"], "%H:%M")
        baru["jam_mulai"] = norm_jam(a["jam_mulai"])
        baru["jam_selesai"] = norm_jam(a.get("jam_selesai")) or (datetime.strptime(baru["jam_mulai"], "%H:%M") + durasi).strftime("%H:%M")
    elif norm_jam(a.get("jam_selesai")):
        baru["jam_selesai"] = norm_jam(a["jam_selesai"])
    if a.get("hari") and norm_hari(a["hari"]):
        baru["hari"] = norm_hari(a["hari"])
    badan = badan_acara(baru, date_iso(r["mulai"]), date_iso(r["sampai"]), r["nama"])
    gcal(token_google(), "PATCH", f"/calendars/{cal}/events/{urllib.parse.quote(r['id'], safe='')}",
         {k: badan[k] for k in ("start", "end", "recurrence")})
    r.update({k: baru[k] for k in ("jam_mulai", "jam_selesai", "hari")})
    return (f"Sip, {r['judul']} sekarang {teks_hari(r['hari'])} "
            f"{r['jam_mulai'].replace(':', '.')}–{r['jam_selesai'].replace(':', '.')} ✅")


def rutinitas_hapus(st, a):
    r, n = cari_rutin(st, a.get("judul"))
    if not r:
        return f"Rutinitas \"{a.get('judul', '')}\" " + ("ada lebih dari satu, sebut nama persisnya ya." if n else "nggak ketemu.")
    cal, salah = kalender_rutin_siap()
    if not cal:
        return salah
    req = urllib.request.Request(f"{GCAL_API}/calendars/{cal}/events/{urllib.parse.quote(r['id'], safe='')}",
                                 method="DELETE", headers={"Authorization": "Bearer " + token_google()})
    try:
        urllib.request.urlopen(req, timeout=30).close()
    except urllib.error.HTTPError as e:
        if e.code not in (404, 410):  # sudah dihapus manual -> cukup lupakan
            raise
    st["rutinitas"] = [x for x in st.get("rutinitas", []) if x is not r]
    return f"Oke, rutinitas {r['judul']} udah aku hapus dari kalender Rutinitas."


# ================================================================ patroli tiap 30 menit
def patroli(st):
    # Pengingat pribadi kini dikirim langsung oleh aplikasi Li-Fi (tab Pengingat); yang dimatikan di aplikasi dilewati.
    for kunci, nama, fungsi in [("cek_kuliah", "cek kuliah", cek_kuliah), ("radar_hujan", "radar hujan", radar_hujan),
                                ("penjaga_uang", "penjaga uang", penjaga_uang), ("waktu_kosong", "waktu kosong", saran_waktu_kosong),
                                ("saran_pulang", "saran pulang", saran_pulang), ("pecah_tugas", "pecah tugas", pecah_tugas),
                                ("kalender_islam", "kalender Islam", kalender_islam), ("berita", "berita", cek_berita)]:
        if not nyala(kunci):
            print(f"[info] {nama}: dimatikan di aplikasi")
            continue
        if kunci == "penjaga_uang" and nyala("agent") and nyala("penjaga_keuangan"):
            print("[info] penjaga uang: digantikan agent penjaga keuangan")
            continue
        if kunci == "pecah_tugas" and nyala("agent") and nyala("pengawal_tugas"):
            print("[info] pecah tugas: digantikan agent pengawal tugas")
            continue
        lifi.aman(nama, lambda f=fungsi: f(st), None)
    rapikan_status(st)


def main(payload_teks):
    try:
        data = json.loads(payload_teks or "{}") or {}
    except json.JSONDecodeError:
        data = {}
    if not isinstance(data, dict):
        data = {}
    data = {k: v for k, v in data.items() if v not in (None, "")} if data else {}
    # format dari Shortcut 'Lapor Lokasi': {"teks": "tiba Kampus" | "posisi", "lat": ..., "lon": ...}
    if "teks" in data and "jenis" not in data:
        teks_ = str(data["teks"]).strip()
        if teks_.lower() == "posisi":
            data["jenis"] = "posisi"
        else:
            arah, tempat = baca_teks_lokasi(teks_)
            data.update({"jenis": "lokasi", "arah": arah, "tempat": tempat})
    jenis = data.get("jenis", "patroli")
    st = baca_status()
    print(f"[info] kejadian: { {k: v for k, v in data.items() if k not in ('lat', 'lon')} }")  # koordinat tidak ditulis ke log
    KONFIG.update(kabar.konfig_jadwal())
    if jenis == "lokasi" and data.get("tempat") == "Rumah Wanasari" and str(data.get("arah")).lower() == "tiba" and nyala("mode_wanasari"):
        # tiba di rumah Wanasari -> langsung aktifkan mode Wanasari (tanpa bertanya)
        catat_lokasi(st, "Rumah Wanasari", "tiba")
        if st.get("mode") != "wanasari":
            kejadian_mode(st, "wanasari", data.get("lat"), data.get("lon"))
    elif jenis == "lokasi":
        if data.get("lat") and data.get("lon"):  # koordinat ikut dikirim -> sekalian cek mode Jogja/Wanasari
            kejadian_posisi(st, data.get("lat"), data.get("lon"))
        kejadian_lokasi(st, str(data.get("arah", "")).lower(), str(data.get("tempat", "")).strip())
    elif jenis == "posisi":
        kejadian_posisi(st, data.get("lat"), data.get("lon"))
    elif jenis == "mode":
        kejadian_mode(st, data.get("nilai"), data.get("lat"), data.get("lon"))
    elif jenis == "kuliah":
        kejadian_kuliah(st, data.get("status"), data.get("acara", "kuliah"))
    elif jenis == "bilang":
        kejadian_bilang(st, data.get("teks"))
    elif jenis == "data":
        kejadian_data(st, data)
    else:
        patroli(st)
    tulis_status(st)


if __name__ == "__main__":
    main(os.environ.get("PAYLOAD", sys.argv[1] if len(sys.argv) > 1 else ""))
