// Mode ngobrol: ruang curhat/diskusi/merancang. Tanpa data operasional dan alat aksi; hanya ingatan (baca saja).
import { perluDataNotion } from './riwayat.js';

const KATA_CURHAT = /\b(curhat|galau|sedih|capek|cape|lelah|stres|stress|bingung|kesel|kesal|marah|kecewa|takut|cemas|khawatir|overthinking|kangen|rindu|pasangan|pacar|gebetan|hubungan|putus|sakit hati|pengen cerita|mau cerita|ngobrol|diskusi|menurutmu|menurut kamu|pendapatmu|brainstorm|merancang)\b/i;
// Hal yang butuh alat: begitu muncul, kembali ke mode biasa walau pengguna memilih ngobrol.
// 'obrolan' ikut di sini: bertanya soal isi obrolan (mis. "tampilkan obrolan pasangan terbaru") butuh alat baca,
// dan kata 'pasangan' sendiri ada di KATA_CURHAT — tanpa ini pemilik tidak pernah bisa bertanya soal obrolan Dinda.
const KATA_ALAT = /\b(catat|catatin|tambahin|tambahkan|hapus|lunasi|lunasin|ingatkan|ingetin|jadwalkan|pindahkan|geser|bayar|berita|cari di internet|obrolan)\b/i;

// mode: 'ngobrol' | 'biasa' | 'auto' (lainnya = auto). sebelumnya: mode giliran lalu, supaya balasan pendek ("iya juga") tidak memutus obrolan.
export function tentukanNgobrol(mode, sebelumnya, teks, riwayat, adaGambar) {
  if (adaGambar || mode === 'biasa' || KATA_ALAT.test(teks) || perluDataNotion(teks, riwayat, false)) return false;
  return mode === 'ngobrol' || KATA_CURHAT.test(teks) || sebelumnya === 'ngobrol';
}

export const ALAT_INGATAN = {
  name: 'cari_ingatan',
  description: 'Cari ingatan Li-Fi tentang raka (hal yang sudah dia setujui disimpan) berdasarkan kata kunci. Hanya membaca, tidak mengubah apa pun. Pakai saat ingin mengenal konteks hidupnya (orang terdekat, kebiasaan, hal yang sedang dia jalani).',
  input_schema: { type: 'object', properties: { kata: { type: 'string', description: 'Kata kunci, kosong = ingatan terbaru' } } },
};

export async function cariIngatan(env, kata) {
  const { results } = await env.DB.prepare("SELECT kategori, isi FROM ingatan WHERE status = 'aktif' ORDER BY disematkan DESC, diubah DESC").all();
  const k = String(kata || '').toLowerCase().trim();
  const cocok = (k ? results.filter((r) => `${r.kategori} ${r.isi}`.toLowerCase().includes(k)) : results).slice(0, 10);
  return cocok.length ? cocok.map((r) => `- [${r.kategori}] ${r.isi}`).join('\n') : 'Tidak ada ingatan yang cocok.';
}
