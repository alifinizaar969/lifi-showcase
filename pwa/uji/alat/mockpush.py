"""Mock push service: verifies VAPID JWT (ES256) and decrypts aes128gcm payload (RFC 8291)."""
import base64, json, os
os.makedirs('/tmp/lifi-uji', exist_ok=True)
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import encode_dss_signature
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

LOG = '/tmp/lifi-uji/push-log.jsonl'
b64u = lambda b: base64.urlsafe_b64encode(b).rstrip(b'=').decode()
db64u = lambda s: base64.urlsafe_b64decode(s + '=' * (-len(s) % 4))

priv = ec.generate_private_key(ec.SECP256R1())
pub = priv.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
auth = os.urandom(16)
json.dump({'endpoint': 'http://127.0.0.1:8791/push/hp1', 'keys': {'p256dh': b64u(pub), 'auth': b64u(auth)}},
          open('/tmp/lifi-uji/push-sub.json', 'w'))


def hkdf(salt, ikm, info, n):
    return HKDF(hashes.SHA256(), n, salt, info).derive(ikm)


def dekripsi(body):
    salt, rs, idlen = body[:16], int.from_bytes(body[16:20], 'big'), body[20]
    as_pub = body[21:21 + idlen]
    ct = body[21 + idlen:]
    shared = priv.exchange(ec.ECDH(), ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), as_pub))
    ikm = hkdf(auth, shared, b'WebPush: info\x00' + pub + as_pub, 32)
    cek = hkdf(salt, ikm, b'Content-Encoding: aes128gcm\x00', 16)
    nonce = hkdf(salt, ikm, b'Content-Encoding: nonce\x00', 12)
    pt = AESGCM(cek).decrypt(nonce, ct, None)
    assert pt[-1] == 2, 'delimiter'
    return rs, pt[:-1].decode()


def cek_vapid(h):
    a = h.get('Authorization', '')
    t = a.split('t=')[1].split(',')[0].strip()
    k = a.split('k=')[1].strip()
    kepala, isi, tanda = t.split('.')
    sig = db64u(tanda)
    der = encode_dss_signature(int.from_bytes(sig[:32], 'big'), int.from_bytes(sig[32:], 'big'))
    kp = ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), db64u(k))
    kp.verify(der, f'{kepala}.{isi}'.encode(), ec.ECDSA(hashes.SHA256()))
    return json.loads(db64u(kepala)), json.loads(db64u(isi))


class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass

    def do_POST(self):
        n = int(self.headers.get('Content-Length') or 0)
        body = self.rfile.read(n)
        rec = {'path': self.path}
        code = 201
        if self.path.startswith('/push/'):
            if self.path == '/push/mati':
                code = 410
            else:
                try:
                    rec['jwt_kepala'], rec['jwt_isi'] = cek_vapid(self.headers)
                    rec['rs'], rec['payload'] = dekripsi(body)
                    rec['enc'] = self.headers.get('Content-Encoding')
                    rec['urgency'] = self.headers.get('Urgency')
                    rec['ttl'] = self.headers.get('TTL')
                except Exception as e:
                    rec['galat'] = repr(e); code = 400
        elif self.path.startswith('/perantara'):
            code = 500 if 'gagal' in self.path else 200
        rec['code'] = code
        with open(LOG, 'a') as f: f.write(json.dumps(rec) + '\n')
        self.send_response(code); self.send_header('Content-Length', '0'); self.end_headers()


ThreadingHTTPServer(('127.0.0.1', 8791), H).serve_forever()
