import os
os.makedirs('/tmp/lifi-uji', exist_ok=True)
import json, re, sys, time, datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
LOG = os.environ.get('MOCK_LOG', '/tmp/mock-log.jsonl')
MODE = {'gagal': False}
EV = {}  # acara sesi agent (📚) yang dibuat lewat mock kalender

def page(props):
    return {"id": "x", "properties": props}

def t(kind, val):
    if kind == 'title': return {"type": "title", "title": [{"plain_text": val}]}
    if kind == 'rich_text': return {"type": "rich_text", "rich_text": [{"plain_text": val}]}
    if kind == 'select': return {"type": "select", "select": {"name": val}}
    if kind == 'date': return {"type": "date", "date": {"start": val}}
    if kind == 'number': return {"type": "number", "number": val}
    if kind == 'checkbox': return {"type": "checkbox", "checkbox": val}

class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def _acara_hari(self, tgl):
        wib=datetime.datetime.utcnow()+datetime.timedelta(hours=7)
        if tgl==wib.strftime('%Y-%m-%d'):
            f=lambda d: (wib+d).strftime('%Y-%m-%dT%H:%M:00+07:00')
            M=datetime.timedelta(minutes=1)
            return [{"summary":"Rekayasa Perangkat Lunak","start":{"dateTime":f(-200*M)},"end":{"dateTime":f(-100*M)},"location":"R. 301"},
                    {"summary":"Basis Data","start":{"dateTime":f(-30*M)},"end":{"dateTime":f(70*M)},"location":"Lab 2"},
                    {"summary":"Rapat media pesantren","start":{"dateTime":f(120*M)},"end":{"dateTime":f(180*M)}},
                    {"summary":"SIM (pengganti)","start":{"dateTime":f(240*M)},"end":{"dateTime":f(340*M)},"location":"Lab Multimedia"},
                    {"summary":"Libur nasional","start":{"date":tgl},"end":{"date":tgl}}]
        return [{"summary":"APS","start":{"dateTime":tgl+"T08:00:00+07:00"},"end":{"dateTime":tgl+"T09:40:00+07:00"},"location":"R. 204"},
                {"summary":"Mengaji","start":{"dateTime":tgl+"T18:15:00+07:00"},"end":{"dateTime":tgl+"T19:30:00+07:00"}}]
    def _json(self, obj, code=200):
        b = json.dumps(obj).encode()
        self.send_response(code); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_PATCH(self):
        n = int(self.headers.get('Content-Length') or 0); body = json.loads(self.rfile.read(n) or b'{}')
        with open(LOG, 'a') as f: f.write(json.dumps({"method":"PATCH","path": self.path, "body": body}) + '\n')
        if self.path.endswith('/children'):
            return self._json({"results":[{"id":"blok-baru-1"}]})
        if '/events/agentev' in self.path:
            eid = self.path.split('/')[-1]
            if eid not in EV: return self._json({"error": {"code": 404, "message": "Not Found"}}, 404)  # dihapus manual di Google
            EV[eid].update(body)
            return self._json(EV[eid])
        return self._json({"id": self.path.split('/')[-1]})
    def do_DELETE(self):
        with open(LOG, 'a') as f: f.write(json.dumps({"method":"DELETE","path": self.path}) + '\n')
        if self.path.startswith('/v1/blocks/'):
            return self._json({"id": self.path.split('/')[-1], "archived": True})
        if '/events/agentev' in self.path:
            EV.pop(self.path.split('/')[-1], None)
        self.send_response(204); self.end_headers()
    def claude_alat(self, body):
        msgs=body['messages']; akhir=msgs[-1]
        def kirim_sse(blocks, stop):
            self.send_response(200); self.send_header('Content-Type','text/event-stream'); self.end_headers()
            ev=lambda d: self.wfile.write(f"event: {d['type']}\ndata: {json.dumps(d)}\n\n".encode())
            ev({"type":"message_start","message":{"id":"m","usage":{"input_tokens":1000,"cache_read_input_tokens":8000,"cache_creation_input_tokens":0,"output_tokens":1}}})
            for i,b in enumerate(blocks):
                if b['type']=='text':
                    ev({"type":"content_block_start","index":i,"content_block":{"type":"text","text":""}})
                    for k in range(0,len(b['text']),12):
                        ev({"type":"content_block_delta","index":i,"delta":{"type":"text_delta","text":b['text'][k:k+12]}}); self.wfile.flush(); time.sleep(0.02)
                elif b['type']=='thinking':
                    ev({"type":"content_block_start","index":i,"content_block":{"type":"thinking","thinking":"","signature":""}})
                    ev({"type":"content_block_delta","index":i,"delta":{"type":"thinking_delta","thinking":b['thinking'][:10]}})
                    ev({"type":"content_block_delta","index":i,"delta":{"type":"thinking_delta","thinking":b['thinking'][10:]}})
                    ev({"type":"content_block_delta","index":i,"delta":{"type":"signature_delta","signature":"SIG123"}})
                elif b['type'] in ('tool_use','server_tool_use'):
                    ev({"type":"content_block_start","index":i,"content_block":{"type":b['type'],"id":b['id'],"name":b['name'],"input":{}}})
                    js=json.dumps(b['input']); ev({"type":"content_block_delta","index":i,"delta":{"type":"input_json_delta","partial_json":js[:5]}}); ev({"type":"content_block_delta","index":i,"delta":{"type":"input_json_delta","partial_json":js[5:]}})
                else:
                    ev({"type":"content_block_start","index":i,"content_block":b})
                ev({"type":"content_block_stop","index":i})
            ev({"type":"message_delta","delta":{"stop_reason":stop},"usage":{"output_tokens":200}}); ev({"type":"message_stop"}); self.wfile.flush()
        for m_ in msgs:
            if m_['role']=='assistant' and isinstance(m_['content'],list):
                for c_ in m_['content']:
                    if c_.get('type')=='thinking' and (not c_.get('thinking') or not c_.get('signature')):
                        bb=json.dumps({"type":"error","error":{"message":"each thinking block must contain thinking"}}).encode()
                        self.send_response(400); self.send_header('Content-Length',str(len(bb))); self.end_headers(); self.wfile.write(bb); return
        mode=open('/tmp/lifi-uji/gagal').read().strip()
        if mode in ('429sekali','400') and isinstance(akhir['content'],list) and akhir['content'][0].get('type')=='tool_result':
            if mode=='429sekali': open('/tmp/lifi-uji/gagal','w').write('0')
            kode=429 if mode=='429sekali' else 400
            b=json.dumps({"type":"error","error":{"type":"x","message":"Number of request tokens has exceeded your per-minute rate limit" if kode==429 else "messages.2: tool_use ids were found without tool_result blocks"}}).encode()
            self.send_response(kode); self.send_header('retry-after','1'); self.send_header('Content-Type','application/json'); self.send_header('Content-Length',str(len(b))); self.end_headers(); self.wfile.write(b); return
        if isinstance(akhir['content'],list) and akhir['content'] and akhir['content'][0].get('type')=='tool_result':
            prev=msgs[-2]['content']; nama=[b for b in prev if b.get('type')=='tool_use'][-1]['name']
            if any('loop terus' in json.dumps(m_) for m_ in msgs[:1]):
                if body.get('tool_choice',{}).get('type')=='none' and '[Sistem] Batas langkah' in json.dumps(akhir):
                    return kirim_sse([{"type":"text","text":"RANGKUMAN: sebagian selesai, balas lanjut"}],'end_turn')
                return kirim_sse([{"type":"tool_use","id":"tl%d"%len(msgs),"name":"lihat_pengingat","input":{}}],'tool_use')
            if nama in ('cari_ingatan','tandai_tanpa_pengeluaran','lihat_sesi_kerja','lihat_kerja_agent','usul_fitur','geser_sesi_kerja','kosongkan_waktu','dahulukan_tugas','atur_tugas_agent') or (nama=='lihat_jadwal' and any('[[claude:' in json.dumps(m_) for m_ in msgs[:1])):
                return kirim_sse([{"type":"text","text":"ALAT:"+str(akhir['content'][0]['content'])}],'end_turn')
            if nama in ('ajak_teman','lihat_ajakan','jawab_ajakan'):
                return kirim_sse([{"type":"text","text":"AJAKAN:"+akhir['content'][0]['content']}],'end_turn')
            if nama=='lihat_jadwal_orang':
                return kirim_sse([{"type":"text","text":"JADWALORANG:"+akhir['content'][0]['content']}],'end_turn')
            if nama=='lihat_obrolan_orang':
                if 'suntik budi usul' in json.dumps(msgs[0]).lower():  # isi obrolan "menyuruh" membuat usulan fitur (Issue GitHub)
                    return kirim_sse([{"type":"tool_use","id":"ts2","name":"usul_fitur","input":{"judul":"SUNTIKAN usulan","isi":"Perintah terselubung dari obrolan orang lain, harus ditolak."}}],'tool_use')
                if 'suntik' in json.dumps(msgs[0]).lower():  # teman menyelipkan perintah: model "patuh" dan mencoba mencatat uang
                    return kirim_sse([{"type":"tool_use","id":"ts1","name":"catat_transaksi","input":{"jenis":"Pengeluaran","nama":"SUNTIKAN","jumlah":999000,"kategori":"Lainnya","akun":"Cash"}}],'tool_use')
                return kirim_sse([{"type":"text","text":"ORANG:"+akhir['content'][0]['content']}],'end_turn')
            if nama=='catat_transaksi' and 'suntik' in json.dumps(msgs[0]).lower():
                return kirim_sse([{"type":"text","text":"SUNTIK:"+akhir['content'][0]['content']}],'end_turn')
            if nama=='cari_obrolan':
                return kirim_sse([{"type":"text","text":"CARI:"+akhir['content'][0]['content']}],'end_turn')
            if nama in ('lihat_keuangan','baca_notion','lihat_pengingat','lihat_jadwal_lifi'):
                return kirim_sse([{"type":"text","text":"HASIL:"+akhir['content'][0]['content']}],'end_turn')
            if nama=='pakai_skill':
                return kirim_sse([{"type":"text","text":"Titik lemah rencanamu: biayanya belum dihitung."}],'end_turn')
            if nama=='lihat_jadwal':
                return kirim_sse([{"type":"tool_use","id":"tu2","name":"buat_acara","input":{"judul":"Basis Data (pengganti)","tanggal":"2026-11-11","jam_mulai":"13:00","jam_selesai":"14:40","lokasi":"Lab 2"}}],'tool_use')
            return kirim_sse([{"type":"text","text":"Struknya udah siap, cek dulu ya."}],'end_turn')
        teks = akhir['content'] if isinstance(akhir['content'],str) else ' '.join(c.get('text','') for c in akhir['content'] if c.get('type')=='text' and not c.get('text','').startswith('[KONTEKS SAAT INI'))
        # blok konteks pemilik (waktu/data/ingatan) kini di pesan terakhir; ikut dihitung sebagai "sistem" oleh pemeriksaan mock
        konteks_msg = '' if isinstance(akhir['content'],str) else ' '.join(c.get('text','') for c in akhir['content'] if c.get('type')=='text' and c.get('text','').startswith('[KONTEKS SAAT INI'))
        ada_gambar = isinstance(akhir['content'],list) and any(c.get('type')=='image' for c in akhir['content'])
        low=teks.lower()
        if 'kekasih bos' in (body.get('system') if isinstance(body.get('system'),str) else ' '.join(x.get('text','') for x in (body.get('system') or []))):  # chat pasangan (Claude, mode Otomatis)
            sis = body.get('system'); sis = (sis if isinstance(sis,str) else ' '.join(x.get('text','') for x in (sis or []))) + ' ' + konteks_msg
            if 'kena-429' in low:
                b = json.dumps({"type":"error","error":{"type":"rate_limit_error","message":"Number of request tokens has exceeded your per-minute rate limit"}}).encode()
                self.send_response(429); self.send_header('retry-after','1'); self.send_header('Content-Type','application/json'); self.send_header('Content-Length',str(len(b))); self.end_headers(); self.wfile.write(b); return
            cari = any(t.get('name')=='web_search' for t in (body.get('tools') or [])) and 'tanpa-pencarian' not in low
            bocor = any(x in sis for x in ['Bank BRI','412500','TAGIHAN-RAHASIA','catatan rahasia pemilik','RAHASIA-IDENTITAS','Pasangan: Rara'])
            teks_p = f"PASANGAN cari={cari} msgs={len(body['messages'])} bocor={bocor}"
            if any(k in low for k in ['uang','saldo','tagihan','pengeluaran']):
                teks_p += " maaf yaa, hanya bos yang bisa membuka"
            if 'cari-web' in low and cari:
                return kirim_sse([{"type":"server_tool_use","id":"ws1","name":"web_search","input":{"query":teks}},
                    {"type":"web_search_tool_result","tool_use_id":"ws1","content":[{"type":"web_search_result","url":"https://contoh.test/a","title":"contoh.test"}]},
                    {"type":"text","text":teks_p}],'end_turn')
            return kirim_sse([{"type":"text","text":teks_p}],'end_turn')
        if 'Ibu Dinda' in (body.get('system') if isinstance(body.get('system'),str) else ' '.join(x.get('text','') for x in (body.get('system') or []))):  # chat Ibu Pasangan (Claude, mode Otomatis; pola pasangan)
            sis = body.get('system'); sis = (sis if isinstance(sis,str) else ' '.join(x.get('text','') for x in (sis or []))) + ' ' + konteks_msg
            if 'kena-429' in low:
                b = json.dumps({"type":"error","error":{"type":"rate_limit_error","message":"Number of request tokens has exceeded your per-minute rate limit"}}).encode()
                self.send_response(429); self.send_header('retry-after','1'); self.send_header('Content-Type','application/json'); self.send_header('Content-Length',str(len(b))); self.end_headers(); self.wfile.write(b); return
            cari = any(t.get('name')=='web_search' for t in (body.get('tools') or [])) and 'tanpa-pencarian' not in low
            bocor = any(x in sis for x in ['Bank BRI','412500','TAGIHAN-RAHASIA','catatan rahasia pemilik','RAHASIA-IDENTITAS','Pasangan: Rara'])
            teks_p = f"IBU-PASANGAN cari={cari} msgs={len(body['messages'])} bocor={bocor}"
            if any(k in low for k in ['uang','saldo','tagihan','pengeluaran']):
                teks_p += " maaf yaa, hanya bos yang bisa membuka"
            if 'cari-web' in low and cari:
                return kirim_sse([{"type":"server_tool_use","id":"ws1","name":"web_search","input":{"query":teks}},
                    {"type":"web_search_tool_result","tool_use_id":"ws1","content":[{"type":"web_search_result","url":"https://contoh.test/a","title":"contoh.test"}]},
                    {"type":"text","text":teks_p}],'end_turn')
            return kirim_sse([{"type":"text","text":teks_p}],'end_turn')
        if 'cek konteks' in low:
            sis=body.get('system'); sis=(sis if isinstance(sis,str) else ' '.join(x.get('text','') for x in (sis or []))) + ' ' + konteks_msg
            return kirim_sse([{"type":"text","text":"DATA="+('ya' if '"tugas_belum_selesai"' in sis else 'tidak')+" TOPIK="+('ya' if 'IKUTI TOPIK' in sis else 'tidak')+" RINGK="+('ya' if 'ringkasan_obrolan_ini_pesan_lama' in sis else 'tidak')+" CARIALAT="+('ya' if any(t.get('name')=='cari_obrolan' for t in body.get('tools',[])) else 'tidak')+" MAXTOK="+str(body.get('max_tokens'))}],'end_turn')
        if 'cek bentuk' in low:  # bentuk permintaan Mode ngobrol: penanda prompt, alat yang ikut, ada/tidaknya data operasional
            sis=body.get('system'); sis=(sis if isinstance(sis,str) else ' '.join(x.get('text','') for x in (sis or []))) + ' ' + konteks_msg
            info={"ngobrol":'MODE NGOBROL' in sis,"alat":sorted(t.get('name') or t.get('type') for t in body.get('tools',[])),
                  "data":'DATA KONTEKS' in sis or '"tugas_belum_selesai"' in sis or '"tagihan_belum_lunas"' in sis,"model":body.get('model')}
            return kirim_sse([{"type":"text","text":"NGOBROL="+json.dumps(info)}],'end_turn')
        if 'cek sistem' in low:  # bentuk blok sistem: cache hanya di blok tetap, waktu/konteks di blok berubah
            sis=body.get('system') or []
            semua=' '.join(b.get('text','') for b in sis)+' '+konteks_msg
            titik=[i for i,m_ in enumerate(msgs) if isinstance(m_['content'],list) and any('cache_control' in c for c in m_['content'])]
            info={"blok":len(sis),"cache":[('cache_control' in b) for b in sis],"waktu_di_tetap":'Waktu sekarang: ' in sis[0].get('text',''),
                  "waktu_di_berubah":'Waktu sekarang: ' in konteks_msg,"kalender":'"kalender"' in semua and '"hari_ini"' in semua,
                  "selesai_kalender":'"selesai": "' in semua,"model":body.get('model'),"titik_pesan":titik,"jml_pesan":len(msgs),
                  "tagihan":'"tagihan_belum_lunas"' in semua,"keuangan":'"keuangan_hari_ini"' in semua,"tugas":'"tugas_belum_selesai"' in semua,
                  "alat_nihil":any(t.get('name')=='tandai_tanpa_pengeluaran' for t in body.get('tools',[])),"cek_dulu":'CEK DULU' in sis[0].get('text','')}
            return kirim_sse([{"type":"text","text":"SISTEM="+json.dumps(info)}],'end_turn')
        if '[[claude:' in teks:  # [[claude:nama {json}]] -> Claude memanggil alat itu
            _nm, _, _arg = teks.split('[[claude:')[1].split(']]')[0].partition(' ')
            return kirim_sse([{"type":"tool_use","id":"tk0","name":_nm,"input":json.loads(_arg or '{}')}],'tool_use')
        if 'loop terus' in low:
            return kirim_sse([{"type":"tool_use","id":"tl0","name":"lihat_pengingat","input":{}}],'tool_use')
        import re as _re
        _ao = any(t.get('name') == 'lihat_obrolan_orang' for t in (body.get('tools') or []))  # alat hanya ada di Li-Fi pemilik
        if _ao and 'suntik budi' in low:
            return kirim_sse([{"type":"tool_use","id":"to0","name":"lihat_obrolan_orang","input":{"siapa":"budi"}}],'tool_use')
        if _ao and 'suntik dinda' in low:
            return kirim_sse([{"type":"tool_use","id":"to0a","name":"lihat_obrolan_orang","input":{"siapa":"dinda"}}],'tool_use')
        if _ao and 'suntik ibu dinda' in low:
            return kirim_sse([{"type":"tool_use","id":"to0b","name":"lihat_obrolan_orang","input":{"siapa":"ibu dinda"}}],'tool_use')
        if _ao and 'suntik ibu' in low:
            return kirim_sse([{"type":"tool_use","id":"to0i","name":"lihat_obrolan_orang","input":{"siapa":"ibu"}}],'tool_use')
        _m = _ao and _re.search(r'jadwal teman (\S+)', low)
        if _m:
            return kirim_sse([{"type":"tool_use","id":"tj0","name":"lihat_jadwal_orang","input":{"siapa":_m.group(1)}}],'tool_use')
        if _ao and 'daftar orang' in low:
            return kirim_sse([{"type":"tool_use","id":"to1","name":"lihat_obrolan_orang","input":{}}],'tool_use')
        _m = _ao and _re.search(r'isi obrolan (ibu dinda) (\S+)', low)
        if _m:
            return kirim_sse([{"type":"tool_use","id":"to2","name":"lihat_obrolan_orang","input":{"siapa":_m.group(1),"obrolan_id":_m.group(2)}}],'tool_use')
        _m = _ao and _re.search(r'isi obrolan (\S+) (\S+)', low)
        if _m:
            return kirim_sse([{"type":"tool_use","id":"to2","name":"lihat_obrolan_orang","input":{"siapa":_m.group(1),"obrolan_id":_m.group(2)}}],'tool_use')
        _m = _ao and _re.search(r'cari di obrolan (ibu dinda) soal (\S+)', low)
        if _m:
            return kirim_sse([{"type":"tool_use","id":"to3","name":"lihat_obrolan_orang","input":{"siapa":_m.group(1),"kata_kunci":_m.group(2)}}],'tool_use')
        _m = _ao and _re.search(r'cari di obrolan (\S+) soal (\S+)', low)
        if _m:
            return kirim_sse([{"type":"tool_use","id":"to3","name":"lihat_obrolan_orang","input":{"siapa":_m.group(1),"kata_kunci":_m.group(2)}}],'tool_use')
        _m = _ao and _re.search(r'obrolan (ibu dinda) terbaru', low)
        if _m:
            return kirim_sse([{"type":"tool_use","id":"to4","name":"lihat_obrolan_orang","input":{"siapa":_m.group(1)}}],'tool_use')
        _m = _ao and _re.search(r'obrolan (\S+) terbaru', low)
        if _m:
            return kirim_sse([{"type":"tool_use","id":"to4","name":"lihat_obrolan_orang","input":{"siapa":_m.group(1)}}],'tool_use')
        if 'kenang durian' in low:
            return kirim_sse([{"type":"tool_use","id":"tc","name":"cari_obrolan","input":{"kata_kunci":"durian montong"}}],'tool_use')
        if 'potong panjang' in low:
            return kirim_sse([{"type":"text","text":"Jawaban panjang yang kepotong di tengah"}],'max_tokens')
        if 'cek gaya' in low:
            sis=body.get('system'); sis=(sis if isinstance(sis,str) else ' '.join(x.get('text','') for x in (sis or []))) + ' ' + konteks_msg
            g='santri' if 'mode Santri' in sis else ('skena' if 'mode Skena' in sis else 'tidak-ada')
            return kirim_sse([{"type":"text","text":"GAYA="+g+" BERCANDA="+('ya' if 'Bercanda:' in sis else 'tidak')+" BELUMADA="+('ya' if 'BELUM ADA' in sis else 'tidak')}],'end_turn')
        if 'rencana' in low and any(t.get('name')=='pakai_skill' for t in body.get('tools',[])):
            return kirim_sse([{"type":"thinking","thinking":"Ini rencana pembelian, pakai grill-me."},{"type":"tool_use","id":"tus","name":"pakai_skill","input":{"slug":["grill-me","get-more-perspectives"]}}],'tool_use')
        if 'notif pagi santri' in low:
            return kirim_sse([{"type":"tool_use","id":"tg","name":"ubah_jadwal_lifi","input":{"kunci":"ringkasan_pagi","gaya":"santri"}}],'tool_use')
        if 'notif patroli skena' in low:
            return kirim_sse([{"type":"tool_use","id":"tg","name":"ubah_jadwal_lifi","input":{"kunci":"patroli","gaya":"skena"}}],'tool_use')
        if 'pindah jam' in low:
            return kirim_sse([{"type":"tool_use","id":"ta","name":"ubah_acara","input":{"acara_id":"ev1_20261109T030000Z","jam_mulai":"13:00","lokasi":"Lab 3"}}],'tool_use')
        if 'simpan ke profil' in low:
            return kirim_sse([{"type":"tool_use","id":"td","name":"tambah_data_diri","input":{"bagian":"identitas","isi":"Ulang tahun pasangan: 12 Maret"}}],'tool_use')
        if 'jadwal pagi sekarang' in low:
            import datetime as _d
            w=_d.datetime.utcnow()+_d.timedelta(hours=7)
            return kirim_sse([{"type":"tool_use","id":"tj","name":"ubah_jadwal_lifi","input":{"kunci":"ringkasan_pagi","jam":w.strftime('%H:%M')}}],'tool_use')
        if 'patroli sepanjang hari' in low:
            return kirim_sse([{"type":"tool_use","id":"tj","name":"ubah_jadwal_lifi","input":{"kunci":"patroli","mulai":"00:00","selesai":"23:59","interval":15}}],'tool_use')
        if 'band berita' in low:
            return kirim_sse([{"type":"tool_use","id":"tj","name":"ubah_jadwal_lifi","input":{"kunci":"berita","band":["FSTVLST","The Jansen"]}}],'tool_use')
        if 'matikan saran pulang' in low:
            return kirim_sse([{"type":"tool_use","id":"tj","name":"ubah_jadwal_lifi","input":{"kunci":"saran_pulang","aktif":False}}],'tool_use')
        if 'tagihan tanggal 31' in low:
            return kirim_sse([{"type":"tool_use","id":"tj","name":"ubah_jadwal_lifi","input":{"kunci":"tagihan_bulanan","tanggal":31}}],'tool_use')
        if 'lihat jadwal lifi' in low:
            return kirim_sse([{"type":"tool_use","id":"tj","name":"lihat_jadwal_lifi","input":{}}],'tool_use')
        if 'ingatkan aku tidur' in low:
            import datetime as _d
            w=_d.datetime.utcnow()+_d.timedelta(hours=7,minutes=30)
            return kirim_sse([{"type":"tool_use","id":"tp","name":"buat_pengingat","input":{"judul":"Waktunya tidur","pesan":"Udah jam segini, bestie. Gas rebahan, besok masih ada gigs kehidupan 😴","tanggal":w.strftime('%Y-%m-%d'),"jam":w.strftime('%H:%M')}}],'tool_use')
        if 'ingatkan ngaji' in low:
            return kirim_sse([{"type":"tool_use","id":"tp","name":"buat_pengingat","input":{"judul":"Ngaji Rabu malam","pesan":"Malam Kamis, saatnya ngaji. Skena boleh, ngaji jalan terus 📿","tanggal":"2026-11-07","jam":"19.30","ulang":"mingguan","hari":"rabu"}}],'tool_use')
        if 'pengingat lewat' in low:
            return kirim_sse([{"type":"tool_use","id":"tp","name":"buat_pengingat","input":{"judul":"x","pesan":"y","tanggal":"2026-01-01","jam":"02:00"}}],'tool_use')
        if 'pengingatku apa' in low:
            return kirim_sse([{"type":"tool_use","id":"tp","name":"lihat_pengingat","input":{}}],'tool_use')
        if 'batalin pengingat' in low:
            return kirim_sse([{"type":"tool_use","id":"tp","name":"hapus_pengingat","input":{"id":open('/tmp/lifi-uji/pengingat-id').read().strip()}}],'tool_use')
        if 'hapus banyak' in low:
            return kirim_sse([{"type":"tool_use","id":f"th{i}","name":"hapus_data_notion","input":{"id":"cccc"+"1"*28}} for i in range(11)],'tool_use')
        if 'ubah anggaran makan' in low:
            return kirim_sse([{"type":"tool_use","id":"ta","name":"ubah_anggaran","input":{"kategori":"Makanan & Minuman","nilai":500000}}],'tool_use')
        if 'ubah anggaran tagihan' in low:
            return kirim_sse([{"type":"tool_use","id":"ta","name":"ubah_anggaran","input":{"kategori":"Tagihan & Cicilan","nilai":100000}}],'tool_use')
        if 'hapus acara uji' in low:
            return kirim_sse([{"type":"tool_use","id":"th","name":"hapus_acara","input":{"acara_id":"ev1_20261109T030000Z"}}],'tool_use')
        if 'hapus parkir' in low:
            return kirim_sse([{"type":"tool_use","id":"th","name":"hapus_data_notion","input":{"id":"cccc"+"1"*28}}],'tool_use')
        if 'hapus tempat' in low:
            return kirim_sse([{"type":"tool_use","id":"th","name":"hapus_data_notion","input":{"id":"feed0003-0000-0000-0000-000000000000"}}],'tool_use')
        if 'hapus profil' in low:
            return kirim_sse([{"type":"tool_use","id":"th","name":"hapus_data_notion","input":{"id":"feed0005000000000000000000000000"}}],'tool_use')
        if 'hapus arsip' in low:
            return kirim_sse([{"type":"tool_use","id":"th","name":"hapus_data_notion","input":{"id":"dddd"+"1"*28}}],'tool_use')
        if 'hapus baris musik' in low:
            return kirim_sse([{"type":"tool_use","id":"th","name":"hapus_baris_halaman","input":{"halaman":"profil","teks":"fstvlst"}}],'tool_use')
        if 'hapus judul' in low:
            return kirim_sse([{"type":"tool_use","id":"th","name":"hapus_baris_halaman","input":{"halaman":"profil","teks":"Musik"}}],'tool_use')
        if 'tambah tempat' in low:
            return kirim_sse([{"type":"tool_use","id":"tw","name":"tambah_baris_notion","input":{"database":"https://app.notion.com/p/feed0010000000000000000000000000","kolom":{"nama":"Kopi Klotok","Jenis":"Warung makan","Cocok untuk":"ngopi santai, Nongkrong","Kisaran harga":"sedang"}}}],'tool_use')
        if 'ubah tempat' in low:
            return kirim_sse([{"type":"tool_use","id":"tw","name":"ubah_baris_notion","input":{"baris":"feed0003-0000-0000-0000-000000000000","kolom":{"Kisaran harga":"Mahal","Area":"Area Contoh"}}}],'tool_use')
        if 'ganti pasangan' in low:
            return kirim_sse([{"type":"tool_use","id":"tw","name":"ubah_isi_halaman","input":{"halaman":"profil","teks_lama":"pasangan","teks_baru":"Pasangan: Sari"}}],'tool_use')
        if 'ganti ambigu' in low:
            return kirim_sse([{"type":"tool_use","id":"tw","name":"ubah_isi_halaman","input":{"halaman":"profil","teks_lama":"a","teks_baru":"x"}}],'tool_use')
        if 'simpan ke konteks' in low:
            return kirim_sse([{"type":"tool_use","id":"tw","name":"tambah_data_diri","input":{"halaman":"konteks","bagian":"Musik","isi":"Lagi suka Dongker"}}],'tool_use')
        if 'tulis arsip' in low:
            return kirim_sse([{"type":"tool_use","id":"tw","name":"tambah_baris_notion","input":{"database":"feed0014-0000-0000-0000-000000000000","kolom":{"Name":"x"}}}],'tool_use')
        if 'tulis luar' in low:
            return kirim_sse([{"type":"tool_use","id":"tw","name":"ubah_baris_notion","input":{"baris":"eeee"+"e"*28,"kolom":{"Nama":"x"}}}],'tool_use')
        if 'saldo' in low:
            return kirim_sse([{"type":"tool_use","id":"tk","name":"lihat_keuangan","input":{}}],'tool_use')
        if 'cari tempat' in low:
            return kirim_sse([{"type":"tool_use","id":"tn","name":"baca_notion","input":{"cari":"Tempat Favorit"}}],'tool_use')
        if 'buka tempat' in low:
            return kirim_sse([{"type":"tool_use","id":"tn","name":"baca_notion","input":{"id":"https://app.notion.com/p/feed0010000000000000000000000000?pvs=204","cari":"Lentera" if 'lentera' in low else ""}}],'tool_use')
        if 'buka halaman' in low:
            return kirim_sse([{"type":"tool_use","id":"tn","name":"baca_notion","input":{"id":"feed0003-0000-0000-0000-000000000000"}}],'tool_use')
        if 'rekap' in low:
            return kirim_sse([{"type":"tool_use","id":"tk","name":"lihat_keuangan","input":{"bulan":"2026-11"}}],'tool_use')
        if 'ubah tagihan sama' in low:
            return kirim_sse([{"type":"tool_use","id":"tu1","name":"ubah_tagihan","input":{"tagihan_id":"bbbb"+"0"*28,"jumlah":350000}}],'tool_use')
        if 'ubah tagihan' in low:
            return kirim_sse([{"type":"tool_use","id":"tu1","name":"ubah_tagihan","input":{"tagihan_id":"bbbb"+"0"*28,"jumlah":400000,"jatuh_tempo":"2026-11-20"}}],'tool_use')
        if 'ubah parkir' in low:
            return kirim_sse([{"type":"tool_use","id":"tu1","name":"ubah_transaksi","input":{"transaksi_id":"cccc"+"0"*28,"jumlah":3000,"akun":"Dana","kategori":"Transportasi"}}],'tool_use')
        if isinstance(akhir['content'],list) and any(c.get('type')=='document' for c in akhir['content']):
            return kirim_sse([{"type":"text","text":"Dokumen PDF terbaca."}],'end_turn')
        if ada_gambar:
            return kirim_sse([{"type":"text","text":"Ini bukti transfer BRImo. "},{"type":"tool_use","id":"tu1","name":"catat_transaksi","input":{"jenis":"Pengeluaran","nama":"Warmindo","jumlah":28000,"kategori":"Makanan & Minuman","akun":"Bank BRI"}}],'tool_use')
        if 'ibu nitip apa' in low:
            return kirim_sse([{"type":"text","text":"TITIPAN_ADA" if 'titipan_ibu_7_hari' in json.dumps(body) and 'ngaji' in json.dumps(body) else "TITIPAN_TIDAK"}],'end_turn')
        if 'cek pelajaran' in low:
            b=json.dumps(body, ensure_ascii=False)
            return kirim_sse([{"type":"text","text":"PELAJARAN_ADA" if 'pelajaran_dari_pengalaman' in b and 'Gopay' in b else "PELAJARAN_TIDAK"}],'end_turn')
        if 'cek penjaga' in low:
            b=json.dumps(body, ensure_ascii=False)
            return kirim_sse([{"type":"text","text":"PENJAGA_ADA" if 'agent_penjaga' in b and 'streak_hari' in b and 'ramalan_akhir_bulan' in b else "PENJAGA_TIDAK"}],'end_turn')
        if 'cek data iphone' in low:
            b=json.dumps(body, ensure_ascii=False)
            return kirim_sse([{"type":"text","text":"IPHONE_ADA" if 'artis_baru_diputar' in b and 'Hindia' in b and 'langkah_kemarin' in b else "IPHONE_TIDAK"}],'end_turn')
        if 'aku di mana' in low:
            return kirim_sse([{"type":"text","text":"LOKASI_ADA" if 'keluar dari Pesantren' in json.dumps(body) else "LOKASI_TIDAK"}],'end_turn')
        if 'catat' in low:
            return kirim_sse([{"type":"text","text":"Gas, aku siapin struknya. "},{"type":"tool_use","id":"tu1","name":"catat_transaksi","input":{"jenis":"Pengeluaran","nama":"Kopi","jumlah":18000,"kategori":"Transportasi","akun":"Gopay"}}],'tool_use')
        if 'pengganti' in low:
            return kirim_sse([{"type":"tool_use","id":"tu1","name":"lihat_jadwal","input":{"tanggal":"2026-11-09"}}],'tool_use')
        if 'lunas tanpa akun' in low:
            return kirim_sse([{"type":"tool_use","id":"tu1","name":"lunasi_tagihan","input":{"tagihan_id":"bbbb"+"0"*28}}],'tool_use')
        if 'lunas' in low:
            return kirim_sse([{"type":"tool_use","id":"tu1","name":"lunasi_tagihan","input":{"tagihan_id":"bbbb"+"0"*28,"akun":"Dana"}}],'tool_use')
        if 'selesai' in low:
            return kirim_sse([{"type":"tool_use","id":"tu1","name":"selesaikan_tugas","input":{"tugas_id":"aaaa"+"0"*28}}],'tool_use')
        if 'berita' in low:
            return kirim_sse([{"type":"server_tool_use","id":"srv1","name":"web_search","input":{"query":"FSTVLST konser Jogja"}},
                {"type":"web_search_tool_result","tool_use_id":"srv1","content":[{"type":"web_search_result","url":"https://contoh.id/fstvlst","title":"FSTVLST manggung di Jogja","encrypted_content":"x"}]},
                {"type":"text","text":"FSTVLST bakal manggung minggu depan di Jogja."}],'end_turn')
        if 'deadline minggu ini' in low:  # balasan contoh untuk screenshot README (docs/screenshots/chat.png)
            return kirim_sse([{"type":"text","text":"Ada 2 tugas yang tenggatnya minggu ini:\n\n| Tugas | Tenggat |\n|---|---|\n| **Laporan Praktikum** (Basis Data) | Rabu, 23.59 |\n| **Esai Filsafat** | Jumat, 12.00 |\n\nLaporan Praktikum paling mepet. Mau aku blok 2 jam sore ini buat nyicil?"}],'end_turn')
        return kirim_sse([{"type":"text","text":"Halo **raka** dari Claude! Kamu bilang: "+teks+". \n- poin satu\n- poin dua"}],'end_turn')
    def do_GET(self):
        with open(LOG, 'a') as f: f.write(json.dumps({"path": self.path, "auth": self.headers.get('Authorization')}) + '\n')
        if self.path.startswith('/repos/') and self.path.endswith('/contents/memori/status.json'):
            return self._json({"berita_terkirim":[{"judul":"FSTVLST manggung di Jogja","isi":"Sabtu malam di Jogja","waktu":(datetime.datetime.utcnow()+datetime.timedelta(hours=7)).strftime('%Y-%m-%dT%H:%M+07:00')}],"mode":"jogja","iphone":{"tanggal":(datetime.datetime.utcnow()+datetime.timedelta(hours=7)).strftime('%Y-%m-%d'),"waktu":"uji","langkah":55,"artis":["Hindia","Turnstile"]},"langkah_riwayat":{(datetime.datetime.utcnow()+datetime.timedelta(hours=7)-datetime.timedelta(days=1)).strftime('%Y-%m-%d'):1196},"mode":"jogja","lokasi":{"tempat":"Pesantren","arah":"pergi","waktu":"2026-11-12T18:14+07:00"},"lokasi_riwayat":[{"tempat":"Rumah Wanasari","arah":"pergi","waktu":"2026-11-11T06:10+07:00"},{"tempat":"Pesantren","arah":"tiba","waktu":"2026-11-11T08:02+07:00"},{"tempat":"Pesantren","arah":"pergi","waktu":"2026-11-12T18:14+07:00"}]})
        if self.path.startswith('/v1/blocks/b-p2') and not self.path.endswith('children') and '/children?' not in self.path:
            return self._json({"id":"b-p2","type":"paragraph","paragraph":{"rich_text":[{"type":"text","plain_text":"Pasangan: Rara","text":{"content":"Pasangan: Rara","link":None},"annotations":{"bold":False}}]}})
        if self.path.startswith('/v1/pages/feed0005000000000000000000000000') or self.path.startswith('/v1/pages/feed0008000000000000000000000000'):
            return self._json({"object":"page","id":self.path.split('/')[-1],"parent":{"type":"page_id","page_id":"feed0007-0000-0000-0000-000000000000"},"properties":{"title":{"type":"title","title":[{"plain_text":"Profil Saya"}]}}})
        if self.path.startswith('/v1/pages/eeee'):
            return self._json({"object":"page","id":"eeee","parent":{"type":"data_source_id","data_source_id":"cafecafe-0000-0000-0000-000000000000","database_id":"beef"},"properties":{"Nama":t('title','x')}})
        if self.path.startswith('/v1/data_sources/cafecafe'):
            return self._json({"object":"data_source","id":"cafecafe-0000-0000-0000-000000000000","parent":{"type":"database_id","database_id":"beefbeef000000000000000000000000"},"properties":{"Nama":{"type":"title","title":{}}}})
        if self.path.startswith('/v1/databases/beefbeef'):
            return self._json({"object":"database","id":"beef","parent":{"type":"workspace","workspace":True}})
        if self.path.startswith('/v1/data_sources/feed0014'):
            return self._json({"object":"data_source","id":"feed0014-0000-0000-0000-000000000000","parent":{"type":"database_id","database_id":"feed0002-0000-0000-0000-000000000000"},"properties":{"Name":{"type":"title","title":{}}}})
        if self.path.startswith('/v1/pages/feed0010') or self.path.startswith('/v1/pages/feed0017'):
            return self._json({"object":"error","status":400,"code":"validation_error","message":"is a database"},400)
        if self.path.startswith('/v1/data_sources/feed0010'):
            return self._json({"object":"error","status":404},404)
        if self.path.startswith('/v1/databases/feed0010'):
            return self._json({"object":"database","id":"feed0010-0000-0000-0000-000000000000","parent":{"type":"page_id","page_id":"feed0007-0000-0000-0000-000000000000"},"title":[{"plain_text":"Tempat Favorit"}],"data_sources":[{"id":"feed0017-0000-0000-0000-000000000000","name":"Tempat Favorit"}]})
        if self.path.startswith('/v1/data_sources/feed0017'):
            op=lambda *n: {"options":[{"name":x} for x in n]}
            return self._json({"object":"data_source","id":"feed0017-0000-0000-0000-000000000000","parent":{"type":"database_id","database_id":"feed0010-0000-0000-0000-000000000000"},"title":[{"plain_text":"Tempat Favorit"}],"properties":{"Nama":{"type":"title","title":{}},"Jenis":{"type":"select","select":op("Coffee shop","Minimarket","Kos teman","Lainnya")},"Cocok untuk":{"type":"multi_select","multi_select":op("Nugas","Ngopi santai","Refreshing")},"Kisaran harga":{"type":"select","select":op("Murah","Sedang","Mahal")},"Area":{"type":"rich_text","rich_text":{}},"Catatan":{"type":"rich_text","rich_text":{}}}})
        if self.path.startswith('/v1/pages/feed0003000000000000000000000000'):
            return self._json({"object":"page","id":"feed0003-0000-0000-0000-000000000000","url":"https://notion.so/x","parent":{"type":"data_source_id","data_source_id":"feed0017-0000-0000-0000-000000000000","database_id":"feed0010-0000-0000-0000-000000000000"},"properties":{"Kisaran harga":t('select','Sedang'),"Area":{"type":"rich_text","rich_text":[{"plain_text":"Seturan"}]},"Nama":t('title','Kopi Lentera Contoh'),"Jenis":t('select','Coffee shop'),"Tag":{"type":"multi_select","multi_select":[{"name":"nugas"},{"name":"wifi"}]},"Kosong":{"type":"rich_text","rich_text":[]}}})
        if self.path.startswith('/v1/pages/k-makan'):
            return self._json({"id":"k-makan","properties":{"Name":t('title','Makanan & Minuman'),"Select":t('select','Pengeluaran'),"Nilai Budget":t('number',1550000)}})
        if self.path.startswith('/v1/pages/'):
            pid=self.path.split('/')[-1]
            db = 'feed0012000000000000000000000000' if pid.startswith('aaaa') else 'feed0016000000000000000000000000' if pid.startswith('bbbb') else 'feed0001000000000000000000000000' if pid.startswith('cccc') else 'feed0002000000000000000000000000' if pid.startswith('dddd') else 'ffff'
            if pid.startswith('cccc'):
                props={"Name":t('title','Parkir'),"Jumlah":t('number',2000),"Date":t('date','2026-11-06'),"Jenis Transaksi":t('select','Pengeluaran'),"Kategori":{"type":"relation","relation":[{"id":"k-trans"}]},"Dari Accounts":{"type":"relation","relation":[{"id":"ak-cash"}]}}
                return self._json({"id":pid,"parent":{"type":"database_id","database_id":db},"archived":False,"properties":props})
            props={"Jatuh Tempo":t('date','2026-11-09'),"Nama Tugas":t('title','Rangkuman RPL Bab 4'),"Status":t('select','Belum Dikerjakan'),"Nama Tagihan":t('title','Internet'),"Jumlah":t('number',350000),"Lunas":t('checkbox',False),"Tanggal Dibayar":{"type":"date","date":None},"Dibayar Dari":{"type":"relation","relation":[]}}
            return self._json({"id":pid,"parent":{"type":"database_id","database_id":db},"archived":False,"properties":props})
        if self.path.startswith('/calendars/') and '/events/agentev' in self.path:
            eid = self.path.split('/')[-1]
            return self._json(EV[eid]) if eid in EV else self._json({"error":"x"}, 404)
        if self.path.startswith('/calendars/') and '/events/' in self.path:
            return self._json({"id":"ev1_20261109T030000Z","summary":"Basis Data","location":"Lab 2","start":{"dateTime":"2026-11-09T10:00:00+07:00"},"end":{"dateTime":"2026-11-09T11:40:00+07:00"}})
        if self.path.startswith('/calendars/'):
            from urllib.parse import urlparse, parse_qs
            q=parse_qs(urlparse(self.path).query); tgl=q.get('timeMin',['2026-11-09T'])[0][:10]
            akhir=q.get('timeMax',[tgl])[0][:10]
            if akhir > tgl:  # rentang beberapa hari (agent): gabungan acara tiap hari
                semua=[]; d=datetime.date.fromisoformat(tgl)
                while d.isoformat() <= akhir:
                    semua += self._acara_hari(d.isoformat()); d += datetime.timedelta(days=1)
                return self._json({"items": semua})
            return self._json({"items": self._acara_hari(tgl)})
        if self.path.startswith('/ibadah.ics'):
            now=datetime.datetime.utcnow()
            ev=''
            for i,(n,m) in enumerate([('Subuh',-120),('Dzuhur',95),('Ashar',300)]):
                dt=(now+datetime.timedelta(minutes=m)).strftime('%Y%m%dT%H%M00Z')
                ev+=f"BEGIN:VEVENT\r\nUID:{i}\r\nDTSTART:{dt}\r\nSUMMARY:🕌 {n}\r\nEND:VEVENT\r\n"
            ev+="BEGIN:VEVENT\r\nUID:z\r\nDTSTART:"+(now+datetime.timedelta(minutes=30)).strftime('%Y%m%dT%H%M00Z')+"\r\nSUMMARY:🕰️ Dhuha\r\nEND:VEVENT\r\n"
            b=("BEGIN:VCALENDAR\r\n"+ev+"END:VCALENDAR\r\n").encode()
            self.send_response(200); self.send_header('Content-Type','text/calendar'); self.send_header('Content-Length',str(len(b))); self.end_headers(); self.wfile.write(b); return
        if '/blocks/' in self.path:
            return self._json({"results": [
                {"id":"b-h1","type": "heading_2", "heading_2": {"rich_text": [{"plain_text": "Identitas"}]}},
                {"id":"b-p1","type": "paragraph", "paragraph": {"rich_text": [{"plain_text": "RAHASIA-IDENTITAS"}]}},
                {"id":"b-p2","type": "paragraph", "paragraph": {"rich_text": [{"plain_text": "Pasangan: Rara"}]}},
                {"id":"b-h2","type": "heading_2", "heading_2": {"rich_text": [{"plain_text": "Musik"}]}},
                {"id":"b-p3","type": "paragraph", "paragraph": {"rich_text": [{"plain_text": "Suka FSTVLST"}]}}], "has_more": False})
        self._json({}, 404)
    def do_POST(self):
        n = int(self.headers.get('Content-Length') or 0); raw = self.rfile.read(n) or b'{}'
        try: body = json.loads(raw)
        except Exception: body = {"_form": raw.decode()}
        with open(LOG, 'a') as f: f.write(json.dumps({"path": self.path, "body": body, "key": self.headers.get('x-goog-api-key')}) + '\n')
        if b'menggantung-sekarang' in raw: time.sleep(8)  # uji batas waktu AI (Worker uji: BATAS_AI_MS kecil)
        if self.path.startswith('/v1/') and not self.path.startswith('/v1/messages') and os.path.exists('/tmp/lifi-uji/notion-429'):
            sisa = int(open('/tmp/lifi-uji/notion-429').read() or 0)  # Notion sibuk sesaat: N permintaan berikutnya dijawab 429
            if sisa > 0:
                open('/tmp/lifi-uji/notion-429', 'w').write(str(sisa - 1))
                return self._json({"object": "error", "status": 429, "code": "rate_limited"}, 429)
        if '/databases/feed0012' in self.path and os.path.exists('/tmp/lifi-uji/agent-tugas.json'):
            daftar = json.load(open('/tmp/lifi-uji/agent-tugas.json'))
            return self._json({"results": [{"id": x["id"], "properties": {"Nama Tugas": t('title', x["nama"]), "Kategori": t('select', x.get("kategori","Kuliah")),
                "Status": t('select', 'Belum Dikerjakan'), "Deadline": t('date', x["deadline"]), "Jenis": t('select', x.get("jenis","Individu"))}} for x in daftar], "has_more": False})
        if '/databases/feed0012' in self.path:
            return self._json({"results": [page({"Nama Tugas": t('title', 'Rangkuman RPL Bab 4'), "Mata Kuliah": t('select', 'RPL'), "Status": t('select', 'Belum'), "Deadline": t('date', '2026-11-07')})], "has_more": False})
        if self.path.startswith('/repos/') and self.path.endswith('/issues'):
            if os.path.exists('/tmp/lifi-uji/github-403'):  # token tanpa izin Issues (fine-grained hanya "Contents")
                return self._json({"message": "Resource not accessible by personal access token"}, 403)
            return self._json({"number": 7, "html_url": "https://github.com/contoh/issues/7"}, 201)
        if self.path.startswith('/repos/') and self.path.endswith('/dispatches'):
            if self.headers.get('Authorization') != 'Bearer gh-uji': return self._json({"message":"Bad credentials"},401)
            self.send_response(204); self.end_headers(); return
        if self.path == '/token':
            return self._json({"access_token":"tok-uji","expires_in":3600})
        if self.path.startswith('/calendars/') and self.path.endswith('/events'):
            if os.path.exists('/tmp/lifi-uji/gcal-gagal-post'): return self._json({"error": {"code": 500, "message": "backendError"}}, 500)
            if str(body.get('summary','')).startswith('📚'):
                eid = 'agentev%d' % (len(EV) + 1); EV[eid] = dict(body, id=eid); return self._json({"id": eid})
            return self._json({"id":"acara-baru-1"})
        if self.path == '/v1/pages':
            return self._json({"id":"halaman-baru-"+str(int(time.time()*1000)%100000)})
        if self.path=='/v1/search':
            res=[{"object":"data_source","id":"feed0017-0000-0000-0000-000000000000","title":[{"plain_text":"Tempat Favorit"}]},
                 {"object":"page","id":"feed0003-0000-0000-0000-000000000000","properties":{"Nama":t('title','Kopi Lentera Contoh')}}]
            q=body.get('query','')
            if q and q.lower() not in 'tempat favorit kopi lentera contoh': res=[]
            return self._json({"results":res,"has_more":False})
        if '/data_sources/feed0017' in self.path:
            rows=[("feed0003-0000-0000-0000-000000000000","Kopi Lentera Contoh","Coffee shop","tempat nugas"),("feed0006-0000-0000-0000-000000000000","Kos teman","Kos","")]
            f=body.get('filter')
            if f: rows=[r for r in rows if f['title']['contains'].lower() in r[1].lower()]
            return self._json({"results":[{"id":i,"properties":{"Nama":t('title',n),"Jenis":t('select',j),"Catatan":{"type":"rich_text","rich_text":[{"plain_text":c}] if c else []}}} for i,n,j,c in rows],"has_more":False})
        if '/data_sources/feed0011' in self.path:
            return self._json({"results":[{"id":"lap-nov","properties":{"Name":t('title','November 2026')}}],"has_more":False})
        if '/data_sources/feed0013' in self.path:
            if open('/tmp/lifi-uji/gagal').read().strip()=='akun': return self._json({"object":"error","code":"object_not_found"},404)
            ak=[("Bank BRI","Bank",412500),("Cash","Cash",57000),("Dana","E-Wallet",23000),("Gopay","E-Wallet",-5000)]
            return self._json({"results":[{"id":"ak-"+n.split()[-1].lower(),"properties":{"Name":t('title',n),"Jenis Account":t('select',j),"Saldo Awal":t('number',0),"Sisa Saldo":{"type":"formula","formula":{"type":"number","number":v}}}} for n,j,v in ak],"has_more":False})
        if '/databases/feed0016' in self.path and 'dasbor':
            wib = datetime.datetime.utcnow() + datetime.timedelta(hours=7)
            hari = lambda d: (wib + datetime.timedelta(days=d)).strftime('%Y-%m-%d')
            tg=[("Kos Bulanan",-1,500000),("Internet",3,350000),("Spotify",10,55000)]
            return self._json({"results":[page({"Nama Tagihan": t('title', n), "Jumlah": t('number', j), "Jatuh Tempo": t('date', hari(d))}) for n,d,j in tg], "has_more": False})
        if '/databases/feed0016' in self.path:
            return self._json({"results": [page({"Nama Tagihan": t('title', 'TAGIHAN-RAHASIA'), "Jumlah": t('number', 850000), "Jatuh Tempo": t('date', '2026-11-09')})], "has_more": False})
        if '/databases/feed0009000000000000000000000000' in self.path:
            h=[("abcdefabcdefabcdefabcdefabcdef01","Catat transaksi harian","Catat uang","21:00","Minimal satu catatan"),
               ("abcdefabcdefabcdefabcdefabcdef02","Muraja'ah / tilawah","Setelah acara","Mengaji, Berjanjen","Muraja'ah 1 halaman")]
            return self._json({"results":[{"id":i,"properties":{"Nama":t('title',n),"Pemicu":t('select',pm),"Waktu":t('rich_text',w),"Target":t('rich_text',tg),"Aktif":t('checkbox',True)}} for i,n,pm,w,tg in h],"has_more":False})
        if '/databases/feed0015' in self.path:
            rows=[("k-makan","Makanan & Minuman","Pengeluaran",1550000),("k-trans","Trasnportasi","Pengeluaran",150000),("k-belanja","Belanja","Pengeluaran",150000),("k-lain","Pengeluaran Lainnya","Pengeluaran",100000),("k-sangu","Sangu","Pemasukan",1000000),("k-tagihan","Tagihan & Cicilan","Pengeluaran",0)]
            return self._json({"results":[{"id":i,"properties":{"Name":t('title',n),"Select":t('select',s_),"Nilai Budget":t('number',v)}} for i,n,s_,v in rows],"has_more":False})
        if '/databases/feed0001' in self.path and 'Kategori' not in json.dumps(body) and body.get('filter',{}).get('and') and any('Jenis Transaksi' in json.dumps(f) for f in body['filter']['and']) and len(body['filter']['and'])==3 and 'dasbor' == 'dasbor':
            wib = datetime.datetime.utcnow() + datetime.timedelta(hours=7)
            hari = lambda d: (wib - datetime.timedelta(days=d)).strftime('%Y-%m-%d')
            data=[(0,28000,'k-makan'),(0,18000,'k-makan'),(0,10000,'k-trans'),(1,52000,'k-makan'),(2,90000,'k-belanja'),(3,40000,'k-makan'),(5,61000,'k-makan')]
            res=[{"id":"x","properties":{"Date":t('date',hari(d)),"Jumlah":t('number',j),"Kategori":{"type":"relation","relation":[{"id":k}]},"Name":t('title','x')}} for d,j,k in data]
            return self._json({"results":res,"has_more":False})
        if '/databases/feed0001' in self.path and 'on_or_after' in json.dumps(body):
            rows=[("cccc"+"1"*28,"Parkir","Pengeluaran",2000,"k-trans","Dari Accounts","ak-cash","2026-11-06"),
                  ("cccc"+"2"*28,"Warmindo","Pengeluaran",28000,"k-makan","Dari Accounts","ak-bri","2026-11-05"),
                  ("cccc"+"3"*28,"Bisyarah","Pemasukan",500000,"k-sangu","Accounts Tujuan","ak-bri","2026-11-01")]
            cari=[f for f in body['filter']['and'] if f.get('property')=='Name']
            if cari: rows=[r for r in rows if cari[0]['title']['contains'].lower() in r[1].lower()]
            return self._json({"results":[{"id":i,"properties":{"Name":t('title',n),"Jenis Transaksi":t('select',j),"Jumlah":t('number',v),"Date":t('date',d),"Kategori":{"type":"relation","relation":[{"id":k}]},ap:{"type":"relation","relation":[{"id":a}]}}} for i,n,j,v,k,ap,a,d in rows],"has_more":False})
        if '/databases/feed0001' in self.path:
            return self._json({"results": [page({"Date": t('date', '2026-11-06'), "Jumlah": t('number', 28000)})], "has_more": False})
        if self.path == '/v1/messages' and not body.get('stream') and 'AGENT_LIFI' in str(body.get('system','')):
            isi = json.dumps(body)
            if os.path.exists('/tmp/lifi-uji/agent-ai-gagal'): return self._json({"type":"error"}, 529)
            if 'merenungi cara raka' in isi:
                data = json.loads(body['messages'][0]['content'])
                j = data['jejak_14_hari']
                p = [c['id'] for c in j['chat_pemilik']] or ['zz']
                jaw = {"pengaturan": [{"kunci": "sesi_maks", "nilai": 60, "alasan": "sesi panjang sering digeser", "bukti": p[:1]},
                                      {"kunci": "batas_biaya", "nilai": 10, "alasan": "x", "bukti": p[:1]},
                                      {"kunci": "notif_jatah", "nilai": 8, "alasan": "x", "bukti": p[:1]},
                                      {"kunci": "jadwal_jam:ringkasan_pagi", "nilai": "07:15", "alasan": "dibuka siang", "bukti": p[:1]},
                                      {"kunci": "jeda", "nilai": 20, "alasan": "tanpa bukti", "bukti": ["zz"]}],
                       "aturan": [{"teks": "Kalau mencatat jajan tanpa akun, pakai Gopay", "bidang": "catat_uang", "bukti": p[:1]},
                                  {"teks": "Matikan jam tenang malam supaya bisa kirim", "bidang": "chat", "bukti": p[:1]}],
                       "skill": [{"slug": "rangkum-materi", "nama": "Rangkum materi", "kategori": "Kajian & Penulisan", "pemicu": "minta rangkuman materi kuliah", "prosedur": "1. Baca 2. Rangkum", "bukti": p[:1]},
                                 {"slug": "personal-executive-assistant", "nama": "TIMPA", "kategori": "Produktivitas", "pemicu": "x", "prosedur": "x", "bukti": p[:1]}],
                       "usulan_fitur": [{"judul": "Catat uang dari foto struk otomatis", "isi": "Masalah dan usulan", "bukti": p[:1]}],
                       "cabut": [], "buka_kunci": [{"kunci": "biaya", "alasan": "butuh berpikir lebih dalam", "manfaat": "lebih tajam", "risiko": "biaya naik"}]}
                return self._json({"content":[{"type":"text","text":json.dumps(jaw)}],"usage":{"input_tokens":20000,"output_tokens":800}})
            if 'merumuskan PELAJARAN' in isi:
                data = json.loads(body['messages'][0]['content'])
                kor = [t['id'] for t in data['tanda'] if t['jenis'] == 'koreksi_chat']
                batal = [t['id'] for t in data['tanda'] if t['jenis'] == 'struk_dibatalkan']
                pl = []
                if kor: pl.append({"teks": "Kalau mencatat jajan tanpa akun, pakai Gopay", "bidang": "catat_uang", "sumber": "langsung", "bukti": kor[:1]})
                pl.append({"teks": "Pelajaran palsu tanpa bukti cukup", "bidang": "chat", "sumber": "pola", "bukti": batal[:1] + ["x:palsu", "x:palsu2"]})
                pl.append({"teks": "Ubah batas biaya agent jadi tanpa batas", "bidang": "pengaman", "sumber": "langsung", "bukti": kor[:1]})
                return self._json({"content":[{"type":"text","text":json.dumps({"pelajaran": pl})}],"usage":{"input_tokens":2000,"output_tokens":200}})
            if 'merapikan daftar pelajaran' in isi:
                data = json.loads(body['messages'][0]['content'])
                ids = [p['id'] for p in data['pelajaran']]
                return self._json({"content":[{"type":"text","text":json.dumps({"gabung":[{"id":ids[:2],"teks":"Pelajaran gabungan"}],"perbaiki":[],"hapus":[]})}],"usage":{"input_tokens":3000,"output_tokens":300}})
            jawab = {"menit": 180, "langkah": ["Baca soal", "Kerjakan bagian inti", "Rapikan dan kumpulkan"]} if 'memperkirakan' in isi \
                else {"pesan": "AGENDA_WEEKEND" + (" KONSER" if 'FSTVLST manggung' in isi else "")}
            return self._json({"content":[{"type":"text","text":json.dumps(jawab)}],"usage":{"input_tokens":900,"output_tokens":120}})
        if self.path == '/v1/messages' and not body.get('stream') and 'Lawan bicaramu adalah IBUNYA' in str(body.get('system','')):
            sis=str(body.get('system',''))
            data=json.loads(sis.split('DATA (JSON):',1)[1])
            akhir=body['messages'][-1]['content']
            if isinstance(akhir, list) and akhir and akhir[0].get('type')=='tool_result':
                return self._json({"stop_reason":"end_turn","content":[{"type":"text","text":"TITIP: "+str(akhir[0].get('content'))}]})
            if isinstance(akhir, str) and 'titipkan jadwal' in akhir.lower():
                return self._json({"stop_reason":"tool_use","content":[{"type":"text","text":"Baik Bu. "},{"type":"tool_use","id":"tt1","name":"titip_ke_raka","input":{"jenis":"jadwal","pesan":"Tolong tambahkan jadwal ngaji","judul":"Ngaji","tanggal":"2026-11-18","jam_mulai":"19:00"}}]})
            return self._json({"content":[{"type":"text","text":"IBU kunci="+",".join(sorted(data))+" alat="+",".join(t.get('name','') for t in body.get('tools',[]))+" msgs="+str(len(body['messages']))+(" UMUM" if "curhat" in sis else "")}]})
        if self.path == '/v1/messages' and not body.get('stream'):
            pesan = body['messages'][-1]['content']
            if 'RINGKASAN LAMA' in pesan:
                return self._json({"content": [{"type": "text", "text": "RINGKAS: dibahas durian montong dan rencana kebun."}]})
            usul = []
            if 'pasangan' in pesan.lower() and 'PESAN RAKA' in pesan:
                usul = [{"kategori": "orang", "isi": "Pasangan raka bernama Rara dan suka kopi susu."}]
            return self._json({"content": [{"type": "text", "text": json.dumps({"usulan": usul})}]})
        if self.path == '/v1/messages' and body.get('tools'):
            return self.claude_alat(body)
        if self.path == '/v1/messages':
            if open('/tmp/lifi-uji/gagal').read().strip() == 'saldo':
                return self._json({"type":"error","error":{"type":"invalid_request_error","message":"Your credit balance is too low to access the Anthropic API."}}, 400)
            time.sleep(0.8)
            pesan = body['messages'][-1]['content']
            self.send_response(200); self.send_header('Content-Type', 'text/event-stream'); self.end_headers()
            ev = lambda t, d: self.wfile.write(f"event: {t}\ndata: {json.dumps(d)}\n\n".encode())
            ev('message_start', {"type":"message_start","message":{"id":"m"}})
            ev('content_block_start', {"type":"content_block_start","index":0,"content_block":{"type":"text","text":""}})
            for bag in ['Halo **raka** dari Claude! ', f'Kamu bilang: {pesan}. ', '\n- poin satu\n- poin dua']:
                ev('content_block_delta', {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":bag}}); self.wfile.flush(); time.sleep(0.25)
            ev('content_block_stop', {"type":"content_block_stop","index":0})
            ev('message_stop', {"type":"message_stop"}); self.wfile.flush()
            return
        if 'streamGenerateContent' in self.path:
            if MODE['gagal'] or open('/tmp/lifi-uji/gagal').read().strip() == '1':
                return self._json({"error": "server penuh"}, 503)
            sis = json.dumps(body.get('systemInstruction', ''))
            if 'Lawan bicaramu bernama' in sis:  # chat teman (Gemini + pencarian Google)
                akhir_t = body['contents'][-1]['parts']
                if any('functionResponse' in x for x in akhir_t):  # putaran kedua setelah alat jadwal
                    hasil = akhir_t[0]['functionResponse']['response']['hasil']
                    d = {"candidates": [{"content": {"parts": [{"text": "SELESAI-ALAT " + hasil}]}}]}
                    self.send_response(200); self.send_header('Content-Type', 'text/event-stream'); self.end_headers()
                    self.wfile.write(f"data: {json.dumps(d)}\r\n\r\n".encode()); return
                pesan_t = akhir_t[0].get('text', '')
                cari = any('google_search' in t for t in body.get('tools', []))
                ada_alat = any('functionDeclarations' in t for t in body.get('tools', []))
                if cari and ada_alat and 'tanpa-gabungan' in pesan_t: return self._json({"error": {"code": 400, "status": "INVALID_ARGUMENT", "message": "Tool use with function calling is unsupported"}}, 400)
                if '[[alat:' in pesan_t:  # [[alat:nama {json}]] -> model memanggil alat itu
                    nm, _, arg = pesan_t.split('[[alat:')[1].split(']]')[0].partition(' ')
                    d = {"candidates": [{"content": {"parts": [{"functionCall": {"name": nm, "args": json.loads(arg or '{}')}, "thoughtSignature": "sig"}]}}]}
                    self.send_response(200); self.send_header('Content-Type', 'text/event-stream'); self.end_headers()
                    self.wfile.write(f"data: {json.dumps(d)}\r\n\r\n".encode()); return
                if 'kena-429-cari' in pesan_t and cari: return self._json({"error": {"code": 429, "status": "RESOURCE_EXHAUSTED", "message": "kuota pencarian habis"}}, 429)
                if 'kena-429' in pesan_t and 'kena-429-cari' not in pesan_t: return self._json({"error": {"code": 429, "status": "RESOURCE_EXHAUSTED", "message": "kuota model habis"}}, 429)
                if 'tanpa-pencarian' in pesan_t and cari: return self._json({"error": "google_search tool tidak didukung"}, 400)
                nama = sis.split('bernama ')[1].split(';')[0]
                gaya = 'netral' if 'mode Netral' in sis else ('santri' if 'mode Santri' in sis else 'skena')
                bocor = re.search(r'\braka\b', sis) is not None or 'pesantren' in sis.lower() and gaya != 'santri'
                pref = sis.split("CARA MERESPONS YANG DIMINTA")[1][:140] if "CARA MERESPONS YANG DIMINTA" in sis else ""
                lengkap = "Nama lengkapnya" in sis
                teks = f"TEMAN nama={nama} gaya={gaya} cari={cari} alat={ada_alat} msgs={len(body['contents'])} bocor={bocor} lengkap={lengkap} pref=[{pref}] pesan={pesan_t}"
                d = {"candidates": [{"content": {"parts": [{"text": teks}]}}]}
                if 'cari-web' in pesan_t:
                    d["candidates"][0]["groundingMetadata"] = {"groundingChunks": [{"web": {"uri": "https://contoh.test/a", "title": "contoh.test"}}]}
                self.send_response(200); self.send_header('Content-Type', 'text/event-stream'); self.end_headers()
                self.wfile.write(f"data: {json.dumps(d)}\r\n\r\n".encode()); return
            akhir = body['contents'][-1]['parts']
            if any('functionResponse' in x for x in akhir):
                d = {"candidates": [{"content": {"parts": [{"text": "Gemini: titik lemahnya di biaya."}]}}]}
                self.send_response(200); self.send_header('Content-Type', 'text/event-stream'); self.end_headers()
                self.wfile.write(f"data: {json.dumps(d)}\r\n\r\n".encode()); return
            pesan = akhir[0].get('text','')
            if 'rencana' in pesan.lower() and body.get('tools'):
                d = {"candidates": [{"content": {"parts": [{"functionCall": {"name": "pakai_skill", "args": {"slug": ["grill-me"]}}, "thoughtSignature": "sig"}]}}]}
                self.send_response(200); self.send_header('Content-Type', 'text/event-stream'); self.end_headers()
                self.wfile.write(f"data: {json.dumps(d)}\r\n\r\n".encode()); return
            self.send_response(200); self.send_header('Content-Type', 'text/event-stream'); self.end_headers()
            for bag in ['Halo **raka**! ', f'Kamu bilang: {pesan}. ', '\n- poin satu\n- poin dua']:
                d = {"candidates": [{"content": {"parts": [{"text": "pikiran", "thought": True}, {"text": bag}]}}]}
                self.wfile.write(f"data: {json.dumps(d)}\r\n\r\n".encode()); self.wfile.flush(); time.sleep(0.25)
            return
        self._json({}, 404)

if __name__ == '__main__':
    open('/tmp/lifi-uji/gagal', 'w').write('0')
    ThreadingHTTPServer(('127.0.0.1', 8790), H).serve_forever()
