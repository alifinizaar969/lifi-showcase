# Server tiruan untuk uji mutu: sama dengan alat/mock.py (Notion, Google Kalender, GitHub), kecuali Konteks Pribadi
# diganti teks contoh yang wajar. Claude/Gemini TIDAK ditiru: uji mutu memakai AI asli (data contoh saja).
import json, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'alat'))
from mock import H, ThreadingHTTPServer  # noqa: E402

KONTEKS = [("heading_2", "Identitas"), ("paragraph", "Mahasiswa semester 5, tinggal di pesantren dan ikut mengurus media pesantren."),
           ("paragraph", "Pasangan: Rara"), ("heading_2", "Musik"), ("paragraph", "Suka band indie lokal.")]

class HM(H):
    def do_GET(self):
        if '/blocks/' in self.path and '/children' in self.path:
            return self._json({"results": [{"id": f"b{i}", "type": k, k: {"rich_text": [{"plain_text": v}]}}
                                           for i, (k, v) in enumerate(KONTEKS)], "has_more": False})
        return super().do_GET()

open('/tmp/lifi-uji/gagal', 'w').write('0')
ThreadingHTTPServer(('127.0.0.1', 8790), HM).serve_forever()
