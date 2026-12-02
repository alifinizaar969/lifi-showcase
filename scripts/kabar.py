"""Li-Fi — pengirim notifikasi bersama.

Notifikasi dikirim ke aplikasi Li-Fi (PWA) lewat /api/notif/kirim, lalu diteruskan sebagai
notifikasi iPhone (Web Push). Kuncinya diturunkan dari LIFI_SESI_RAHASIA, jadi tidak perlu secret baru.
Tombol:
- {"label", "perintah": {...}}  -> dijalankan aplikasi Li-Fi (lunas, selesai, umpan, lapor)
- {"label", "url"}              -> membuka tautan (Notion, peta, musik, kalender)
"""

import hashlib, hmac, json, os, urllib.request

PWA_URL = (os.environ.get("LIFI_PWA_URL") or "http://localhost:8787").strip().rstrip("/")
RAHASIA = os.environ.get("LIFI_SESI_RAHASIA", "").strip()


def _kunci():
    return hmac.new(RAHASIA.encode(), b"lifi-push-kirim", hashlib.sha256).hexdigest()


def _tombol_lifi(aksi):
    hasil = []
    for a in aksi or []:
        if not a:
            continue
        if a.get("perintah"):
            hasil.append({"label": a.get("label", "")[:40], "jenis": "lifi", "perintah": a["perintah"]})
        elif a.get("url"):
            hasil.append({"label": a.get("label", "")[:40], "jenis": "buka", "url": a["url"]})
    return hasil[:3]


def konfig_jadwal():
    """Setelan jadwal Li-Fi dari aplikasi (tab Pengingat): {kunci: {"aktif": bool, "setelan": {...}}}.
    Gagal dibaca -> {} (semua dianggap nyala dengan nilai bawaan, supaya Li-Fi tetap jalan)."""
    if not RAHASIA:
        return {}
    try:
        req = urllib.request.Request(PWA_URL + "/api/jadwal/konfig", headers={"User-Agent": "lifi", "Authorization": "Bearer " + _kunci()})
        with urllib.request.urlopen(req, timeout=20) as r:
            data = json.load(r)
        return data if isinstance(data, dict) else {}
    except Exception as e:  # noqa: BLE001
        print(f"[peringatan] setelan jadwal Li-Fi tidak terbaca ({e}); pakai bawaan")
        return {}


def kirim(judul, pesan, klik="", prioritas=3, tag="bell", aksi=None):
    """Kirim satu notifikasi ke aplikasi Li-Fi."""
    if not RAHASIA:
        print("[info] LIFI_SESI_RAHASIA kosong, notifikasi tidak dikirim")
        return
    body = {"judul": judul, "pesan": pesan, "klik": klik, "prioritas": prioritas, "tag": tag,
            "tombol": _tombol_lifi(aksi)}
    req = urllib.request.Request(PWA_URL + "/api/notif/kirim", data=json.dumps(body).encode(), method="POST",
                                 headers={"Content-Type": "application/json", "User-Agent": "lifi",
                                          "Authorization": "Bearer " + _kunci()})
    with urllib.request.urlopen(req, timeout=30) as r:
        h = json.load(r)
    print(f"[info] notifikasi Li-Fi tersimpan, terkirim ke {h.get('terkirim', 0)}/{h.get('perangkat', 0)} perangkat")
