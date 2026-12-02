import calendar, json, os, sys, urllib.request
from datetime import date, datetime, timedelta, timezone

DATABASE_ID = os.environ.get("NOTION_DB_TAGIHAN", "").strip()  # Daftar Tagihan
BULAN_KE_DEPAN = 3
NOTION_TOKEN = os.environ["NOTION_TOKEN"]
UJI_COBA = os.environ.get("UJI_COBA", "false").lower() == "true"
NAMA_BULAN = ["", "Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli",
              "Agustus", "September", "Oktober", "November", "Desember"]


def notion(method, path, body=None):
    req = urllib.request.Request(
        "https://api.notion.com/v1" + path, method=method,
        data=json.dumps(body).encode() if body is not None else None,
        headers={"Authorization": "Bearer " + NOTION_TOKEN,
                 "Notion-Version": "2022-06-28",
                 "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        print("Notion error:", e.code, e.read().decode(), file=sys.stderr)
        raise


def ambil_tagihan_bulanan():
    hasil, cursor = [], None
    while True:
        body = {"filter": {"property": "Berulang", "select": {"equals": "Tiap Bulan"}},
                "page_size": 100}
        if cursor:
            body["start_cursor"] = cursor
        data = notion("POST", f"/databases/{DATABASE_ID}/query", body)
        hasil += data["results"]
        if not data.get("has_more"):
            return hasil
        cursor = data["next_cursor"]


def nama(page):
    return "".join(t["plain_text"] for t in page["properties"]["Nama Tagihan"]["title"]).strip()


def jatuh_tempo(page):
    d = page["properties"]["Jatuh Tempo"]["date"]
    return date.fromisoformat(d["start"][:10]) if d else None


def tambah_bulan(tahun, bulan, n):
    total = tahun * 12 + (bulan - 1) + n
    return total // 12, total % 12 + 1


def tanggal_aman(tahun, bulan, hari):
    return date(tahun, bulan, min(hari, calendar.monthrange(tahun, bulan)[1]))


def salin_properti(contoh, tanggal):
    p = contoh["properties"]
    baru = {"Nama Tagihan": {"title": [{"text": {"content": nama(contoh)}}]},
            "Jatuh Tempo": {"date": {"start": tanggal.isoformat()}},
            "Berulang": {"select": {"name": "Tiap Bulan"}},
            "Lunas": {"checkbox": False}}
    if p["Jumlah"]["number"] is not None:
        baru["Jumlah"] = {"number": p["Jumlah"]["number"]}
    for kolom in ("Jenis", "Prioritas"):
        if p[kolom]["select"]:
            baru[kolom] = {"select": {"name": p[kolom]["select"]["name"]}}
    if p["Dibayar Dari"]["relation"]:
        baru["Dibayar Dari"] = {"relation": [{"id": r["id"]} for r in p["Dibayar Dari"]["relation"]]}
    return baru


def kirim_notifikasi(judul, pesan):
    import kabar
    kabar.kirim(judul, pesan, tag="receipt")


def rupiah(n):
    return "Rp" + f"{int(n or 0):,}".replace(",", ".")


def main():
    hari_ini = datetime.now(timezone(timedelta(hours=7))).date()
    per_nama = {}
    for page in ambil_tagihan_bulanan():
        if jatuh_tempo(page):
            per_nama.setdefault(nama(page).lower(), []).append(page)

    dibuat = []
    for daftar in per_nama.values():
        contoh = max(daftar, key=jatuh_tempo)
        sudah_ada = {(jatuh_tempo(p).year, jatuh_tempo(p).month) for p in daftar}
        hari = jatuh_tempo(contoh).day
        for n in range(BULAN_KE_DEPAN + 1):
            th, bl = tambah_bulan(hari_ini.year, hari_ini.month, n)
            if (th, bl) in sudah_ada:
                continue
            tgl = tanggal_aman(th, bl, hari)
            if not UJI_COBA:
                notion("POST", "/pages", {"parent": {"database_id": DATABASE_ID},
                                          "properties": salin_properti(contoh, tgl)})
            dibuat.append((tgl, nama(contoh), contoh["properties"]["Jumlah"]["number"]))

    dibuat.sort()
    label = "[UJI COBA] " if UJI_COBA else ""
    if dibuat:
        judul = f"{label}{len(dibuat)} tagihan bulanan " + ("akan dibuat" if UJI_COBA else "dibuat")
        pesan = "\n".join(f"• {n} – {rupiah(j)} – {t.day} {NAMA_BULAN[t.month]} {t.year}" for t, n, j in dibuat)
    else:
        judul = f"{label}Tagihan bulanan aman"
        pesan = f"Semua tagihan Tiap Bulan sudah ada sampai {BULAN_KE_DEPAN} bulan ke depan."
    print(judul)
    print(pesan)
    kirim_notifikasi(judul, pesan)


if __name__ == "__main__":
    main()
