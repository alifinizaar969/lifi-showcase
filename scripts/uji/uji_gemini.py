# Uji tanya_gemini: semua model 503 di ronde pertama -> diulang setelah jeda, lalu berhasil. Jalankan: NOTION_TOKEN=x GEMINI_API_KEY=x python3 scripts/uji_gemini.py
import io, os, sys, urllib.error; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import lifi
panggil = []; jeda = []
def palsu(url, method, body, headers, timeout=0):
    panggil.append(url)
    if len(panggil) <= len(lifi.GEMINI_MODELS):
        raise urllib.error.HTTPError(url, 503, "penuh", {}, io.BytesIO(b'{"error":"UNAVAILABLE"}'))
    return {"candidates": [{"content": {"parts": [{"text": '{"ok": 1}'}]}}]}
lifi.http_json = palsu; lifi.time.sleep = lambda d: jeda.append(d)
assert lifi.tanya_gemini("x") == {"ok": 1}
assert jeda == [20], jeda
print("OK")
