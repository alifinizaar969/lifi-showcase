// ID database/halaman Notion dibaca dari environment Worker (lihat .env.example di akar repo),
// bukan ditulis langsung di kode. Diisi sekali per eksekusi oleh index.js (fetch & scheduled).
// Modul lain mengimpor nama-nama ini; impor ES module bersifat "live", jadi nilainya ikut terbarui.
export let DB_TUGAS = '';
export let DB_TAGIHAN = '';
export let DB_TRANSAKSI = '';
export let DB_BUDGETING = '';
export let DB_ARSIP = '';
export let DB_KEBIASAAN = '';
export let DS_ACCOUNTS = '';
export let DS_LAPORAN = '';
export let DS_ARSIP = '';
export let PAGE_PROFIL = '';
export let PAGE_KONTEKS = '';
export let PAGE_LIFI = '';

export function aturIdNotion(env) {
  DB_TUGAS = env.NOTION_DB_TUGAS || '';
  DB_TAGIHAN = env.NOTION_DB_TAGIHAN || '';
  DB_TRANSAKSI = env.NOTION_DB_TRANSAKSI || '';
  DB_BUDGETING = env.NOTION_DB_BUDGETING || '';
  DB_ARSIP = env.NOTION_DB_ARSIP || '';
  DB_KEBIASAAN = env.NOTION_DB_KEBIASAAN || '';
  DS_ACCOUNTS = env.NOTION_DS_ACCOUNTS || '';
  DS_LAPORAN = env.NOTION_DS_LAPORAN || '';
  DS_ARSIP = env.NOTION_DS_ARSIP || '';
  PAGE_PROFIL = env.NOTION_PAGE_PROFIL || '';
  PAGE_KONTEKS = env.NOTION_PAGE_KONTEKS || '';
  PAGE_LIFI = env.NOTION_PAGE_LIFI || '';
}
