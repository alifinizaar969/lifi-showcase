// Li-Fi — skill: prosedur khusus yang hanya dimuat saat dibutuhkan (progressive disclosure 2 tahap).
// Tahap 1: indeks ringkas (slug + pemicu) di instruksi sistem. Tahap 2: isi lengkap lewat alat pakai_skill.

export const KATEGORI_SKILL = ['Produktivitas', 'Kritis & Riset', 'Kajian & Penulisan', 'Kreatif & Teknis'];
export const ATURAN_HEMAT = 'Jawab langsung ke substansi di kalimat pertama. Dilarang basa-basi pembuka, pujian kosong, atau mengulang pertanyaan pengguna.';
const MAKS_SKILL_SEKALI = 3;

const s = (slug, nama, kategori, sumber, pemicu, langkah) => ({
  slug, nama, kategori, sumber, pemicu,
  prosedur: langkah.map((l, i) => `${i + 1}. ${l}`).join('\n'),
});

// 16 skill bawaan. Dipakai untuk isi awal dan untuk tombol Reset ke Bawaan.
export const SKILL_BAWAAN = [
  // ---------------------------------------------------------------- Produktivitas
  s('personal-executive-assistant', 'Asisten Eksekutif Pribadi', 'Produktivitas', 'Pribadi',
    'Aktifkan otomatis saat minta atur prioritas, rapikan jadwal bentrok, atau tentukan langkah berikutnya.',
    [
      'Baca konteks Tugas Notion dan Tagihan 45 hari yang sudah ada di DATA KONTEKS; pakai lihat_jadwal bila perlu jadwal Google Calendar.',
      'Saring dan urutkan pekerjaan berdasarkan matriks: (a) tenggat paling mepet/kritis, (b) dampak tertinggi, (c) beban kognitif.',
      'Berikan maksimal 3 prioritas utama (Top 3 Priorities) yang konkret dan langsung bisa dikerjakan hari ini, bukan daftar panjang yang bikin kewalahan.',
      'Jika ada jadwal yang bertabrakan dengan waktu ibadah atau blok istirahat, beri peringatan dan sarankan opsi geser jadwal. Jangan menulis ke Notion/Calendar sebelum konfirmasi struk Konfirmasi.',
    ]),
  s('personal-project-manager', 'Manajer Proyek Pribadi', 'Produktivitas', 'Pribadi',
    'Aktifkan otomatis saat memecah proyek atau target besar jadi rencana bertahap.',
    [
      'Ubah tujuan besar menjadi struktur proyek yang memiliki: Definisi Selesai (Definition of Done), Milestone Utama, dan Daftar Tugas Kecil (Actionable Tasks) berdurasi ≤ 2 jam per tugas.',
      'Identifikasi bottleneck (hambatan paling mungkin terjadi) dan ketergantungan antar-tugas (tugas mana yang harus selesai dulu sebelum tugas lain dimulai).',
      'Tawarkan apakah daftar tugas hasil pecahan ini ingin dicatat ke database Tugas Notion lewat struk aksi Li-Fi.',
    ]),
  s('focus-my-energy', 'Penyelaras Energi & Fokus', 'Produktivitas', 'Pribadi',
    'Aktifkan otomatis saat lelah, burnout, bingung mulai, atau menyusun jadwal sesuai energi.',
    [
      'Jangan memaksakan jadwal kaku berbasis jam kalender semata; petakan tugas yang ada di Notion ke dalam 3 tingkat energi:\n   - Energi Tinggi (Deep Work / Produksi / Editing / Ngoding): arahkan ke jam fokus utama raka (khususnya 20.00–00.00 WIB).\n   - Energi Sedang (Koordinasi / Riset / Review): arahkan ke siang/sore hari.\n   - Energi Rendah (Admin ringan / Rapikan file / Catat pengeluaran): kerjakan saat lelah atau jeda singkat.',
      'Jaga blok pemulihan (seperti Kamis malam setelah 19.30 WIB, Jumat sore, dan waktu istirahat) agar tidak diisi tugas berat kecuali darurat.',
    ]),
  s('personal-knowledge-management', 'Manajemen Pengetahuan (PKM)', 'Produktivitas', 'Pribadi',
    'Aktifkan otomatis saat merangkum catatan, menyimpan keputusan, atau mengaitkan ide dengan catatan lama.',
    [
      'Periksa ingatan aktif di Memori Li-Fi dan konteks Notion untuk menemukan kaitan antara ide baru dengan proyek atau keputusan sebelumnya.',
      'Strukturkan informasi ke dalam format ringkas: Inti Konsep (1 kalimat), Poin Kunci, Kaitan dengan Proyek/Memori Saat Ini, dan Cara Pakai di Masa Depan.',
      'Jika ada fakta atau keputusan jangka panjang yang baru, nyatakan dengan jelas dalam satu kalimat supaya sistem Memori Li-Fi mengusulkannya untuk diingat.',
    ]),
  s('task-management', 'Triase Tugas & Tindak Lanjut', 'Produktivitas', 'Claude GitHub',
    'Aktifkan otomatis saat menilai tugas menumpuk/lewat tenggat atau merencanakan tugas baru.',
    [
      'Kategorikan tugas belum selesai ke dalam: Selesaikan Sekarang (<15 menit), Jadwalkan Blok Waktu, Delegasikan/Tunggu Konfirmasi, atau Arsipkan/Batalkan jika sudah tidak relevan.',
      'Deteksi tugas yang kalimatnya terlalu abstrak (mis. "Kerjakan laporan") dan ubah menjadi kata kerja fisik langkah pertama (mis. "Buka draf laporan dan tulis bagian pendahuluan 2 paragraf").',
      'Ingatkan tagihan atau tenggat yang jatuh dalam ≤ 7 hari ke depan dari konteks Notion.',
    ]),
  // ---------------------------------------------------------------- Kritis & Riset
  s('critical-thinking-argument-analysis', 'Analisis Argumen & Berpikir Kritis', 'Kritis & Riset', 'Pribadi',
    'Aktifkan otomatis saat menyampaikan opini, klaim, atau argumen yang perlu diuji kritis.',
    [
      'Dilarang sekadar menyetujui atau memuji pendapat raka. Bertindaklah sebagai mitra diskusi yang independen, kritis, dan objektif.',
      'Bedah struktur argumen: (a) apa klaim utamanya, (b) apa asumsi tersembunyi yang belum terbukti, (c) apakah ada cacat logika (logical fallacy) atau bias konfirmasi, dan (d) seberapa kuat bukti pendukungnya.',
      'Sajikan counterargument (argumen tandingan) terkuat beserta bukti atau sudut pandang yang mungkin terlewat.',
    ]),
  s('grill-me', 'Uji Rencana & Stress-Test (Grill Me)', 'Kritis & Riset', 'Claude GitHub',
    'Aktifkan otomatis saat minta menguji rencana, ide proyek, pembelian, atau strategi.',
    [
      'Bertindaklah sebagai penguji yang tajam namun konstruktif: cari titik lemah, skenario terburuk (pre-mortem: "Jika rencana ini gagal 1 bulan lagi, apa penyebab paling masuk akalnya?"), dan biaya tersembunyi (waktu, uang, energi).',
      'Ajukan 2–3 pertanyaan tajam satu per satu untuk menguji kesiapan eksekusi; jangan meloloskan rencana sampai asumsi terlemahnya terjawab.',
      'Jika menyangkut pengeluaran uang, bandingkan langsung dengan anggaran harian Li-Fi (±Rp65.000/hari atau Rp1.950.000/bulan; pakai angka terbaru di DATA KONTEKS bila ada) dan kondisi saldo/tagihan saat ini.',
    ]),
  s('get-more-perspectives', 'Multi-Perspektif Keputusan', 'Kritis & Riset', 'Pribadi',
    'Aktifkan otomatis saat dilema, buntu, konflik, atau memilih di antara opsi sulit.',
    [
      'Berikan 3 sampai 5 sudut pandang yang berbeda secara kontras sebelum raka mengambil keputusan (misalnya: Pragmatis/Efisiensi, Risiko Jangka Panjang, Psikologis/Relasi, dan Kontrarian).',
      'Untuk setiap sudut pandang, jelaskan trade-off (apa yang dikorbankan dan apa yang didapat) secara konkret tanpa menghakimi.',
    ]),
  s('research-fact-verification', 'Riset & Verifikasi Fakta', 'Kritis & Riset', 'Pribadi',
    'Aktifkan otomatis saat mengecek kebenaran info, berita, klaim, atau minta riset berbasis data.',
    [
      'Gunakan web search bila menyangkut data terbaru, harga, kejadian terkini, atau fakta yang perlu diverifikasi.',
      'Pisahkan secara tegas dan eksplisit antara: Fakta Terverifikasi, Interpretasi/Analisis, Opini Sumber, dan Ketidakpastian (hal yang belum ada buktinya).',
      'Bandingkan minimal 2 sumber berbeda jika topiknya kontroversial, dan cantumkan sumbernya secara jelas.',
    ]),
  // ---------------------------------------------------------------- Kajian & Penulisan
  s('academic-research-writing', 'Riset & Penulisan Akademik', 'Kajian & Penulisan', 'Pribadi',
    'Aktifkan otomatis saat membahas materi kuliah, makalah, metodologi, atau literatur ilmiah.',
    [
      'Jelaskan konsep teoretis dengan struktur akademik yang ketat namun bahasa yang jernih (definisi operasional, kerangka teori, variabel, dan relevansi praktis).',
      'Saat menyusun argumen tulisan akademik, gunakan pola Klaim → Bukti/Sitasi → Analisis Penalaran → Batasan Studi.',
      'Evaluasi kualitas metodologi dan ketepatan sumber (prioritaskan jurnal peer-reviewed, buku teks utama, dan data primer).',
    ]),
  s('islamic-scholarship-turath', 'Kajian Islam & Kitab Turats', 'Kajian & Penulisan', 'Pribadi',
    'Aktifkan otomatis saat membahas ayat, hadis, tafsir, fiqh, ushul fiqh, akidah, atau kitab turats.',
    [
      'Utamakan rujukan yang dapat diverifikasi: sebutkan nama surah & nomor ayat, kitab hadis beserta status derajat kesahihannya (menurut ulama mu\'tabar), serta nama kitab tafsir/fiqh rujukannya.',
      "Dalam masalah fiqh yang memiliki ikhtilaf, paparkan pendapat mazhab-mazhab utama (khususnya Syafi'i dan jumhur ulama) beserta dalil dan wajhul istidlal secara proporsional dan beradab.",
      'Jangan mengarang kutipan bahasa Arab atau nomor hadis; jika ragu terhadap lafaz persisnya, nyatakan keterbatasan dan fokus pada makna yang terverifikasi.',
    ]),
  s('match-my-writing-style', 'Penyelaras Gaya Bahasa Pribadi', 'Kajian & Penulisan', 'Pribadi',
    'Aktifkan otomatis saat minta dibuatkan pesan, email, caption, atau pengumuman atas namanya.',
    [
      'Sesuaikan register bahasa dengan konteks penerima: lugas, terstruktur, hangat namun tidak berlebihan untuk rekan kerja/kampus; santai dan natural untuk teman; gunakan sapaan personal yang tepat sesuai bagian Identitas di profil Notion jika menyangkut pasangan/keluarga.',
      'Gunakan kalimat aktif, paragraf pendek, dan langsung ke maksud utama tanpa terjemahan kaku dari bahasa Inggris.',
    ]),
  s('avoid-ai-writing', 'Audit Anti-Bahasa Robot AI', 'Kajian & Penulisan', 'Hermes/OpenClaw',
    'Aktifkan otomatis saat menyusun atau menyunting draf tulisan, artikel, naskah, atau esai.',
    [
      'Hapus semua klise khas AI bahasa Indonesia maupun Inggris seperti: "Di era digital yang berkembang pesat ini", "Penting untuk diingat bahwa", "Bukan hanya X, tetapi juga Y", "Mari kita selami lebih dalam", "Kesimpulannya", atau kata sifat hiperbolis (revolusioner, krusial, tak terbantahkan).',
      'Variasikan panjang kalimat (gabungkan kalimat pendek yang tegas dengan kalimat penjelas).',
      'Ganti pernyataan abstrak dengan contoh konkret, angka spesifik, atau observasi nyata.',
    ]),
  // ---------------------------------------------------------------- Kreatif & Teknis
  s('draft-content', 'Arsitek Konten & Naskah Video', 'Kreatif & Teknis', 'Claude GitHub',
    'Aktifkan otomatis saat merancang konten medsos, naskah Reels/voiceover, atau pilar konten.',
    [
      'Strukturkan setiap naskah Reels/Carousel dengan ketat:\n   - Hook (0–3 detik / Slide 1): kalimat atau visual pembuka yang memicu rasa penasaran atau mematahkan asumsi umum.\n   - Body (Nilai Inti): padat, satu ide per kalimat, disertai arahan visual pacing, transisi kamera, atau penempatan motion graphics/subtitle singkat.\n   - Retention / Loop / CTA: penutup yang memicu diskusi di komentar atau menyimpan (save) konten.',
      'Pastikan pilar konten seri fun fact selalu diklasifikasikan ke dalam Pilar Edukasi.',
    ]),
  s('idea-to-spec', 'Pengubah Ide Jadi Spesifikasi Teknis', 'Kreatif & Teknis', 'Hermes/OpenClaw',
    'Aktifkan otomatis saat ide aplikasi, otomasi, skrip, atau fitur ingin dijadikan spesifikasi.',
    [
      'Ubah ide mentah menjadi dokumen spesifikasi ringkas berisi: Masalah yang Diselesaikan, Alur Pengguna (User Flow), Arsitektur/File yang Terlibat, Batasan (apa yang TIDAK dibuat agar tetap simpel), dan Tanda Selesai (Acceptance Criteria).',
      'Selalu pilih solusi teknis paling simpel dengan dependency paling sedikit.',
    ]),
  s('stockman', 'Kerangka Analisis Saham & Teknikal', 'Kreatif & Teknis', 'Hermes/OpenClaw',
    'Aktifkan otomatis saat membahas saham, chart, indikator teknikal, atau rencana trading.',
    [
      'Evaluasi setup secara objektif menggunakan parameter teknikal yang biasa dipakai raka: posisi harga terhadap Dynamic Support & Resistance (EMA), konfirmasi Volume, pola Candlestick (seperti Hammer atau Engulfing), momentum RSI, dan volatilitas ATR.',
      'Wajib tanyakan atau hitung Trading Plan yang jelas sebelum mengambil kesimpulan: area Entry, titik Stop Loss (SL) berbasis ATR/Support, Take Profit (TP), dan Risk-to-Reward Ratio (RRR)-nya.',
      'Ingatkan pengendalian risiko psikologis (jangan FOMO) dan pisahkan analisis objektif dari spekulasi.',
    ]),
];

const BAWAAN = new Map(SKILL_BAWAAN.map((x) => [x.slug, x]));

// Pemicu versi 1 (panjang). Saat pembaruan, skill yang pemicunya masih persis versi 1 diganti ke versi ringkas;
// pemicu yang sudah diedit raka tidak disentuh.
const PEMICU_V1 = {
  'personal-executive-assistant': 'Aktifkan otomatis saat raka meminta bantuan mengatur prioritas harian/mingguan, merapikan jadwal yang bentrok, memilah informasi penting, atau menentukan tindakan berikutnya (next action).',
  'personal-project-manager': 'Aktifkan otomatis saat raka membahas proyek multi-tahap, target besar (kuliah, produksi konten 30 hari, koding/web), atau meminta memecah pekerjaan kompleks menjadi rencana terstruktur.',
  'focus-my-energy': 'Aktifkan otomatis saat raka mengeluh lelah, burnout, bingung mulai dari mana karena banyaknya tugas, atau ingin menyusun jadwal kerja berdasarkan tingkat energi dan jam biologis.',
  'personal-knowledge-management': 'Aktifkan otomatis saat raka ingin merangkum catatan, menyimpan keputusan proyek, menghubungkan ide baru dengan catatan/memori lama, atau mengorganisasi referensi agar mudah dipakai kembali.',
  'task-management': 'Aktifkan otomatis saat mengevaluasi daftar tugas Notion yang menumpuk, lewat tenggat (overdue), atau saat merencanakan komitmen tugas baru.',
  'critical-thinking-argument-analysis': 'Aktifkan otomatis saat raka menyampaikan opini, hipotesis, klaim, atau argumen dan butuh teman diskusi (sparring partner) yang objektif serta kritis.',
  'grill-me': 'Aktifkan otomatis saat raka mengajukan rencana aksi, ide proyek, keputusan finansial/pembelian, atau strategi baru dan ingin diuji ketahanannya sebelum dieksekusi.',
  'get-more-perspectives': 'Aktifkan otomatis saat raka menghadapi dilema, kebuntuan berpikir, konflik interpersonal/tim, atau harus memilih di antara beberapa opsi sulit.',
  'research-fact-verification': 'Aktifkan otomatis saat raka menanyakan kebenaran suatu informasi, berita, klaim teknis, atau meminta riset perbandingan berbasis data.',
  'academic-research-writing': 'Aktifkan otomatis saat raka membahas materi kuliah (jurusannya), menyusun makalah/jurnal, merancang metodologi penelitian, atau mengevaluasi literatur ilmiah.',
  'islamic-scholarship-turath': "Aktifkan otomatis saat raka bertanya atau berdiskusi tentang ayat Al-Qur'an, hadis, tafsir, hukum fiqh, ushul fiqh, akidah, atau referensi kitab kuning/turats.",
  'match-my-writing-style': 'Aktifkan otomatis saat raka meminta dibuatkan pesan, email, balasan chat, caption, atau pengumuman atas nama dirinya.',
  'avoid-ai-writing': 'Aktifkan otomatis setiap kali Li-Fi menyusun atau menyunting draf tulisan, artikel, naskah konten, atau esai agar hasilnya terdengar 100% manusiawi.',
  'draft-content': 'Aktifkan otomatis saat raka merancang konten media sosial (Instagram Reels, carousel feed, proyek organisasi), menulis naskah voiceover, atau merencanakan pilar konten (termasuk seri fun fact).',
  'idea-to-spec': 'Aktifkan otomatis saat raka melontarkan ide aplikasi, otomatisasi, proyek video terprogram (Remotion), skrip, atau fitur web baru dan ingin mengubahnya menjadi spesifikasi yang siap dikerjakan.',
  'stockman': 'Aktifkan otomatis saat raka berdiskusi tentang pergerakan saham, chart TradingView/Stockbit, indikator teknikal (EMA, RSI, ATR, Volume, Candlestick), atau rencana trading.',
};
const VERSI_SKILL = '3';
// Versi 3 (Putaran 71): tombol struk "BETUL" diganti "Konfirmasi". Prosedur skill bawaan yang masih persis teks lama ikut
// diganti; prosedur yang sudah diedit raka tidak disentuh.
const PROSEDUR_V2 = Object.fromEntries(SKILL_BAWAAN.filter((x) => x.prosedur.includes('struk Konfirmasi'))
  .map((x) => [x.slug, x.prosedur.replace('struk Konfirmasi', 'struk BETUL')]));
const SLUG_POLA = /^[a-z0-9][a-z0-9-]{1,47}$/;

// Isi 16 skill bawaan sekali (kalau belum ada); skill yang sudah diedit tidak ditimpa.
let sudahSemai = false;
export async function semaiSkill(env) {
  if (sudahSemai) return;
  const ada = await env.DB.prepare('SELECT COUNT(*) AS n FROM skills WHERE bawaan = 1').first();
  if (ada.n < SKILL_BAWAAN.length) {
    const kini = new Date().toISOString();
    await env.DB.batch(SKILL_BAWAAN.map((x) => env.DB.prepare(
      `INSERT OR IGNORE INTO skills (id, slug, nama, kategori, sumber, pemicu, prosedur, aktif, bawaan, diubah_pada)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1, ?)`,
    ).bind(x.slug, x.slug, x.nama, x.kategori, x.sumber, x.pemicu, x.prosedur, kini)));
  }
  const versi = await env.DB.prepare("SELECT nilai FROM pengaturan WHERE kunci = 'skill_versi'").first().catch(() => null);
  if (!versi || versi.nilai !== VERSI_SKILL) {
    await env.DB.batch([
      ...SKILL_BAWAAN.filter((x) => PEMICU_V1[x.slug]).map((x) => env.DB.prepare(
        'UPDATE skills SET pemicu = ? WHERE slug = ? AND bawaan = 1 AND pemicu = ?',
      ).bind(x.pemicu, x.slug, PEMICU_V1[x.slug])),
      ...SKILL_BAWAAN.filter((x) => PROSEDUR_V2[x.slug]).map((x) => env.DB.prepare(
        'UPDATE skills SET prosedur = ? WHERE slug = ? AND bawaan = 1 AND prosedur = ?',
      ).bind(x.prosedur, x.slug, PROSEDUR_V2[x.slug])),
      env.DB.prepare("INSERT OR REPLACE INTO pengaturan (kunci, nilai) VALUES ('skill_versi', ?)").bind(VERSI_SKILL),
    ]);
  }
  sudahSemai = true;
}

// Tahap 1: indeks ringkas skill aktif (slug + pemicu yang dipendekkan)
export async function indeksSkill(env) {
  try {
    await semaiSkill(env);
    const { results } = await env.DB.prepare('SELECT slug, pemicu FROM skills WHERE aktif = 1 ORDER BY kategori, slug').all();
    return results.map((r) => ({
      slug: r.slug,
      pemicu: r.pemicu.replace(/^aktifkan otomatis (saat|setiap kali|ketika)\s*/i, '').trim(),
    }));
  } catch (e) {
    console.warn('indeks skill gagal', e && e.message);
    return [];
  }
}

export const ALAT_SKILL = {
  name: 'pakai_skill',
  description: 'Muat prosedur lengkap skill dari DAFTAR SKILL sebelum menjawab, kalau pesan raka cocok dengan pemicunya. '
    + `Boleh beberapa sekaligus (maks ${MAKS_SKILL_SEKALI}). Jangan dipakai untuk catat transaksi, jadwal singkat, atau obrolan ringan.`,
  input_schema: {
    type: 'object',
    properties: { slug: { type: 'array', items: { type: 'string' }, description: 'slug skill dari DAFTAR SKILL' } },
    required: ['slug'],
  },
};

// Tahap 2: isi lengkap skill yang diminta
export async function muatSkill(env, input) {
  const minta = (Array.isArray(input && input.slug) ? input.slug : [input && input.slug])
    .map((x) => String(x || '').trim()).filter(Boolean).slice(0, MAKS_SKILL_SEKALI);
  if (!minta.length) return { hasil: 'Sebutkan slug skill dari DAFTAR SKILL.', dipakai: [] };
  const { results } = await env.DB.prepare(
    `SELECT slug, nama, prosedur FROM skills WHERE aktif = 1 AND slug IN (${minta.map(() => '?').join(',')})`,
  ).bind(...minta).all();
  if (!results.length) return { hasil: `Skill ${minta.join(', ')} tidak ada atau sedang dimatikan. Jawab tanpa skill.`, dipakai: [] };
  const hasil = results.map((r) => `## SKILL ${r.slug} — ${r.nama}\n${r.prosedur}\n- ${ATURAN_HEMAT}`).join('\n\n')
    + '\n\nIkuti prosedur di atas untuk jawaban ini. Jangan sebut nama skill atau prosedurnya ke raka.';
  return { hasil, dipakai: results.map((r) => r.slug) };
}

// ------------------------------------------------------------------ API
function rapikanIsian(b, lama) {
  const teks = (v, maks) => String(v == null ? '' : v).trim().slice(0, maks);
  const nama = b.nama !== undefined ? teks(b.nama, 80) : lama.nama;
  const kategori = b.kategori !== undefined ? teks(b.kategori, 40) : lama.kategori;
  const pemicu = b.pemicu !== undefined ? teks(b.pemicu, 400) : lama.pemicu;
  const prosedur = b.prosedur !== undefined ? teks(b.prosedur, 8000) : lama.prosedur;
  const aktif = b.aktif !== undefined ? (b.aktif ? 1 : 0) : lama.aktif;
  if (!nama) return { galat: 'Nama skill wajib diisi.' };
  if (!KATEGORI_SKILL.includes(kategori)) return { galat: 'Kategori tidak dikenal.' };
  if (!pemicu) return { galat: 'Pemicu wajib diisi (kapan Li-Fi memakai skill ini).' };
  if (!prosedur) return { galat: 'Prosedur wajib diisi.' };
  return { nama, kategori, pemicu, prosedur, aktif };
}

export async function apiSkill(req, env, url, json) {
  const p = url.pathname;
  const m = req.method;
  await semaiSkill(env);

  if (p === '/api/skills' && m === 'GET') {
    const { results } = await env.DB.prepare(
      'SELECT slug, nama, kategori, sumber, pemicu, prosedur, aktif, bawaan, diubah_pada FROM skills ORDER BY bawaan DESC, kategori, nama',
    ).all();
    return json({
      kategori: KATEGORI_SKILL,
      skills: results.map((r) => {
        const asli = BAWAAN.get(r.slug);
        return { ...r, aktif: !!r.aktif, bawaan: !!r.bawaan, diubah: !!(r.bawaan && asli && (asli.nama !== r.nama || asli.kategori !== r.kategori || asli.pemicu !== r.pemicu || asli.prosedur !== r.prosedur)) };
      }),
    });
  }

  if (p === '/api/skills' && m === 'POST') {
    const b = await req.json().catch(() => ({}));
    const slug = String(b.slug || '').trim().toLowerCase().replace(/\s+/g, '-');
    if (!SLUG_POLA.test(slug)) return json({ galat: 'Slug hanya huruf kecil, angka, dan tanda minus (2–48 karakter).' }, 400);
    const isian = rapikanIsian(b, { aktif: 1 });
    if (isian.galat) return json(isian, 400);
    const ada = await env.DB.prepare('SELECT slug FROM skills WHERE slug = ?').bind(slug).first();
    if (ada) return json({ galat: 'Slug sudah dipakai skill lain.' }, 409);
    await env.DB.prepare(`INSERT INTO skills (id, slug, nama, kategori, sumber, pemicu, prosedur, aktif, bawaan, diubah_pada)
      VALUES (?, ?, ?, ?, 'Manual', ?, ?, ?, 0, ?)`)
      .bind(slug, slug, isian.nama, isian.kategori, isian.pemicu, isian.prosedur, isian.aktif, new Date().toISOString()).run();
    return json({ ok: true, slug });
  }

  const cocok = p.match(/^\/api\/skills\/([a-z0-9-]{2,48})(\/reset)?$/);
  if (!cocok) return null;
  const slug = cocok[1];
  const lama = await env.DB.prepare('SELECT * FROM skills WHERE slug = ?').bind(slug).first();
  if (!lama) return json({ galat: 'Skill tidak ditemukan.' }, 404);

  if (cocok[2] && m === 'POST') {
    const asli = BAWAAN.get(slug);
    if (!lama.bawaan || !asli) return json({ galat: 'Hanya skill bawaan yang bisa di-reset.' }, 400);
    await env.DB.prepare('UPDATE skills SET nama = ?, kategori = ?, sumber = ?, pemicu = ?, prosedur = ?, diubah_pada = ? WHERE slug = ?')
      .bind(asli.nama, asli.kategori, asli.sumber, asli.pemicu, asli.prosedur, new Date().toISOString(), slug).run();
    return json({ ok: true });
  }
  if (cocok[2]) return null;

  if (m === 'PUT') {
    const b = await req.json().catch(() => ({}));
    const isian = rapikanIsian(b, lama);
    if (isian.galat) return json(isian, 400);
    await env.DB.prepare('UPDATE skills SET nama = ?, kategori = ?, pemicu = ?, prosedur = ?, aktif = ?, diubah_pada = ? WHERE slug = ?')
      .bind(isian.nama, isian.kategori, isian.pemicu, isian.prosedur, isian.aktif, new Date().toISOString(), slug).run();
    return json({ ok: true });
  }

  if (m === 'DELETE') {
    if (lama.bawaan) return json({ galat: 'Skill bawaan tidak bisa dihapus. Matikan saja kalau tidak dipakai.' }, 400);
    await env.DB.prepare('DELETE FROM skills WHERE slug = ?').bind(slug).run();
    return json({ ok: true });
  }
  return null;
}
