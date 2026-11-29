/* ==================================================================
   MANDAR KONVEKSI — JavaScript.html (Frontend SPA)
   Prinsip instant UX:
   1. SPA murni: seluruh layar dirender di klien, pindah menu 0 ms, tanpa reload/redirect (aman di iframe).
   2. Optimistic UI + localStorage: aksi langsung tampil, server menyusul; data terakhir dirender seketika saat dibuka.
   3. Satu panggilan muat awal (login + bootstrap), server memakai CacheService.
   4. Transaksi komposit & kunci idempotensi: klik ganda / kirim ulang tidak membuat data ganda.
   Versi GitHub Pages: frontend statis memanggil Kode.gs (REST API) lewat fetch().
   URL backend diatur di js/config.js (window.APP_CONFIG.GAS_URL).
   ================================================================== */
'use strict';

// ---------------- 1. STATE ----------------
const S = {
  token: null, user: null, izin: {}, set: {}, master: null, warna: [], wMap: {}, sku: {}, kat: {},
  stok: {}, jual: {}, prodMinggu: 0, pesanan: {}, pelanggan: {}, produksi: {}, pekerja: [], akun: [],
  keu: null, gaji: null, tren: null, admin: null, persetujuan: [], opname: [],
  kategoriKas: [], kategoriPengeluaran: [], fitur: [], versi: '',
  hal: 'beranda', riwayat: [], kotor: {}, ui: {}, terakhirSinkron: null
};
const LV = { tidak: 0, lihat: 1, usul: 2, penuh: 3 };
const bisa = (f, m) => LV[(S.izin && S.izin[f]) || 'tidak'] >= LV[m || 'lihat'];
const pemilik = () => S.user && S.user.peran === 'Pemilik';
const KONFIG = window.APP_CONFIG || {};
const GAS_URL = String(KONFIG.GAS_URL || '').trim();
let PUBLIK = (() => { try { return JSON.parse(localStorage.getItem('mk_publik') || '{}'); } catch (e) { return {}; } })();
const STATUS = ['MASUK', 'PRODUKSI', 'SIAP KIRIM', 'SELESAI'];
const IKON_STATUS = { MASUK: 'inbox', PRODUKSI: 'precision_manufacturing', 'SIAP KIRIM': 'local_shipping', SELESAI: 'task_alt', BATAL: 'cancel' };

// ---------------- 2. UTILITAS ----------------
const $ = (s, el) => (el || document).querySelector(s);
const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
const esc = s => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ic = (n, cls) => `<span class="ms ${cls || ''}" aria-hidden="true">${n}</span>`;
const num = v => { const n = Number(v); return isFinite(n) ? n : 0; };
const ang = n => Math.round(num(n)).toLocaleString('id-ID');
const rp = n => (num(n) < 0 ? '-' : '') + 'Rp ' + Math.abs(Math.round(num(n))).toLocaleString('id-ID');
const rpS = n => {
  const a = Math.abs(num(n)), s = num(n) < 0 ? '-' : '';
  if (a >= 1e9) return s + 'Rp ' + (a / 1e9).toLocaleString('id-ID', { maximumFractionDigits: 2 }) + ' M';
  if (a >= 1e6) return s + 'Rp ' + (a / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' jt';
  return rp(n);
};
const persen = (v, d) => (num(v) * 100).toLocaleString('id-ID', { maximumFractionDigits: d === undefined ? 1 : d }) + '%';
const keDate = s => { if (!s) return null; const d = new Date(String(s).length === 10 ? s + 'T00:00:00' : s); return isNaN(d) ? null : d; };
const tgl = s => { const d = keDate(s); return d ? d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'; };
const tglPendek = s => { const d = keDate(s); return d ? d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }) : '—'; };
const tglJam = s => { const d = keDate(s); return d ? d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '—'; };
const isoHari = d => { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const tambahHari = (d, n) => new Date(d.getTime() + n * 86400000);
const selisihHari = s => { const d = keDate(s); if (!d) return null; const h = keDate(isoHari()); return Math.round((keDate(isoHari(d)) - h) / 86400000); };
const kunci = () => (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
const inisial = s => String(s || '?').trim().split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase();
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const angkaInput = el => num(String(el && el.value || '').replace(/[^\d-]/g, ''));
const formatRibuanInput = el => { const v = String(el.value).replace(/\D/g, ''); el.value = v ? Number(v).toLocaleString('id-ID') : ''; };
const kontras = hex => { const h = String(hex || '#999').replace('#', ''); const r = parseInt(h.substr(0, 2), 16), g = parseInt(h.substr(2, 2), 16), b = parseInt(h.substr(4, 2), 16); return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#1E1B4B' : '#fff'; };

// SKU
const parseSku = id => { const p = String(id).split('-'); return { k: p[0], w: p[1], u: p[2] }; };
const namaKat = k => (S.kat[k] && S.kat[k].nama) || k;
const namaWarna = w => (S.wMap[w] && S.wMap[w].nama) || w;
const hexWarna = w => (S.wMap[w] && S.wMap[w].hex) || '#999';
const swatch = (w, besar) => `<span class="swatch ${besar ? 'besar' : ''}" style="background:${esc(hexWarna(w))}" title="${esc(namaWarna(w))}"></span>`;
const namaSku = id => { const p = parseSku(id); return `${namaKat(p.k)} · ${p.w} ${namaWarna(p.w)} · ${p.u}`; };
const stokDari = id => S.stok[id] || { f: 0, c: 0 };
const tersedia = id => { const s = stokDari(id); return s.f - s.c; };
const statusStok = id => { const t = tersedia(id), min = (S.sku[id] || {}).min || 0; return t <= 0 ? 'habis' : t <= min ? 'tipis' : 'aman'; };
const LABEL_STOK = { aman: 'Aman', tipis: 'Menipis', habis: 'Habis' };
const IKON_STOK = { aman: 'check_circle', tipis: 'warning', habis: 'error' };
const skuAktif = () => Object.keys(S.sku).filter(id => S.sku[id].a && (S.wMap[parseSku(id).w] || {}).aktif !== false);
const namaPel = id => (S.pelanggan[id] && S.pelanggan[id].nama) || '—';
const qtyPesanan = o => (o.items || []).reduce((a, x) => a + x.qty, 0);
const ppPesanan = o => (o.items || []).reduce((a, x) => a + x.pp, 0);
const aktifPesanan = o => o.status !== 'SELESAI' && o.status !== 'BATAL';
const badgeStatus = st => `<span class="st st-${st === 'SIAP KIRIM' ? 'SIAP' : st}">${ic(IKON_STATUS[st] || 'circle')}${esc(st)}</span>`;
const namaAkun = id => { const a = (S.akun || []).find(x => x.id === id); return a ? a.nama : id; };

// ---------------- 3. KONEKSI SERVER ----------------
let _tertunda = 0;
function garisMuat(on) { $('#garisMuat').classList.toggle('aktif', on); }

/** Memanggil fungsi Kode.gs dengan token sesi. Mengembalikan Promise berisi data. */
function server(fn, ...args) {
  return panggilGas(fn, [S.token].concat(args));
}
const gasSiap = () => !/GANTI_DENGAN/.test(GAS_URL) && (/^https:\/\/script\.google(usercontent)?\.com\//.test(GAS_URL) || KONFIG.IZINKAN_URL_LAIN === true);

/**
 * Memanggil Kode.gs (REST API). POST wajib Content-Type text/plain agar tidak memicu
 * preflight CORS (OPTIONS) yang ditolak Google Apps Script.
 */
function panggilGas(fn, args) {
  return new Promise((resolve, reject) => {
    if (!gasSiap()) { reject({ message: 'URL backend belum diatur. Isi GAS_URL di js/config.js dengan URL Web App Apps Script (…/exec).', kode: 'KONFIG' }); return; }
    _tertunda++; garisMuat(true);
    const beres = () => { _tertunda = Math.max(0, _tertunda - 1); if (!_tertunda) garisMuat(false); };
    const ctrl = window.AbortController ? new AbortController() : null;
    const batas = setTimeout(() => ctrl && ctrl.abort(), num(KONFIG.TIMEOUT_MS) || 90000);
    fetch(GAS_URL, {
      method: 'POST', redirect: 'follow', cache: 'no-store', signal: ctrl ? ctrl.signal : undefined,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: fn, args: args })
    })
      .then(res => { if (!res.ok) throw new Error('HTTP ' + res.status); return res.text(); })
      .then(teks => {
        let r;
        try { r = JSON.parse(teks); }
        catch (e) { throw { message: 'Server tidak mengembalikan JSON. Pastikan Web App di-deploy dengan "Who has access: Anyone" dan GAS_URL berakhiran /exec.', kode: 'KONFIG' }; }
        if (r && r.success) { resolve(r.data); return; }
        const e = r || { message: 'Server tidak memberi respons.', kode: 'SERVER' };
        if (e.kode === 'SESI_HABIS') sesiHabis(e.message);
        if (e.kode === 'VERSI') muatUlangDiam();
        reject(e);
      })
      .catch(err => {
        if (err && err.kode) { reject(err); return; }
        const habisWaktu = err && err.name === 'AbortError';
        reject({ message: habisWaktu ? 'Server terlalu lama merespons. Coba lagi — data tidak tersimpan ganda karena dilindungi kunci transaksi.' : 'Koneksi ke server terputus. Periksa internet lalu coba lagi.' + (err && err.message ? ' (' + err.message + ')' : ''), kode: 'JARINGAN' });
      })
      .finally(() => { clearTimeout(batas); beres(); });
  });
}

/** Identitas usaha untuk layar login (GET publik, tanpa login) — disimpan di localStorage. */
function muatPublik() {
  if (!gasSiap()) return Promise.resolve(null);
  return fetch(GAS_URL + '?action=publik', { redirect: 'follow', cache: 'no-store' })
    .then(r => r.json())
    .then(r => { if (r && r.success) { PUBLIK = r.data; try { localStorage.setItem('mk_publik', JSON.stringify(PUBLIK)); } catch (e) { } return PUBLIK; } return null; })
    .catch(() => null);
}

/** Menjalankan aksi tombol: tombol nonaktif + spinner selama proses (cegah klik ganda). */
async function denganTombol(btn, fn) {
  if (btn && (btn.disabled || btn.classList.contains('sibuk'))) return;
  if (btn) { btn.disabled = true; btn.classList.add('sibuk'); }
  try { return await fn(); }
  catch (e) { toast(e.message || String(e), 'galat', 6000); throw e; }
  finally { if (btn && btn.isConnected) { btn.disabled = false; btn.classList.remove('sibuk'); } }
}

/**
 * Pola Optimistic UI: terapkan perubahan lokal → render → sinkron server di latar.
 * Gagal → kembalikan keadaan sebelumnya & tampilkan pesan.
 */
async function optimis({ terapkan, panggil, sukses, pesan }) {
  const snap = terapkan ? terapkan() : null;
  renderUlang();
  try {
    const d = await panggil();
    terima(d);
    if (sukses) sukses(d);
    if (d && d.duplikat) toast('Transaksi ini sudah tersimpan sebelumnya — data dimuat ulang.', 'info');
    else if (pesan) toast(typeof pesan === 'function' ? pesan(d) : pesan, 'sukses');
    return d;
  } catch (e) {
    if (snap && snap.kembalikan) snap.kembalikan();
    renderUlang();
    toast(e.message || String(e), 'galat', 7000);
    throw e;
  }
}

/** Menerapkan data balasan server ke state lokal (sumber kebenaran akhir). */
function terima(d) {
  if (!d || typeof d !== 'object') return;
  if (d.duplikat) { muatUlangDiam(); return; }
  if (Array.isArray(d.stok)) d.stok.forEach(x => { if (Array.isArray(x)) S.stok[x[0]] = { f: x[1], c: x[2] }; });
  if (d.pesanan) [].concat(d.pesanan).forEach(o => { if (o && o.no) S.pesanan[o.no] = o; });
  if (d.pelanggan && d.pelanggan.id) S.pelanggan[d.pelanggan.id] = d.pelanggan;
  if (d.batch && d.batch.no) S.produksi[d.batch.no] = d.batch;
  if (Array.isArray(d.kas)) d.kas.forEach(tambahKasLokal);
  if (d.utang && S.keu) S.keu.utang = d.utang;
  if (d.gaji) S.gaji = d.gaji;
  if (d.persetujuan) S.persetujuan = d.persetujuan;
  if (d.opname) S.opname = d.opname;
  if (d.admin) S.admin = d.admin;
  if (d.master) setMaster(d.master);
  if (d.akunKas) S.akun = d.akunKas;
  if (d.pengaturan) S.set = d.pengaturan;
  simpanLokal();
}

function tambahKasLokal(k) {
  if (!k || !k.id) return;
  if (S.keu) {
    if (S.keu.jurnal.some(x => x.id === k.id)) return;
    S.keu.jurnal.unshift(k);
    if (S.keu.jurnal.length > 400) S.keu.jurnal.length = 400;
  }
  const a = S.akun.find(x => x.id === k.akun);
  if (a && a.saldo !== null && a.saldo !== undefined) a.saldo += (k.arah === 'Masuk' ? 1 : -1) * k.jml;
}

// ---------------- 4. PENYIMPANAN LOKAL ----------------
const simpanLokal = debounce(() => {
  if (!S.user) return;
  try { localStorage.setItem('mk_data_' + S.user.username, JSON.stringify(keBoot())); } catch (e) { /* kuota penuh: abaikan */ }
}, 700);
function keBoot() {
  return {
    user: S.user, izin: S.izin, pengaturan: S.set, master: S.master, versi: S.versi,
    stok: Object.keys(S.stok).map(k => [k, S.stok[k].f, S.stok[k].c]), terjual30: { j: S.jual, pm: S.prodMinggu },
    pesanan: Object.values(S.pesanan), pelanggan: Object.values(S.pelanggan), produksi: Object.values(S.produksi), pekerja: S.pekerja,
    akunKas: S.akun, keuangan: S.keu, gaji: S.gaji, tren: S.tren, admin: S.admin, persetujuan: S.persetujuan, opname: S.opname,
    kategoriKas: S.kategoriKas, kategoriPengeluaran: S.kategoriPengeluaran, fitur: S.fitur, server: S.terakhirSinkron
  };
}
function setMaster(m) {
  S.master = m;
  S.warna = m.warna || [];
  S.wMap = {};
  S.warna.forEach(w => { S.wMap[w.no] = w; });
  S.sku = {};
  (m.sku || []).forEach(x => { S.sku[x[0]] = { h: x[1], hpp: x[2], min: x[3], a: x[4] }; });
  S.kat = m.kategori || {};
}
/** Memuat state dari objek bootstrap (dari server atau cache lokal). */
function muat(b) {
  S.user = b.user; S.izin = b.izin || {}; S.set = b.pengaturan || {}; S.versi = b.versi || '';
  setMaster(b.master);
  S.stok = {}; (b.stok || []).forEach(x => { S.stok[x[0]] = { f: x[1], c: x[2] }; });
  const tj = b.terjual30 || {}; S.jual = tj.j || {}; S.prodMinggu = tj.pm || 0;
  S.pesanan = {}; (b.pesanan || []).forEach(o => { S.pesanan[o.no] = o; });
  S.pelanggan = {}; (b.pelanggan || []).forEach(p => { S.pelanggan[p.id] = p; });
  S.produksi = {}; (b.produksi || []).forEach(p => { S.produksi[p.no] = p; });
  S.pekerja = b.pekerja || []; S.akun = b.akunKas || []; S.keu = b.keuangan || null; S.gaji = b.gaji || null;
  S.tren = b.tren || null; S.admin = b.admin || null; S.persetujuan = b.persetujuan || []; S.opname = b.opname || [];
  S.kategoriKas = b.kategoriKas || []; S.kategoriPengeluaran = b.kategoriPengeluaran || []; S.fitur = b.fitur || [];
  S.terakhirSinkron = b.server || null;
}

/** Sinkron ulang di latar belakang (stale-while-revalidate). */
let _sedangSegar = false;
async function muatUlangDiam() {
  if (_sedangSegar || !S.token) return;
  _sedangSegar = true;
  try {
    const b = await server('muatAwal');
    muat(b);
    simpanLokal();
    pasangNavigasi();
    Object.keys(S.kotor).forEach(k => { S.kotor[k] = true; });
    renderUlang(true);
  } catch (e) { if (e.kode !== 'SESI_HABIS') console.warn('Sinkron latar gagal:', e.message); }
  finally { _sedangSegar = false; }
}

// ---------------- 5. TOAST, MODAL, KONFIRMASI ----------------
function toast(pesan, jenis, ms) {
  jenis = jenis || 'sukses';
  const el = document.createElement('div');
  el.className = 'toast ' + jenis;
  el.setAttribute('role', jenis === 'galat' ? 'alert' : 'status');
  el.innerHTML = ic(jenis === 'galat' ? 'error' : jenis === 'info' ? 'info' : 'check_circle', 'isi') + `<div class="isi-1">${esc(pesan)}</div><button class="btn btn-hantu btn-ikon btn-kecil tutup" aria-label="Tutup">${ic('close')}</button>`;
  $('#toastWadah').appendChild(el);
  const buang = () => { el.style.opacity = '0'; el.style.transition = 'opacity .2s'; setTimeout(() => el.remove(), 200); };
  el.querySelector('.tutup').onclick = buang;
  setTimeout(buang, ms || 3500);
}

const _modal = [];
/** Membuka modal. opsi: {judul, ikon, isi, kaki, lebar, saatBuka(el), saatTutup} */
function modal(o) {
  const latar = document.createElement('div');
  latar.className = 'modal-latar';
  latar.innerHTML = `<div class="modal-kotak ${o.lebar ? 'lebar' : ''}" role="dialog" aria-modal="true" aria-label="${esc(o.judul)}">
    <div class="modal-kepala"><h3>${o.ikon ? ic(o.ikon, 'warna-primer') : ''}${esc(o.judul)}</h3><button class="btn btn-hantu btn-ikon" data-tutup aria-label="Tutup">${ic('close')}</button></div>
    <div class="modal-isi">${o.isi || ''}</div>${o.kaki ? `<div class="modal-kaki">${o.kaki}</div>` : ''}</div>`;
  const fokusSebelum = document.activeElement;
  const m = {
    el: latar, kotak: latar.firstElementChild,
    tutup: () => { latar.remove(); const i = _modal.indexOf(m); if (i >= 0) _modal.splice(i, 1); if (o.saatTutup) o.saatTutup(); if (fokusSebelum && fokusSebelum.focus) try { fokusSebelum.focus(); } catch (e) { } }
  };
  latar.addEventListener('click', e => { if (e.target === latar || e.target.closest('[data-tutup]')) m.tutup(); });
  $('#modalAkar').appendChild(latar);
  _modal.push(m);
  if (o.saatBuka) o.saatBuka(latar, m);
  setTimeout(() => { const f = latar.querySelector('[autofocus], input:not([type=hidden]):not([readonly]), select, textarea'); if (f && window.innerWidth > 600) f.focus(); }, 60);
  return m;
}
function konfirmasi(pesan, o) {
  o = o || {};
  return new Promise(res => {
    let jawab = false;
    const m = modal({
      judul: o.judul || 'Konfirmasi', ikon: o.ikon || 'help',
      isi: `<p>${pesan}</p>`,
      kaki: `<button class="btn btn-sekunder" data-tutup>${esc(o.batal || 'Batal')}</button><button class="btn ${o.bahaya ? 'btn-bahaya' : 'btn-primer'}" data-ok>${esc(o.ok || 'Ya, lanjutkan')}</button>`,
      saatTutup: () => res(jawab)
    });
    m.el.querySelector('[data-ok]').onclick = () => { jawab = true; m.tutup(); };
  });
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && _modal.length) _modal[_modal.length - 1].tutup(); });

/** Menampilkan galat validasi di bawah field. */
function tandaiGalat(input, pesan) {
  if (!input) return;
  input.setAttribute('aria-invalid', 'true');
  const f = input.closest('.field');
  if (f && !f.querySelector('.galat')) f.insertAdjacentHTML('beforeend', `<div class="galat">${ic('error')}${esc(pesan)}</div>`);
  input.addEventListener('input', () => { input.removeAttribute('aria-invalid'); const g = f && f.querySelector('.galat'); if (g) g.remove(); }, { once: true });
  input.focus();
}

/** Unduh berkas base64 (tanpa membuka tab baru — aman di iframe). */
function unduhBase64(b64, nama, mime) {
  const bin = atob(b64), arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  unduhBlob(new Blob([arr], { type: mime || 'application/octet-stream' }), nama);
}
function unduhBlob(blob, nama) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = nama; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
/** Membaca berkas input menjadi dataURL (gambar diperkecil agar unggah cepat). */
function bacaBerkas(file) {
  return new Promise((res, rej) => {
    if (!file) { res(null); return; }
    if (file.size > 8 * 1024 * 1024) { rej({ message: 'Ukuran berkas maksimal 8 MB.' }); return; }
    const r = new FileReader();
    r.onerror = () => rej({ message: 'Berkas tidak dapat dibaca.' });
    r.onload = () => {
      if (!/^image\//.test(file.type) || file.size < 400000) { res({ data: r.result, nama: file.name }); return; }
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, 1600 / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k;
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        res({ data: c.toDataURL('image/jpeg', 0.82), nama: file.name });
      };
      img.onerror = () => res({ data: r.result, nama: file.name });
      img.src = r.result;
    };
    r.readAsDataURL(file);
  });
}
/** Pratinjau berkas Drive di modal (gambar / PDF) dengan tombol Unduh & Tutup. */
async function pratinjauBerkas(url, judul) {
  const m = modal({ judul: judul || 'Pratinjau berkas', ikon: 'description', lebar: true, isi: '<div class="kerangka" style="height:320px"></div>' });
  try {
    const d = await server('lihatBerkas', url);
    const src = `data:${d.mime};base64,${d.base64}`;
    m.kotak.querySelector('.modal-isi').innerHTML = /^image\//.test(d.mime) ? `<img src="${src}" alt="${esc(d.nama)}" style="max-width:100%;border-radius:14px;display:block;margin:auto">` : `<iframe src="${src}" title="${esc(d.nama)}" style="width:100%;height:65vh;border:0;border-radius:12px;background:#fff"></iframe>`;
    m.kotak.insertAdjacentHTML('beforeend', `<div class="modal-kaki"><button class="btn btn-sekunder" data-tutup>Tutup</button><button class="btn btn-primer" data-unduh>${ic('download')} Unduh</button></div>`);
    m.kotak.querySelector('[data-unduh]').onclick = () => unduhBase64(d.base64, d.nama, d.mime);
  } catch (e) { m.kotak.querySelector('.modal-isi').innerHTML = `<div class="peringatan habis">${ic('error')}${esc(e.message)}</div>`; }
}

/** Mencetak HTML lewat iframe tersembunyi (tidak membuka tab/jendela baru). */
function cetakHtml(html, judul) {
  const f = $('#bingkaiCetak');
  const doc = f.contentDocument || f.contentWindow.document;
  doc.open();
  doc.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(judul || 'Cetak')}</title><link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700;800&display=swap" rel="stylesheet"><style>body{font-family:'Plus Jakarta Sans',Arial,sans-serif;color:#1E1B4B;margin:18px;font-size:12px}${CSS_CETAK}</style></head><body>${html}</body></html>`);
  doc.close();
  setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { toast('Browser memblokir cetak. Gunakan tombol Unduh PDF.', 'galat'); } }, 600);
}
const CSS_CETAK = `.nota{padding:0}.kop{display:flex;justify-content:space-between;gap:16px;border-bottom:2px solid #EEF2FF;padding-bottom:12px}.kop h2{color:#4F46E5;margin:0;font-size:20px}.kecil{color:#6B7280}table{width:100%;border-collapse:collapse;margin-top:10px}th{background:#EEF2FF;font-size:10px;text-align:left;padding:6px;color:#3730A3}td{padding:7px 6px;border-bottom:1px solid #eee;vertical-align:top}.n{text-align:right}.uk{display:flex;flex-wrap:wrap;gap:4px;margin-top:3px}.uk span{background:#F4F3FF;border-radius:5px;padding:1px 5px;font-size:10px;font-weight:700}.total td{border:0;padding:3px 6px}.qr{width:96px;height:96px}.qr img{width:100%}.cap-lunas{display:inline-block;border:3px dashed #10B981;color:#10B981;font-weight:900;padding:3px 10px;border-radius:8px;letter-spacing:.1em}.cap-lunas.belum{border-color:#F59E0B;color:#B45309}h1{font-size:18px;color:#4F46E5}`;

// ---------------- 6. LIBRARY ASINKRON (Chart.js & QR) ----------------
// (Skrip CDN dimuat async; fungsi di bawah menunggu hingga library siap.)
const _tungguLib = { chart: [], qr: [] };
window.__libSiap = nama => { (_tungguLib[nama] || []).splice(0).forEach(f => { try { f(); } catch (e) { console.warn(e); } }); };
function denganLib(nama, fn) {
  const ada = nama === 'chart' ? window.Chart : window.qrcode;
  if (ada) fn(); else _tungguLib[nama].push(fn);
}
function qrDataUrl(teks) {
  if (!window.qrcode) return '';
  const q = qrcode(0, 'M'); q.addData(teks); q.make();
  return q.createDataURL(4, 2);
}

// ---------------- 7. LOGIN, SESI, TEMA ----------------
function simpanToken(t) { try { if (t) sessionStorage.setItem('mk_token', t); else sessionStorage.removeItem('mk_token'); } catch (e) { } }
function ambilToken() { try { return sessionStorage.getItem('mk_token'); } catch (e) { return null; } }

function terapkanMerek() {
  const p = Object.assign({}, PUBLIK, S.set || {});
  const nama = p.NAMA_USAHA || 'MANDAR KONVEKSI';
  const kata = nama.split(' ');
  $('#loginNama').textContent = nama;
  $('#loginTagline').textContent = p.TAGLINE || 'Sistem manajemen usaha konveksi';
  $('#sbNama').textContent = kata[0];
  $('#sbSub').textContent = kata.slice(1).join(' ') || 'KONVEKSI';
  $('#tbNama').textContent = kata[0];
  document.title = nama;
  if (p.LOGO_URL && /^https:\/\//.test(p.LOGO_URL)) {
    const img = `<img src="${esc(p.LOGO_URL)}" alt="Logo ${esc(nama)}" referrerpolicy="no-referrer">`;
    $('#loginLogo').innerHTML = img; $('#sbLogo').innerHTML = img;
  }
}

function tampilkanLogin(pesan) {
  $('#aplikasi').hidden = true;
  $('#layarLogin').hidden = false;
  terapkanMerek();
  if (!gasSiap()) {
    $('#loginInfo').innerHTML = `${ic('warning')} URL backend belum diatur. Isi <b>GAS_URL</b> di <b>js/config.js</b>.`;
  } else if (PUBLIK.siap === false) {
    $('#loginInfo').innerHTML = `${ic('warning')} Backend belum di-setup. Jalankan <b>setupAppEnvironment()</b> di editor Apps Script.`;
  }
  const g = $('#loginGalat');
  if (pesan) { g.hidden = false; g.innerHTML = ic('error') + esc(pesan); } else g.hidden = true;
  setTimeout(() => $('#inUser').focus(), 50);
}

async function prosesLogin(e) {
  e.preventDefault();
  const u = $('#inUser').value.trim(), p = $('#inSandi').value;
  const g = $('#loginGalat');
  g.hidden = true;
  if (!u) { tandaiGalat($('#inUser'), 'Username wajib diisi.'); return; }
  if (!p) { tandaiGalat($('#inSandi'), 'Sandi wajib diisi.'); return; }
  const btn = $('#btnLogin');
  btn.disabled = true; btn.classList.add('sibuk');
  try {
    const d = await panggilGas('login', [u, p]);
    S.token = d.token;
    simpanToken(d.token);
    muat(d.boot);
    simpanLokal();
    $('#inSandi').value = '';
    masukAplikasi();
    if (d.wajibGanti) bukaGantiSandi(true);
    else if (!localStorage.getItem('mk_kenal_' + S.user.username)) bukaPengenalan();
  } catch (err) {
    g.hidden = false; g.innerHTML = ic('error') + esc(err.message);
  } finally { btn.disabled = false; btn.classList.remove('sibuk'); }
}

function masukAplikasi() {
  $('#layarLogin').hidden = true;
  $('#aplikasi').hidden = false;
  terapkanMerek();
  $('#avatar').textContent = inisial(S.user.nama);
  $('#namaUser').textContent = S.user.nama;
  $('#peranUser').textContent = S.user.peran;
  pasangNavigasi();
  S.kotor = {};
  buka(S.hal && document.getElementById('hal-' + S.hal) && izinHal(S.hal) ? S.hal : 'beranda', { tanpaRiwayat: true });
  mulaiPantauIdle();
}

function sesiHabis(pesan) {
  if (!S.token) return;
  S.token = null; simpanToken(null);
  _modal.slice().forEach(m => m.tutup());
  tampilkanLogin(pesan || 'Sesi berakhir. Silakan login kembali.');
}

async function keluar(tanpaTanya) {
  if (!tanpaTanya && !(await konfirmasi('Keluar dari aplikasi?', { ok: 'Keluar', ikon: 'logout' }))) return;
  const t = S.token;
  S.token = null; simpanToken(null);
  try { if (S.user) localStorage.removeItem('mk_data_' + S.user.username); } catch (e) { }
  if (t) panggilGas('logout', [t]).catch(() => { });
  S.user = null; S.hal = 'beranda';
  tampilkanLogin();
}

let _idleT = null;
function mulaiPantauIdle() {
  const menit = num(S.set.IDLE_MENIT) || 30;
  const reset = () => { clearTimeout(_idleT); _idleT = setTimeout(() => { if (S.token) { keluar(true); toast('Anda keluar otomatis karena tidak aktif ' + menit + ' menit.', 'info', 8000); } }, menit * 60000); };
  ['click', 'keydown', 'touchstart', 'scroll'].forEach(ev => document.addEventListener(ev, reset, { passive: true }));
  reset();
}

function tema(baru) {
  const t = baru || (document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
  document.documentElement.setAttribute('data-theme', t);
  try { localStorage.setItem('mk_tema', t); } catch (e) { }
  const ik = t === 'dark' ? 'light_mode' : 'dark_mode';
  $('#btnTemaSb').innerHTML = ic(ik) + `<span>${t === 'dark' ? 'Mode terang' : 'Mode gelap'}</span>`;
  $('#btnTemaHp').innerHTML = ic(ik);
  if (S.hal === 'beranda' && S.user) S.kotor.beranda = true, renderUlang();
}

function bukaGantiSandi(wajib) {
  const m = modal({
    judul: wajib ? 'Ganti sandi sementara' : 'Ganti sandi', ikon: 'lock_reset',
    isi: `${wajib ? `<div class="peringatan info mb-2">${ic('info')}<div>Demi keamanan, ganti sandi sementara Anda sebelum mulai bekerja.</div></div>` : ''}
      <form class="form-grid" id="fSandi"><div class="field"><label for="sLama">Sandi saat ini</label><input id="sLama" type="password" autocomplete="current-password"></div>
      <div class="field"><label for="sBaru">Sandi baru</label><input id="sBaru" type="password" autocomplete="new-password"><span class="bantu">Minimal 8 karakter, kombinasi huruf & angka.</span></div>
      <div class="field"><label for="sUlang">Ulangi sandi baru</label><input id="sUlang" type="password" autocomplete="new-password"></div></form>`,
    kaki: `${wajib ? '' : '<button class="btn btn-sekunder" data-tutup>Batal</button>'}<button class="btn btn-primer" id="bSandi">${ic('save')} Simpan sandi</button>`
  });
  if (wajib) m.el.querySelectorAll('[data-tutup]').forEach(x => x.remove());
  m.el.querySelector('#bSandi').onclick = e => {
    const lama = $('#sLama').value, baru = $('#sBaru').value, ulang = $('#sUlang').value;
    if (baru.length < 8 || !/[A-Za-z]/.test(baru) || !/\d/.test(baru)) return tandaiGalat($('#sBaru'), 'Minimal 8 karakter dengan huruf & angka.');
    if (baru !== ulang) return tandaiGalat($('#sUlang'), 'Sandi tidak sama.');
    denganTombol(e.currentTarget, async () => {
      await server('gantiSandi', lama, baru);
      m.tutup(); toast('Sandi berhasil diganti.');
      if (!localStorage.getItem('mk_kenal_' + S.user.username)) bukaPengenalan();
    }).catch(() => { });
  };
}

function bukaPengenalan() {
  const langkah = [
    ['dashboard', 'Beranda', 'Ringkasan pesanan, stok, dan hal yang perlu perhatian setiap hari.'],
    ['grid_view', 'Matriks stok', 'Stok tersedia = fisik − dicadangkan. Hijau aman, kuning menipis, merah habis. Ketuk sel untuk detail.'],
    ['add_shopping_cart', 'Input pesanan cepat', 'Pilih warna → isi jumlah per ukuran. Stok langsung dicadangkan; kekurangan otomatis masuk daftar produksi.'],
    ['precision_manufacturing', 'Produksi', 'Daftar prioritas dibuat otomatis. Hasil jadi masuk stok & langsung mengisi pesanan yang menunggu.']
  ];
  modal({
    judul: 'Selamat datang, ' + S.user.nama.split(' ')[0] + '!', ikon: 'waving_hand',
    isi: `<div class="daftar">${langkah.map(l => `<div class="item-baris" style="cursor:default"><span class="ikon-bulat">${ic(l[0])}</span><div><b>${l[1]}</b><p class="kecil redup">${l[2]}</p></div></div>`).join('')}</div>`,
    kaki: `<button class="btn btn-primer" data-tutup>Mulai bekerja</button>`,
    saatTutup: () => { try { localStorage.setItem('mk_kenal_' + S.user.username, '1'); } catch (e) { } }
  });
}

// ---------------- 8. NAVIGASI SPA ----------------
const MENU = [
  { id: 'beranda', label: 'Beranda', ikon: 'home', f: ['beranda'] },
  { id: 'pesanan', label: 'Pesanan', ikon: 'shopping_bag', f: ['pesanan'] },
  { id: 'stok', label: 'Stok', ikon: 'grid_view', f: ['stok'] },
  { id: 'produksi', label: 'Produksi', ikon: 'precision_manufacturing', f: ['produksi', 'produksi_input'] },
  { id: 'keuangan', label: 'Keuangan', ikon: 'account_balance_wallet', f: ['keuangan'], f2: ['pengeluaran', 'penuh'] },
  { id: 'penggajian', label: 'Penggajian', ikon: 'payments', f: ['penggajian'] },
  { id: 'laporan', label: 'Laporan', ikon: 'monitoring', f: ['laporan_penjualan', 'laporan_stok', 'laporan_keuangan'] },
  { id: 'pengaturan', label: 'Pengaturan', ikon: 'settings', f: ['pengaturan', 'log'] }
];
const INDUK = { 'pesanan-form': 'pesanan', 'pesanan-detail': 'pesanan' };
function izinHal(id) {
  const m = MENU.find(x => x.id === (INDUK[id] || id));
  if (!m) return false;
  if (id === 'pesanan-form' && !bisa('pesanan', 'penuh')) return false;
  return m.f.some(f => bisa(f)) || (m.f2 && bisa(m.f2[0], m.f2[1]));
}
function menuDiizinkan() { return MENU.filter(m => izinHal(m.id)); }

function pasangNavigasi() {
  const menu = menuDiizinkan();
  const n = hitungPerhatian().total;
  $('#navSisi').innerHTML = menu.map(m => `<button type="button" data-hal="${m.id}">${ic(m.ikon)}<span>${m.label}</span>${m.id === 'beranda' && n ? `<span class="lencana">${n}</span>` : ''}</button>`).join('');
  const utama = menu.slice(0, 4);
  $('#navBawah').innerHTML = utama.map(m => `<button type="button" data-hal="${m.id}">${ic(m.ikon)}<span>${m.label}</span></button>`).join('') +
    (menu.length > 4 ? `<button type="button" data-aksi="lainnya">${ic('menu')}<span>Lainnya</span></button>` : `<button type="button" data-aksi="profil">${ic('person')}<span>Akun</span></button>`);
  const bolehPesan = bisa('pesanan', 'penuh');
  $('#fabPesanan').hidden = !bolehPesan;
  $('#btnPesananAtas').hidden = !bolehPesan;
  const tn = $('#titikNotif');
  tn.hidden = !n; tn.textContent = n > 99 ? '99+' : n;
  tandaiNavAktif();
}
function tandaiNavAktif() {
  const induk = INDUK[S.hal] || S.hal;
  $('#fabPesanan').hidden = !bisa('pesanan', 'penuh') || S.hal === 'pesanan-form' || S.hal === 'pesanan-detail';
  $$('[data-hal]').forEach(b => b.classList.toggle('aktif', b.dataset.hal === induk));
  const lain = $('#navBawah [data-aksi="lainnya"]');
  if (lain) lain.classList.toggle('aktif', !$$('#navBawah [data-hal]').some(b => b.dataset.hal === induk));
}

/** Pindah layar (0 ms, tanpa panggilan server). */
function buka(id, o) {
  o = o || {};
  if (!izinHal(id)) { toast('Anda tidak memiliki akses ke menu ini.', 'galat'); return; }
  if (!o.tanpaRiwayat && S.hal && S.hal !== id) { S.riwayat.push(S.hal); if (S.riwayat.length > 30) S.riwayat.shift(); }
  if (o.ui) S.ui[id] = Object.assign(S.ui[id] || {}, o.ui);
  S.hal = id;
  $$('.hal').forEach(s => s.classList.toggle('aktif', s.id === 'hal-' + id));
  const el = document.getElementById('hal-' + id);
  if (!el.dataset.sudah || S.kotor[id] !== false || o.render) render(id);
  tandaiNavAktif();
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  tutupCari();
}
function kembali(cadangan) {
  const prev = S.riwayat.pop();
  buka(prev && prev !== S.hal ? prev : (cadangan || 'beranda'), { tanpaRiwayat: true });
}
function render(id) {
  const el = document.getElementById('hal-' + id);
  const fn = HAL[id];
  if (!fn) return;
  try { el.innerHTML = fn.render(); el.dataset.sudah = '1'; S.kotor[id] = false; if (fn.setelah) fn.setelah(el); }
  catch (e) { console.error(e); el.innerHTML = `<div class="kartu"><div class="peringatan habis">${ic('error')}<div>Gagal menampilkan halaman: ${esc(e.message)}</div></div></div>`; }
}
let _rafRender = 0;
/** Render ulang layar aktif (layar lain ditandai kotor & dirender saat dibuka). */
function renderUlang(paksa) {
  Object.keys(HAL).forEach(k => { if (k !== S.hal) S.kotor[k] = true; });
  cancelAnimationFrame(_rafRender);
  _rafRender = requestAnimationFrame(() => {
    const h = HAL[S.hal];
    if (!h || !S.user) return;
    if (h.statis && !paksa) { if (h.segarkan) h.segarkan(document.getElementById('hal-' + S.hal)); }
    else if (h.segarkan && !paksa) h.segarkan(document.getElementById('hal-' + S.hal));
    else render(S.hal);
    const n = hitungPerhatian().total;
    const tn = $('#titikNotif'); tn.hidden = !n; tn.textContent = n > 99 ? '99+' : n;
    const lb = $('#navSisi [data-hal="beranda"] .lencana');
    if (lb) lb.textContent = n;
  });
}
const HAL = {};

// ---------------- 9. PENCARIAN GLOBAL (lokal, instan) ----------------
function cariGlobal(q) {
  q = q.trim().toLowerCase();
  const box = $('#hasilCari');
  if (q.length < 2) { box.hidden = true; return; }
  const hasil = [];
  if (bisa('pesanan')) {
    Object.values(S.pesanan).filter(o => o.no.toLowerCase().includes(q) || namaPel(o.pel).toLowerCase().includes(q)).slice(0, 6)
      .forEach(o => hasil.push(['Pesanan', `<button type="button" data-aksi="lihat-pesanan" data-no="${esc(o.no)}">${ic('receipt_long')}<div class="isi-1"><b>${esc(o.no)}</b><div class="mini redup">${esc(namaPel(o.pel))} · ${rp(o.total)}</div></div>${badgeStatus(o.status)}</button>`]));
    Object.values(S.pelanggan).filter(p => (p.nama + ' ' + p.hp).toLowerCase().includes(q)).slice(0, 4)
      .forEach(p => hasil.push(['Pelanggan', `<button type="button" data-aksi="lihat-pelanggan" data-id="${esc(p.id)}">${ic('person')}<div class="isi-1"><b>${esc(p.nama)}</b><div class="mini redup">${esc(p.hp || '')}</div></div></button>`]));
  }
  S.warna.filter(w => (w.no + ' ' + w.nama).toLowerCase().includes(q)).slice(0, 5)
    .forEach(w => hasil.push(['Warna / Stok', `<button type="button" data-aksi="lihat-warna" data-w="${esc(w.no)}">${swatch(w.no)}<div class="isi-1"><b>${esc(w.no)} ${esc(w.nama)}</b><div class="mini redup">Dewasa ${ang(totalWarna('DWS', w.no))} pcs · Anak ${ang(totalWarna('ANK', w.no))} pcs tersedia</div></div></button>`]));
  if (!hasil.length) {
    box.innerHTML = `<div class="kosong kecil">Tidak ada hasil di data yang termuat.${bisa('pesanan') ? `<br><button class="btn btn-sekunder btn-kecil mt-1" data-aksi="cari-server" data-q="${esc(q)}">${ic('cloud_sync')} Cari di arsip server</button>` : ''}</div>`;
  } else {
    let grup = '';
    box.innerHTML = hasil.map(h => { const g = h[0] !== grup ? `<div class="grup">${h[0]}</div>` : ''; grup = h[0]; return g + h[1]; }).join('');
  }
  box.hidden = false;
}
function tutupCari() { const b = $('#hasilCari'); if (b) b.hidden = true; }
function totalWarna(k, w) { return (S.kat[k] ? S.kat[k].ukuran : []).reduce((a, u) => a + Math.max(0, tersedia(`${k}-${w}-${u}`)), 0); }

// ---------------- 10. PERHITUNGAN TURUNAN ----------------
/** Qty yang sedang dikerjakan di batch aktif per SKU (target − jadi − cacat). */
function dalamProduksi() {
  const m = {};
  Object.values(S.produksi).forEach(b => {
    if (b.status !== 'Rencana' && b.status !== 'Berjalan') return;
    b.items.forEach(it => { m[it.sku] = (m[it.sku] || 0) + Math.max(0, it.target - it.jadi - it.cacat); });
  });
  return m;
}
/** Kekurangan pesanan aktif per SKU: {sku: {qty, nos:[], deadline}} */
function kekuranganPesanan() {
  const m = {};
  Object.values(S.pesanan).forEach(o => {
    if (!aktifPesanan(o)) return;
    o.items.forEach(it => {
      if (it.pp <= 0) return;
      const x = m[it.sku] || (m[it.sku] = { qty: 0, nos: [], deadline: null });
      x.qty += it.pp; x.nos.push(o.no);
      if (o.deadline && (!x.deadline || o.deadline < x.deadline)) x.deadline = o.deadline;
    });
  });
  return m;
}
/** Rekomendasi produksi/restock per SKU (rumus PRD 5.3) dikurangi yang sedang diproduksi. */
function daftarPrioritas() {
  const lead = num(S.set.LEAD_TIME_HARI) || 7;
  const kurang = kekuranganPesanan(), dp = dalamProduksi();
  const out = [];
  skuAktif().forEach(id => {
    const rata = num(S.jual[id]) / 30;
    const unmet = kurang[id] ? kurang[id].qty : 0;
    const min = S.sku[id].min || 0;
    const butuh = Math.ceil(rata * lead) + unmet + min - Math.max(0, tersedia(id)) - (dp[id] || 0);
    if (butuh <= 0) return;
    const pesanan = Math.max(0, unmet - (dp[id] || 0));
    out.push({ sku: id, qty: butuh, pesanan: pesanan, nos: kurang[id] ? kurang[id].nos : [], deadline: kurang[id] ? kurang[id].deadline : null, rata: rata, jenis: pesanan > 0 ? 'Pesanan' : 'Restock', status: statusStok(id) });
  });
  const sk = x => x.jenis === 'Pesanan' ? 0 : 1;
  out.sort((a, b) => sk(a) - sk(b) || (a.deadline || '9999') .localeCompare(b.deadline || '9999') || (a.status === 'habis' ? -1 : 0) - (b.status === 'habis' ? -1 : 0) || b.rata - a.rata || b.qty - a.qty);
  return out;
}
function hitungPerhatian() {
  if (!S.user) return { total: 0, item: [] };
  const item = [];
  const aktif = skuAktif();
  const tipis = aktif.filter(id => statusStok(id) === 'tipis').length;
  const habisLaku = aktif.filter(id => statusStok(id) === 'habis' && (num(S.jual[id]) > 0 || (S.sku[id].min || 0) > 0)).length;
  if (bisa('stok') && (tipis || habisLaku)) item.push({ jenis: 'tipis', ikon: 'inventory', judul: `${tipis} SKU menipis · ${habisLaku} SKU habis`, ket: 'SKU di bawah stok minimum. Cek rekomendasi restock.', aksi: 'buka-restock', label: 'Lihat restock' });
  if (bisa('pesanan')) {
    const jt = Object.values(S.pesanan).filter(o => aktifPesanan(o) && o.deadline && selisihHari(o.deadline) <= 2);
    if (jt.length) item.push({ jenis: 'habis', ikon: 'event_busy', judul: `${jt.length} pesanan jatuh tempo ≤ 2 hari`, ket: jt.slice(0, 3).map(o => `${o.no} · ${namaPel(o.pel)} (${tglPendek(o.deadline)})`).join(' · '), aksi: 'filter-pesanan', data: 'tempo', label: 'Buka pesanan' });
  }
  if (bisa('pembayaran', 'penuh')) {
    const pi = Object.values(S.pesanan).filter(o => o.status === 'SELESAI' && o.sisa > 0);
    if (pi.length) item.push({ jenis: 'ungu', ikon: 'request_quote', judul: `Piutang ${rp(pi.reduce((a, o) => a + o.sisa, 0))}`, ket: `${pi.length} pesanan selesai belum lunas.`, aksi: 'filter-pesanan', data: 'piutang', label: 'Tagih' });
  }
  const tunggu = S.persetujuan.length;
  if (tunggu) item.push({ jenis: 'ungu', ikon: 'approval', judul: pemilik() ? `${tunggu} usulan menunggu keputusan Anda` : `${tunggu} usulan Anda menunggu Pemilik`, ket: S.persetujuan.slice(0, 2).map(p => p.ringkasan).join(' · '), aksi: pemilik() ? 'buka-persetujuan' : '', label: pemilik() ? 'Tinjau' : '' });
  if (bisa('stok_opname', 'penuh') && S.opname.length) item.push({ jenis: 'tipis', ikon: 'fact_check', judul: `${S.opname.length} usulan opname stok`, ket: 'Perlu persetujuan sebelum saldo stok diubah.', aksi: 'buka-opname', label: 'Tinjau' });
  if (S.gaji) {
    const draf = S.gaji.slip.filter(s => s.status === 'Draf').length, setuju = S.gaji.slip.filter(s => s.status === 'Disetujui').length;
    if (draf || setuju) item.push({ jenis: 'ungu', ikon: 'payments', judul: `Slip gaji: ${draf} draf, ${setuju} siap dibayar`, ket: 'Tinjau, setujui, lalu bayar.', aksi: 'buka-hal', data: 'penggajian', label: 'Buka penggajian' });
  }
  return { total: item.length, item: item };
}

// ---------------- 11. PENGIKAT PERISTIWA GLOBAL ----------------
const AKSI = {
  'keluar': () => keluar(),
  'pesanan-baru': () => bukaFormPesanan(),
  'lihat-pesanan': el => bukaDetailPesanan(el.dataset.no),
  'lihat-pelanggan': el => bukaPelanggan(el.dataset.id),
  'lihat-warna': el => { buka('stok', { ui: { tab: 'matriks', kat: el.dataset.w && S.kat.DWS ? 'DWS' : 'DWS', q: namaWarna(el.dataset.w), filter: 'semua' }, render: true }); },
  'cari-server': el => cariServer(el.dataset.q),
  'cari-hp': () => bukaCariHp(),
  'notif': () => bukaNotif(),
  'profil': () => bukaProfil(),
  'lainnya': () => bukaLainnya(),
  'kembali': el => kembali(el.dataset.ke),
  'buka-hal': el => buka(el.dataset.data || el.dataset.ke),
  'buka-restock': () => buka(izinHal('produksi') ? 'produksi' : 'stok', { ui: izinHal('produksi') ? { tab: 'prioritas' } : { tab: 'restock' }, render: true }),
  'buka-opname': () => buka('stok', { ui: { tab: 'opname' }, render: true }),
  'buka-persetujuan': () => bukaPersetujuan(),
  'filter-pesanan': el => buka('pesanan', { ui: { filter: el.dataset.data }, render: true })
};
document.addEventListener('click', e => {
  const h = e.target.closest('[data-hal]');
  if (h && !h.disabled) { e.preventDefault(); _modal.slice().forEach(m => m.tutup()); buka(h.dataset.hal); return; }
  const a = e.target.closest('[data-aksi]');
  if (a && AKSI[a.dataset.aksi] && !a.disabled) { e.preventDefault(); tutupCari(); AKSI[a.dataset.aksi](a, e); return; }
  if (!e.target.closest('#cariGlobal')) tutupCari();
});

async function cariServer(q) {
  tutupCari();
  const m = modal({ judul: 'Hasil pencarian arsip', ikon: 'cloud_sync', isi: '<div class="kerangka" style="height:120px"></div>' });
  try {
    const d = await server('cariPesanan', q);
    terima({ pesanan: d });
    m.kotak.querySelector('.modal-isi').innerHTML = d.length ? `<div class="daftar">${d.map(o => `<button class="item-baris" data-aksi="lihat-pesanan" data-no="${esc(o.no)}"><span class="ikon-bulat">${ic('receipt_long')}</span><div class="isi-1"><b>${esc(o.no)}</b><div class="mini redup">${esc(namaPel(o.pel))} · ${tgl(o.tgl)}</div></div>${badgeStatus(o.status)}</button>`).join('')}</div>` : '<div class="kosong">' + ic('search_off') + 'Tidak ditemukan.</div>';
    m.el.addEventListener('click', ev => { if (ev.target.closest('[data-aksi]')) m.tutup(); });
  } catch (e) { m.kotak.querySelector('.modal-isi').innerHTML = `<div class="peringatan habis">${ic('error')}${esc(e.message)}</div>`; }
}

function bukaCariHp() {
  const m = modal({ judul: 'Cari', ikon: 'search', isi: `<input id="cariHp" type="search" placeholder="No pesanan, pelanggan, warna…" autocomplete="off"><div id="hasilHp" class="hasil-cari mt-1" style="position:static;box-shadow:none;max-height:60vh" hidden></div>` });
  const inp = m.el.querySelector('#cariHp');
  setTimeout(() => inp.focus(), 80);
  inp.addEventListener('input', debounce(() => {
    const asli = $('#hasilCari');
    cariGlobal(inp.value);
    const h = m.el.querySelector('#hasilHp');
    h.innerHTML = asli.innerHTML; h.hidden = asli.hidden; asli.hidden = true;
  }, 120));
  m.el.addEventListener('click', ev => { if (ev.target.closest('[data-aksi]')) setTimeout(() => m.tutup(), 0); });
}

function bukaNotif() {
  const p = hitungPerhatian();
  modal({
    judul: 'Perlu perhatian', ikon: 'notifications',
    isi: p.item.length ? `<div class="daftar">${p.item.map(htmlPerhatian).join('')}</div>` : `<div class="kosong">${ic('celebration')}Semua beres. Tidak ada yang perlu ditindaklanjuti.</div>`,
    saatBuka: el => el.addEventListener('click', ev => { if (ev.target.closest('[data-aksi]')) setTimeout(() => _modal.slice().forEach(m => m.tutup()), 0); })
  });
}
function htmlPerhatian(x) {
  return `<div class="perhatian ${x.jenis}"><div class="judul">${ic(x.ikon)}${esc(x.judul)}</div><p class="kecil redup">${esc(x.ket)}</p>${x.aksi ? `<div><button class="btn btn-sekunder btn-kecil" data-aksi="${x.aksi}" data-data="${esc(x.data || '')}">${esc(x.label)} ${ic('arrow_forward')}</button></div>` : ''}</div>`;
}

function bukaProfil() {
  const m = modal({
    judul: S.user.nama, ikon: 'account_circle',
    isi: `<div class="daftar"><div class="item-baris" style="cursor:default"><span class="avatar">${esc(inisial(S.user.nama))}</span><div><b>${esc(S.user.nama)}</b><div class="mini redup">@${esc(S.user.username)} · ${esc(S.user.peran)}</div></div></div>
      <button class="item-baris" id="pGanti"><span class="ikon-bulat">${ic('lock_reset')}</span><b>Ganti sandi</b></button>
      <button class="item-baris" id="pTema"><span class="ikon-bulat">${ic('contrast')}</span><b>Ganti tema terang/gelap</b></button>
      <button class="item-baris" id="pSinkron"><span class="ikon-bulat">${ic('sync')}</span><div><b>Sinkronkan data sekarang</b><div class="mini redup">Terakhir: ${tglJam(S.terakhirSinkron)}</div></div></button>
      <button class="item-baris" data-aksi="keluar"><span class="ikon-bulat habis">${ic('logout')}</span><b>Keluar</b></button></div>
      <p class="mini redup tengah mt-2">MANDAR KONVEKSI v${esc(S.versi)}</p>`
  });
  m.el.querySelector('#pGanti').onclick = () => { m.tutup(); bukaGantiSandi(false); };
  m.el.querySelector('#pTema').onclick = () => tema();
  m.el.querySelector('#pSinkron').onclick = async () => { m.tutup(); toast('Menyinkronkan…', 'info', 1500); await muatUlangDiam(); toast('Data terbaru sudah dimuat.'); };
}

function bukaLainnya() {
  const sisa = menuDiizinkan().slice(4);
  const m = modal({
    judul: 'Menu lainnya', ikon: 'apps',
    isi: `<div class="grid g-2">${sisa.map(x => `<button class="item-baris" data-hal="${x.id}"><span class="ikon-bulat">${ic(x.ikon)}</span><b>${x.label}</b></button>`).join('')}
      <button class="item-baris" data-aksi="profil"><span class="ikon-bulat">${ic('person')}</span><b>Akun saya</b></button>
      <button class="item-baris" data-aksi="keluar"><span class="ikon-bulat habis">${ic('logout')}</span><b>Keluar</b></button></div>`
  });
  m.el.addEventListener('click', ev => { if (ev.target.closest('[data-aksi]')) setTimeout(() => m.tutup(), 0); });
}

function bukaPelanggan(id) {
  const p = S.pelanggan[id];
  if (!p) return;
  const os = Object.values(S.pesanan).filter(o => o.pel === id).sort((a, b) => (b.tgl || '').localeCompare(a.tgl || ''));
  const piutang = os.filter(o => o.status !== 'BATAL').reduce((a, o) => a + o.sisa, 0);
  const m = modal({
    judul: p.nama, ikon: 'person', lebar: true,
    isi: `<div class="grid g-3 mb-2"><div class="sub-kartu"><div class="mini redup">No HP</div><b>${esc(p.hp || '—')}</b></div><div class="sub-kartu"><div class="mini redup">Total pesanan</div><b>${os.length}</b></div><div class="sub-kartu"><div class="mini redup">Sisa tagihan</div><b class="${piutang ? 'warna-habis' : ''}">${rp(piutang)}</b></div></div>
      <p class="kecil redup mb-2">${esc(p.alamat || '')} ${p.cat ? '· ' + esc(p.cat) : ''}</p>
      <div class="daftar">${os.map(o => `<button class="item-baris" data-aksi="lihat-pesanan" data-no="${esc(o.no)}"><span class="ikon-bulat">${ic('receipt_long')}</span><div class="isi-1"><b>${esc(o.no)}</b><div class="mini redup">${tgl(o.tgl)} · ${ang(qtyPesanan(o))} pcs · ${rp(o.total)}${o.sisa ? ' · sisa ' + rp(o.sisa) : ''}</div></div>${badgeStatus(o.status)}</button>`).join('') || '<div class="kosong">Belum ada pesanan.</div>'}</div>`,
    kaki: `${p.hp ? `<a class="btn btn-sekunder" href="https://wa.me/${esc(waNomor(p.hp))}" target="_blank" rel="noopener">${ic('chat')} WhatsApp</a>` : ''}${bisa('pesanan', 'penuh') ? `<button class="btn btn-sekunder" id="ubahPel">${ic('edit')} Ubah</button><button class="btn btn-primer" id="pesanPel">${ic('add')} Pesanan baru</button>` : ''}`
  });
  m.el.addEventListener('click', ev => { if (ev.target.closest('[data-aksi]')) setTimeout(() => m.tutup(), 0); });
  const b1 = m.el.querySelector('#pesanPel'); if (b1) b1.onclick = () => { m.tutup(); bukaFormPesanan(null, id); };
  const b2 = m.el.querySelector('#ubahPel'); if (b2) b2.onclick = () => { m.tutup(); formPelanggan(p); };
}
const waNomor = hp => { let s = String(hp || '').replace(/\D/g, ''); if (s.startsWith('0')) s = '62' + s.slice(1); return s; };

function formPelanggan(p, saatSimpan) {
  p = p || {};
  const k = kunci();
  const m = modal({
    judul: p.id ? 'Ubah pelanggan' : 'Pelanggan baru', ikon: 'person_add',
    isi: `<div class="form-grid"><div class="field"><label for="plNama">Nama pelanggan / usaha</label><input id="plNama" value="${esc(p.nama || '')}" maxlength="120"></div>
      <div class="field"><label for="plHp">No HP / WhatsApp</label><input id="plHp" inputmode="tel" value="${esc(p.hp || '')}" placeholder="08…"></div>
      <div class="field"><label for="plAlamat">Alamat</label><textarea id="plAlamat" rows="2">${esc(p.alamat || '')}</textarea></div>
      <div class="field"><label for="plCat">Catatan</label><input id="plCat" value="${esc(p.cat || '')}"></div></div>`,
    kaki: `<button class="btn btn-sekunder" data-tutup>Batal</button><button class="btn btn-primer" id="plSimpan">${ic('save')} Simpan</button>`
  });
  m.el.querySelector('#plSimpan').onclick = e => {
    const nama = $('#plNama').value.trim();
    if (!nama) return tandaiGalat($('#plNama'), 'Nama wajib diisi.');
    denganTombol(e.currentTarget, async () => {
      const d = await server('simpanPelanggan', { id: p.id, nama: nama, hp: $('#plHp').value, alamat: $('#plAlamat').value, cat: $('#plCat').value }, k);
      terima(d); renderUlang(); m.tutup(); toast('Pelanggan tersimpan.');
      if (saatSimpan) saatSimpan(d.pelanggan);
    }).catch(() => { });
  };
}

// ==================================================================
// 12. LAYAR BERANDA
// ==================================================================
const lebar = () => window.innerWidth >= 1024;
let _grafik = null;

HAL.beranda = {
  render() {
    const os = Object.values(S.pesanan);
    const n = st => os.filter(o => o.status === st).length;
    const batchAktif = Object.values(S.produksi).filter(b => b.status === 'Berjalan' || b.status === 'Rencana');
    const pcsProd = Object.values(dalamProduksi()).reduce((a, x) => a + x, 0);
    const ppTotal = os.filter(aktifPesanan).reduce((a, o) => a + ppPesanan(o), 0);
    let fis = 0, ters = 0;
    Object.keys(S.stok).forEach(k => { fis += S.stok[k].f; ters += S.stok[k].f - S.stok[k].c; });
    const tipis = skuAktif().filter(id => statusStok(id) === 'tipis').length;
    const jam = new Date().getHours();
    const sapa = jam < 11 ? 'Selamat pagi' : jam < 15 ? 'Selamat siang' : jam < 18 ? 'Selamat sore' : 'Selamat malam';
    const keu = bisa('beranda_keuangan') && S.tren;
    const bi = keu ? S.tren.bulanIni : null, bl = keu ? S.tren.bulanLalu : null;
    const ubah = (a, b) => b ? (a - b) / Math.abs(b) : (a ? 1 : 0);
    const kpi = [
      `<div class="kartu kpi k-lav klik" data-aksi="filter-pesanan" data-data="MASUK" role="button" tabindex="0"><div class="atas"><span class="ikon-kpi">${ic('inbox')}</span><span class="pill">${ang(ppTotal)} pcs antre</span></div><div class="lbl">Pesanan Masuk</div><div class="nilai">${n('MASUK')} <small>pesanan</small></div><div class="ket redup">${n('MASUK') ? 'Segera proses ke produksi' : 'Tidak ada antrean baru'}</div></div>`,
      `<div class="kartu kpi k-biru klik" data-aksi="filter-pesanan" data-data="PRODUKSI" role="button" tabindex="0"><div class="atas"><span class="ikon-kpi">${ic('precision_manufacturing')}</span><span class="pill">${batchAktif.length} batch</span></div><div class="lbl">Dalam Produksi</div><div class="nilai">${n('PRODUKSI')} <small>pesanan</small></div><div class="ket warna-primer">${ang(pcsProd)} pcs sedang dijahit</div></div>`,
      `<div class="kartu kpi k-hijau klik" data-aksi="filter-pesanan" data-data="SIAP KIRIM" role="button" tabindex="0"><div class="atas"><span class="ikon-kpi" style="background:var(--aman-bg);color:var(--aman-tx)">${ic('local_shipping')}</span><span class="pill aman">Siap</span></div><div class="lbl">Siap Kirim</div><div class="nilai">${n('SIAP KIRIM')} <small>pesanan</small></div><div class="ket warna-aman">Menunggu dikirim / diambil</div></div>`,
      `<div class="kartu kpi klik" data-hal="stok" role="button" tabindex="0"><div class="atas"><span class="ikon-kpi">${ic('inventory_2')}</span><span class="pill ${tipis ? 'tipis' : 'aman'}">${tipis} menipis</span></div><div class="lbl">Total Stok Fisik</div><div class="nilai">${ang(fis)} <small>pcs</small></div><div class="ket redup">${ang(ters)} pcs tersedia dijual</div></div>`
    ];
    if (keu) {
      const tOmzet = num(S.set.TARGET_OMZET_BULANAN);
      const ch = ubah(bi.omzet, bl.omzet);
      kpi.push(`<div class="kartu kpi k-solid"><div class="atas"><span class="ikon-kpi">${ic('payments')}</span><span class="pill">${ch >= 0 ? '▲' : '▼'} ${persen(Math.abs(ch), 0)}</span></div><div class="lbl">OMZET BULAN INI</div><div class="nilai">${rpS(bi.omzet)}</div><div class="ket" style="color:rgba(255,255,255,.85)">${tOmzet ? 'Target ' + rpS(tOmzet) + ' (' + persen(bi.omzet / tOmzet, 0) + ')' : bi.pesanan + ' pesanan selesai'}</div></div>`);
      kpi.push(`<div class="kartu kpi k-magenta"><div class="atas"><span class="ikon-kpi">${ic('savings')}</span><span class="pill">Margin ${persen(bi.omzet ? bi.laba / bi.omzet : 0, 0)}</span></div><div class="lbl">LABA BERSIH EST.</div><div class="nilai">${rpS(bi.laba)}</div><div class="ket" style="color:rgba(255,255,255,.85)">Setelah HPP, biaya & gaji</div></div>`);
    }
    const batchJalan = Object.values(S.produksi).filter(b => b.status === 'Berjalan').length;
    return `
      <div class="kartu hero mb-2">
        <div>
          <span class="label-atas">${ic('fiber_manual_record', 'isi')} ${batchJalan ? batchJalan + ' batch produksi berjalan' : 'Workshop siap'}</span>
          <h1 class="mt-1">${sapa}, ${esc(S.user.nama.split(' ')[0])} ${ic('waving_hand', 'warna-tipis')}</h1>
          <div class="meta mt-1"><span>${ic('calendar_today')} ${new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span><span>Ringkasan operasional${keu ? ' & keuangan' : ''} hari ini</span></div>
        </div>
        <div class="kumpulan-btn">
          ${bisa('pesanan', 'penuh') ? `<button class="btn btn-primer btn-besar" data-aksi="pesanan-baru">${ic('add')} Pesanan Baru</button>` : ''}
          ${izinHal('produksi') ? `<button class="btn btn-sekunder btn-besar" data-hal="produksi">${ic('precision_manufacturing')} Produksi</button>` : ''}
        </div>
      </div>
      <div class="grid g-kpi ${keu ? 'enam' : ''} mb-2">${kpi.join('')}</div>
      <div class="kolom-utama beranda">
        <div class="grid" style="gap:14px">
          ${keu ? kartuGrafik() : kartuPrioritasRingkas()}
          <div class="grid g-2">${kartuWarnaLaris()}${kartuTarget(keu)}</div>
        </div>
        <div class="grid" style="gap:14px">
          ${kartuPerhatian()}
          ${kartuWawasan(keu)}
        </div>
      </div>`;
  },
  setelah() { if (bisa('beranda_keuangan') && S.tren) denganLib('chart', gambarGrafik); }
};

function kartuGrafik() {
  const mode = S.ui.grafik || 'bulan';
  const t = S.tren[mode];
  const sum = a => a.reduce((x, y) => x + y, 0);
  const bi = S.tren.bulanIni;
  return `<div class="kartu">
    <div class="kartu-kepala"><div><h3>${ic('show_chart', 'warna-primer')}Tren Penjualan & Laba</h3><p>${mode === 'bulan' ? '12 bulan terakhir' : mode === 'minggu' ? '12 minggu terakhir' : '30 hari terakhir'} · pesanan selesai</p></div>
      <div class="tab-bar terang" role="tablist">${[['hari', 'Hari'], ['minggu', 'Minggu'], ['bulan', 'Bulan']].map(x => `<button type="button" class="${mode === x[0] ? 'aktif' : ''}" data-grafik="${x[0]}" role="tab" aria-selected="${mode === x[0]}">${x[1]}</button>`).join('')}</div></div>
    <div class="legenda mb-1"><span><i style="background:#4F46E5"></i>Omzet ${rpS(sum(t.omzet))}</span><span><i style="background:#EC4899"></i>Laba bersih ${rpS(sum(t.laba))}</span><span><i style="background:#C4B5FD"></i>Biaya (HPP+operasional) ${rpS(sum(t.biaya))}</span></div>
    <div class="grafik-wadah"><canvas id="grafikTren" aria-label="Grafik tren omzet, laba, dan biaya" role="img"></canvas></div>
    <div class="grid g-3 mt-2">
      <div class="sub-kartu baris">${ic('shopping_cart', 'warna-primer')}<div><div class="mini redup">Rata-rata pesanan (bln ini)</div><b>${rp(bi.pesanan ? bi.omzet / bi.pesanan : 0)}</b></div></div>
      <div class="sub-kartu baris">${ic('inventory', 'warna-aman')}<div><div class="mini redup">Pcs terjual (bln ini)</div><b>${ang(bi.qty)} pcs</b></div></div>
      <div class="sub-kartu baris">${ic('percent', 'warna-primer')}<div><div class="mini redup">Margin kotor</div><b>${persen(bi.omzet ? bi.labaKotor / bi.omzet : 0)}</b></div></div>
    </div></div>`;
}

function gambarGrafik() {
  const cv = document.getElementById('grafikTren');
  if (!cv || !window.Chart) return;
  if (_grafik) { _grafik.destroy(); _grafik = null; }
  const t = S.tren[S.ui.grafik || 'bulan'];
  const gelap = document.documentElement.getAttribute('data-theme') === 'dark';
  const ctx = cv.getContext('2d');
  const grad = (c1, c2) => { const g = ctx.createLinearGradient(0, 0, 0, 260); g.addColorStop(0, c1); g.addColorStop(1, c2); return g; };
  _grafik = new Chart(ctx, {
    type: 'line',
    data: {
      labels: t.label, datasets: [
        { label: 'Omzet', data: t.omzet, borderColor: '#4F46E5', backgroundColor: grad('rgba(79,70,229,.28)', 'rgba(79,70,229,0)'), fill: true, tension: .42, borderWidth: 2.5, pointRadius: 0, pointHoverRadius: 5 },
        { label: 'Laba bersih', data: t.laba, borderColor: '#EC4899', backgroundColor: grad('rgba(236,72,153,.22)', 'rgba(236,72,153,0)'), fill: true, tension: .42, borderWidth: 2.5, pointRadius: 0, pointHoverRadius: 5 },
        { label: 'Biaya', data: t.biaya, borderColor: '#A78BFA', borderDash: [6, 5], fill: false, tension: .42, borderWidth: 2, pointRadius: 0, pointHoverRadius: 4 }
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
      plugins: { legend: { display: false }, tooltip: { backgroundColor: gelap ? '#1C1F42' : 'rgba(255,255,255,.96)', titleColor: gelap ? '#fff' : '#1E1B4B', bodyColor: gelap ? '#E5E7FF' : '#1E1B4B', borderColor: 'rgba(79,70,229,.2)', borderWidth: 1, padding: 12, cornerRadius: 12, callbacks: { label: c => ' ' + c.dataset.label + ': ' + rp(c.parsed.y) } } },
      scales: {
        x: { grid: { display: false }, ticks: { color: gelap ? '#A3A8C3' : '#5B6170', maxRotation: 0, autoSkip: true, maxTicksLimit: 8, font: { family: 'Plus Jakarta Sans', size: 11, weight: 600 } } },
        y: { grid: { color: gelap ? 'rgba(255,255,255,.06)' : 'rgba(79,70,229,.07)' }, border: { display: false }, ticks: { color: gelap ? '#A3A8C3' : '#5B6170', callback: v => rpS(v).replace('Rp ', ''), font: { family: 'Plus Jakarta Sans', size: 11 } } }
      }
    }
  });
}
document.addEventListener('click', e => {
  const g = e.target.closest('[data-grafik]');
  if (!g) return;
  S.ui.grafik = g.dataset.grafik;
  render('beranda');
});

function kartuPrioritasRingkas() {
  const p = daftarPrioritas().slice(0, 6);
  return `<div class="kartu"><div class="kartu-kepala"><div><h3>${ic('format_list_numbered', 'warna-primer')}Prioritas Produksi Hari Ini</h3><p>Gabungan kekurangan pesanan & rekomendasi restock</p></div>${izinHal('produksi') ? `<button class="btn btn-sekunder btn-kecil" data-hal="produksi">Semua ${ic('arrow_forward')}</button>` : ''}</div>
    ${p.length ? `<div class="daftar">${p.map(x => `<div class="item-baris" style="cursor:default">${swatch(parseSku(x.sku).w, true)}<div class="isi-1"><b>${esc(namaSku(x.sku))}</b><div class="mini redup">${x.jenis === 'Pesanan' ? 'Untuk ' + x.nos.slice(0, 2).join(', ') + (x.deadline ? ' · deadline ' + tglPendek(x.deadline) : '') : 'Restock · tersedia ' + ang(tersedia(x.sku))}</div></div><span class="pill ${x.jenis === 'Pesanan' ? 'habis' : 'tipis'}">${ang(x.qty)} pcs</span></div>`).join('')}</div>` : `<div class="kosong">${ic('task_alt')}Tidak ada kebutuhan produksi mendesak.</div>`}</div>`;
}

function kartuWarnaLaris() {
  const per = {};
  Object.keys(S.jual).forEach(id => { const w = parseSku(id).w; per[w] = (per[w] || 0) + num(S.jual[id]); });
  const tot = Object.values(per).reduce((a, x) => a + x, 0);
  const top = Object.keys(per).sort((a, b) => per[b] - per[a]).slice(0, 5);
  return `<div class="kartu"><div class="kartu-kepala"><div><h3>${ic('palette', 'warna-primer')}Warna Terlaris</h3><p>30 hari terakhir · dari ${S.warna.length} warna</p></div></div>
    ${top.length ? `<div class="daftar">${top.map(w => {
      const t = totalWarna('DWS', w) + totalWarna('ANK', w);
      return `<div><div class="baris-antara kecil"><span class="baris">${swatch(w)}<b>${esc(w)} ${esc(namaWarna(w))}</b><span class="pill ${t <= 10 ? 'habis' : t <= 40 ? 'tipis' : 'aman'}">Stok ${ang(t)}</span></span><span class="tabnum"><b>${ang(per[w])}</b> pcs <span class="redup">(${persen(per[w] / tot, 0)})</span></span></div><div class="batang mt-1"><i style="width:${Math.max(4, per[w] / per[top[0]] * 100)}%;background:${esc(hexWarna(w))}"></i></div></div>`;
    }).join('')}</div>` : `<div class="kosong">${ic('bar_chart')}Belum ada penjualan 30 hari terakhir.</div>`}</div>`;
}

function kartuTarget(keu) {
  const tp = num(S.set.TARGET_PRODUKSI_MINGGUAN);
  const tOm = num(S.set.TARGET_OMZET_BULANAN);
  const ppTotal = Object.values(S.pesanan).filter(aktifPesanan).reduce((a, o) => a + ppPesanan(o), 0);
  const bar = (judul, ket, nilai, target, kelas, kanan) => `<div class="sub-kartu"><div class="baris-antara"><div><b>${judul}</b><div class="mini redup">${ket}</div></div><div class="kanan"><b class="warna-primer" style="font-size:20px">${target ? persen(Math.min(nilai / target, 9.99), 0) : '—'}</b><div class="mini redup">${kanan}</div></div></div><div class="batang ${kelas} mt-1"><i style="width:${target ? Math.min(100, nilai / target * 100) : 0}%"></i></div></div>`;
  return `<div class="kartu"><div class="kartu-kepala"><div><h3>${ic('target', 'warna-primer')}Kapasitas & Target</h3><p>Minggu ini</p></div></div><div class="daftar">
    ${bar('Target produksi mingguan', 'Hasil jadi masuk stok sejak Senin', S.prodMinggu, tp, '', `${ang(S.prodMinggu)} / ${ang(tp)} pcs`)}
    ${keu && tOm ? bar('Target omzet bulanan', 'Pesanan selesai bulan ini', S.tren.bulanIni.omzet, tOm, 'pink', `${rpS(S.tren.bulanIni.omzet)} / ${rpS(tOm)}`) : ''}
    <div class="sub-kartu baris-antara"><div><b>Antrean produksi pesanan</b><div class="mini redup">Kekurangan stok untuk pesanan aktif</div></div><span class="pill ${ppTotal ? 'tipis' : 'aman'}">${ang(ppTotal)} pcs</span></div>
  </div></div>`;
}

function kartuPerhatian() {
  const p = hitungPerhatian();
  return `<div class="kartu"><div class="kartu-kepala"><div><h3>${ic('notification_important', 'warna-habis')}Perlu Perhatian ${p.total ? `<span class="pill habis">${p.total}</span>` : ''}</h3><p>Tindakan prioritas hari ini</p></div></div>
    ${p.item.length ? `<div class="daftar">${p.item.map(htmlPerhatian).join('')}</div>` : `<div class="kosong">${ic('celebration')}Semua beres untuk hari ini.</div>`}</div>`;
}

/** Wawasan otomatis (analisis teks dari data). */
function kartuWawasan(keu) {
  const w = [];
  const lead = num(S.set.LEAD_TIME_HARI) || 7;
  if (keu) {
    const bi = S.tren.bulanIni, bl = S.tren.bulanLalu;
    if (bl.omzet) { const c = (bi.omzet - bl.omzet) / bl.omzet; w.push(['trending_' + (c >= 0 ? 'up' : 'down'), `Omzet bulan ini <b>${c >= 0 ? 'naik' : 'turun'} ${persen(Math.abs(c), 0)}</b> dibanding bulan lalu (${rpS(bi.omzet)} vs ${rpS(bl.omzet)}).`]); }
    else if (bi.omzet) w.push(['trending_up', `Omzet bulan ini sudah <b>${rpS(bi.omzet)}</b> dari ${bi.pesanan} pesanan selesai.`]);
    if (bi.omzet) w.push(['percent', `Margin bersih <b>${persen(bi.laba / bi.omzet, 0)}</b>; HPP menyerap ${persen(bi.hpp / bi.omzet, 0)} omzet.`]);
  }
  const perW = {}, perU = {};
  Object.keys(S.jual).forEach(id => { const p = parseSku(id); perW[p.w] = (perW[p.w] || 0) + S.jual[id]; perU[p.u] = (perU[p.u] || 0) + S.jual[id]; });
  const tw = Object.keys(perW).sort((a, b) => perW[b] - perW[a]).slice(0, 3);
  if (tw.length) w.push(['palette', `Warna paling laku 30 hari: <b>${tw.map(x => esc(namaWarna(x))).join(', ')}</b>. Utamakan stok warna ini.`]);
  const tu = Object.keys(perU).sort((a, b) => perU[b] - perU[a]);
  if (tu.length > 2) w.push(['straighten', `Ukuran terlaris <b>${tu.slice(0, 2).join(' & ')}</b>; ukuran <b>${tu[tu.length - 1]}</b> paling lambat — pertimbangkan stok minimum lebih rendah.`]);
  const segera = skuAktif().filter(id => { const r = num(S.jual[id]) / 30; return r > 0 && tersedia(id) > 0 && tersedia(id) / r < lead; });
  if (segera.length) w.push(['hourglass_bottom', `<b>${segera.length} SKU</b> diperkirakan habis sebelum ${lead} hari (lead time produksi). Masukkan ke batch berikutnya.`]);
  const pp = Object.values(S.pesanan).filter(aktifPesanan).reduce((a, o) => a + ppPesanan(o), 0);
  if (pp) w.push(['pending_actions', `<b>${ang(pp)} pcs</b> pesanan masih menunggu hasil produksi.`]);
  const cacat = Object.values(S.produksi).reduce((a, b) => { b.items.forEach(i => { a[0] += i.jadi; a[1] += i.cacat; }); return a; }, [0, 0]);
  if (cacat[0] + cacat[1] > 0) w.push(['report', `Tingkat cacat produksi terbaru <b>${persen(cacat[1] / (cacat[0] + cacat[1]))}</b>${cacat[1] / (cacat[0] + cacat[1]) > 0.03 ? ' — di atas 3%, cek kualitas jahit.' : ' — masih wajar.'}`]);
  if (!w.length) w.push(['lightbulb', 'Wawasan akan muncul setelah ada data pesanan, penjualan, dan produksi.']);
  return `<div class="kartu wawasan"><div class="kartu-kepala"><div><h3>${ic('stars', 'warna-primer')}Wawasan Otomatis</h3><p>Analisis cepat dari data terbaru</p></div></div><ul>${w.map(x => `<li>${ic(x[0])}<span>${x[1]}</span></li>`).join('')}</ul></div>`;
}


// ==================================================================
// 13. LAYAR DAFTAR PESANAN
// ==================================================================
const FILTER_PESANAN = [['aktif', 'Aktif'], ['MASUK', 'Masuk'], ['PRODUKSI', 'Produksi'], ['SIAP KIRIM', 'Siap Kirim'], ['tempo', 'Jatuh tempo'], ['piutang', 'Belum lunas'], ['SELESAI', 'Selesai'], ['BATAL', 'Batal'], ['semua', 'Semua']];
function saringPesanan(f) {
  return o => f === 'aktif' ? aktifPesanan(o) : f === 'semua' ? true : f === 'piutang' ? (o.status !== 'BATAL' && o.sisa > 0) : f === 'tempo' ? (aktifPesanan(o) && o.deadline && selisihHari(o.deadline) <= 2) : o.status === f;
}
HAL.pesanan = {
  render() {
    const ui = S.ui.pesanan = S.ui.pesanan || { filter: 'aktif', q: '', batas: 60 };
    return `<div class="judul-hal"><div><h1>${ic('shopping_bag', 'warna-primer')}Pesanan</h1><p>Semua pesanan pelanggan, status, dan pembayaran</p></div>
        <div class="kumpulan-btn">${bisa('pesanan', 'penuh') ? `<button class="btn btn-sekunder" id="btnPelBaru">${ic('person_add')} Pelanggan</button><button class="btn btn-primer" data-aksi="pesanan-baru">${ic('add')} Pesanan Baru</button>` : ''}</div></div>
      <div class="kartu">
        <div class="tab-bar mb-2" id="tabPesanan" role="tablist"></div>
        <div class="baris mb-2"><div class="isi-1" style="position:relative"><input type="search" id="qPesanan" placeholder="Cari no pesanan atau pelanggan…" value="${esc(ui.q)}" aria-label="Cari pesanan"></div></div>
        <div id="daftarPesanan"></div>
      </div>`;
  },
  setelah(el) {
    el.querySelector('#qPesanan').addEventListener('input', debounce(e => { S.ui.pesanan.q = e.target.value; S.ui.pesanan.batas = 60; this.segarkan(el); }, 150));
    el.querySelector('#tabPesanan').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; S.ui.pesanan.filter = b.dataset.f; S.ui.pesanan.batas = 60; this.segarkan(el); });
    const bp = el.querySelector('#btnPelBaru'); if (bp) bp.onclick = () => formPelanggan();
    el.addEventListener('click', e => { if (e.target.closest('#lebihPesanan')) { S.ui.pesanan.batas += 100; this.segarkan(el); } });
    this.segarkan(el);
  },
  segarkan(el) {
    const ui = S.ui.pesanan;
    const os = Object.values(S.pesanan);
    el.querySelector('#tabPesanan').innerHTML = FILTER_PESANAN.map(f => `<button type="button" data-f="${f[0]}" class="${ui.filter === f[0] ? 'aktif' : ''}" role="tab" aria-selected="${ui.filter === f[0]}">${f[1]} <span class="hitung">${os.filter(saringPesanan(f[0])).length}</span></button>`).join('');
    const q = ui.q.trim().toLowerCase();
    let list = os.filter(saringPesanan(ui.filter)).filter(o => !q || o.no.toLowerCase().includes(q) || namaPel(o.pel).toLowerCase().includes(q));
    if (['aktif', 'tempo', 'MASUK', 'PRODUKSI', 'SIAP KIRIM'].includes(ui.filter)) list.sort((a, b) => (a.deadline || '9999').localeCompare(b.deadline || '9999') || (a.tgl || '').localeCompare(b.tgl || ''));
    else list.sort((a, b) => (b.tgl || '').localeCompare(a.tgl || ''));
    const total = list.length;
    list = list.slice(0, ui.batas);
    const kotak = el.querySelector('#daftarPesanan');
    if (!total) { kotak.innerHTML = `<div class="kosong">${ic('inbox')}Tidak ada pesanan pada filter ini.${q && bisa('pesanan') ? `<br><button class="btn btn-sekunder btn-kecil mt-1" data-aksi="cari-server" data-q="${esc(q)}">${ic('cloud_sync')} Cari di arsip server</button>` : ''}</div>`; return; }
    const dl = o => { if (!o.deadline || !aktifPesanan(o)) return ''; const h = selisihHari(o.deadline); return `<span class="pill ${h < 0 ? 'habis' : h <= 2 ? 'tipis' : 'netral'}">${ic('event')}${h < 0 ? 'Lewat ' + -h + ' hr' : h === 0 ? 'Hari ini' : tglPendek(o.deadline)}</span>`; };
    const bayarPill = o => o.status === 'BATAL' ? '' : o.sisa <= 0 ? `<span class="pill aman">${ic('verified')}Lunas</span>` : o.dibayar > 0 ? `<span class="pill tipis">Sisa ${rpS(o.sisa)}</span>` : `<span class="pill habis">Belum bayar</span>`;
    if (lebar()) {
      kotak.innerHTML = `<div class="tabel-wrap"><table class="tabel"><thead><tr><th>No Pesanan</th><th>Tanggal</th><th>Pelanggan</th><th class="n">Qty</th><th class="n">Total</th><th>Pembayaran</th><th>Deadline</th><th>Status</th></tr></thead><tbody>
        ${list.map(o => `<tr class="klik" data-aksi="lihat-pesanan" data-no="${esc(o.no)}" tabindex="0"><td><b>${esc(o.no)}</b>${o.sementara ? ' <span class="pill netral">menyimpan…</span>' : ''}</td><td>${tgl(o.tgl)}</td><td>${esc(namaPel(o.pel))}</td><td class="n">${ang(qtyPesanan(o))}</td><td class="n"><b>${rp(o.total)}</b></td><td>${bayarPill(o)}</td><td>${dl(o)}</td><td>${badgeStatus(o.status)}${ppPesanan(o) && aktifPesanan(o) ? ` <span class="pill tipis" title="Menunggu produksi">${ang(ppPesanan(o))} pcs</span>` : ''}</td></tr>`).join('')}
      </tbody></table></div>`;
    } else {
      kotak.innerHTML = `<div class="daftar">${list.map(o => `<button class="item-baris" data-aksi="lihat-pesanan" data-no="${esc(o.no)}"><div class="isi-1"><div class="baris-antara"><b>${esc(o.no)}</b>${badgeStatus(o.status)}</div><div class="kecil potong">${esc(namaPel(o.pel))}</div><div class="baris bungkus mt-1"><b class="tabnum">${rp(o.total)}</b><span class="mini redup">${ang(qtyPesanan(o))} pcs · ${tglPendek(o.tgl)}</span>${bayarPill(o)}${dl(o)}${o.sementara ? '<span class="pill netral">menyimpan…</span>' : ''}</div></div></button>`).join('')}</div>`;
    }
    if (total > list.length) kotak.insertAdjacentHTML('beforeend', `<div class="tengah mt-2"><button class="btn btn-sekunder" id="lebihPesanan">Tampilkan lebih banyak (${total - list.length})</button></div>`);
  }
};
window.addEventListener('resize', debounce(() => { const l = lebar(); if (l !== window.__lebar) { window.__lebar = l; if (S.user) renderUlang(); } }, 250));


// ==================================================================
// 14. LAYAR INPUT PESANAN (MATRIKS WARNA × UKURAN)
// ==================================================================
function bukaFormPesanan(no, idPel) {
  if (!bisa('pesanan', 'penuh')) { toast('Anda tidak berizin membuat pesanan.', 'galat'); return; }
  const o = no ? S.pesanan[no] : null;
  if (o && o.status !== 'MASUK') { toast('Item hanya bisa diubah saat status MASUK.', 'galat'); return; }
  const blok = [];
  if (o) {
    o.items.forEach(it => {
      const p = parseSku(it.sku);
      let b = blok.find(x => x.k === p.k && x.w === p.w);
      if (!b) { b = { k: p.k, w: p.w, qty: {}, harga: {}, khusus: false, ch: '' }; blok.push(b); }
      b.qty[p.u] = it.qty;
      if (it.harga !== (S.sku[it.sku] || {}).h) { b.khusus = true; b.harga[p.u] = it.harga; b.ch = it.ch; }
    });
  }
  const akunDef = (S.akun.find(a => a.aktif && a.jenis === 'Bank') || S.akun.find(a => a.aktif) || {}).id || '';
  S.form = {
    mode: o ? 'ubah' : 'baru', no: no || null, versi: o ? o.versi : null, pel: o ? o.pel : (idPel || null),
    tanggal: o ? (o.tgl || '').slice(0, 10) : isoHari(), deadline: o && o.deadline ? o.deadline.slice(0, 10) : '',
    kat: blok.length ? blok[0].k : 'DWS', blok: blok, diskon: o ? o.diskon : 0, catatan: o ? o.cat : '',
    dp: 0, akun: akunDef, metode: 'Transfer', kunci: kunci()
  };
  buka('pesanan-form', { render: true });
}

HAL['pesanan-form'] = {
  statis: true,
  render() {
    const F = S.form;
    if (!F) { setTimeout(() => bukaFormPesanan(), 0); return ''; }
    return `<div class="judul-hal"><div class="baris"><button class="btn btn-sekunder btn-ikon" data-aksi="kembali" data-ke="pesanan" aria-label="Kembali">${ic('arrow_back')}</button>
        <div><h1>${F.mode === 'ubah' ? 'Ubah Pesanan ' + esc(F.no) : 'Input Pesanan Cepat'} <span class="label-atas">${ic('bolt')} Matriks</span></h1><p>Pilih warna → isi jumlah per ukuran · stok langsung dicadangkan</p></div></div></div>
      <div class="kolom-utama lebar-kanan">
        <div class="grid" style="gap:14px">
          <div class="kartu">
            <div class="kartu-kepala"><h3><span class="pill">1</span> Pelanggan & Jadwal</h3><button class="btn btn-hantu btn-kecil" id="fpPelBaru">${ic('person_add')} Pelanggan baru</button></div>
            <div id="fpPelanggan"></div>
            <div class="form-grid dua mt-2">
              <div class="field"><label for="fpTgl">${ic('calendar_today')} Tanggal pesanan</label><input type="date" id="fpTgl" value="${esc(F.tanggal)}" ${F.mode === 'ubah' ? 'disabled' : ''}></div>
              <div class="field"><label for="fpDl">${ic('local_shipping')} Deadline kirim</label><input type="date" id="fpDl" value="${esc(F.deadline)}" min="${isoHari()}"></div>
            </div>
          </div>
          <div class="kartu">
            <div class="kartu-kepala"><h3><span class="pill">2</span> Warna & Ukuran</h3>
              <div class="legenda"><span><i style="background:var(--aman)"></i>Aman</span><span><i style="background:var(--tipis)"></i>Menipis</span><span><i style="background:var(--habis)"></i>Habis / produksi</span></div></div>
            <div class="tab-bar terang mb-2" id="fpKat">${Object.keys(S.kat).map(k => `<button type="button" data-k="${k}" class="${F.kat === k ? 'aktif' : ''}">Kaos ${esc(S.kat[k].nama)} (${S.kat[k].ukuran.length} ukuran)</button>`).join('')}</div>
            <div id="fpBlok" class="daftar"></div>
            <div class="baris bungkus mt-2">
              <button class="btn btn-sekunder" id="fpTambahWarna">${ic('add_circle')} Tambah warna</button>
              <span class="mini redup">Cepat:</span><span class="baris bungkus" id="fpCepat">${S.warna.filter(w => w.aktif).slice(0, 8).map(w => `<button type="button" class="btn btn-hantu btn-ikon btn-kecil" data-w="${w.no}" aria-label="Tambah ${esc(w.nama)}" title="${esc(w.no + ' ' + w.nama)}">${swatch(w.no)}</button>`).join('')}</span>
            </div>
          </div>
          <div class="kartu"><div class="field"><label for="fpCat">${ic('edit_note')} Catatan & instruksi khusus</label><textarea id="fpCat" rows="3" placeholder="Mis. sablon leher, packing per lusin…">${esc(F.catatan)}</textarea></div></div>
        </div>
        <div class="ringkas-tagihan"><div class="kartu" id="fpRingkas"></div></div>
      </div>`;
  },
  setelah(el) {
    const F = S.form;
    if (!F) return;
    gambarPelangganForm();
    gambarBlok();
    gambarRingkasan();
    el.querySelector('#fpTgl').onchange = e => { F.tanggal = e.target.value; };
    el.querySelector('#fpDl').onchange = e => { F.deadline = e.target.value; };
    el.querySelector('#fpCat').oninput = e => { F.catatan = e.target.value; };
    el.querySelector('#fpPelBaru').onclick = () => formPelanggan(null, p => { F.pel = p.id; gambarPelangganForm(); });
    el.querySelector('#fpKat').onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; F.kat = b.dataset.k; $$('#fpKat button').forEach(x => x.classList.toggle('aktif', x === b)); };
    el.querySelector('#fpTambahWarna').onclick = () => pilihWarna();
    el.querySelector('#fpCepat').onclick = e => { const b = e.target.closest('[data-w]'); if (b) tambahBlok(F.kat, b.dataset.w); };
  },
  segarkan() { if (S.form) { gambarBlokStok(); gambarRingkasan(); } }
};

function gambarPelangganForm() {
  const F = S.form, el = $('#fpPelanggan');
  if (!el) return;
  const p = F.pel ? S.pelanggan[F.pel] : null;
  if (p) {
    const sisa = Object.values(S.pesanan).filter(o => o.pel === p.id && o.status !== 'BATAL' && o.no !== F.no).reduce((a, o) => a + o.sisa, 0);
    el.innerHTML = `<div class="sub-kartu baris"><span class="avatar">${esc(inisial(p.nama))}</span><div class="isi-1"><b>${esc(p.nama)}</b><div class="mini redup potong">${esc([p.hp, p.alamat].filter(Boolean).join(' · ') || 'Tanpa kontak')}</div>${sisa ? `<span class="pill tipis mt-1">Sisa tagihan lain ${rp(sisa)}</span>` : ''}</div>${F.mode === 'baru' ? `<button class="btn btn-hantu btn-ikon btn-kecil" id="fpGantiPel" aria-label="Ganti pelanggan">${ic('close')}</button>` : ''}</div>`;
    const g = el.querySelector('#fpGantiPel'); if (g) g.onclick = () => { F.pel = null; gambarPelangganForm(); setTimeout(() => $('#fpCariPel').focus(), 0); };
    return;
  }
  el.innerHTML = `<div class="field" style="position:relative"><label for="fpCariPel">Cari pelanggan</label><input id="fpCariPel" type="search" placeholder="Ketik nama atau no HP…" autocomplete="off"><div class="hasil-cari" id="fpHasilPel" hidden></div></div>`;
  const inp = el.querySelector('#fpCariPel'), box = el.querySelector('#fpHasilPel');
  const isi = () => {
    const q = inp.value.trim().toLowerCase();
    const list = Object.values(S.pelanggan).filter(x => !q || (x.nama + ' ' + x.hp).toLowerCase().includes(q)).slice(0, 8);
    box.innerHTML = list.map(x => `<button type="button" data-id="${esc(x.id)}">${ic('person')}<div class="isi-1"><b>${esc(x.nama)}</b><div class="mini redup">${esc(x.hp || '')}</div></div></button>`).join('') +
      `<button type="button" data-baru="1">${ic('person_add')}<b>Buat pelanggan baru${q ? ' "' + esc(inp.value.trim()) + '"' : ''}</b></button>`;
    box.hidden = false;
  };
  inp.addEventListener('input', debounce(isi, 80));
  inp.addEventListener('focus', isi);
  box.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.baru) { formPelanggan({ nama: inp.value.trim() }, p => { F.pel = p.id; gambarPelangganForm(); }); return; }
    F.pel = b.dataset.id; gambarPelangganForm();
  });
  document.addEventListener('click', function tutup(e) { if (!el.contains(e.target)) { box.hidden = true; } if (!document.body.contains(el)) document.removeEventListener('click', tutup); });
}

function pilihWarna() {
  const F = S.form;
  const ada = new Set(F.blok.filter(b => b.k === F.kat).map(b => b.w));
  const m = modal({
    judul: 'Pilih warna — Kaos ' + namaKat(F.kat), ikon: 'palette', lebar: true,
    isi: `<input type="search" id="pwCari" placeholder="Cari nomor atau nama warna…" class="mb-2" autocomplete="off"><div class="palet-warna" id="pwPalet">${S.warna.filter(w => w.aktif).map(w => `<button type="button" data-w="${w.no}" aria-pressed="${ada.has(w.no)}">${swatch(w.no)}<span class="isi-1 potong">${w.no} ${esc(w.nama)}</span><span class="mini redup">${ang(totalWarna(F.kat, w.no))}</span></button>`).join('')}</div>`,
    kaki: `<span class="mini redup isi-1">Ketuk beberapa warna sekaligus. Angka = total stok tersedia.</span><button class="btn btn-primer" data-tutup>Selesai</button>`
  });
  m.el.querySelector('#pwCari').addEventListener('input', e => { const q = e.target.value.toLowerCase(); $$('#pwPalet button', m.el).forEach(b => { b.hidden = !b.textContent.toLowerCase().includes(q); }); });
  m.el.querySelector('#pwPalet').onclick = e => {
    const b = e.target.closest('[data-w]'); if (!b) return;
    const on = b.getAttribute('aria-pressed') === 'true';
    if (on) { const i = F.blok.findIndex(x => x.k === F.kat && x.w === b.dataset.w); if (i >= 0 && !Object.values(F.blok[i].qty).some(v => v > 0)) F.blok.splice(i, 1); else if (i >= 0) { toast('Kosongkan jumlah warna ini dulu atau hapus dari daftar.', 'info'); return; } }
    else F.blok.push({ k: F.kat, w: b.dataset.w, qty: {}, harga: {}, khusus: false, ch: '' });
    b.setAttribute('aria-pressed', String(!on));
    gambarBlok(); gambarRingkasan();
  };
}
function tambahBlok(k, w) {
  const F = S.form;
  if (F.blok.some(b => b.k === k && b.w === w)) { const el = $(`#fpBlok [data-blok="${k}-${w}"] input`); if (el) el.focus(); return; }
  F.blok.push({ k: k, w: w, qty: {}, harga: {}, khusus: false, ch: '' });
  gambarBlok(); gambarRingkasan();
  setTimeout(() => { const el = $(`#fpBlok [data-blok="${k}-${w}"] input`); if (el) el.focus(); }, 30);
}
/** Ketersediaan efektif (saat ubah pesanan, cadangan milik pesanan ini dihitung tersedia). */
function availForm(id) {
  const F = S.form;
  let a = tersedia(id);
  if (F && F.mode === 'ubah') { const o = S.pesanan[F.no]; const it = o && o.items.find(x => x.sku === id); if (it) a += it.ds; }
  return a;
}
function gambarBlok() {
  const F = S.form, el = $('#fpBlok');
  if (!el) return;
  if (!F.blok.length) { el.innerHTML = `<div class="kosong">${ic('palette')}Belum ada warna. Tekan <b>Tambah warna</b> atau pilih warna cepat di bawah.</div>`; return; }
  el.innerHTML = F.blok.map((b, bi) => {
    const uk = S.kat[b.k].ukuran;
    return `<div class="blok-warna" data-blok="${b.k}-${b.w}" data-bi="${bi}">
      <div class="baris-antara bungkus"><div class="baris">${swatch(b.w, true)}<div><b>${b.w} ${esc(namaWarna(b.w))}</b><div class="mini redup">Kaos ${esc(namaKat(b.k))}</div></div></div>
        <div class="baris"><span class="pill" data-total-blok>0 pcs</span>
          ${bisa('ubah_harga', 'penuh') ? `<button type="button" class="btn btn-hantu btn-kecil" data-khusus aria-pressed="${b.khusus}">${ic('sell')} ${b.khusus ? 'Harga normal' : 'Harga khusus'}</button>` : ''}
          <button type="button" class="btn btn-hantu btn-ikon btn-kecil" data-hapus aria-label="Hapus warna ini">${ic('delete')}</button></div></div>
      <div class="grid-ukuran ${uk.length === 6 ? 'enam' : ''}">${uk.map(u => {
        const id = `${b.k}-${b.w}-${u}`;
        return `<label class="sel-ukuran ${b.qty[u] > 0 ? 'ada' : ''}"><b>${u}</b><input type="number" inputmode="numeric" min="0" step="1" data-u="${u}" value="${b.qty[u] || ''}" placeholder="0" aria-label="Jumlah ${esc(namaWarna(b.w))} ukuran ${u}">
          <span class="stok-tag" data-stok="${id}"></span>${b.khusus ? `<input type="number" inputmode="numeric" class="harga-khusus" data-harga="${u}" value="${b.harga[u] !== undefined ? b.harga[u] : (S.sku[id] || {}).h}" aria-label="Harga ${u}">` : ''}</label>`;
      }).join('')}</div>
      ${b.khusus ? `<div class="field mt-1"><label>Alasan harga khusus (wajib)</label><input data-ch value="${esc(b.ch)}" placeholder="Mis. harga grosir disepakati"></div>` : ''}
      <div data-peringatan></div></div>`;
  }).join('');
  gambarBlokStok();
  if (!el.dataset.ikat) {
    el.dataset.ikat = '1';
    el.addEventListener('input', e => {
      const blokEl = e.target.closest('[data-bi]'); if (!blokEl) return;
      const b = S.form.blok[+blokEl.dataset.bi];
      if (e.target.dataset.u) { const v = Math.max(0, Math.floor(num(e.target.value))); b.qty[e.target.dataset.u] = v; e.target.closest('.sel-ukuran').classList.toggle('ada', v > 0); }
      if (e.target.dataset.harga) b.harga[e.target.dataset.harga] = Math.max(0, Math.floor(num(e.target.value)));
      if (e.target.hasAttribute('data-ch')) b.ch = e.target.value;
      gambarBlokStok(); gambarRingkasan();
    });
    el.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || !e.target.dataset.u) return;
      e.preventDefault();
      const all = $$('#fpBlok input[data-u]'); const i = all.indexOf(e.target);
      if (all[i + 1]) all[i + 1].focus();
    });
    el.addEventListener('click', e => {
      const blokEl = e.target.closest('[data-bi]'); if (!blokEl) return;
      const bi = +blokEl.dataset.bi;
      if (e.target.closest('[data-hapus]')) { S.form.blok.splice(bi, 1); gambarBlok(); gambarRingkasan(); }
      if (e.target.closest('[data-khusus]')) { const b = S.form.blok[bi]; b.khusus = !b.khusus; if (!b.khusus) { b.harga = {}; b.ch = ''; } gambarBlok(); gambarRingkasan(); }
    });
  }
}
function gambarBlokStok() {
  const F = S.form;
  $$('#fpBlok [data-bi]').forEach(el => {
    const b = F.blok[+el.dataset.bi]; if (!b) return;
    let tot = 0, kurang = [];
    S.kat[b.k].ukuran.forEach(u => {
      const id = `${b.k}-${b.w}-${u}`, a = availForm(id), q = b.qty[u] || 0;
      tot += q;
      const st = a <= 0 ? 'habis' : a <= (S.sku[id] || {}).min ? 'tipis' : 'aman';
      const tag = el.querySelector(`[data-stok="${id}"]`);
      if (tag) { tag.className = 'stok-tag pill ' + (q > a ? 'habis' : st); tag.textContent = (q > a ? 'Kurang ' + (q - Math.max(0, a)) : 'Stok ' + Math.max(0, a)); }
      if (q > a) kurang.push(`${u}: ${q - Math.max(0, a)} pcs`);
    });
    el.querySelector('[data-total-blok]').textContent = ang(tot) + ' pcs · ' + rp(subtotalBlok(b));
    el.querySelector('[data-peringatan]').innerHTML = kurang.length ? `<div class="peringatan tipis mt-1">${ic('warning')}<div><b>Stok kurang</b> (${kurang.join(', ')}) — otomatis masuk antrean produksi.</div></div>` : '';
  });
}
function hargaItem(b, u) { const id = `${b.k}-${b.w}-${u}`; return b.khusus && b.harga[u] !== undefined ? b.harga[u] : (S.sku[id] || {}).h || 0; }
function subtotalBlok(b) { return S.kat[b.k].ukuran.reduce((a, u) => a + (b.qty[u] || 0) * hargaItem(b, u), 0); }
function itemForm() {
  const out = [];
  S.form.blok.forEach(b => S.kat[b.k].ukuran.forEach(u => { const q = b.qty[u] || 0; if (q > 0) out.push({ sku: `${b.k}-${b.w}-${u}`, qty: q, harga: hargaItem(b, u), ch: b.khusus ? b.ch : '' }); }));
  return out;
}

function gambarRingkasan() {
  const F = S.form, el = $('#fpRingkas');
  if (!el) return;
  const items = itemForm();
  const qty = items.reduce((a, x) => a + x.qty, 0), sub = items.reduce((a, x) => a + x.qty * x.harga, 0);
  const total = Math.max(0, sub - num(F.diskon));
  const kurang = items.reduce((a, x) => a + Math.max(0, x.qty - Math.max(0, availForm(x.sku))), 0);
  const o = F.mode === 'ubah' ? S.pesanan[F.no] : null;
  const dibayar = o ? o.dibayar : 0;
  const bolehBayar = F.mode === 'baru' && bisa('pembayaran', 'penuh');
  const fokus = document.activeElement && document.activeElement.closest('#fpRingkas') ? document.activeElement.id : null;
  el.innerHTML = `
    <div class="kartu-kepala"><h3>${ic('receipt_long', 'warna-primer')}Ringkasan Tagihan</h3><span class="pill">${items.length} SKU</span></div>
    <div class="daftar kecil">
      <div class="baris-antara"><span class="redup">Total kuantitas</span><b class="tabnum" style="font-size:20px">${ang(qty)} <span class="mini redup">pcs (${(qty / 12).toLocaleString('id-ID', { maximumFractionDigits: 1 })} lusin)</span></b></div>
      <div class="baris-antara"><span class="redup">Subtotal produk</span><b class="tabnum">${rp(sub)}</b></div>
      <div class="baris-antara"><label for="fpDiskon" class="redup">Diskon</label><div class="input-rp" style="max-width:170px"><input id="fpDiskon" inputmode="numeric" value="${F.diskon ? num(F.diskon).toLocaleString('id-ID') : ''}" placeholder="0"></div></div>
      ${kurang ? `<div class="peringatan tipis">${ic('precision_manufacturing')}<div><b>${ang(kurang)} pcs</b> belum ada stok → masuk daftar prioritas produksi.</div></div>` : qty ? `<div class="peringatan aman">${ic('check_circle')}<div>Semua item tersedia & langsung dicadangkan.</div></div>` : ''}
    </div>
    <div class="total-besar mt-2"><small>TOTAL TAGIHAN</small><b>${rp(total)}</b>${dibayar ? `<div class="mini">Sudah dibayar ${rp(dibayar)}</div>` : ''}</div>
    ${bolehBayar ? `<div class="form-grid mt-2">
      <div class="field"><label for="fpDp">Uang muka / DP (opsional)</label><div class="input-rp"><input id="fpDp" inputmode="numeric" value="${F.dp ? num(F.dp).toLocaleString('id-ID') : ''}" placeholder="0"></div>
        <div class="baris bungkus">${[0.3, 0.5, 1].map(p => `<button type="button" class="btn btn-hantu btn-kecil" data-dp="${p}">${p === 1 ? 'Lunas' : persen(p, 0)}</button>`).join('')}</div></div>
      <div class="form-grid dua"><div class="field"><label for="fpAkun">Masuk ke akun</label><select id="fpAkun">${S.akun.filter(a => a.aktif).map(a => `<option value="${esc(a.id)}" ${a.id === F.akun ? 'selected' : ''}>${esc(a.nama)}</option>`).join('')}</select></div>
      <div class="field"><label for="fpMetode">Metode</label><select id="fpMetode">${['Transfer', 'Tunai', 'QRIS', 'E-wallet'].map(x => `<option ${x === F.metode ? 'selected' : ''}>${x}</option>`).join('')}</select></div></div>
      <div class="field"><label for="fpBukti">Bukti transfer (opsional)</label><input type="file" id="fpBukti" accept="image/*,application/pdf"></div>
      <div class="sub-kartu baris-antara"><span class="kecil redup">Sisa tagihan (piutang)</span><b class="tabnum">${rp(Math.max(0, total - num(F.dp)))}</b></div></div>` : ''}
    <button class="btn btn-primer btn-penuh btn-besar mt-2" id="fpSimpan" ${qty ? '' : 'disabled'}>${ic('lock')} ${F.mode === 'ubah' ? 'Simpan Perubahan' : 'Simpan & Cadangkan Stok'}</button>
    <p class="mini redup tengah mt-1">${ic('verified_user')} Anti dobel: klik ganda tidak membuat pesanan ganda.</p>`;
  const dsk = el.querySelector('#fpDiskon');
  dsk.addEventListener('input', () => { formatRibuanInput(dsk); F.diskon = angkaInput(dsk); gambarRingkasanTunda(); });
  const dp = el.querySelector('#fpDp');
  if (dp) {
    dp.addEventListener('input', () => { formatRibuanInput(dp); F.dp = angkaInput(dp); gambarRingkasanTunda(); });
    el.querySelectorAll('[data-dp]').forEach(b => b.onclick = () => { F.dp = Math.round(total * num(b.dataset.dp)); gambarRingkasan(); });
    el.querySelector('#fpAkun').onchange = e => { F.akun = e.target.value; };
    el.querySelector('#fpMetode').onchange = e => { F.metode = e.target.value; };
  }
  el.querySelector('#fpSimpan').onclick = e => simpanPesanan(e.currentTarget);
  if (fokus) { const f = document.getElementById(fokus); if (f) { f.focus(); const v = f.value; f.value = ''; f.value = v; } }
}
const gambarRingkasanTunda = debounce(gambarRingkasan, 350);

async function simpanPesanan(btn) {
  const F = S.form;
  if (!F.pel) { toast('Pilih atau buat pelanggan terlebih dahulu.', 'galat'); const c = $('#fpCariPel'); if (c) c.focus(); return; }
  const items = itemForm();
  if (!items.length) { toast('Isi jumlah minimal 1 pcs.', 'galat'); return; }
  const b = F.blok.find(x => x.khusus && !String(x.ch).trim());
  if (b) { toast('Isi alasan harga khusus untuk warna ' + namaWarna(b.w) + '.', 'galat'); const i = $(`[data-blok="${b.k}-${b.w}"] [data-ch]`); if (i) i.focus(); return; }
  const sub = items.reduce((a, x) => a + x.qty * x.harga, 0), total = sub - num(F.diskon);
  if (num(F.diskon) > sub) { toast('Diskon melebihi subtotal.', 'galat'); return; }
  if (num(F.dp) > total) { toast('DP melebihi total tagihan.', 'galat'); return; }
  if (F.mode === 'ubah') {
    return denganTombol(btn, async () => {
      const d = await server('ubahPesanan', F.no, { items: items, diskon: num(F.diskon), catatan: F.catatan, deadline: F.deadline, versi: F.versi }, F.kunci);
      terima(d); toast('Pesanan ' + F.no + ' diperbarui.');
      S.form = null; bukaDetailPesanan(F.no);
    }).catch(() => { });
  }
  btn.disabled = true; btn.classList.add('sibuk');
  let bukti = null;
  try { bukti = await bacaBerkas(($('#fpBukti') || {}).files && $('#fpBukti').files[0]); } catch (e) { toast(e.message, 'galat'); btn.disabled = false; btn.classList.remove('sibuk'); return; }
  const payload = { idPelanggan: F.pel, tanggal: F.tanggal, deadline: F.deadline, catatan: F.catatan, diskon: num(F.diskon), items: items };
  if (num(F.dp) > 0) payload.bayar = { jumlah: num(F.dp), akun: F.akun, metode: F.metode, bukti: bukti };
  const tmp = 'MENYIMPAN-' + Date.now().toString(36).toUpperCase();
  const formLama = F;
  // Optimistic: pesanan sementara + cadangan stok diprediksi, layar langsung pindah
  await optimis({
    terapkan: () => {
      const snapStok = {};
      const it2 = items.map(x => { const s = stokDari(x.sku); snapStok[x.sku] = Object.assign({}, s); const ambil = Math.max(0, Math.min(x.qty, s.f - s.c)); S.stok[x.sku] = { f: s.f, c: s.c + ambil }; return { sku: x.sku, qty: x.qty, harga: x.harga, sub: x.qty * x.harga, ds: ambil, pp: x.qty - ambil, ch: x.ch }; });
      S.pesanan[tmp] = { no: tmp, tgl: F.tanggal, pel: F.pel, status: 'MASUK', total: total, diskon: num(F.diskon), dibayar: num(F.dp), sisa: total - num(F.dp), cat: F.catatan, versi: 0, deadline: F.deadline, items: it2, bayar: [], sementara: true };
      S.form = null;
      S.ui.pesanan = Object.assign(S.ui.pesanan || {}, { filter: 'aktif', q: '' });
      buka('pesanan', { render: true, tanpaRiwayat: true });
      return { kembalikan: () => { delete S.pesanan[tmp]; Object.keys(snapStok).forEach(k => { S.stok[k] = snapStok[k]; }); S.form = formLama; buka('pesanan-form', { render: true, tanpaRiwayat: true }); } };
    },
    panggil: () => server('buatPesanan', payload, F.kunci),
    sukses: d => { delete S.pesanan[tmp]; renderUlang(); },
    pesan: d => d && d.pesanan ? `Pesanan ${d.pesanan.no} tersimpan${ppPesanan(d.pesanan) ? ' · ' + ang(ppPesanan(d.pesanan)) + ' pcs masuk antrean produksi' : ''}.` : 'Pesanan tersimpan.'
  }).catch(() => { });
}


// ==================================================================
// 15. DETAIL PESANAN, STATUS, PEMBAYARAN, NOTA
// ==================================================================
function bukaDetailPesanan(no) {
  if (!S.pesanan[no]) { toast('Pesanan tidak ditemukan di data termuat.', 'galat'); return; }
  _modal.slice().forEach(m => m.tutup());
  buka('pesanan-detail', { ui: { no: no }, render: true });
}

HAL['pesanan-detail'] = {
  render() {
    const no = (S.ui['pesanan-detail'] || {}).no;
    const o = S.pesanan[no];
    if (!o) return `<div class="kartu kosong">${ic('search_off')}Pesanan tidak ditemukan.<br><button class="btn btn-sekunder mt-2" data-hal="pesanan">Kembali ke daftar</button></div>`;
    const idx = STATUS.indexOf(o.status);
    const next = idx >= 0 && idx < 3 ? STATUS[idx + 1] : null;
    const pp = ppPesanan(o), qty = qtyPesanan(o);
    const penuh = bisa('pesanan', 'penuh') && !o.sementara;
    const bayarOk = bisa('pembayaran', 'penuh') && o.status !== 'BATAL' && o.sisa > 0 && !o.sementara;
    const blokir = next === 'SIAP KIRIM' && pp > 0 ? `Masih menunggu ${ang(pp)} pcs dari produksi` : '';
    const batch = Object.values(S.produksi).filter(b => b.items.some(i => (i.ref || '').split(',').map(s => s.trim()).includes(no)));
    const p = S.pelanggan[o.pel] || {};
    return `<div class="judul-hal"><div class="baris"><button class="btn btn-sekunder btn-ikon" data-aksi="kembali" data-ke="pesanan" aria-label="Kembali">${ic('arrow_back')}</button>
        <div><p class="mini">Pesanan › ${esc(o.no)}</p><h1>${esc(o.no)} ${badgeStatus(o.status)}</h1></div></div>
        <div class="kumpulan-btn">
          ${p.hp ? `<a class="btn btn-sekunder" href="${esc(linkWa(o))}" target="_blank" rel="noopener">${ic('chat')} Kirim WA</a>` : ''}
          ${bayarOk ? `<button class="btn btn-sekunder" id="dpBayar">${ic('account_balance_wallet')} Catat Pembayaran</button>` : ''}
          <button class="btn btn-primer" id="dpCetak">${ic('print')} Cetak Nota</button>
          <button class="btn btn-sekunder btn-ikon" id="dpLain" aria-label="Aksi lain">${ic('more_vert')}</button>
        </div></div>
      ${o.status === 'BATAL' ? `<div class="peringatan habis mb-2">${ic('cancel')}<div><b>Dibatalkan.</b> ${esc(o.alasanBatal)}</div></div>` : ''}
      <div class="kartu mb-2">
        <div class="stepper">${STATUS.map((s, i) => `<div class="tahap ${o.status === 'BATAL' ? (i === 0 ? 'batal' : '') : i < idx ? 'lewat' : i === idx ? 'kini' : ''}"><span class="bulat">${ic(i < idx && o.status !== 'BATAL' ? 'check' : IKON_STATUS[s])}</span><span>${s}</span></div>`).join('')}</div>
        ${next && penuh ? `<div class="baris-antara bungkus mt-2"><p class="kecil redup">${next === 'SELESAI' ? 'Menandai selesai akan mengurangi stok fisik & melepas cadangan (sekali, terkunci).' : next === 'SIAP KIRIM' ? (blokir || 'Semua item tercadang, siap dikirim.') : 'Kekurangan stok akan dikerjakan bagian produksi.'}</p>
          <button class="btn btn-primer" id="dpLanjut" ${blokir ? 'disabled title="' + esc(blokir) + '"' : ''}>${ic('arrow_forward')} Lanjut ke ${esc(next)}</button></div>` : ''}
      </div>
      <div class="kolom-utama lebar-kanan">
        <div>${htmlNota(o, true)}</div>
        <div class="grid" style="gap:14px">
          <div class="kartu"><div class="kartu-kepala"><h3>${ic('verified', 'warna-aman')}Riwayat Pembayaran</h3><span class="pill ${o.sisa <= 0 && o.status !== 'BATAL' ? 'aman' : 'tipis'}">${o.sisa <= 0 && o.status !== 'BATAL' ? 'Lunas' : o.bayar.length + ' transaksi'}</span></div>
            ${o.status !== 'BATAL' ? `<div class="sub-kartu baris-antara mb-2" style="${o.sisa > 0 ? 'background:var(--habis-bg)' : ''}"><div><div class="mini tebal ${o.sisa > 0 ? 'warna-habis' : 'warna-aman'}">${o.sisa > 0 ? 'SISA TAGIHAN' : 'LUNAS'}</div><b class="tabnum" style="font-size:24px">${rp(o.sisa)}</b></div>${bayarOk ? `<button class="btn btn-primer btn-kecil" id="dpBayar2">Bayar</button>` : ''}</div>` : ''}
            <div class="daftar">${o.bayar.map(b => `<div class="item-baris" style="cursor:default"><span class="ikon-bulat ${b.jenis === 'Refund' ? 'habis' : 'aman'}">${ic(b.jenis === 'Refund' ? 'undo' : 'payments')}</span><div class="isi-1"><b>${esc(b.jenis)} ${b.sementara ? '<span class="pill netral">menyimpan…</span>' : ''}</b><div class="mini redup">${tglJam(b.tgl)} · ${esc(b.metode || '')} · ${esc(namaAkun(b.akun))}</div></div><div class="kanan"><b class="tabnum ${b.jenis === 'Refund' ? 'warna-habis' : 'warna-aman'}">${b.jenis === 'Refund' ? '−' : '+'}${rp(b.jml)}</b>${b.bukti ? `<div><button class="btn btn-hantu btn-kecil" data-bukti="${esc(b.bukti)}">${ic('image')} Bukti</button></div>` : ''}</div></div>`).join('') || '<p class="kecil redup">Belum ada pembayaran.</p>'}</div></div>
          <div class="kartu"><div class="kartu-kepala"><h3>${ic('inventory_2', 'warna-primer')}Alokasi Stok & Produksi</h3><span class="pill ${pp ? 'tipis' : 'aman'}">${pp ? ang(pp) + ' pcs menunggu' : 'Siap 100%'}</span></div>
            <div class="baris-antara mini"><span class="redup">Kesiapan barang</span><b>${ang(qty - pp)} / ${ang(qty)} pcs</b></div><div class="batang hijau mt-1 mb-2"><i style="width:${qty ? (qty - pp) / qty * 100 : 0}%"></i></div>
            <div class="daftar">${o.items.filter(i => i.pp > 0).slice(0, 8).map(i => `<div class="baris-antara kecil"><span class="baris">${swatch(parseSku(i.sku).w)}${esc(namaSku(i.sku))}</span><span class="pill tipis">${ang(i.pp)} pcs</span></div>`).join('')}</div>
            ${batch.length ? `<div class="daftar mt-2">${batch.map(b => `<button class="item-baris" data-batch="${esc(b.no)}"><span class="ikon-bulat">${ic('precision_manufacturing')}</span><div class="isi-1"><b>Batch ${esc(b.no)}</b><div class="mini redup">${esc(b.status)} · ${ang(b.items.reduce((a, x) => a + x.jadi, 0))}/${ang(b.items.reduce((a, x) => a + x.target, 0))} pcs</div></div></button>`).join('')}</div>` : ''}
            ${pp && penuh && aktifPesanan(o) ? `<button class="btn btn-sekunder btn-penuh mt-2" id="dpAlokasi">${ic('sync_alt')} Cadangkan ulang dari stok tersedia</button>` : ''}</div>
          <div class="kartu"><div class="kartu-kepala"><h3>${ic('info', 'warna-primer')}Info</h3></div><div class="daftar kecil">
            <div class="baris-antara"><span class="redup">Pelanggan</span><button class="btn btn-hantu btn-kecil" data-aksi="lihat-pelanggan" data-id="${esc(o.pel)}">${esc(namaPel(o.pel))}</button></div>
            <div class="baris-antara"><span class="redup">Tanggal</span><b>${tgl(o.tgl)}</b></div>
            <div class="baris-antara"><span class="redup">Deadline</span><b>${tgl(o.deadline)}</b></div>
            ${o.tglSelesai ? `<div class="baris-antara"><span class="redup">Selesai</span><b>${tglJam(o.tglSelesai)}</b></div>` : ''}
            <div class="baris-antara"><span class="redup">Dibuat oleh</span><b>${esc(o.oleh || '—')}</b></div>
            <div class="baris-antara"><span class="redup">Kode verifikasi</span><b class="tabnum">${esc(o.kode || '—')}</b></div>
            ${o.cat ? `<div class="sub-kartu">${esc(o.cat)}</div>` : ''}</div></div>
        </div>
      </div>`;
  },
  setelah(el) {
    const no = S.ui['pesanan-detail'].no, o = S.pesanan[no];
    if (!o) return;
    const on = (id, fn) => { const b = el.querySelector(id); if (b) b.onclick = fn; };
    on('#dpLanjut', e => lanjutStatus(o.no, e.currentTarget));
    on('#dpBayar', () => formBayar(o.no));
    on('#dpBayar2', () => formBayar(o.no));
    on('#dpCetak', () => cetakHtml(htmlNota(o, false), 'Nota ' + o.no));
    on('#dpAlokasi', e => denganTombol(e.currentTarget, async () => { const d = await server('alokasiUlangPesanan', o.no, kunci()); terima(d); renderUlang(); toast(ppPesanan(d.pesanan) ? 'Sebagian dicadangkan; sisa ' + ppPesanan(d.pesanan) + ' pcs tetap menunggu produksi.' : 'Semua item kini tercadang.'); }).catch(() => { }));
    on('#dpLain', () => menuPesanan(o));
    el.querySelectorAll('[data-bukti]').forEach(b => b.onclick = () => pratinjauBerkas(b.dataset.bukti, 'Bukti pembayaran'));
    el.querySelectorAll('[data-batch]').forEach(b => b.onclick = () => detailBatch(b.dataset.batch));
    denganLib('qr', () => { const q = el.querySelector('[data-qr]'); if (q) q.innerHTML = `<img src="${qrDataUrl(teksQr(o))}" alt="QR verifikasi nota ${esc(o.no)}">`; });
  }
};

function teksQr(o) { return `${(S.set.NAMA_USAHA || 'MANDAR KONVEKSI')} | NOTA ${o.no} | TOTAL ${o.total} | KODE ${o.kode}`; }
function linkWa(o) {
  const p = S.pelanggan[o.pel] || {};
  const t = `Halo ${p.nama || ''}, berikut rincian pesanan *${o.no}* dari ${S.set.NAMA_USAHA || 'MANDAR KONVEKSI'}:\n• ${ang(qtyPesanan(o))} pcs\n• Total: ${rp(o.total)}\n• Dibayar: ${rp(o.dibayar)}\n• Sisa: ${rp(o.sisa)}\nStatus: ${o.status}${o.deadline ? '\nPerkiraan kirim: ' + tgl(o.deadline) : ''}\nKode verifikasi nota: ${o.kode}\nTerima kasih 🙏`;
  return 'https://wa.me/' + waNomor(p.hp) + '?text=' + encodeURIComponent(t);
}

function menuPesanan(o) {
  const penuh = bisa('pesanan', 'penuh') && !o.sementara;
  const m = modal({
    judul: 'Aksi pesanan ' + o.no, ikon: 'more_vert',
    isi: `<div class="daftar">
      <button class="item-baris" id="mpPdf"><span class="ikon-bulat">${ic('picture_as_pdf')}</span><div><b>Unduh nota PDF</b><div class="mini redup">Disimpan juga ke folder Nota_PDF</div></div></button>
      ${o.nota ? `<button class="item-baris" id="mpLihat"><span class="ikon-bulat">${ic('description')}</span><b>Lihat nota PDF terakhir</b></button>` : ''}
      ${penuh && o.status === 'MASUK' ? `<button class="item-baris" id="mpUbah"><span class="ikon-bulat">${ic('edit')}</span><div><b>Ubah item / jumlah</b><div class="mini redup">Hanya saat status MASUK</div></div></button>` : ''}
      ${aktifPesanan(o) && bisa('pesanan_batal', 'usul') && !o.sementara ? `<button class="item-baris" id="mpBatal"><span class="ikon-bulat habis">${ic('cancel')}</span><div><b>${bisa('pesanan_batal', 'penuh') ? 'Batalkan pesanan' : 'Usulkan pembatalan'}</b><div class="mini redup">Alasan wajib · cadangan stok dilepas</div></div></button>` : ''}
    </div>`
  });
  const on = (id, fn) => { const b = m.el.querySelector(id); if (b) b.onclick = () => { m.tutup(); fn(); }; };
  on('#mpPdf', () => unduhNotaPdf(o));
  on('#mpLihat', () => pratinjauBerkas(o.nota, 'Nota ' + o.no));
  on('#mpUbah', () => bukaFormPesanan(o.no));
  on('#mpBatal', () => formBatal(o));
}

async function unduhNotaPdf(o) {
  toast('Menyiapkan PDF…', 'info', 2000);
  try {
    const d = await server('buatNotaPdf', o.no, window.qrcode ? qrDataUrl(teksQr(o)) : '');
    unduhBase64(d.base64, d.nama, 'application/pdf');
    S.pesanan[o.no].nota = d.url; simpanLokal();
    toast('Nota PDF diunduh & disimpan di Drive.');
  } catch (e) { toast(e.message, 'galat'); }
}

/** Lanjut status (optimistic). */
function lanjutStatus(no, btn) {
  const o = S.pesanan[no];
  const next = STATUS[STATUS.indexOf(o.status) + 1];
  const jalan = () => optimis({
    terapkan: () => {
      const snap = JSON.parse(JSON.stringify(o)), stokSnap = {};
      o.status = next; o.versi++;
      if (next === 'SELESAI') o.items.forEach(i => { const s = stokDari(i.sku); stokSnap[i.sku] = Object.assign({}, s); S.stok[i.sku] = { f: s.f - i.qty, c: s.c - i.ds }; });
      return { kembalikan: () => { S.pesanan[no] = snap; Object.assign(S.stok, stokSnap); } };
    },
    panggil: () => server('ubahStatusPesanan', no, next, o.versi - 1, 'ST-' + no + '-' + next),
    pesan: 'Status ' + no + ' → ' + next
  }).catch(() => { });
  if (next === 'SELESAI') {
    konfirmasi(`Tandai <b>${esc(no)}</b> selesai? Stok fisik akan berkurang ${ang(qtyPesanan(o))} pcs dan pesanan terkunci.${o.sisa > 0 ? `<br><br><span class="warna-habis">Sisa ${rp(o.sisa)} akan tercatat sebagai piutang.</span>` : ''}`, { ok: 'Ya, selesai', ikon: 'task_alt' }).then(y => { if (y) jalan(); });
  } else jalan();
}

function formBayar(no) {
  const o = S.pesanan[no];
  const k = kunci();
  const akunDef = (S.akun.find(a => a.aktif && a.jenis === 'Bank') || S.akun.find(a => a.aktif) || {}).id;
  const m = modal({
    judul: 'Catat pembayaran ' + no, ikon: 'account_balance_wallet',
    isi: `<div class="sub-kartu baris-antara mb-2"><span>Sisa tagihan</span><b class="tabnum" style="font-size:20px">${rp(o.sisa)}</b></div>
      <div class="form-grid"><div class="field"><label for="byJml">Jumlah dibayar</label><div class="input-rp"><input id="byJml" inputmode="numeric" value="${o.sisa.toLocaleString('id-ID')}"></div><span class="bantu">Tidak boleh melebihi sisa tagihan.</span></div>
      <div class="form-grid dua"><div class="field"><label for="byAkun">Masuk ke akun</label><select id="byAkun">${S.akun.filter(a => a.aktif).map(a => `<option value="${esc(a.id)}" ${a.id === akunDef ? 'selected' : ''}>${esc(a.nama)}</option>`).join('')}</select></div>
      <div class="field"><label for="byMetode">Metode</label><select id="byMetode"><option>Transfer</option><option>Tunai</option><option>QRIS</option><option>E-wallet</option></select></div></div>
      <div class="field"><label for="byTgl">Tanggal</label><input type="date" id="byTgl" value="${isoHari()}" max="${isoHari()}"></div>
      <div class="field"><label for="byBukti">Bukti transfer (opsional)</label><input type="file" id="byBukti" accept="image/*,application/pdf"></div></div>`,
    kaki: `<button class="btn btn-sekunder" data-tutup>Batal</button><button class="btn btn-primer" id="bySimpan">${ic('check')} Simpan pembayaran</button>`
  });
  const inp = m.el.querySelector('#byJml');
  inp.addEventListener('input', () => formatRibuanInput(inp));
  m.el.querySelector('#bySimpan').onclick = async e => {
    const j = angkaInput(inp);
    if (j <= 0) return tandaiGalat(inp, 'Isi jumlah pembayaran.');
    if (j > o.sisa) return tandaiGalat(inp, 'Melebihi sisa tagihan ' + rp(o.sisa) + '.');
    let bukti = null;
    try { bukti = await bacaBerkas(m.el.querySelector('#byBukti').files[0]); } catch (er) { toast(er.message, 'galat'); return; }
    const p = { no: no, jumlah: j, akun: m.el.querySelector('#byAkun').value, metode: m.el.querySelector('#byMetode').value, tanggal: m.el.querySelector('#byTgl').value, bukti: bukti };
    m.tutup();
    optimis({
      terapkan: () => { const snap = JSON.parse(JSON.stringify(o)); o.dibayar += j; o.sisa -= j; o.bayar.push({ id: 'tmp', tgl: new Date().toISOString(), jenis: j === snap.sisa ? 'Pelunasan' : 'DP', metode: p.metode, akun: p.akun, jml: j, sementara: true }); return { kembalikan: () => { S.pesanan[no] = snap; } }; },
      panggil: () => server('catatPembayaran', p, k),
      pesan: 'Pembayaran ' + rp(j) + ' tercatat.'
    }).catch(() => { });
  };
}

function formBatal(o) {
  const penuh = bisa('pesanan_batal', 'penuh');
  const k = kunci();
  const aturan = S.set.ATURAN_DP_BATAL || 'tanya';
  const m = modal({
    judul: (penuh ? 'Batalkan ' : 'Usulkan pembatalan ') + o.no, ikon: 'cancel',
    isi: `<div class="form-grid"><div class="field"><label for="btAlasan">Alasan pembatalan (wajib)</label><textarea id="btAlasan" rows="2"></textarea></div>
      ${o.dibayar > 0 && penuh ? `<div class="peringatan tipis">${ic('payments')}<div>Pesanan ini sudah dibayar <b>${rp(o.dibayar)}</b>. Pilih perlakuan DP:</div></div>
        <label class="cek-baris"><input type="radio" name="btDp" value="refund" ${aturan !== 'hangus' ? 'checked' : ''}> Kembalikan (refund) ke pelanggan</label>
        <label class="cek-baris"><input type="radio" name="btDp" value="hangus" ${aturan === 'hangus' ? 'checked' : ''}> DP hangus → pendapatan lain</label>
        <div class="form-grid dua" id="btRefund"><div class="field"><label for="btJml">Jumlah refund</label><div class="input-rp"><input id="btJml" inputmode="numeric" value="${o.dibayar.toLocaleString('id-ID')}"></div></div>
        <div class="field"><label for="btAkun">Dari akun</label><select id="btAkun">${S.akun.filter(a => a.aktif).map(a => `<option value="${esc(a.id)}">${esc(a.nama)}</option>`).join('')}</select></div></div>` : ''}
      ${!penuh ? `<p class="kecil redup">Usulan akan diputuskan oleh Pemilik.</p>` : ''}</div>`,
    kaki: `<button class="btn btn-sekunder" data-tutup>Kembali</button><button class="btn btn-bahaya" id="btOk">${ic('cancel')} ${penuh ? 'Batalkan pesanan' : 'Kirim usulan'}</button>`
  });
  const rb = m.el.querySelectorAll('[name=btDp]');
  rb.forEach(r => r.onchange = () => { m.el.querySelector('#btRefund').hidden = m.el.querySelector('[name=btDp]:checked').value !== 'refund'; });
  if (rb.length) rb[0].onchange();
  const jm = m.el.querySelector('#btJml'); if (jm) jm.addEventListener('input', () => formatRibuanInput(jm));
  m.el.querySelector('#btOk').onclick = e => {
    const alasan = m.el.querySelector('#btAlasan').value.trim();
    if (!alasan) return tandaiGalat(m.el.querySelector('#btAlasan'), 'Alasan wajib diisi.');
    const opsi = { alasan: alasan, versi: o.versi };
    const pilih = m.el.querySelector('[name=btDp]:checked');
    if (pilih) { opsi.aturanDp = pilih.value; if (pilih.value === 'refund') { opsi.jumlahRefund = angkaInput(jm); opsi.akun = m.el.querySelector('#btAkun').value; } }
    denganTombol(e.currentTarget, async () => {
      const d = await server('batalPesanan', o.no, opsi, k);
      terima(d); m.tutup(); renderUlang();
      toast(d.usulan ? 'Usulan pembatalan dikirim ke Pemilik.' : 'Pesanan ' + o.no + ' dibatalkan.');
      if (d.usulan) muatUlangDiam();
    }).catch(() => { });
  };
}

/** Angka → teks terbilang (Bahasa Indonesia). */
function terbilang(n) {
  n = Math.floor(Math.abs(num(n)));
  const s = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];
  const f = x => x < 12 ? s[x] : x < 20 ? f(x - 10) + ' belas' : x < 100 ? f(Math.floor(x / 10)) + ' puluh ' + f(x % 10) : x < 200 ? 'seratus ' + f(x - 100) : x < 1000 ? f(Math.floor(x / 100)) + ' ratus ' + f(x % 100) : x < 2000 ? 'seribu ' + f(x - 1000) : x < 1e6 ? f(Math.floor(x / 1000)) + ' ribu ' + f(x % 1000) : x < 1e9 ? f(Math.floor(x / 1e6)) + ' juta ' + f(x % 1e6) : f(Math.floor(x / 1e9)) + ' miliar ' + f(x % 1e9);
  const t = (n === 0 ? 'nol' : f(n)).replace(/\s+/g, ' ').trim();
  return t.charAt(0).toUpperCase() + t.slice(1) + ' rupiah';
}

/** Dokumen nota (dipakai di layar & untuk cetak). */
function htmlNota(o, layar) {
  const set = S.set || {};
  const p = S.pelanggan[o.pel] || { nama: '—' };
  const grup = {};
  o.items.forEach(it => {
    const s = parseSku(it.sku), k = s.k + '-' + s.w + '-' + it.harga;
    const g = grup[k] || (grup[k] = { k: s.k, w: s.w, harga: it.harga, qty: 0, sub: 0, uk: [] });
    g.qty += it.qty; g.sub += it.sub; g.uk.push(s.u + ': ' + it.qty);
  });
  const sub = o.items.reduce((a, x) => a + x.sub, 0);
  const lunas = o.sisa <= 0 && o.status !== 'BATAL';
  const qr = window.qrcode ? `<img src="${qrDataUrl(teksQr(o))}" alt="QR verifikasi">` : '';
  return `<div class="nota ${layar ? '' : ''}">
    <div class="kop"><div><h2>${esc(set.NAMA_USAHA || 'MANDAR KONVEKSI')}</h2><div class="kecil">${esc(set.TAGLINE || '')}<br>${esc(set.ALAMAT || '')}<br>WA: ${esc(set.NO_HP_USAHA || '')}</div></div>
      <div style="text-align:right"><b style="color:#4F46E5;letter-spacing:.08em">NOTA PENJUALAN</b><div style="font-size:18px;font-weight:800">#${esc(o.no)}</div><div class="kecil">Tanggal: ${tgl(o.tgl)}${o.deadline ? '<br>Jatuh tempo kirim: ' + tgl(o.deadline) : ''}</div>
        <div style="margin-top:6px"><span class="cap-lunas ${lunas ? '' : 'belum'}">${o.status === 'BATAL' ? 'BATAL' : lunas ? 'LUNAS' : o.dibayar > 0 ? 'DP ' + persen(o.dibayar / (o.total || 1), 0) : 'BELUM BAYAR'}</span></div></div></div>
    <div style="margin-top:12px;background:#F8F7FF;border-radius:12px;padding:10px 12px"><div class="kecil" style="font-weight:700;letter-spacing:.06em">DITUJUKAN KEPADA</div><b style="font-size:15px">${esc(p.nama)}</b><div class="kecil">${esc([p.hp, p.alamat].filter(Boolean).join(' · '))}</div></div>
    <table><thead><tr><th>No</th><th>Deskripsi & rincian ukuran</th><th class="n" style="text-align:right">Qty</th><th class="n" style="text-align:right">Harga</th><th class="n" style="text-align:right">Total</th></tr></thead><tbody>
      ${Object.values(grup).map((g, i) => `<tr><td>${i + 1}</td><td><b>Kaos ${esc(namaKat(g.k))} — ${esc(g.w)} ${esc(namaWarna(g.w))}</b><div class="uk">${g.uk.map(x => `<span>${esc(x)}</span>`).join('')}</div></td><td class="n" style="text-align:right">${ang(g.qty)}</td><td class="n" style="text-align:right">${rp(g.harga)}</td><td class="n" style="text-align:right"><b>${rp(g.sub)}</b></td></tr>`).join('')}
    </tbody></table>
    <div style="display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-top:12px">
      <div style="flex:1;min-width:200px"><div class="kecil" style="font-weight:700">TERBILANG</div><i>"${esc(terbilang(o.total))}"</i></div>
      <table class="total" style="width:auto;min-width:240px;margin:0"><tr><td>Subtotal (${ang(qtyPesanan(o))} pcs)</td><td style="text-align:right">${rp(sub)}</td></tr>
        ${o.diskon ? `<tr><td>Diskon</td><td style="text-align:right">−${rp(o.diskon)}</td></tr>` : ''}
        <tr><td><b>Total</b></td><td style="text-align:right;font-size:17px;color:#4F46E5"><b>${rp(o.total)}</b></td></tr>
        <tr><td>Dibayar</td><td style="text-align:right">${rp(o.dibayar)}</td></tr>
        <tr><td><b>Sisa</b></td><td style="text-align:right;color:${o.sisa > 0 ? '#DC2626' : '#059669'}"><b>${rp(o.sisa)}</b></td></tr></table></div>
    <div style="display:flex;gap:14px;align-items:flex-start;margin-top:16px;border-top:1px solid #EEF2FF;padding-top:12px;flex-wrap:wrap">
      <div style="text-align:center"><div class="qr" data-qr>${qr}</div><div class="kecil" style="font-size:10px">Kode: ${esc(o.kode || '-')}</div></div>
      <div class="kecil" style="flex:1;min-width:180px;white-space:pre-line;font-size:11px">${esc(set.SYARAT_NOTA || '')}</div>
      <div style="display:flex;gap:24px;text-align:center;font-size:11px"><div>Pelanggan<br><br><br><b>${esc(p.nama)}</b></div><div>Hormat kami<br><br><br><b>${esc(set.NAMA_USAHA || '')}</b></div></div></div>
  </div>`;
}

// ==================================================================
// 16. LAYAR STOK (MATRIKS, OPNAME, RIWAYAT, RESTOCK)
// ==================================================================
HAL.stok = {
  render() {
    const ui = S.ui.stok = Object.assign({ tab: 'matriks', kat: 'DWS', lihat: 'tersedia', filter: 'semua', q: '' }, S.ui.stok || {});
    const tabs = [['matriks', 'Matriks', 'grid_view'], ['restock', 'Restock & Analisis', 'insights']];
    if (bisa('stok_opname', 'usul')) tabs.splice(1, 0, ['opname', 'Opname', 'fact_check']);
    tabs.push(['riwayat', 'Riwayat', 'history']);
    let fis = 0, cad = 0;
    Object.values(S.stok).forEach(s => { fis += s.f; cad += s.c; });
    const aktif = skuAktif();
    return `<div class="judul-hal"><div><h1>${ic('grid_view', 'warna-primer')}Stok</h1><p>${S.warna.filter(w => w.aktif).length} warna · ${aktif.length} SKU aktif · saldo dari buku mutasi</p></div>
        <div class="kumpulan-btn">${bisa('stok_opname', 'penuh') ? `<button class="btn btn-sekunder" id="stKoreksi">${ic('tune')} Koreksi / Retur</button>` : ''}</div></div>
      <div class="grid g-kpi mb-2">
        <div class="kartu kpi k-lav padat"><div class="lbl">Stok fisik</div><div class="nilai">${ang(fis)} <small>pcs</small></div></div>
        <div class="kartu kpi k-biru padat"><div class="lbl">Dicadangkan pesanan</div><div class="nilai">${ang(cad)} <small>pcs</small></div></div>
        <div class="kartu kpi k-hijau padat"><div class="lbl">Tersedia dijual</div><div class="nilai">${ang(fis - cad)} <small>pcs</small></div></div>
        <div class="kartu kpi k-pink padat"><div class="lbl">Menipis / habis</div><div class="nilai">${aktif.filter(id => statusStok(id) === 'tipis').length} <small>/ ${aktif.filter(id => statusStok(id) === 'habis').length} SKU</small></div></div>
      </div>
      <div class="tab-bar mb-2" id="stTab">${tabs.map(t => `<button type="button" data-t="${t[0]}" class="${ui.tab === t[0] ? 'aktif' : ''}">${ic(t[2])}${t[1]}${t[0] === 'opname' && S.opname.length ? ` <span class="hitung">${S.opname.length}</span>` : ''}</button>`).join('')}</div>
      <div id="stIsi"></div>`;
  },
  setelah(el) {
    el.querySelector('#stTab').onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; S.ui.stok.tab = b.dataset.t; render('stok'); };
    const k = el.querySelector('#stKoreksi'); if (k) k.onclick = () => formKoreksi();
    const t = S.ui.stok.tab;
    const isi = el.querySelector('#stIsi');
    if (t === 'matriks') { isi.innerHTML = htmlKontrolMatriks(); ikatMatriks(isi); gambarMatriks(); }
    else if (t === 'opname') htmlOpname(isi);
    else if (t === 'riwayat') htmlRiwayat(isi);
    else isi.innerHTML = htmlRestock();
  },
  segarkan(el) {
    if (S.ui.stok.tab === 'matriks') gambarMatriks();
    else if (S.ui.stok.tab === 'opname') gambarOpnameTunggu();
    else if (S.ui.stok.tab === 'restock') el.querySelector('#stIsi').innerHTML = htmlRestock();
  }
};

function htmlKontrolMatriks() {
  const ui = S.ui.stok;
  const seg = (nama, opsi) => `<div class="tab-bar terang" data-seg="${nama}">${opsi.map(o => `<button type="button" data-v="${o[0]}" class="${ui[nama] === o[0] ? 'aktif' : ''}">${o[1]}</button>`).join('')}</div>`;
  return `<div class="kartu"><div class="baris bungkus mb-2" style="gap:10px">
      ${seg('kat', Object.keys(S.kat).map(k => [k, S.kat[k].nama]))}
      ${seg('lihat', [['tersedia', 'Tersedia'], ['fisik', 'Fisik'], ['cadang', 'Dicadangkan']])}
      ${seg('filter', [['semua', 'Semua'], ['tipis', 'Menipis'], ['habis', 'Habis']])}
      <div class="isi-1" style="min-width:180px"><input type="search" id="stCari" placeholder="Cari warna…" value="${esc(ui.q)}" aria-label="Cari warna"></div></div>
    <div class="baris-antara bungkus mb-1"><div class="legenda"><span><i style="background:var(--aman)"></i>Aman</span><span><i style="background:var(--tipis)"></i>Menipis (≤ stok min) !</span><span><i style="background:var(--habis)"></i>Habis ×</span></div><span class="mini redup">Ketuk sel untuk detail & riwayat</span></div>
    <div class="tabel-wrap" style="max-height:70vh" id="stMatriks"></div></div>`;
}
function ikatMatriks(el) {
  el.querySelectorAll('[data-seg]').forEach(s => s.onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; S.ui.stok[s.dataset.seg] = b.dataset.v; s.querySelectorAll('button').forEach(x => x.classList.toggle('aktif', x === b)); gambarMatriks(); });
  el.querySelector('#stCari').addEventListener('input', debounce(e => { S.ui.stok.q = e.target.value; gambarMatriks(); }, 120));
  el.querySelector('#stMatriks').onclick = e => { const b = e.target.closest('[data-sku]'); if (b) detailSku(b.dataset.sku); };
}
function gambarMatriks() {
  const ui = S.ui.stok, wadah = $('#stMatriks');
  if (!wadah) return;
  const uk = S.kat[ui.kat].ukuran;
  const q = ui.q.trim().toLowerCase();
  const nilai = id => { const s = stokDari(id); return ui.lihat === 'fisik' ? s.f : ui.lihat === 'cadang' ? s.c : s.f - s.c; };
  const totU = uk.map(() => 0);
  let totAll = 0;
  const rows = S.warna.filter(w => w.aktif && (!q || (w.no + ' ' + w.nama).toLowerCase().includes(q))).map(w => {
    const ids = uk.map(u => `${ui.kat}-${w.no}-${u}`);
    if (ui.filter !== 'semua' && !ids.some(id => S.sku[id] && S.sku[id].a && statusStok(id) === ui.filter)) return '';
    let tot = 0;
    const sel = ids.map((id, i) => {
      const v = nilai(id); tot += v; totU[i] += v;
      const st = !S.sku[id] || !S.sku[id].a ? 'mati' : statusStok(id);
      return `<td class="sel"><button class="kotak ${st}" data-sku="${id}" aria-label="${esc(namaSku(id))}: ${v} ${LABEL_STOK[st] || 'nonaktif'}">${ang(v)}</button></td>`;
    }).join('');
    totAll += tot;
    return `<tr><td><span class="baris">${swatch(w.no)}<span><b>${w.no}</b> ${esc(w.nama)}</span></span></td>${sel}<td class="n"><b>${ang(tot)}</b></td></tr>`;
  }).join('');
  wadah.innerHTML = `<table class="tabel matriks"><thead><tr><th>Warna</th>${uk.map(u => `<th class="tengah">${u}</th>`).join('')}<th class="n">Total</th></tr></thead>
    <tbody>${rows || `<tr><td colspan="${uk.length + 2}"><div class="kosong">${ic('search_off')}Tidak ada warna sesuai filter.</div></td></tr>`}</tbody>
    <tfoot><tr><td>Total</td>${totU.map(t => `<td class="n tengah">${ang(t)}</td>`).join('')}<td class="n">${ang(totAll)}</td></tr></tfoot></table>`;
}

async function detailSku(id) {
  const s = stokDari(id), st = statusStok(id), sk = S.sku[id] || {};
  const p = parseSku(id);
  const terkait = Object.values(S.pesanan).filter(o => aktifPesanan(o) && o.items.some(i => i.sku === id));
  const m = modal({
    judul: namaSku(id), ikon: 'inventory_2', lebar: true,
    isi: `<div class="baris mb-2">${swatch(p.w, true)}<div><b>${esc(id)}</b><div class="mini redup">Harga ${rp(sk.h)}${sk.hpp !== null && sk.hpp !== undefined ? ' · HPP ' + rp(sk.hpp) : ''} · Stok min ${ang(sk.min)}</div></div><span class="pill ${st}" style="margin-left:auto">${ic(IKON_STOK[st])}${LABEL_STOK[st]}</span></div>
      <div class="grid g-4 mb-2">
        <div class="sub-kartu"><div class="mini redup">Fisik</div><b style="font-size:22px">${ang(s.f)}</b></div>
        <div class="sub-kartu"><div class="mini redup">Dicadangkan</div><b style="font-size:22px">${ang(s.c)}</b></div>
        <div class="sub-kartu"><div class="mini redup">Tersedia</div><b style="font-size:22px" class="warna-${st === 'aman' ? 'aman' : st}">${ang(s.f - s.c)}</b></div>
        <div class="sub-kartu"><div class="mini redup">Terjual 30 hari</div><b style="font-size:22px">${ang(S.jual[id] || 0)}</b></div></div>
      ${terkait.length ? `<h4 class="mb-1">Pesanan aktif yang memakai SKU ini</h4><div class="daftar mb-2">${terkait.map(o => { const i = o.items.find(x => x.sku === id); return `<button class="item-baris" data-aksi="lihat-pesanan" data-no="${esc(o.no)}"><div class="isi-1"><b>${esc(o.no)}</b> <span class="mini redup">${esc(namaPel(o.pel))}</span></div><span class="pill">${ang(i.ds)} dicadang</span>${i.pp ? `<span class="pill tipis">${ang(i.pp)} menunggu</span>` : ''}</button>`; }).join('')}</div>` : ''}
      <h4 class="mb-1">Riwayat mutasi terakhir</h4><div id="dsRiwayat"><div class="kerangka" style="height:90px"></div></div>`,
    kaki: `${bisa('stok_opname', 'usul') ? `<button class="btn btn-sekunder" id="dsOpname">${ic('fact_check')} ${bisa('stok_opname', 'penuh') ? 'Sesuaikan (opname)' : 'Usulkan opname'}</button>` : ''}${bisa('stok_opname', 'penuh') ? `<button class="btn btn-sekunder" id="dsKoreksi">${ic('tune')} Koreksi / Retur</button>` : ''}<button class="btn btn-primer" data-tutup>Tutup</button>`
  });
  m.el.addEventListener('click', ev => { if (ev.target.closest('[data-aksi]')) setTimeout(() => m.tutup(), 0); });
  const b1 = m.el.querySelector('#dsOpname'); if (b1) b1.onclick = () => { m.tutup(); formOpnameSatu(id); };
  const b2 = m.el.querySelector('#dsKoreksi'); if (b2) b2.onclick = () => { m.tutup(); formKoreksi(id); };
  try {
    const r = await server('riwayatStok', { sku: id, limit: 15 });
    const el = m.el.querySelector('#dsRiwayat');
    if (el) el.innerHTML = r.length ? tabelMutasi(r, true) : '<p class="kecil redup">Belum ada mutasi.</p>';
  } catch (e) { const el = m.el.querySelector('#dsRiwayat'); if (el) el.innerHTML = `<p class="kecil warna-habis">${esc(e.message)}</p>`; }
}
const LABEL_MUTASI = { PRODUKSI_MASUK: ['Produksi masuk', 'aman'], CADANG: ['Dicadangkan', ''], LEPAS_CADANG: ['Lepas cadangan', 'netral'], KELUAR_KIRIM: ['Keluar / kirim', 'tipis'], CACAT: ['Cacat', 'habis'], OPNAME: ['Opname', ''], KOREKSI: ['Koreksi', 'tipis'], RETUR: ['Retur', 'aman'] };
function tabelMutasi(r, ringkas) {
  return `<div class="tabel-wrap" style="max-height:50vh"><table class="tabel"><thead><tr><th>Waktu</th>${ringkas ? '' : '<th>SKU</th>'}<th>Jenis</th><th class="n">Qty</th><th>Referensi</th><th>Oleh</th></tr></thead><tbody>
    ${r.map(x => `<tr><td class="kecil">${tglJam(x.tgl)}</td>${ringkas ? '' : `<td class="kecil">${esc(namaSku(x.sku))}</td>`}<td><span class="pill ${(LABEL_MUTASI[x.jenis] || [])[1] || ''}">${esc((LABEL_MUTASI[x.jenis] || [x.jenis])[0])}</span></td><td class="n"><b>${x.qty > 0 ? '+' : ''}${ang(x.qty)}</b></td><td class="kecil">${esc(x.ref)}<div class="mini redup">${esc(x.cat)}</div></td><td class="kecil">${esc(x.user)}</td></tr>`).join('')}</tbody></table></div>`;
}

function formOpnameSatu(id) {
  const s = stokDari(id), k = kunci(), penuh = bisa('stok_opname', 'penuh');
  const m = modal({
    judul: 'Opname ' + namaSku(id), ikon: 'fact_check',
    isi: `<div class="form-grid"><div class="sub-kartu baris-antara"><span>Stok sistem (fisik)</span><b>${ang(s.f)} pcs</b></div>
      <div class="field"><label for="osFisik">Hasil hitung fisik</label><input id="osFisik" type="number" inputmode="numeric" min="0" value="${s.f}"></div>
      <div class="field"><label for="osAlasan">Alasan / catatan</label><input id="osAlasan" placeholder="Mis. hitung rak bulanan"></div>
      <p class="kecil redup">${penuh ? 'Sebagai Pemilik, selisih langsung diterapkan (mutasi OPNAME).' : 'Usulan akan disetujui Pemilik sebelum stok berubah.'}</p></div>`,
    kaki: `<button class="btn btn-sekunder" data-tutup>Batal</button><button class="btn btn-primer" id="osOk">${ic('check')} ${penuh ? 'Terapkan' : 'Ajukan'}</button>`
  });
  m.el.querySelector('#osOk').onclick = e => {
    const f = m.el.querySelector('#osFisik');
    if (f.value === '' || num(f.value) < 0) return tandaiGalat(f, 'Isi jumlah fisik.');
    denganTombol(e.currentTarget, async () => {
      const d = await server('simpanOpname', [{ sku: id, fisik: num(f.value), alasan: m.el.querySelector('#osAlasan').value }], penuh, k);
      terima(d); renderUlang(); m.tutup(); toast(d.pesan || 'Tersimpan.');
    }).catch(() => { });
  };
}

function formKoreksi(id) {
  const k = kunci();
  const m = modal({
    judul: 'Koreksi / retur stok', ikon: 'tune',
    isi: `<div class="form-grid"><div class="form-grid dua">
        <div class="field"><label for="krKat">Kategori</label><select id="krKat">${Object.keys(S.kat).map(x => `<option value="${x}" ${id && parseSku(id).k === x ? 'selected' : ''}>${esc(S.kat[x].nama)}</option>`).join('')}</select></div>
        <div class="field"><label for="krUk">Ukuran</label><select id="krUk"></select></div></div>
      <div class="field"><label for="krWarna">Warna</label><select id="krWarna">${S.warna.map(w => `<option value="${w.no}" ${id && parseSku(id).w === w.no ? 'selected' : ''}>${w.no} ${esc(w.nama)}</option>`).join('')}</select></div>
      <div class="form-grid dua"><div class="field"><label for="krJenis">Jenis</label><select id="krJenis"><option value="KOREKSI">Koreksi (±)</option><option value="RETUR">Retur pelanggan (+)</option></select></div>
      <div class="field"><label for="krQty">Jumlah (negatif = kurangi)</label><input id="krQty" type="number" inputmode="numeric" placeholder="mis. -2 atau 5"></div></div>
      <div class="field"><label for="krAlasan">Alasan (wajib)</label><input id="krAlasan"></div><p class="mini redup" id="krInfo"></p></div>`,
    kaki: `<button class="btn btn-sekunder" data-tutup>Batal</button><button class="btn btn-primer" id="krOk">${ic('save')} Simpan</button>`
  });
  const kat = m.el.querySelector('#krKat'), uk = m.el.querySelector('#krUk'), w = m.el.querySelector('#krWarna');
  const isiUk = () => { uk.innerHTML = S.kat[kat.value].ukuran.map(u => `<option ${id && parseSku(id).u === u ? 'selected' : ''}>${u}</option>`).join(''); info(); };
  const info = () => { const sid = `${kat.value}-${w.value}-${uk.value}`; const s = stokDari(sid); m.el.querySelector('#krInfo').textContent = `${sid}: fisik ${s.f}, dicadangkan ${s.c}, tersedia ${s.f - s.c}`; };
  kat.onchange = isiUk; uk.onchange = info; w.onchange = info; isiUk();
  m.el.querySelector('#krOk').onclick = e => {
    const q = m.el.querySelector('#krQty'), a = m.el.querySelector('#krAlasan');
    if (!num(q.value)) return tandaiGalat(q, 'Isi jumlah selain 0.');
    if (!a.value.trim()) return tandaiGalat(a, 'Alasan wajib diisi.');
    denganTombol(e.currentTarget, async () => {
      const d = await server('koreksiStok', { sku: `${kat.value}-${w.value}-${uk.value}`, qty: num(q.value), alasan: a.value, jenis: m.el.querySelector('#krJenis').value }, k);
      terima(d); renderUlang(); m.tutup(); toast('Stok dikoreksi.');
    }).catch(() => { });
  };
}

function htmlOpname(isi) {
  const ui = S.ui.stok;
  ui.okat = ui.okat || 'DWS';
  const penuh = bisa('stok_opname', 'penuh');
  isi.innerHTML = `<div class="kartu mb-2" id="opTunggu"></div>
    <div class="kartu"><div class="kartu-kepala"><div><h3>${ic('fact_check', 'warna-primer')}Input hitung fisik</h3><p>Isi hanya sel yang dihitung. Kosong = dilewati. Angka abu-abu = stok fisik sistem.</p></div>
      <div class="tab-bar terang" id="opKat">${Object.keys(S.kat).map(k => `<button type="button" data-k="${k}" class="${ui.okat === k ? 'aktif' : ''}">${esc(S.kat[k].nama)}</button>`).join('')}</div></div>
      <input type="search" id="opCari" placeholder="Saring warna…" class="mb-2">
      <div class="tabel-wrap" style="max-height:60vh" id="opMatriks"></div>
      <div class="form-grid dua mt-2"><div class="field"><label for="opAlasan">Alasan / catatan opname</label><input id="opAlasan" value="Stok opname ${isoHari()}"></div>
      <div class="baris" style="align-items:flex-end;justify-content:flex-end;gap:8px">${penuh ? `<label class="cek-baris"><input type="checkbox" id="opLangsung" checked> Terapkan langsung</label>` : ''}<button class="btn btn-primer" id="opKirim">${ic('send')} ${penuh ? 'Simpan opname' : 'Ajukan ke Pemilik'}</button></div></div></div>`;
  const nilaiOp = {};
  const gambar = () => {
    const uk = S.kat[ui.okat].ukuran, q = (isi.querySelector('#opCari').value || '').toLowerCase();
    isi.querySelector('#opMatriks').innerHTML = `<table class="tabel matriks"><thead><tr><th>Warna</th>${uk.map(u => `<th class="tengah">${u}</th>`).join('')}</tr></thead><tbody>${S.warna.filter(w => w.aktif && (!q || (w.no + ' ' + w.nama).toLowerCase().includes(q))).map(w => `<tr><td><span class="baris">${swatch(w.no)}<b>${w.no}</b> ${esc(w.nama)}</span></td>${uk.map(u => { const id = `${ui.okat}-${w.no}-${u}`; return `<td class="sel"><input class="sel-input" type="number" inputmode="numeric" min="0" data-sku="${id}" placeholder="${stokDari(id).f}" value="${nilaiOp[id] !== undefined ? nilaiOp[id] : ''}" aria-label="Fisik ${esc(namaSku(id))}"></td>`; }).join('')}</tr>`).join('')}</tbody></table>`;
  };
  gambar();
  gambarOpnameTunggu();
  isi.querySelector('#opKat').onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; ui.okat = b.dataset.k; isi.querySelectorAll('#opKat button').forEach(x => x.classList.toggle('aktif', x === b)); gambar(); };
  isi.querySelector('#opCari').addEventListener('input', debounce(gambar, 150));
  isi.querySelector('#opMatriks').addEventListener('input', e => { const s = e.target.dataset.sku; if (!s) return; if (e.target.value === '') delete nilaiOp[s]; else nilaiOp[s] = num(e.target.value); });
  const k = kunci();
  isi.querySelector('#opKirim').onclick = e => {
    const rows = Object.keys(nilaiOp).filter(s => nilaiOp[s] !== stokDari(s).f).map(s => ({ sku: s, fisik: nilaiOp[s], alasan: isi.querySelector('#opAlasan').value }));
    if (!rows.length) { toast('Tidak ada selisih yang perlu disimpan.', 'info'); return; }
    const langsung = penuh && isi.querySelector('#opLangsung').checked;
    konfirmasi(`${rows.length} SKU memiliki selisih. ${langsung ? 'Terapkan langsung ke stok?' : 'Ajukan ke Pemilik?'}`, { ok: langsung ? 'Terapkan' : 'Ajukan' }).then(y => {
      if (!y) return;
      denganTombol(e.currentTarget, async () => {
        const d = await server('simpanOpname', rows, langsung, k);
        terima(d); Object.keys(nilaiOp).forEach(x => delete nilaiOp[x]); gambar(); gambarOpnameTunggu(); toast(d.pesan || 'Tersimpan.');
      }).catch(() => { });
    });
  };
}
function gambarOpnameTunggu() {
  const el = $('#opTunggu');
  if (!el) return;
  const penuh = bisa('stok_opname', 'penuh');
  if (!S.opname.length) { el.innerHTML = `<div class="baris">${ic('task_alt', 'warna-aman')}<span class="kecil">Tidak ada usulan opname yang menunggu.</span></div>`; return; }
  el.innerHTML = `<div class="kartu-kepala"><div><h3>${ic('pending_actions', 'warna-tipis')}Usulan menunggu persetujuan (${S.opname.length})</h3></div>${penuh ? `<div class="kumpulan-btn"><button class="btn btn-bahaya btn-kecil" id="opTolak">Tolak terpilih</button><button class="btn btn-primer btn-kecil" id="opSetuju">${ic('check')} Setujui terpilih</button></div>` : ''}</div>
    <div class="tabel-wrap"><table class="tabel"><thead><tr>${penuh ? '<th><input type="checkbox" id="opSemua" checked aria-label="Pilih semua"></th>' : ''}<th>SKU</th><th class="n">Sistem</th><th class="n">Fisik</th><th class="n">Selisih</th><th>Alasan</th><th>Oleh</th></tr></thead><tbody>
    ${S.opname.map(o => `<tr>${penuh ? `<td><input type="checkbox" data-op="${esc(o.id)}" checked aria-label="Pilih"></td>` : ''}<td class="kecil">${esc(namaSku(o.sku))}</td><td class="n">${ang(o.sistem)}</td><td class="n">${ang(o.fisik)}</td><td class="n"><b class="${o.selisih < 0 ? 'warna-habis' : 'warna-aman'}">${o.selisih > 0 ? '+' : ''}${ang(o.selisih)}</b></td><td class="kecil">${esc(o.alasan)}</td><td class="kecil">${esc(o.oleh)}</td></tr>`).join('')}</tbody></table></div>`;
  if (!penuh) return;
  el.querySelector('#opSemua').onchange = e => el.querySelectorAll('[data-op]').forEach(c => { c.checked = e.target.checked; });
  const putus = (setuju, btn) => {
    const ids = $$('[data-op]', el).filter(c => c.checked).map(c => c.dataset.op);
    if (!ids.length) { toast('Pilih minimal satu baris.', 'info'); return; }
    denganTombol(btn, async () => { const d = await server('putuskanOpname', ids, setuju, kunci()); terima(d); renderUlang(); toast(setuju ? ids.length + ' opname disetujui; stok disesuaikan.' : 'Usulan ditolak.'); }).catch(() => { });
  };
  el.querySelector('#opSetuju').onclick = e => putus(true, e.currentTarget);
  el.querySelector('#opTolak').onclick = e => putus(false, e.currentTarget);
}

function htmlRiwayat(isi) {
  const ui = S.ui.stok;
  isi.innerHTML = `<div class="kartu"><div class="form-grid tiga mb-2">
      <div class="field"><label for="rwWarna">Warna</label><select id="rwWarna"><option value="">Semua</option>${S.warna.map(w => `<option value="${w.no}">${w.no} ${esc(w.nama)}</option>`).join('')}</select></div>
      <div class="field"><label for="rwJenis">Jenis mutasi</label><select id="rwJenis"><option value="">Semua</option>${Object.keys(LABEL_MUTASI).map(j => `<option value="${j}">${LABEL_MUTASI[j][0]}</option>`).join('')}</select></div>
      <div class="field"><label for="rwUser">Pengguna</label><input id="rwUser" placeholder="username"></div>
      <div class="field"><label for="rwDari">Dari</label><input type="date" id="rwDari"></div>
      <div class="field"><label for="rwSampai">Sampai</label><input type="date" id="rwSampai"></div>
      <div class="field" style="justify-content:flex-end"><button class="btn btn-primer" id="rwCari">${ic('search')} Tampilkan</button></div></div>
    <div id="rwHasil"><div class="kosong">${ic('history')}Pilih filter lalu tekan Tampilkan.</div></div></div>`;
  const jalan = btn => denganTombol(btn, async () => {
    const w = isi.querySelector('#rwWarna').value;
    const f = { jenis: isi.querySelector('#rwJenis').value, user: isi.querySelector('#rwUser').value.trim(), dari: isi.querySelector('#rwDari').value, sampai: isi.querySelector('#rwSampai').value, limit: 300 };
    const r = await server('riwayatStok', f);
    const hasil = w ? r.filter(x => parseSku(x.sku).w === w) : r;
    isi.querySelector('#rwHasil').innerHTML = hasil.length ? tabelMutasi(hasil, false) : `<div class="kosong">${ic('search_off')}Tidak ada mutasi.</div>`;
  }).catch(() => { });
  isi.querySelector('#rwCari').onclick = e => jalan(e.currentTarget);
  jalan(isi.querySelector('#rwCari'));
}

function htmlRestock() {
  const p = daftarPrioritas();
  const perW = {}, perU = {};
  Object.keys(S.jual).forEach(id => { const s = parseSku(id); perW[s.w] = (perW[s.w] || 0) + S.jual[id]; perU[namaKat(s.k) + ' ' + s.u] = (perU[namaKat(s.k) + ' ' + s.u] || 0) + S.jual[id]; });
  const rank = o => Object.keys(o).sort((a, b) => o[b] - o[a]);
  const lambat = skuAktif().filter(id => stokDari(id).f > 0 && !S.jual[id]).sort((a, b) => stokDari(b).f - stokDari(a).f).slice(0, 12);
  const lead = num(S.set.LEAD_TIME_HARI) || 7;
  return `<div class="kolom-utama"><div class="kartu"><div class="kartu-kepala"><div><h3>${ic('autorenew', 'warna-primer')}Rekomendasi restock (${p.length} SKU)</h3><p>Kebutuhan = rata-rata jual 30 hr × ${lead} hr lead time + pesanan belum terpenuhi + stok min − tersedia − sedang diproduksi</p></div>${izinHal('produksi') ? `<button class="btn btn-primer btn-kecil" data-aksi="buka-restock">${ic('precision_manufacturing')} Buat batch</button>` : ''}</div>
      ${p.length ? `<div class="tabel-wrap" style="max-height:60vh"><table class="tabel"><thead><tr><th>SKU</th><th>Alasan</th><th class="n">Tersedia</th><th class="n">Jual/hr</th><th class="n">Kebutuhan</th></tr></thead><tbody>${p.slice(0, 200).map(x => `<tr><td><span class="baris">${swatch(parseSku(x.sku).w)}${esc(namaSku(x.sku))}</span></td><td><span class="pill ${x.jenis === 'Pesanan' ? 'habis' : x.status}">${x.jenis === 'Pesanan' ? 'Pesanan ' + (x.deadline ? '· ' + tglPendek(x.deadline) : '') : LABEL_STOK[x.status]}</span></td><td class="n">${ang(tersedia(x.sku))}</td><td class="n">${x.rata.toLocaleString('id-ID', { maximumFractionDigits: 1 })}</td><td class="n"><b>${ang(x.qty)}</b></td></tr>`).join('')}</tbody></table></div>` : `<div class="kosong">${ic('task_alt')}Stok mencukupi. Tidak ada rekomendasi.</div>`}</div>
    <div class="grid" style="gap:14px">
      <div class="kartu"><div class="kartu-kepala"><h3>${ic('trending_up', 'warna-aman')}Terlaris 30 hari</h3></div>${rank(perW).length ? `<div class="daftar">${rank(perW).slice(0, 6).map((w, i) => `<div class="baris-antara kecil"><span class="baris"><b>${i + 1}.</b>${swatch(w)}${esc(namaWarna(w))}</span><b>${ang(perW[w])} pcs</b></div>`).join('')}</div><h4 class="mt-2 mb-1">Per ukuran</h4><div class="daftar">${rank(perU).slice(0, 6).map(u => `<div class="baris-antara kecil"><span>${esc(u)}</span><b>${ang(perU[u])} pcs</b></div>`).join('')}</div>` : '<p class="kecil redup">Belum ada penjualan.</p>'}</div>
      <div class="kartu"><div class="kartu-kepala"><div><h3>${ic('trending_down', 'warna-habis')}Kurang laku</h3><p>Ada stok, tidak terjual 30 hari</p></div></div>${lambat.length ? `<div class="daftar">${lambat.map(id => `<div class="baris-antara kecil"><span class="baris">${swatch(parseSku(id).w)}${esc(namaSku(id))}</span><b>${ang(stokDari(id).f)}</b></div>`).join('')}</div>` : '<p class="kecil redup">Tidak ada.</p>'}</div>
    </div></div>`;
}


// ==================================================================
// 17. LAYAR PRODUKSI
// ==================================================================
HAL.produksi = {
  render() {
    const ui = S.ui.produksi = Object.assign({ tab: 'prioritas', jenis: 'semua', pilih: {} }, S.ui.produksi || {});
    const aktif = Object.values(S.produksi).filter(b => b.status === 'Rencana' || b.status === 'Berjalan');
    const p = daftarPrioritas();
    return `<div class="judul-hal"><div><h1>${ic('precision_manufacturing', 'warna-primer')}Produksi & Restock</h1><p>Prioritas otomatis · batch · hasil jadi & cacat · HPP per batch</p></div>
        <div class="kumpulan-btn">${bisa('produksi', 'penuh') ? `<button class="btn btn-sekunder" id="prManual">${ic('add')} Batch manual</button>` : ''}</div></div>
      <div class="grid g-kpi mb-2">
        <div class="kartu kpi k-pink padat"><div class="lbl">Kebutuhan untuk pesanan</div><div class="nilai">${ang(p.filter(x => x.jenis === 'Pesanan').reduce((a, x) => a + x.pesanan, 0))} <small>pcs</small></div></div>
        <div class="kartu kpi k-lav padat"><div class="lbl">Rekomendasi restock</div><div class="nilai">${p.filter(x => x.jenis === 'Restock').length} <small>SKU</small></div></div>
        <div class="kartu kpi k-biru padat"><div class="lbl">Batch aktif</div><div class="nilai">${aktif.length} <small>batch</small></div></div>
        <div class="kartu kpi k-hijau padat"><div class="lbl">Hasil jadi minggu ini</div><div class="nilai">${ang(S.prodMinggu)} <small>pcs</small></div></div></div>
      <div class="tab-bar mb-2" id="prTab">${[['prioritas', 'Daftar Prioritas', 'format_list_numbered'], ['aktif', 'Batch Aktif', 'pending'], ['riwayat', 'Riwayat Batch', 'history']].map(t => `<button type="button" data-t="${t[0]}" class="${ui.tab === t[0] ? 'aktif' : ''}">${ic(t[2])}${t[1]}${t[0] === 'aktif' && aktif.length ? ` <span class="hitung">${aktif.length}</span>` : ''}</button>`).join('')}</div>
      <div id="prIsi"></div>`;
  },
  setelah(el) {
    el.querySelector('#prTab').onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; S.ui.produksi.tab = b.dataset.t; render('produksi'); };
    const mn = el.querySelector('#prManual'); if (mn) mn.onclick = () => formBatchManual();
    this.isi(el);
  },
  segarkan(el) { this.isi(el); },
  isi(el) {
    const t = S.ui.produksi.tab, isi = el.querySelector('#prIsi');
    if (t === 'prioritas') gambarPrioritas(isi);
    else gambarBatch(isi, t === 'aktif');
  }
};

function gambarPrioritas(isi) {
  const ui = S.ui.produksi;
  const semua = daftarPrioritas();
  const list = semua.filter(x => ui.jenis === 'semua' || x.jenis === ui.jenis);
  const boleh = bisa('produksi', 'penuh');
  Object.keys(ui.pilih).forEach(k => { if (!semua.some(x => x.sku === k)) delete ui.pilih[k]; });
  const dipilih = Object.keys(ui.pilih);
  isi.innerHTML = `<div class="kartu"><div class="baris-antara bungkus mb-2">
      <div class="tab-bar terang" id="prJenis">${[['semua', 'Semua'], ['Pesanan', 'Untuk pesanan'], ['Restock', 'Restock']].map(j => `<button type="button" data-j="${j[0]}" class="${ui.jenis === j[0] ? 'aktif' : ''}">${j[1]}</button>`).join('')}</div>
      ${boleh ? `<div class="kumpulan-btn"><button class="btn btn-sekunder btn-kecil" id="prPilihPesanan">Pilih semua pesanan</button><button class="btn btn-primer" id="prBuat" ${dipilih.length ? '' : 'disabled'}>${ic('add_task')} Buat batch (${dipilih.length} SKU · ${ang(dipilih.reduce((a, k) => a + ui.pilih[k], 0))} pcs)</button></div>` : ''}</div>
    ${list.length ? `<div class="tabel-wrap" style="max-height:65vh"><table class="tabel"><thead><tr>${boleh ? '<th></th>' : ''}<th>#</th><th>SKU</th><th>Jenis</th><th>Untuk</th><th class="n">Tersedia</th><th class="n">Qty produksi</th></tr></thead><tbody>
      ${list.slice(0, 300).map((x, i) => `<tr><td>${boleh ? `<input type="checkbox" data-p="${x.sku}" ${ui.pilih[x.sku] ? 'checked' : ''} aria-label="Pilih ${esc(namaSku(x.sku))}">` : ''}</td><td class="mini redup">${i + 1}</td><td><span class="baris">${swatch(parseSku(x.sku).w)}<span class="kecil">${esc(namaSku(x.sku))}</span></span></td>
        <td><span class="pill ${x.jenis === 'Pesanan' ? 'habis' : x.status}">${x.jenis}</span></td><td class="kecil">${x.nos.length ? esc(x.nos.slice(0, 3).join(', ')) + (x.deadline ? `<div class="mini ${selisihHari(x.deadline) <= 2 ? 'warna-habis' : 'redup'}">deadline ${tglPendek(x.deadline)}</div>` : '') : '<span class="redup">stok min / laris</span>'}</td>
        <td class="n">${ang(tersedia(x.sku))}</td><td class="n">${boleh ? `<input type="number" min="1" class="sel-input" data-q="${x.sku}" value="${ui.pilih[x.sku] || x.qty}" aria-label="Qty">` : `<b>${ang(x.qty)}</b>`}</td></tr>`).join('')}</tbody></table></div>` : `<div class="kosong">${ic('task_alt')}Tidak ada kebutuhan produksi${ui.jenis !== 'semua' ? ' pada filter ini' : ''}.</div>`}</div>`;
  isi.querySelector('#prJenis').onclick = e => { const b = e.target.closest('[data-j]'); if (!b) return; ui.jenis = b.dataset.j; gambarPrioritas(isi); };
  if (!boleh) return;
  const qtyDari = s => { const el = isi.querySelector(`[data-q="${s}"]`); return Math.max(1, num(el && el.value) || (semua.find(x => x.sku === s) || {}).qty || 1); };
  isi.querySelector('tbody') && isi.querySelector('tbody').addEventListener('change', e => {
    if (e.target.dataset.p) { if (e.target.checked) ui.pilih[e.target.dataset.p] = qtyDari(e.target.dataset.p); else delete ui.pilih[e.target.dataset.p]; gambarPrioritas(isi); }
    if (e.target.dataset.q && ui.pilih[e.target.dataset.q]) { ui.pilih[e.target.dataset.q] = qtyDari(e.target.dataset.q); gambarPrioritas(isi); }
  });
  isi.querySelector('#prPilihPesanan').onclick = () => { semua.filter(x => x.jenis === 'Pesanan').forEach(x => { ui.pilih[x.sku] = x.qty; }); gambarPrioritas(isi); };
  const bb = isi.querySelector('#prBuat');
  if (bb) bb.onclick = () => formBuatBatch(Object.keys(ui.pilih).map(s => ({ sku: s, target: ui.pilih[s], ref: (semua.find(x => x.sku === s) || { nos: [] }).nos.join(', ') })), () => { ui.pilih = {}; });
}

function formBuatBatch(items, saatSukses) {
  const k = kunci();
  const m = modal({
    judul: 'Buat batch produksi', ikon: 'add_task', lebar: true,
    isi: `<div class="form-grid dua mb-2"><div class="field"><label for="bbPrio">Prioritas</label><select id="bbPrio"><option>Tinggi</option><option selected>Normal</option><option>Rendah</option></select></div>
      <div class="field"><label for="bbCat">Catatan</label><input id="bbCat" placeholder="Mis. kain dari supplier A"></div></div>
      <div class="tabel-wrap" style="max-height:45vh"><table class="tabel"><thead><tr><th>SKU</th><th>Pesanan terkait</th><th class="n">Target</th></tr></thead><tbody>${items.map(x => `<tr><td class="kecil"><span class="baris">${swatch(parseSku(x.sku).w)}${esc(namaSku(x.sku))}</span></td><td class="kecil">${esc(x.ref || '—')}</td><td class="n"><b>${ang(x.target)}</b></td></tr>`).join('')}</tbody><tfoot><tr><td colspan="2">Total</td><td class="n">${ang(items.reduce((a, x) => a + x.target, 0))} pcs</td></tr></tfoot></table></div>`,
    kaki: `<button class="btn btn-sekunder" data-tutup>Batal</button><button class="btn btn-primer" id="bbOk">${ic('check')} Buat batch</button>`
  });
  m.el.querySelector('#bbOk').onclick = e => denganTombol(e.currentTarget, async () => {
    const d = await server('buatBatch', { prioritas: m.el.querySelector('#bbPrio').value, catatan: m.el.querySelector('#bbCat').value, items: items }, k);
    terima(d); m.tutup(); if (saatSukses) saatSukses();
    S.ui.produksi.tab = 'aktif'; buka('produksi', { render: true, tanpaRiwayat: true });
    toast('Batch ' + d.batch.no + ' dibuat.');
  }).catch(() => { });
}

function formBatchManual() {
  const pilih = {};
  const m = modal({
    judul: 'Batch manual', ikon: 'add', lebar: true,
    isi: `<div class="form-grid dua mb-2"><div class="field"><label for="bmKat">Kategori</label><select id="bmKat">${Object.keys(S.kat).map(k => `<option value="${k}">${esc(S.kat[k].nama)}</option>`).join('')}</select></div>
      <div class="field"><label for="bmWarna">Warna</label><select id="bmWarna">${S.warna.filter(w => w.aktif).map(w => `<option value="${w.no}">${w.no} ${esc(w.nama)}</option>`).join('')}</select></div></div>
      <div id="bmUk" class="grid-ukuran"></div><button class="btn btn-sekunder mt-2" id="bmTambah">${ic('add')} Tambahkan ke batch</button>
      <div id="bmDaftar" class="mt-2"></div>`,
    kaki: `<button class="btn btn-sekunder" data-tutup>Batal</button><button class="btn btn-primer" id="bmLanjut" disabled>${ic('arrow_forward')} Lanjut</button>`
  });
  const kat = m.el.querySelector('#bmKat'), w = m.el.querySelector('#bmWarna');
  const isiUk = () => { const uk = S.kat[kat.value].ukuran; m.el.querySelector('#bmUk').className = 'grid-ukuran ' + (uk.length === 6 ? 'enam' : ''); m.el.querySelector('#bmUk').innerHTML = uk.map(u => `<label class="sel-ukuran"><b>${u}</b><input type="number" inputmode="numeric" min="0" data-u="${u}" placeholder="0"><span class="stok-tag pill ${statusStok(`${kat.value}-${w.value}-${u}`)}">Stok ${ang(tersedia(`${kat.value}-${w.value}-${u}`))}</span></label>`).join(''); };
  kat.onchange = isiUk; w.onchange = isiUk; isiUk();
  const daftar = () => {
    const ks = Object.keys(pilih);
    m.el.querySelector('#bmDaftar').innerHTML = ks.length ? `<div class="daftar">${ks.map(s => `<div class="baris-antara kecil sub-kartu"><span class="baris">${swatch(parseSku(s).w)}${esc(namaSku(s))}</span><span class="baris"><b>${ang(pilih[s])} pcs</b><button class="btn btn-hantu btn-ikon btn-kecil" data-h="${s}" aria-label="Hapus">${ic('close')}</button></span></div>`).join('')}</div>` : '';
    m.el.querySelector('#bmLanjut').disabled = !ks.length;
  };
  m.el.querySelector('#bmTambah').onclick = () => { $$('#bmUk input', m.el).forEach(i => { const q = num(i.value); if (q > 0) pilih[`${kat.value}-${w.value}-${i.dataset.u}`] = (pilih[`${kat.value}-${w.value}-${i.dataset.u}`] || 0) + q; i.value = ''; }); daftar(); };
  m.el.querySelector('#bmDaftar').onclick = e => { const b = e.target.closest('[data-h]'); if (b) { delete pilih[b.dataset.h]; daftar(); } };
  m.el.querySelector('#bmLanjut').onclick = () => { m.tutup(); formBuatBatch(Object.keys(pilih).map(s => ({ sku: s, target: pilih[s], ref: '' }))); };
}

function ringkasBatch(b) {
  const target = b.items.reduce((a, x) => a + x.target, 0), jadi = b.items.reduce((a, x) => a + x.jadi, 0), cacat = b.items.reduce((a, x) => a + x.cacat, 0);
  return { target, jadi, cacat };
}
function gambarBatch(isi, aktif) {
  const list = Object.values(S.produksi).filter(b => aktif ? (b.status === 'Rencana' || b.status === 'Berjalan') : (b.status === 'Selesai' || b.status === 'Batal')).sort((a, b) => (b.tgl || '').localeCompare(a.tgl || ''));
  const keu = bisa('keuangan');
  if (!list.length) { isi.innerHTML = `<div class="kartu kosong">${ic(aktif ? 'pending' : 'history')}${aktif ? 'Belum ada batch aktif. Buat dari Daftar Prioritas.' : 'Belum ada riwayat batch.'}</div>`; return; }
  isi.innerHTML = `<div class="grid g-2">${list.map(b => {
    const r = ringkasBatch(b);
    const warna = {};
    b.items.forEach(i => { const w = parseSku(i.sku).w; warna[w] = (warna[w] || 0) + i.target; });
    const ptgs = bisa('produksi_input', 'penuh'), kelola = bisa('produksi', 'penuh') || ptgs;
    return `<div class="kartu"><div class="baris-antara mb-1"><div><b style="font-size:16px">${esc(b.no)}</b><div class="mini redup">${tgl(b.tgl)} · oleh ${esc(b.oleh || '—')}</div></div><div class="baris"><span class="pill ${b.prio === 'Tinggi' ? 'habis' : b.prio === 'Rendah' ? 'netral' : ''}">${esc(b.prio)}</span><span class="pill ${b.status === 'Selesai' ? 'aman' : b.status === 'Batal' ? 'habis' : b.status === 'Berjalan' ? '' : 'netral'}">${esc(b.status)}</span></div></div>
      <div class="baris bungkus mb-1">${Object.keys(warna).slice(0, 8).map(w => `<span class="pill netral">${swatch(w)}${ang(warna[w])}</span>`).join('')}</div>
      <div class="baris-antara mini"><span class="redup">Hasil jadi</span><b>${ang(r.jadi)} / ${ang(r.target)} pcs${r.cacat ? ` · <span class="warna-habis">${ang(r.cacat)} cacat</span>` : ''}</b></div>
      <div class="batang hijau mt-1"><i style="width:${r.target ? Math.min(100, r.jadi / r.target * 100) : 0}%"></i></div>
      ${keu ? `<div class="baris-antara mini mt-1"><span class="redup">Biaya ${rp((b.bahan || 0) + (b.jahit || 0) + (b.lain || 0))}</span><b>HPP ${b.hpp ? rp(b.hpp) + '/pcs' : '—'}</b></div>` : ''}
      <div class="kumpulan-btn mt-2">
        <button class="btn btn-sekunder btn-kecil" data-bd="${esc(b.no)}">${ic('visibility')} Detail</button>
        ${aktif && ptgs ? `<button class="btn btn-primer btn-kecil" data-bh="${esc(b.no)}">${ic('add_box')} Input hasil</button>` : ''}
        ${aktif && bisa('pengeluaran', 'penuh') ? `<button class="btn btn-sekunder btn-kecil" data-bb="${esc(b.no)}">${ic('receipt')} Biaya</button>` : ''}
        ${aktif && kelola && b.status === 'Rencana' ? `<button class="btn btn-sekunder btn-kecil" data-bs="${esc(b.no)}" data-ke="Berjalan">${ic('play_arrow')} Mulai</button>` : ''}
        ${aktif && kelola && b.status === 'Berjalan' && r.jadi > 0 ? `<button class="btn btn-hijau btn-kecil" data-bs="${esc(b.no)}" data-ke="Selesai">${ic('task_alt')} Selesai</button>` : ''}
        ${aktif && kelola && r.jadi === 0 ? `<button class="btn btn-bahaya btn-kecil" data-bs="${esc(b.no)}" data-ke="Batal">${ic('close')} Batal</button>` : ''}
      </div></div>`;
  }).join('')}</div>`;
  isi.onclick = e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.bd) detailBatch(t.dataset.bd);
    if (t.dataset.bh) formHasil(t.dataset.bh);
    if (t.dataset.bb) formBiayaBatch(t.dataset.bb);
    if (t.dataset.bs) statusBatch(t.dataset.bs, t.dataset.ke, t);
  };
}

function statusBatch(no, ke, btn) {
  const pesan = ke === 'Selesai' ? `Tandai batch <b>${esc(no)}</b> selesai? Biaya & HPP terkunci, HPP rata-rata SKU diperbarui.` : ke === 'Batal' ? `Batalkan batch <b>${esc(no)}</b>?` : `Mulai mengerjakan batch <b>${esc(no)}</b>?`;
  konfirmasi(pesan, { ok: ke === 'Batal' ? 'Batalkan batch' : 'Ya', bahaya: ke === 'Batal' }).then(y => {
    if (!y) return;
    const b = S.produksi[no];
    optimis({
      terapkan: () => { const lama = b.status; b.status = ke; return { kembalikan: () => { b.status = lama; } }; },
      panggil: () => server('ubahStatusBatch', no, ke, 'SB-' + no + '-' + ke),
      pesan: 'Batch ' + no + ' → ' + ke
    }).catch(() => { });
  });
}

function detailBatch(no) {
  const b = S.produksi[no];
  if (!b) { toast('Batch tidak ada di data termuat.', 'galat'); return; }
  const r = ringkasBatch(b), keu = bisa('keuangan');
  const nm = id => (S.pekerja.find(p => p.id === id) || (S.gaji && S.gaji.karyawan.find(k => k.id === id)) || { nama: id }).nama;
  modal({
    judul: 'Batch ' + no, ikon: 'precision_manufacturing', lebar: true,
    isi: `<div class="grid g-4 mb-2"><div class="sub-kartu"><div class="mini redup">Status</div><b>${esc(b.status)}</b></div><div class="sub-kartu"><div class="mini redup">Target</div><b>${ang(r.target)}</b></div><div class="sub-kartu"><div class="mini redup">Jadi</div><b class="warna-aman">${ang(r.jadi)}</b></div><div class="sub-kartu"><div class="mini redup">Cacat</div><b class="warna-habis">${ang(r.cacat)} (${persen(r.jadi + r.cacat ? r.cacat / (r.jadi + r.cacat) : 0)})</b></div></div>
      ${keu ? `<div class="grid g-4 mb-2"><div class="sub-kartu"><div class="mini redup">Bahan</div><b>${rp(b.bahan)}</b></div><div class="sub-kartu"><div class="mini redup">Jahit / upah</div><b>${rp(b.jahit)}</b></div><div class="sub-kartu"><div class="mini redup">Lain-lain</div><b>${rp(b.lain)}</b></div><div class="sub-kartu"><div class="mini redup">HPP per pcs</div><b class="warna-primer">${rp(b.hpp)}</b></div></div>` : ''}
      ${b.cat ? `<p class="kecil mb-2">${esc(b.cat)}</p>` : ''}
      <div class="tabel-wrap mb-2" style="max-height:40vh"><table class="tabel"><thead><tr><th>SKU</th><th>Pesanan</th><th class="n">Target</th><th class="n">Jadi</th><th class="n">Cacat</th></tr></thead><tbody>${b.items.map(i => `<tr><td class="kecil"><span class="baris">${swatch(parseSku(i.sku).w)}${esc(namaSku(i.sku))}</span></td><td class="kecil">${esc(i.ref || '—')}</td><td class="n">${ang(i.target)}</td><td class="n">${ang(i.jadi)}</td><td class="n">${ang(i.cacat)}</td></tr>`).join('')}</tbody></table></div>
      ${b.pekerja.length ? `<h4 class="mb-1">Pekerja</h4><div class="daftar">${b.pekerja.map(p => `<div class="baris-antara kecil sub-kartu"><span>${esc(nm(p.id))} · ${tglPendek(p.tgl)}</span><b>${ang(p.qty)} pcs${keu && p.upah ? ' · ' + rp(p.upah) : ''}</b></div>`).join('')}</div>` : ''}`,
    kaki: `<button class="btn btn-primer" data-tutup>Tutup</button>`
  });
}

function formHasil(no) {
  const b = S.produksi[no], k = kunci();
  const m = modal({
    judul: 'Input hasil ' + no, ikon: 'add_box', lebar: true,
    isi: `<p class="kecil redup mb-2">Isi tambahan hasil hari ini (boleh bertahap). Hasil jadi langsung masuk stok & mengisi pesanan yang menunggu.</p>
      <div class="tabel-wrap" style="max-height:45vh"><table class="tabel"><thead><tr><th>SKU</th><th class="n">Sisa</th><th class="n">+ Jadi</th><th class="n">+ Cacat</th></tr></thead><tbody>
      ${b.items.map(i => { const sisa = Math.max(0, i.target - i.jadi - i.cacat); return `<tr><td class="kecil"><span class="baris">${swatch(parseSku(i.sku).w)}<span>${esc(namaSku(i.sku))}<div class="mini redup">${ang(i.jadi)} jadi · ${ang(i.cacat)} cacat dari ${ang(i.target)}</div></span></span></td><td class="n"><button type="button" class="btn btn-hantu btn-kecil" data-isi="${i.sku}" data-v="${sisa}" title="Isi sisa">${ang(sisa)}</button></td><td class="n"><input class="sel-input" type="number" min="0" inputmode="numeric" data-jadi="${i.sku}" aria-label="Jadi"></td><td class="n"><input class="sel-input" type="number" min="0" inputmode="numeric" data-cacat="${i.sku}" aria-label="Cacat"></td></tr>`; }).join('')}</tbody></table></div>
      <div class="baris-antara mt-2 mb-1"><h4>Pekerja (dasar gaji borongan)</h4><button class="btn btn-sekunder btn-kecil" id="hsTambahP">${ic('person_add')} Tambah pekerja</button></div><div id="hsPekerja" class="daftar"></div>`,
    kaki: `<button class="btn btn-sekunder" data-tutup>Batal</button><button class="btn btn-primer" id="hsOk">${ic('save')} Simpan hasil</button>`
  });
  const tambahP = () => m.el.querySelector('#hsPekerja').insertAdjacentHTML('beforeend', `<div class="baris"><select class="isi-1" data-pk>${S.pekerja.map(p => `<option value="${esc(p.id)}">${esc(p.nama)} · ${esc(p.skema || '')}</option>`).join('')}</select><input type="number" min="0" inputmode="numeric" data-pq placeholder="pcs" style="width:110px"><button class="btn btn-hantu btn-ikon btn-kecil" data-hapus-p aria-label="Hapus">${ic('close')}</button></div>`);
  m.el.querySelector('#hsTambahP').onclick = () => { if (!S.pekerja.length) { toast('Belum ada data karyawan. Tambahkan di menu Penggajian.', 'info'); return; } tambahP(); };
  m.el.addEventListener('click', e => {
    const isiB = e.target.closest('[data-isi]'); if (isiB) m.el.querySelector(`[data-jadi="${isiB.dataset.isi}"]`).value = isiB.dataset.v;
    const h = e.target.closest('[data-hapus-p]'); if (h) h.parentElement.remove();
  });
  m.el.querySelector('#hsOk').onclick = () => {
    const items = b.items.map(i => ({ sku: i.sku, jadi: num(m.el.querySelector(`[data-jadi="${i.sku}"]`).value), cacat: num(m.el.querySelector(`[data-cacat="${i.sku}"]`).value) })).filter(x => x.jadi > 0 || x.cacat > 0);
    if (items.some(x => x.jadi < 0 || x.cacat < 0)) { toast('Jumlah tidak boleh negatif.', 'galat'); return; }
    if (!items.length) { toast('Isi jumlah hasil jadi atau cacat.', 'galat'); return; }
    const pekerja = $$('#hsPekerja .baris', m.el).map(r => ({ id: r.querySelector('[data-pk]').value, qty: num(r.querySelector('[data-pq]').value) })).filter(x => x.qty > 0);
    m.tutup();
    optimis({
      terapkan: () => {
        const snap = JSON.parse(JSON.stringify(b)), sStok = {};
        if (b.status === 'Rencana') b.status = 'Berjalan';
        items.forEach(x => { const it = b.items.find(i => i.sku === x.sku); it.jadi += x.jadi; it.cacat += x.cacat; const s = stokDari(x.sku); sStok[x.sku] = Object.assign({}, s); S.stok[x.sku] = { f: s.f + x.jadi, c: s.c }; });
        return { kembalikan: () => { S.produksi[no] = snap; Object.assign(S.stok, sStok); } };
      },
      panggil: () => server('inputHasil', no, { items: items, pekerja: pekerja }, k),
      pesan: d => `${ang(items.reduce((a, x) => a + x.jadi, 0))} pcs masuk stok${d.dialokasikan && d.dialokasikan.length ? ' · ' + d.dialokasikan.length + ' pesanan terisi otomatis' : ''}.`
    }).catch(() => { });
  };
}

function formBiayaBatch(no) {
  const k = kunci();
  const batas = num(S.set.BATAS_PENGELUARAN_ADMIN);
  const m = modal({
    judul: 'Biaya batch ' + no, ikon: 'receipt',
    isi: `<div class="form-grid"><div class="field"><label for="bkJenis">Jenis biaya</label><select id="bkJenis"><option value="Bahan">Bahan (kain, benang, aksesori)</option><option value="Jahit/Tenaga Kerja">Jahit / CMT / tenaga kerja</option><option value="Lain-lain">Lain-lain (sablon, packing, transport)</option></select></div>
      <div class="field"><label for="bkJml">Jumlah</label><div class="input-rp"><input id="bkJml" inputmode="numeric"></div>${!pemilik() ? `<span class="bantu">Di atas ${rp(batas)} perlu persetujuan Pemilik.</span>` : ''}</div>
      <div class="field"><label for="bkAkun">Dibayar dari akun</label><select id="bkAkun">${S.akun.filter(a => a.aktif).map(a => `<option value="${esc(a.id)}">${esc(a.nama)}</option>`).join('')}</select></div>
      <div class="field"><label for="bkKet">Keterangan</label><input id="bkKet" placeholder="Mis. Kain combed 30s 8 rol"></div>
      <div class="field"><label for="bkBukti">Foto nota (opsional)</label><input type="file" id="bkBukti" accept="image/*,application/pdf"></div></div>`,
    kaki: `<button class="btn btn-sekunder" data-tutup>Batal</button><button class="btn btn-primer" id="bkOk">${ic('save')} Simpan biaya</button>`
  });
  const j = m.el.querySelector('#bkJml'); j.addEventListener('input', () => formatRibuanInput(j));
  m.el.querySelector('#bkOk').onclick = e => {
    if (angkaInput(j) <= 0) return tandaiGalat(j, 'Isi jumlah biaya.');
    const ket = m.el.querySelector('#bkKet');
    if (!ket.value.trim()) return tandaiGalat(ket, 'Isi keterangan.');
    denganTombol(e.currentTarget, async () => {
      const bukti = await bacaBerkas(m.el.querySelector('#bkBukti').files[0]);
      const d = await server('catatKas', { akun: m.el.querySelector('#bkAkun').value, arah: 'Keluar', kategori: m.el.querySelector('#bkJenis').value, jumlah: angkaInput(j), ket: ket.value, batch: no, bukti: bukti }, k);
      terima(d); renderUlang(); m.tutup();
      toast(d.usulan ? d.pesan : 'Biaya tercatat & HPP batch diperbarui.');
      if (d.usulan) muatUlangDiam();
    }).catch(() => { });
  };
}

// ==================================================================
// 18. LAYAR KEUANGAN
// ==================================================================
const DEFINISI_KEU = [['Omzet', 'Total nilai penjualan dari pesanan yang SELESAI'], ['Pemasukan kas', 'Uang yang benar-benar diterima (termasuk DP)'], ['Laba', 'Omzet dikurangi HPP, biaya operasional & gaji non-produksi'], ['Modal', 'Setoran pemilik ke usaha — bukan pendapatan'], ['Saldo kas', 'Posisi uang di seluruh akun kas'], ['Prive', 'Pengambilan pribadi pemilik — tidak mengurangi laba']];

HAL.keuangan = {
  render() {
    const penuh = bisa('keuangan');
    if (!penuh) return htmlPengeluaranSaja();
    const ui = S.ui.keuangan = Object.assign({ tab: 'jurnal' }, S.ui.keuangan || {});
    const total = S.akun.reduce((a, x) => a + (x.saldo || 0), 0);
    const bi = S.tren ? S.tren.bulanIni : null;
    const piutang = Object.values(S.pesanan).filter(o => o.status === 'SELESAI' && o.sisa > 0).reduce((a, o) => a + o.sisa, 0);
    const utang = (S.keu ? S.keu.utang : []).reduce((a, u) => a + (u.status !== 'Lunas' ? u.sisa : 0), 0);
    const ikonAkun = j => j === 'Tunai' ? 'point_of_sale' : j === 'E-wallet' ? 'account_balance_wallet' : 'account_balance';
    return `<div class="judul-hal"><div><span class="label-atas">${ic('lock')} Khusus hak akses Pemilik</span><h1 class="mt-1">${ic('account_balance_wallet', 'warna-primer')}Keuangan & Arus Kas</h1></div>
        <div class="kumpulan-btn"><button class="btn btn-sekunder" id="kuTransfer">${ic('sync_alt')} Transfer</button><button class="btn btn-sekunder" data-hal="laporan">${ic('download')} Ekspor rekap</button><button class="btn btn-primer" id="kuCatat">${ic('add_circle')} Catat kas</button></div></div>
      <div class="grid g-kpi mb-2">${S.akun.filter(a => a.aktif).map((a, i) => `<div class="kartu kpi ${['k-lav', 'k-biru', 'k-hijau', 'k-pink'][i % 4]}"><div class="atas"><span class="ikon-kpi">${ic(ikonAkun(a.jenis))}</span><span class="pill">${esc(a.jenis)}</span></div><div class="lbl">${esc(a.nama)}</div><div class="nilai ${a.saldo < 0 ? 'warna-habis' : ''}">${rpS(a.saldo)}</div></div>`).join('')}
        <div class="kartu kpi k-solid"><div class="atas"><span class="ikon-kpi">${ic('savings')}</span><span class="pill">Real-time</span></div><div class="lbl">TOTAL SALDO KAS</div><div class="nilai">${rpS(total)}</div><div class="ket" style="color:rgba(255,255,255,.85)">${S.akun.length} akun</div></div></div>
      <div class="kartu mb-2"><div class="baris-antara bungkus"><div class="baris">${ic('lightbulb', 'warna-primer')}<b>Indikator bulan ini</b></div><button class="btn btn-hantu btn-kecil" id="kuDef">${ic('help')} Definisi istilah</button></div>
        <div class="baris bungkus mt-1">${bi ? `<span class="pill">Omzet ${rpS(bi.omzet)}</span><span class="pill aman">Laba bersih ${rpS(bi.laba)}</span><span class="pill netral">Modal masuk ${rpS(bi.modal)}</span><span class="pill tipis">Prive ${rpS(bi.prive)} (bukan beban)</span>` : ''}<span class="pill">Kas ${rpS(total)}</span><span class="pill habis">Piutang ${rpS(piutang)}</span><span class="pill netral">Utang ${rpS(utang)}</span></div></div>
      <div class="tab-bar mb-2" id="kuTab">${[['jurnal', 'Buku Kas', 'menu_book'], ['pengeluaran', 'Pengeluaran Harian', 'shopping_cart'], ['utang', 'Utang & Piutang', 'handshake'], ['laba', 'Laba Rugi', 'query_stats'], ['akun', 'Akun Kas', 'account_balance']].map(t => `<button type="button" data-t="${t[0]}" class="${ui.tab === t[0] ? 'aktif' : ''}">${ic(t[2])}${t[1]}</button>`).join('')}</div>
      <div id="kuIsi"></div>`;
  },
  setelah(el) {
    if (!bisa('keuangan')) { ikatPengeluaran(el); return; }
    el.querySelector('#kuTab').onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; S.ui.keuangan.tab = b.dataset.t; render('keuangan'); };
    el.querySelector('#kuCatat').onclick = () => formKas();
    el.querySelector('#kuTransfer').onclick = () => formTransfer();
    el.querySelector('#kuDef').onclick = () => modal({ judul: 'Definisi istilah keuangan', ikon: 'help', isi: `<table class="tabel"><tbody>${DEFINISI_KEU.map(d => `<tr><td><b>${d[0]}</b></td><td>${d[1]}</td></tr>`).join('')}</tbody></table>` });
    const isi = el.querySelector('#kuIsi'), t = S.ui.keuangan.tab;
    if (t === 'jurnal') gambarJurnal(isi);
    else if (t === 'pengeluaran') { isi.innerHTML = htmlFormPengeluaran() + htmlDaftarKeluar(); ikatPengeluaran(isi); }
    else if (t === 'utang') gambarUtang(isi);
    else if (t === 'laba') gambarLaba(isi);
    else gambarAkun(isi);
  }
};

function baris_kas(k, saldo) {
  return `<tr><td class="kecil">${tglJam(k.tgl)}<div class="mini redup">${esc(k.id)}</div></td><td><div class="kecil">${esc(namaAkun(k.akun))}</div><span class="pill ${k.kat === 'Prive' ? 'tipis' : k.kat === 'Modal Masuk' ? 'netral' : k.arah === 'Masuk' ? 'aman' : ''}">${esc(k.kat)}</span></td><td class="kecil">${esc(k.ket)}${k.ref ? `<div class="mini redup">Ref: ${esc(k.ref)}</div>` : ''}${k.bukti ? ` <button class="btn btn-hantu btn-kecil" data-bukti="${esc(k.bukti)}">${ic('image')}</button>` : ''}</td>
    <td class="n warna-aman">${k.arah === 'Masuk' ? '+' + rp(k.jml) : ''}</td><td class="n warna-habis">${k.arah === 'Keluar' ? '−' + rp(k.jml) : ''}</td>${saldo ? `<td class="n"><b>${rp(k.saldo)}</b></td>` : ''}</tr>`;
}
function gambarJurnal(isi) {
  const ui = S.ui.keuangan;
  ui.jf = ui.jf || { dari: '', sampai: '', akun: '', kategori: '', q: '', halaman: 1 };
  const f = ui.jf;
  isi.innerHTML = `<div class="kartu"><div class="form-grid tiga mb-2">
      <div class="field"><label for="jDari">Dari</label><input type="date" id="jDari" value="${esc(f.dari)}"></div>
      <div class="field"><label for="jSampai">Sampai</label><input type="date" id="jSampai" value="${esc(f.sampai)}"></div>
      <div class="field"><label for="jAkun">Akun</label><select id="jAkun"><option value="">Semua akun</option>${S.akun.map(a => `<option value="${esc(a.id)}" ${f.akun === a.id ? 'selected' : ''}>${esc(a.nama)}</option>`).join('')}</select></div>
      <div class="field"><label for="jKat">Kategori</label><select id="jKat"><option value="">Semua</option>${S.kategoriKas.map(k => `<option ${f.kategori === k ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select></div>
      <div class="field"><label for="jQ">Kata kunci</label><input id="jQ" value="${esc(f.q)}" placeholder="keterangan / ref"></div>
      <div class="field" style="justify-content:flex-end"><button class="btn btn-primer" id="jCari">${ic('filter_alt')} Terapkan</button></div></div>
    <div id="jHasil"></div></div>`;
  const hasil = isi.querySelector('#jHasil');
  const lokal = () => {
    const list = (S.keu ? S.keu.jurnal : []).slice(0, 60);
    hasil.innerHTML = `<p class="mini redup mb-1">${ic('bolt')} Menampilkan transaksi terbaru (instan). Terapkan filter untuk saldo berjalan & arsip lengkap.</p>
      <div class="tabel-wrap" style="max-height:60vh"><table class="tabel"><thead><tr><th>Tgl / ID</th><th>Akun & kategori</th><th>Keterangan</th><th class="n">Masuk</th><th class="n">Keluar</th></tr></thead><tbody>${list.map(k => baris_kas(k, false)).join('') || `<tr><td colspan="5"><div class="kosong">Belum ada transaksi.</div></td></tr>`}</tbody></table></div>`;
  };
  const cari = async btn => {
    Object.assign(f, { dari: isi.querySelector('#jDari').value, sampai: isi.querySelector('#jSampai').value, akun: isi.querySelector('#jAkun').value, kategori: isi.querySelector('#jKat').value, q: isi.querySelector('#jQ').value });
    await denganTombol(btn, async () => {
      const d = await server('jurnalKas', f);
      hasil.innerHTML = `<div class="baris bungkus mb-1"><span class="pill aman">Masuk ${rp(d.masuk)}</span><span class="pill habis">Keluar ${rp(d.keluar)}</span><span class="pill netral">${ang(d.total)} transaksi</span></div>
        <div class="tabel-wrap" style="max-height:60vh"><table class="tabel"><thead><tr><th>Tgl / ID</th><th>Akun & kategori</th><th>Keterangan</th><th class="n">Masuk</th><th class="n">Keluar</th><th class="n">Saldo</th></tr></thead><tbody>${d.baris.map(k => baris_kas(k, true)).join('') || `<tr><td colspan="6"><div class="kosong">Tidak ada transaksi.</div></td></tr>`}</tbody></table></div>
        <div class="baris-antara mt-2"><span class="mini redup">Halaman ${d.halaman} dari ${d.jumlahHalaman}</span><div class="kumpulan-btn"><button class="btn btn-sekunder btn-kecil" data-hl="-1" ${d.halaman <= 1 ? 'disabled' : ''}>${ic('chevron_left')}</button><button class="btn btn-sekunder btn-kecil" data-hl="1" ${d.halaman >= d.jumlahHalaman ? 'disabled' : ''}>${ic('chevron_right')}</button></div></div>`;
    }).catch(() => { });
  };
  isi.querySelector('#jCari').onclick = e => { f.halaman = 1; cari(e.currentTarget); };
  hasil.onclick = e => {
    const h = e.target.closest('[data-hl]'); if (h) { f.halaman += num(h.dataset.hl); cari(h); }
    const b = e.target.closest('[data-bukti]'); if (b) pratinjauBerkas(b.dataset.bukti, 'Bukti transaksi');
  };
  if (f.dari || f.sampai || f.akun || f.kategori || f.q) cari(isi.querySelector('#jCari')); else lokal();
}

function htmlFormPengeluaran() {
  const batas = num(S.set.BATAS_PENGELUARAN_ADMIN);
  return `<div class="kartu mb-2"><div class="kartu-kepala"><div><h3>${ic('shopping_cart', 'warna-primer')}Catat pengeluaran harian</h3><p>${pemilik() ? 'Tercatat langsung ke buku kas.' : `Sampai ${rp(batas)} langsung tercatat; di atasnya menjadi usulan untuk Pemilik.`}</p></div></div>
    <div class="form-grid tiga">
      <div class="field"><label for="pgKat">Kategori</label><select id="pgKat">${S.kategoriPengeluaran.map(k => `<option>${esc(k)}</option>`).join('')}</select></div>
      <div class="field"><label for="pgJml">Jumlah</label><div class="input-rp"><input id="pgJml" inputmode="numeric"></div></div>
      <div class="field"><label for="pgAkun">Dari akun</label><select id="pgAkun">${S.akun.filter(a => a.aktif).map(a => `<option value="${esc(a.id)}">${esc(a.nama)}</option>`).join('')}</select></div>
      <div class="field"><label for="pgKet">Keterangan</label><input id="pgKet" placeholder="Mis. Listrik workshop November"></div>
      <div class="field"><label for="pgTgl">Tanggal</label><input type="date" id="pgTgl" value="${isoHari()}" max="${isoHari()}"></div>
      <div class="field"><label for="pgBukti">Foto nota (opsional)</label><input type="file" id="pgBukti" accept="image/*,application/pdf"></div></div>
    <div class="baris mt-2" style="justify-content:flex-end"><button class="btn btn-primer" id="pgSimpan">${ic('save')} Simpan pengeluaran</button></div></div>`;
}
function htmlDaftarKeluar() {
  const list = (S.keu ? S.keu.jurnal : []).filter(k => k.arah === 'Keluar' && S.kategoriPengeluaran.includes(k.kat)).slice(0, 40);
  return `<div class="kartu"><div class="kartu-kepala"><h3>${ic('history', 'warna-primer')}Pengeluaran terbaru</h3></div>${list.length ? `<div class="tabel-wrap"><table class="tabel"><thead><tr><th>Tgl / ID</th><th>Akun & kategori</th><th>Keterangan</th><th class="n">Masuk</th><th class="n">Keluar</th></tr></thead><tbody>${list.map(k => baris_kas(k, false)).join('')}</tbody></table></div>` : '<p class="kecil redup">Belum ada.</p>'}</div>`;
}
function htmlPengeluaranSaja() {
  const saya = S.persetujuan.filter(p => p.jenis === 'PENGELUARAN');
  return `<div class="judul-hal"><div><h1>${ic('shopping_cart', 'warna-primer')}Pengeluaran Harian</h1><p>Pencatatan biaya operasional sehari-hari</p></div></div>${htmlFormPengeluaran()}
    ${saya.length ? `<div class="kartu"><div class="kartu-kepala"><h3>${ic('pending_actions', 'warna-tipis')}Usulan menunggu Pemilik</h3></div><div class="daftar">${saya.map(p => `<div class="item-baris" style="cursor:default"><span class="ikon-bulat tipis">${ic('hourglass_top')}</span><div><b>${esc(p.ringkasan)}</b><div class="mini redup">${tglJam(p.waktu)}</div></div></div>`).join('')}</div></div>` : ''}`;
}
function ikatPengeluaran(el) {
  const j = el.querySelector('#pgJml');
  if (!j) return;
  j.addEventListener('input', () => formatRibuanInput(j));
  const k = { v: kunci() };
  el.querySelector('#pgSimpan').onclick = e => {
    const ket = el.querySelector('#pgKet');
    if (angkaInput(j) <= 0) return tandaiGalat(j, 'Isi jumlah.');
    if (!ket.value.trim()) return tandaiGalat(ket, 'Isi keterangan.');
    denganTombol(e.currentTarget, async () => {
      const bukti = await bacaBerkas(el.querySelector('#pgBukti').files[0]);
      const d = await server('catatKas', { akun: el.querySelector('#pgAkun').value, arah: 'Keluar', kategori: el.querySelector('#pgKat').value, jumlah: angkaInput(j), ket: ket.value, tanggal: el.querySelector('#pgTgl').value, bukti: bukti }, k.v);
      terima(d); k.v = kunci();
      toast(d.usulan ? d.pesan : 'Pengeluaran ' + rp(angkaInput(j)) + ' tercatat.');
      if (d.usulan) await muatUlangDiam();
      render(S.hal);
    }).catch(() => { });
  };
}

function formKas() {
  const k = kunci();
  const opsi = [['Keluar', 'Bahan'], ['Keluar', 'Jahit/Tenaga Kerja'], ['Keluar', 'Operasional'], ['Keluar', 'Lain-lain'], ['Keluar', 'Prive'], ['Masuk', 'Modal Masuk'], ['Masuk', 'Lain-lain']];
  const m = modal({
    judul: 'Catat transaksi kas', ikon: 'add_circle',
    isi: `<div class="form-grid"><div class="field"><label for="ksJenis">Jenis</label><select id="ksJenis">${opsi.map((o, i) => `<option value="${i}">${o[0] === 'Masuk' ? '⬆ Masuk' : '⬇ Keluar'} · ${o[1]}${o[1] === 'Prive' ? ' (pengambilan pribadi)' : o[1] === 'Modal Masuk' ? ' (setoran pemilik)' : o[0] === 'Masuk' ? ' (pendapatan lain)' : ''}</option>`).join('')}</select><span class="bantu">Penjualan, gaji, utang & transfer dicatat otomatis dari modulnya.</span></div>
      <div class="form-grid dua"><div class="field"><label for="ksJml">Jumlah</label><div class="input-rp"><input id="ksJml" inputmode="numeric"></div></div>
      <div class="field"><label for="ksAkun">Akun</label><select id="ksAkun">${S.akun.filter(a => a.aktif).map(a => `<option value="${esc(a.id)}">${esc(a.nama)}</option>`).join('')}</select></div></div>
      <div class="field"><label for="ksKet">Keterangan</label><input id="ksKet"></div>
      <div class="form-grid dua"><div class="field"><label for="ksTgl">Tanggal</label><input type="date" id="ksTgl" value="${isoHari()}"></div><div class="field"><label for="ksBukti">Bukti (opsional)</label><input type="file" id="ksBukti" accept="image/*,application/pdf"></div></div></div>`,
    kaki: `<button class="btn btn-sekunder" data-tutup>Batal</button><button class="btn btn-primer" id="ksOk">${ic('save')} Simpan</button>`
  });
  const j = m.el.querySelector('#ksJml'); j.addEventListener('input', () => formatRibuanInput(j));
  m.el.querySelector('#ksOk').onclick = e => {
    const o = opsi[+m.el.querySelector('#ksJenis').value], ket = m.el.querySelector('#ksKet');
    if (angkaInput(j) <= 0) return tandaiGalat(j, 'Isi jumlah.');
    if (!ket.value.trim()) return tandaiGalat(ket, 'Isi keterangan.');
    denganTombol(e.currentTarget, async () => {
      const bukti = await bacaBerkas(m.el.querySelector('#ksBukti').files[0]);
      const d = await server('catatKas', { akun: m.el.querySelector('#ksAkun').value, arah: o[0], kategori: o[1], jumlah: angkaInput(j), ket: ket.value, tanggal: m.el.querySelector('#ksTgl').value, bukti: bukti }, k);
      terima(d); m.tutup(); render(S.hal); toast('Transaksi kas tersimpan.');
    }).catch(() => { });
  };
}
function formTransfer() {
  const k = kunci();
  const op = S.akun.filter(a => a.aktif).map(a => `<option value="${esc(a.id)}">${esc(a.nama)} (${rpS(a.saldo)})</option>`).join('');
  const m = modal({
    judul: 'Transfer antar akun', ikon: 'sync_alt',
    isi: `<div class="form-grid"><div class="form-grid dua"><div class="field"><label for="tfDari">Dari</label><select id="tfDari">${op}</select></div><div class="field"><label for="tfKe">Ke</label><select id="tfKe">${op}</select></div></div>
      <div class="field"><label for="tfJml">Jumlah</label><div class="input-rp"><input id="tfJml" inputmode="numeric"></div></div><div class="field"><label for="tfKet">Keterangan</label><input id="tfKet" placeholder="Mis. setor tunai ke bank"></div>
      <p class="mini redup">Transfer tidak dihitung sebagai pemasukan maupun pengeluaran.</p></div>`,
    kaki: `<button class="btn btn-sekunder" data-tutup>Batal</button><button class="btn btn-primer" id="tfOk">${ic('sync_alt')} Transfer</button>`
  });
  if (S.akun.length > 1) m.el.querySelector('#tfKe').selectedIndex = 1;
  const j = m.el.querySelector('#tfJml'); j.addEventListener('input', () => formatRibuanInput(j));
  m.el.querySelector('#tfOk').onclick = e => {
    if (angkaInput(j) <= 0) return tandaiGalat(j, 'Isi jumlah.');
    denganTombol(e.currentTarget, async () => {
      const d = await server('transferAkun', { dari: m.el.querySelector('#tfDari').value, ke: m.el.querySelector('#tfKe').value, jumlah: angkaInput(j), ket: m.el.querySelector('#tfKet').value }, k);
      terima(d); m.tutup(); render(S.hal); toast('Transfer tercatat.');
    }).catch(() => { });
  };
}

function gambarUtang(isi) {
  const ut = S.keu ? S.keu.utang : [];
  const pi = Object.values(S.pesanan).filter(o => o.status !== 'BATAL' && o.sisa > 0).sort((a, b) => (a.tglSelesai || a.tgl || '').localeCompare(b.tglSelesai || b.tgl || ''));
  isi.innerHTML = `<div class="grid g-2">
    <div class="kartu"><div class="kartu-kepala"><div><h3>${ic('request_quote', 'warna-habis')}Piutang pelanggan</h3><p>Otomatis dari sisa bayar pesanan</p></div><span class="pill habis">${rp(pi.filter(o => o.status === 'SELESAI').reduce((a, o) => a + o.sisa, 0))}</span></div>
      ${pi.length ? `<div class="daftar">${pi.map(o => { const umur = o.tglSelesai ? -selisihHari(o.tglSelesai) : null; const p = S.pelanggan[o.pel] || {}; return `<div class="item-baris" style="cursor:default"><div class="isi-1"><b>${esc(namaPel(o.pel))}</b><div class="mini redup">${esc(o.no)} · ${o.status === 'SELESAI' ? 'selesai ' + umur + ' hari lalu' : 'pesanan ' + o.status.toLowerCase()}</div></div><div class="kanan"><b class="tabnum warna-habis">${rp(o.sisa)}</b><div class="baris">${p.hp ? `<a class="btn btn-hantu btn-kecil" href="${esc(linkWa(o))}" target="_blank" rel="noopener">${ic('chat')} WA</a>` : ''}<button class="btn btn-hantu btn-kecil" data-aksi="lihat-pesanan" data-no="${esc(o.no)}">Buka</button></div></div></div>`; }).join('')}</div>` : `<div class="kosong">${ic('task_alt')}Tidak ada piutang.</div>`}</div>
    <div class="kartu"><div class="kartu-kepala"><div><h3>${ic('handshake', 'warna-primer')}Utang usaha</h3><p>Ke supplier / pihak lain</p></div><button class="btn btn-primer btn-kecil" id="utBaru">${ic('add')} Utang</button></div>
      ${ut.length ? `<div class="daftar">${ut.slice().sort((a, b) => (a.status === 'Lunas') - (b.status === 'Lunas') || (a.jt || '').localeCompare(b.jt || '')).map(u => `<div class="item-baris" style="cursor:default"><div class="isi-1"><b>${esc(u.pihak)}</b><div class="mini redup">${esc(u.ket || '')} · jatuh tempo ${tgl(u.jt)}</div><div class="batang mt-1"><i style="width:${u.total ? u.dibayar / u.total * 100 : 0}%"></i></div></div><div class="kanan"><b class="tabnum">${rp(u.sisa)}</b><div class="mini redup">dari ${rp(u.total)}</div>${u.status !== 'Lunas' ? `<button class="btn btn-sekunder btn-kecil mt-1" data-ut="${esc(u.id)}">Bayar</button>` : '<span class="pill aman">Lunas</span>'}</div></div>`).join('')}</div>` : `<div class="kosong">${ic('handshake')}Belum ada utang.</div>`}</div></div>`;
  isi.querySelector('#utBaru').onclick = () => {
    const k = kunci();
    const m = modal({
      judul: 'Catat utang', ikon: 'handshake',
      isi: `<div class="form-grid"><div class="field"><label for="uPihak">Pihak / supplier</label><input id="uPihak"></div><div class="form-grid dua"><div class="field"><label for="uTotal">Total utang</label><div class="input-rp"><input id="uTotal" inputmode="numeric"></div></div><div class="field"><label for="uJt">Jatuh tempo</label><input type="date" id="uJt"></div></div><div class="field"><label for="uKet">Keterangan</label><input id="uKet"></div></div>`,
      kaki: `<button class="btn btn-sekunder" data-tutup>Batal</button><button class="btn btn-primer" id="uOk">${ic('save')} Simpan</button>`
    });
    const t = m.el.querySelector('#uTotal'); t.addEventListener('input', () => formatRibuanInput(t));
    m.el.querySelector('#uOk').onclick = e => {
      if (!m.el.querySelector('#uPihak').value.trim()) return tandaiGalat(m.el.querySelector('#uPihak'), 'Isi nama pihak.');
      if (angkaInput(t) <= 0) return tandaiGalat(t, 'Isi total.');
      denganTombol(e.currentTarget, async () => { const d = await server('simpanUtang', { pihak: m.el.querySelector('#uPihak').value, total: angkaInput(t), jt: m.el.querySelector('#uJt').value, ket: m.el.querySelector('#uKet').value }, k); terima(d); m.tutup(); render(S.hal); toast('Utang tercatat.'); }).catch(() => { });
    };
  };
  isi.addEventListener('click', e => {
    const b = e.target.closest('[data-ut]'); if (!b) return;
    const u = ut.find(x => x.id === b.dataset.ut), k = kunci();
    const m = modal({
      judul: 'Bayar utang ' + u.pihak, ikon: 'payments',
      isi: `<div class="form-grid"><div class="sub-kartu baris-antara"><span>Sisa</span><b>${rp(u.sisa)}</b></div><div class="field"><label for="buJml">Jumlah</label><div class="input-rp"><input id="buJml" inputmode="numeric" value="${u.sisa.toLocaleString('id-ID')}"></div></div><div class="field"><label for="buAkun">Dari akun</label><select id="buAkun">${S.akun.filter(a => a.aktif).map(a => `<option value="${esc(a.id)}">${esc(a.nama)}</option>`).join('')}</select></div></div>`,
      kaki: `<button class="btn btn-sekunder" data-tutup>Batal</button><button class="btn btn-primer" id="buOk">${ic('check')} Bayar</button>`
    });
    const j = m.el.querySelector('#buJml'); j.addEventListener('input', () => formatRibuanInput(j));
    m.el.querySelector('#buOk').onclick = ev => {
      if (angkaInput(j) <= 0 || angkaInput(j) > u.sisa) return tandaiGalat(j, 'Jumlah 1 s.d. ' + rp(u.sisa) + '.');
      denganTombol(ev.currentTarget, async () => { const d = await server('bayarUtang', u.id, { jumlah: angkaInput(j), akun: m.el.querySelector('#buAkun').value }, k); terima(d); m.tutup(); render(S.hal); toast('Pembayaran utang tercatat.'); }).catch(() => { });
    };
  });
}

function gambarLaba(isi) {
  isi.innerHTML = `<div class="kartu">${htmlPeriode('lb')}<div id="lbHasil" class="mt-2"></div></div>`;
  ikatPeriode(isi, 'lb', (dari, sampai, btn) => muatLaporan('laba', dari, sampai, isi.querySelector('#lbHasil'), btn));
}

function gambarAkun(isi) {
  isi.innerHTML = `<div class="kartu"><div class="kartu-kepala"><div><h3>${ic('account_balance', 'warna-primer')}Akun kas</h3><p>Saldo = saldo awal + seluruh mutasi kas</p></div><button class="btn btn-primer btn-kecil" id="akBaru">${ic('add')} Akun</button></div>
    <div class="tabel-wrap"><table class="tabel"><thead><tr><th>ID</th><th>Nama</th><th>Jenis</th><th class="n">Saldo awal</th><th class="n">Saldo kini</th><th>Status</th><th></th></tr></thead><tbody>
    ${S.akun.map(a => `<tr><td class="kecil">${esc(a.id)}</td><td><b>${esc(a.nama)}</b></td><td>${esc(a.jenis)}</td><td class="n">${rp(a.saldoAwal)}</td><td class="n"><b>${rp(a.saldo)}</b></td><td>${a.aktif ? '<span class="pill aman">Aktif</span>' : '<span class="pill netral">Nonaktif</span>'}</td><td><button class="btn btn-hantu btn-kecil" data-ak="${esc(a.id)}">${ic('edit')} Ubah</button></td></tr>`).join('')}</tbody></table></div></div>`;
  const form = a => {
    a = a || { aktif: true, jenis: 'Bank' };
    const k = kunci();
    const m = modal({
      judul: a.id ? 'Ubah akun' : 'Akun baru', ikon: 'account_balance',
      isi: `<div class="form-grid">${a.id ? '' : `<div class="field"><label for="akId">ID singkat (opsional)</label><input id="akId" placeholder="BCA" maxlength="20"></div>`}<div class="field"><label for="akNama">Nama akun</label><input id="akNama" value="${esc(a.nama || '')}" placeholder="Bank BCA Operasional"></div>
        <div class="form-grid dua"><div class="field"><label for="akJenis">Jenis</label><select id="akJenis">${['Tunai', 'Bank', 'E-wallet'].map(j => `<option ${a.jenis === j ? 'selected' : ''}>${j}</option>`).join('')}</select></div><div class="field"><label for="akAwal">Saldo awal</label><div class="input-rp"><input id="akAwal" inputmode="numeric" value="${num(a.saldoAwal).toLocaleString('id-ID')}"></div></div></div>
        ${a.id ? `<label class="cek-baris"><input type="checkbox" id="akAktif" ${a.aktif ? 'checked' : ''}> Akun aktif</label>` : ''}</div>`,
      kaki: `<button class="btn btn-sekunder" data-tutup>Batal</button><button class="btn btn-primer" id="akOk">${ic('save')} Simpan</button>`
    });
    const aw = m.el.querySelector('#akAwal'); aw.addEventListener('input', () => formatRibuanInput(aw));
    m.el.querySelector('#akOk').onclick = e => {
      const nama = m.el.querySelector('#akNama');
      if (!nama.value.trim()) return tandaiGalat(nama, 'Isi nama akun.');
      denganTombol(e.currentTarget, async () => {
        const d = await server('simpanAkun', { id: a.id || (m.el.querySelector('#akId') || {}).value, nama: nama.value, jenis: m.el.querySelector('#akJenis').value, saldoAwal: angkaInput(aw), aktif: a.id ? m.el.querySelector('#akAktif').checked : true }, k);
        terima(d); m.tutup(); render(S.hal); toast('Akun tersimpan.');
      }).catch(() => { });
    };
  };
  isi.querySelector('#akBaru').onclick = () => form();
  isi.onclick = e => { const b = e.target.closest('[data-ak]'); if (b) form(S.akun.find(a => a.id === b.dataset.ak)); };
}


// ==================================================================
// 19. LAYAR PENGGAJIAN
// ==================================================================
const SKEMA_GAJI = ['Bulanan', 'Harian', 'Borongan'];
const namaKar = id => ((S.gaji && S.gaji.karyawan.find(k => k.id === id)) || { nama: id }).nama;

HAL.penggajian = {
  render() {
    const ui = S.ui.penggajian = Object.assign({ tab: 'slip', periode: isoHari().slice(0, 7) }, S.ui.penggajian || {});
    const G = S.gaji || { karyawan: [], slip: [], kasbon: [] };
    const slip = G.slip.filter(s => s.periode === ui.periode);
    return `<div class="judul-hal"><div><span class="label-atas">${ic('lock')} Data gaji hanya untuk Pemilik</span><h1 class="mt-1">${ic('payments', 'warna-primer')}Penggajian</h1></div></div>
      <div class="grid g-kpi mb-2">
        <div class="kartu kpi k-lav padat"><div class="lbl">Karyawan aktif</div><div class="nilai">${G.karyawan.filter(k => k.aktif).length}</div></div>
        <div class="kartu kpi k-biru padat"><div class="lbl">Total gaji bersih ${esc(ui.periode)}</div><div class="nilai">${rpS(slip.reduce((a, s) => a + s.bersih, 0))}</div></div>
        <div class="kartu kpi k-hijau padat"><div class="lbl">Sudah dibayar</div><div class="nilai">${slip.filter(s => s.status === 'Dibayar').length} <small>/ ${slip.length} slip</small></div></div>
        <div class="kartu kpi k-pink padat"><div class="lbl">Sisa kasbon</div><div class="nilai">${rpS(G.kasbon.reduce((a, k) => a + k.sisa, 0))}</div></div></div>
      <div class="tab-bar mb-2" id="pgTab">${[['slip', 'Slip Gaji', 'receipt_long'], ['karyawan', 'Karyawan', 'badge'], ['kasbon', 'Kasbon', 'credit_card']].map(t => `<button type="button" data-t="${t[0]}" class="${ui.tab === t[0] ? 'aktif' : ''}">${ic(t[2])}${t[1]}</button>`).join('')}</div>
      <div id="pgIsi"></div>`;
  },
  setelah(el) {
    el.querySelector('#pgTab').onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; S.ui.penggajian.tab = b.dataset.t; render('penggajian'); };
    const isi = el.querySelector('#pgIsi'), t = S.ui.penggajian.tab;
    if (t === 'slip') gambarSlip(isi); else if (t === 'karyawan') gambarKaryawan(isi); else gambarKasbon(isi);
  }
};

function gambarSlip(isi) {
  const ui = S.ui.penggajian, G = S.gaji;
  const slip = G.slip.filter(s => s.periode === ui.periode);
  const label = { Draf: 'netral', Disetujui: 'tipis', Dibayar: 'aman' };
  isi.innerHTML = `<div class="kartu"><div class="baris-antara bungkus mb-2"><div class="baris"><div class="field"><label for="pgPer">Periode</label><input type="month" id="pgPer" value="${esc(ui.periode)}"></div></div>
      <div class="kumpulan-btn" style="align-self:flex-end"><button class="btn btn-sekunder" id="pgDraf">${ic('autorenew')} Buat draf otomatis</button><button class="btn btn-sekunder" id="pgSetuju">${ic('approval')} Setujui terpilih</button><button class="btn btn-primer" id="pgBayar">${ic('payments')} Bayar terpilih</button></div></div>
    <p class="mini redup mb-2">Alur: Draf → Disetujui Pemilik → Dibayar (kas keluar otomatis, kasbon terpotong, slip terkunci). Upah borongan ditarik otomatis dari input hasil produksi.</p>
    ${slip.length ? `<div class="tabel-wrap"><table class="tabel"><thead><tr><th><input type="checkbox" id="pgSemua" aria-label="Pilih semua"></th><th>Karyawan</th><th>Rincian</th><th class="n">Pendapatan</th><th class="n">Potongan</th><th class="n">Bersih</th><th>Status</th><th></th></tr></thead><tbody>
      ${slip.map(s => { const k = G.karyawan.find(x => x.id === s.kar) || {}; return `<tr><td><input type="checkbox" data-sl="${esc(s.id)}" ${s.status === 'Dibayar' ? 'disabled' : ''} aria-label="Pilih slip"></td><td><b>${esc(k.nama || s.kar)}</b><div class="mini redup">${esc(k.bagian || '')} · ${esc(k.skema || '')}</div></td><td class="mini">${s.komponen.map(c => `${esc(c.jenis)}${c.ket ? ' (' + esc(c.ket) + ')' : ''}`).join('<br>')}</td><td class="n">${rp(s.pendapatan)}</td><td class="n warna-habis">${s.potongan ? '−' + rp(s.potongan) : '—'}</td><td class="n"><b>${rp(s.bersih)}</b></td><td><span class="pill ${label[s.status]}">${esc(s.status)}</span></td>
        <td><div class="baris">${s.status === 'Draf' ? `<button class="btn btn-hantu btn-ikon btn-kecil" data-ubah="${esc(s.id)}" aria-label="Ubah">${ic('edit')}</button><button class="btn btn-hantu btn-ikon btn-kecil" data-hapus="${esc(s.id)}" aria-label="Hapus">${ic('delete')}</button>` : ''}<button class="btn btn-hantu btn-ikon btn-kecil" data-cetak="${esc(s.id)}" aria-label="Cetak slip">${ic('print')}</button><button class="btn btn-hantu btn-ikon btn-kecil" data-pdf="${esc(s.id)}" aria-label="Slip PDF">${ic('picture_as_pdf')}</button></div></td></tr>`; }).join('')}
      </tbody><tfoot><tr><td colspan="3">Total ${slip.length} slip</td><td class="n">${rp(slip.reduce((a, s) => a + s.pendapatan, 0))}</td><td class="n">${rp(slip.reduce((a, s) => a + s.potongan, 0))}</td><td class="n">${rp(slip.reduce((a, s) => a + s.bersih, 0))}</td><td colspan="2"></td></tr></tfoot></table></div>` : `<div class="kosong">${ic('receipt_long')}Belum ada slip untuk periode ini. Tekan <b>Buat draf otomatis</b>.</div>`}</div>`;
  isi.querySelector('#pgPer').onchange = e => { ui.periode = e.target.value || isoHari().slice(0, 7); render('penggajian'); };
  const dipilih = () => $$('[data-sl]', isi).filter(c => c.checked).map(c => c.dataset.sl);
  const sm = isi.querySelector('#pgSemua'); if (sm) sm.onchange = e => $$('[data-sl]:not(:disabled)', isi).forEach(c => { c.checked = e.target.checked; });
  isi.querySelector('#pgDraf').onclick = e => denganTombol(e.currentTarget, async () => { const d = await server('buatDraftGaji', ui.periode, kunci()); terima(d); render('penggajian'); toast(d.pesan); }).catch(() => { });
  isi.querySelector('#pgSetuju').onclick = e => { const ids = dipilih().filter(id => (G.slip.find(s => s.id === id) || {}).status === 'Draf'); if (!ids.length) { toast('Pilih slip berstatus Draf.', 'info'); return; } denganTombol(e.currentTarget, async () => { const d = await server('setujuiSlip', ids, kunci()); terima(d); render('penggajian'); toast(ids.length + ' slip disetujui.'); }).catch(() => { }); };
  isi.querySelector('#pgBayar').onclick = () => {
    const ids = dipilih().filter(id => (G.slip.find(s => s.id === id) || {}).status === 'Disetujui');
    if (!ids.length) { toast('Pilih slip berstatus Disetujui.', 'info'); return; }
    const tot = ids.reduce((a, id) => a + G.slip.find(s => s.id === id).bersih, 0), k = kunci();
    const m = modal({
      judul: 'Bayar ' + ids.length + ' slip', ikon: 'payments',
      isi: `<div class="sub-kartu baris-antara mb-2"><span>Total dibayar</span><b style="font-size:20px">${rp(tot)}</b></div><div class="form-grid dua"><div class="field"><label for="bsAkun">Dari akun</label><select id="bsAkun">${S.akun.filter(a => a.aktif).map(a => `<option value="${esc(a.id)}">${esc(a.nama)} (${rpS(a.saldo)})</option>`).join('')}</select></div><div class="field"><label for="bsTgl">Tanggal</label><input type="date" id="bsTgl" value="${isoHari()}"></div></div>`,
      kaki: `<button class="btn btn-sekunder" data-tutup>Batal</button><button class="btn btn-primer" id="bsOk">${ic('check')} Bayar & kunci</button>`
    });
    m.el.querySelector('#bsOk').onclick = e => denganTombol(e.currentTarget, async () => { const d = await server('bayarSlip', ids, m.el.querySelector('#bsAkun').value, m.el.querySelector('#bsTgl').value, k); terima(d); m.tutup(); render('penggajian'); toast('Gaji dibayar: ' + rp(tot)); }).catch(() => { });
  };
  isi.querySelector('.tabel-wrap') && isi.querySelector('.tabel-wrap').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.ubah) editSlip(b.dataset.ubah);
    if (b.dataset.hapus) konfirmasi('Hapus draf slip ini?', { bahaya: true, ok: 'Hapus' }).then(y => { if (y) denganTombol(b, async () => { const d = await server('hapusSlipDraf', b.dataset.hapus, kunci()); terima(d); render('penggajian'); }).catch(() => { }); });
    if (b.dataset.cetak) cetakHtml(htmlSlip(G.slip.find(s => s.id === b.dataset.cetak)), 'Slip gaji');
    if (b.dataset.pdf) denganTombol(b, async () => { const d = await server('slipPdf', b.dataset.pdf); unduhBase64(d.base64, d.nama, 'application/pdf'); toast('Slip PDF diunduh & disimpan di Drive.'); }).catch(() => { });
  });
}
function htmlSlip(s) {
  const k = S.gaji.karyawan.find(x => x.id === s.kar) || {};
  return `<h1>${esc(S.set.NAMA_USAHA || '')}</h1><div>SLIP GAJI — Periode ${esc(s.periode)}</div><p><b>${esc(k.nama || '')}</b> · ${esc(k.bagian || '')} · ${esc(k.skema || '')}${k.rek ? ' · Rek ' + esc(k.rek) : ''}</p>
    <table><thead><tr><th>Komponen</th><th>Keterangan</th><th class="n">Jumlah</th></tr></thead><tbody>${s.komponen.map(c => `<tr><td>${esc(c.jenis)}</td><td>${esc(c.ket)}</td><td class="n">${['Kasbon', 'Potongan'].includes(c.jenis) ? '−' : ''}${rp(c.jml)}</td></tr>`).join('')}
    <tr><td colspan="2"><b>Pendapatan</b></td><td class="n">${rp(s.pendapatan)}</td></tr><tr><td colspan="2"><b>Potongan</b></td><td class="n">−${rp(s.potongan)}</td></tr><tr><td colspan="2"><b>GAJI BERSIH</b></td><td class="n"><b>${rp(s.bersih)}</b></td></tr></tbody></table>
    <p class="kecil">Status: ${esc(s.status)}${s.tglBayar ? ' · dibayar ' + tgl(s.tglBayar) : ''}</p>`;
}
function editSlip(id) {
  const s = S.gaji.slip.find(x => x.id === id), k = S.gaji.karyawan.find(x => x.id === s.kar) || {};
  const komp = s.komponen.map(c => Object.assign({}, c));
  const jenis = ['Pokok', 'Harian', 'Borongan', 'Uang Makan', 'Lembur', 'Bonus', 'Kasbon', 'Potongan'];
  const kk = kunci();
  const m = modal({
    judul: 'Ubah slip — ' + (k.nama || ''), ikon: 'edit', lebar: true,
    isi: `${k.skema === 'Harian' ? `<div class="sub-kartu baris bungkus mb-2"><label for="esHari"><b>Hari hadir</b></label><input id="esHari" type="number" min="0" style="width:100px"><span class="mini redup">× tarif ${rp(k.tarif)}${k.makan ? ' + uang makan ' + rp(k.makan) + '/hari' : ''}</span><button class="btn btn-sekunder btn-kecil" id="esHitung">Hitung</button></div>` : ''}
      <div id="esBaris" class="daftar"></div><button class="btn btn-sekunder btn-kecil mt-1" id="esTambah">${ic('add')} Komponen</button>
      <div class="sub-kartu baris-antara mt-2"><span>Gaji bersih</span><b id="esBersih" style="font-size:20px"></b></div>`,
    kaki: `<button class="btn btn-sekunder" data-tutup>Batal</button><button class="btn btn-primer" id="esOk">${ic('save')} Simpan</button>`
  });
  const gambar = () => {
    m.el.querySelector('#esBaris').innerHTML = komp.map((c, i) => `<div class="baris" data-i="${i}"><select data-f="jenis" style="max-width:150px">${jenis.map(j => `<option ${c.jenis === j ? 'selected' : ''}>${j}</option>`).join('')}</select><input data-f="ket" value="${esc(c.ket)}" placeholder="Keterangan" class="isi-1"><div class="input-rp" style="max-width:160px"><input data-f="jml" inputmode="numeric" value="${num(c.jml).toLocaleString('id-ID')}"></div><button class="btn btn-hantu btn-ikon btn-kecil" data-del aria-label="Hapus">${ic('close')}</button></div>`).join('');
    hitung();
  };
  const hitung = () => { let p = 0, q = 0; komp.forEach(c => { if (['Kasbon', 'Potongan'].includes(c.jenis)) q += num(c.jml); else p += num(c.jml); }); m.el.querySelector('#esBersih').textContent = rp(p - q); };
  gambar();
  m.el.querySelector('#esBaris').addEventListener('input', e => { const r = e.target.closest('[data-i]'); if (!r) return; const c = komp[+r.dataset.i]; if (e.target.dataset.f === 'jml') { formatRibuanInput(e.target); c.jml = angkaInput(e.target); } else c[e.target.dataset.f] = e.target.value; hitung(); });
  m.el.querySelector('#esBaris').addEventListener('change', e => { const r = e.target.closest('[data-i]'); if (r && e.target.dataset.f === 'jenis') { komp[+r.dataset.i].jenis = e.target.value; hitung(); } });
  m.el.querySelector('#esBaris').addEventListener('click', e => { const r = e.target.closest('[data-del]'); if (r) { komp.splice(+r.closest('[data-i]').dataset.i, 1); gambar(); } });
  m.el.querySelector('#esTambah').onclick = () => { komp.push({ jenis: 'Bonus', ket: '', jml: 0 }); gambar(); };
  const h = m.el.querySelector('#esHitung');
  if (h) h.onclick = () => {
    const hari = num(m.el.querySelector('#esHari').value);
    const set = (j, v, ket) => { const c = komp.find(x => x.jenis === j); if (c) { c.jml = v; c.ket = ket; } else komp.push({ jenis: j, jml: v, ket: ket }); };
    set('Harian', hari * k.tarif, hari + ' hari × ' + rp(k.tarif));
    if (k.makan) set('Uang Makan', hari * k.makan, hari + ' hari × ' + rp(k.makan));
    gambar();
  };
  m.el.querySelector('#esOk').onclick = e => denganTombol(e.currentTarget, async () => { const d = await server('ubahSlip', id, komp, kk); terima(d); m.tutup(); render('penggajian'); toast('Slip diperbarui.'); }).catch(() => { });
}

function gambarKaryawan(isi) {
  const G = S.gaji;
  isi.innerHTML = `<div class="kartu"><div class="kartu-kepala"><h3>${ic('badge', 'warna-primer')}Data karyawan</h3><button class="btn btn-primer btn-kecil" id="krBaru">${ic('person_add')} Karyawan</button></div>
    ${G.karyawan.length ? `<div class="tabel-wrap"><table class="tabel"><thead><tr><th>Nama</th><th>Bagian</th><th>Skema</th><th class="n">Tarif</th><th>Rekening</th><th>Status</th><th></th></tr></thead><tbody>${G.karyawan.map(k => `<tr><td><b>${esc(k.nama)}</b><div class="mini redup">${esc(k.hp)}</div></td><td>${esc(k.bagian)}</td><td>${esc(k.skema)}</td><td class="n">${rp(k.tarif)}<span class="mini redup">${k.skema === 'Borongan' ? '/pcs' : k.skema === 'Harian' ? '/hari' : '/bln'}</span></td><td class="kecil">${esc(k.rek)}</td><td>${k.aktif ? '<span class="pill aman">Aktif</span>' : '<span class="pill netral">Nonaktif</span>'}</td><td><button class="btn btn-hantu btn-kecil" data-kr="${esc(k.id)}">${ic('edit')} Ubah</button></td></tr>`).join('')}</tbody></table></div>` : `<div class="kosong">${ic('badge')}Belum ada karyawan.</div>`}</div>`;
  const form = k => {
    k = k || { skema: 'Borongan', bagian: 'Produksi', aktif: true };
    const kk = kunci();
    const m = modal({
      judul: k.id ? 'Ubah karyawan' : 'Karyawan baru', ikon: 'badge',
      isi: `<div class="form-grid"><div class="field"><label for="kNama">Nama</label><input id="kNama" value="${esc(k.nama || '')}"></div>
        <div class="form-grid dua"><div class="field"><label for="kBag">Bagian</label><input id="kBag" list="kBagList" value="${esc(k.bagian || '')}"><datalist id="kBagList"><option>Produksi</option><option>Admin</option><option>Gudang</option><option>Sablon</option></datalist><span class="bantu">Bagian "Produksi" → upah dihitung sebagai HPP, bukan beban.</span></div>
        <div class="field"><label for="kSkema">Skema gaji</label><select id="kSkema">${SKEMA_GAJI.map(s => `<option ${k.skema === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div></div>
        <div class="form-grid dua"><div class="field"><label for="kTarif">Tarif <span id="kSat" class="redup"></span></label><div class="input-rp"><input id="kTarif" inputmode="numeric" value="${num(k.tarif).toLocaleString('id-ID')}"></div></div>
        <div class="field"><label for="kMakan">Uang makan / hari</label><div class="input-rp"><input id="kMakan" inputmode="numeric" value="${num(k.makan).toLocaleString('id-ID')}"></div></div></div>
        <div class="form-grid dua"><div class="field"><label for="kRek">Rekening</label><input id="kRek" value="${esc(k.rek || '')}"></div><div class="field"><label for="kHp">No HP</label><input id="kHp" inputmode="tel" value="${esc(k.hp || '')}"></div></div>
        ${k.id ? `<label class="cek-baris"><input type="checkbox" id="kAktif" ${k.aktif ? 'checked' : ''}> Aktif</label>` : ''}</div>`,
      kaki: `<button class="btn btn-sekunder" data-tutup>Batal</button><button class="btn btn-primer" id="kOk">${ic('save')} Simpan</button>`
    });
    ['#kTarif', '#kMakan'].forEach(s => { const x = m.el.querySelector(s); x.addEventListener('input', () => formatRibuanInput(x)); });
    const sat = () => { m.el.querySelector('#kSat').textContent = { Bulanan: '(per bulan)', Harian: '(per hari)', Borongan: '(per pcs)' }[m.el.querySelector('#kSkema').value]; };
    m.el.querySelector('#kSkema').onchange = sat; sat();
    m.el.querySelector('#kOk').onclick = e => {
      if (!m.el.querySelector('#kNama').value.trim()) return tandaiGalat(m.el.querySelector('#kNama'), 'Isi nama.');
      denganTombol(e.currentTarget, async () => {
        const d = await server('simpanKaryawan', { id: k.id, nama: m.el.querySelector('#kNama').value, bagian: m.el.querySelector('#kBag').value, skema: m.el.querySelector('#kSkema').value, tarif: angkaInput(m.el.querySelector('#kTarif')), makan: angkaInput(m.el.querySelector('#kMakan')), rek: m.el.querySelector('#kRek').value, hp: m.el.querySelector('#kHp').value, aktif: k.id ? m.el.querySelector('#kAktif').checked : true }, kk);
        terima(d); S.pekerja = S.gaji.karyawan.filter(x => x.aktif).map(x => ({ id: x.id, nama: x.nama, bagian: x.bagian, skema: x.skema })); m.tutup(); render('penggajian'); toast('Karyawan tersimpan.');
      }).catch(() => { });
    };
  };
  isi.querySelector('#krBaru').onclick = () => form();
  isi.onclick = e => { const b = e.target.closest('[data-kr]'); if (b) form(G.karyawan.find(k => k.id === b.dataset.kr)); };
}

function gambarKasbon(isi) {
  const G = S.gaji;
  isi.innerHTML = `<div class="kartu"><div class="kartu-kepala"><div><h3>${ic('credit_card', 'warna-primer')}Kasbon karyawan</h3><p>Dipotong otomatis dari gaji sesuai cicilan</p></div><button class="btn btn-primer btn-kecil" id="kbBaru">${ic('add')} Kasbon</button></div>
    ${G.kasbon.length ? `<div class="tabel-wrap"><table class="tabel"><thead><tr><th>Tanggal</th><th>Karyawan</th><th>Keterangan</th><th class="n">Jumlah</th><th class="n">Cicilan</th><th class="n">Sisa</th></tr></thead><tbody>${G.kasbon.slice().sort((a, b) => (b.tgl || '').localeCompare(a.tgl || '')).map(k => `<tr><td class="kecil">${tgl(k.tgl)}</td><td>${esc(namaKar(k.kar))}</td><td class="kecil">${esc(k.ket)}</td><td class="n">${rp(k.jml)}</td><td class="n">${rp(k.cicilan)}</td><td class="n"><b class="${k.sisa ? 'warna-habis' : 'warna-aman'}">${rp(k.sisa)}</b></td></tr>`).join('')}</tbody></table></div>` : `<div class="kosong">${ic('credit_card')}Belum ada kasbon.</div>`}</div>`;
  isi.querySelector('#kbBaru').onclick = () => {
    const kk = kunci();
    const m = modal({
      judul: 'Kasbon baru', ikon: 'credit_card',
      isi: `<div class="form-grid"><div class="field"><label for="kbKar">Karyawan</label><select id="kbKar">${G.karyawan.filter(k => k.aktif).map(k => `<option value="${esc(k.id)}">${esc(k.nama)}</option>`).join('')}</select></div>
        <div class="form-grid dua"><div class="field"><label for="kbJml">Jumlah</label><div class="input-rp"><input id="kbJml" inputmode="numeric"></div></div><div class="field"><label for="kbCic">Cicilan per gaji</label><div class="input-rp"><input id="kbCic" inputmode="numeric"></div></div></div>
        <div class="field"><label for="kbAkun">Dari akun</label><select id="kbAkun">${S.akun.filter(a => a.aktif).map(a => `<option value="${esc(a.id)}">${esc(a.nama)}</option>`).join('')}</select></div><div class="field"><label for="kbKet">Keterangan</label><input id="kbKet"></div></div>`,
      kaki: `<button class="btn btn-sekunder" data-tutup>Batal</button><button class="btn btn-primer" id="kbOk">${ic('save')} Simpan</button>`
    });
    ['#kbJml', '#kbCic'].forEach(s => { const x = m.el.querySelector(s); x.addEventListener('input', () => formatRibuanInput(x)); });
    m.el.querySelector('#kbOk').onclick = e => {
      if (angkaInput(m.el.querySelector('#kbJml')) <= 0) return tandaiGalat(m.el.querySelector('#kbJml'), 'Isi jumlah.');
      denganTombol(e.currentTarget, async () => { const d = await server('simpanKasbon', { kar: m.el.querySelector('#kbKar').value, jumlah: angkaInput(m.el.querySelector('#kbJml')), cicilan: angkaInput(m.el.querySelector('#kbCic')), akun: m.el.querySelector('#kbAkun').value, ket: m.el.querySelector('#kbKet').value }, kk); terima(d); m.tutup(); render('penggajian'); toast('Kasbon tercatat.'); }).catch(() => { });
    };
  };
}


// ==================================================================
// 20. LAYAR LAPORAN
// ==================================================================
const JENIS_LAPORAN = [
  ['penjualan', 'Penjualan', 'point_of_sale', 'laporan_penjualan', 'Per periode, pelanggan, kategori'],
  ['terlaris', 'Terlaris & kurang laku', 'leaderboard', 'laporan_penjualan', 'Peringkat SKU, warna, ukuran'],
  ['piutang', 'Piutang', 'request_quote', 'laporan_penjualan', 'Per pelanggan & umur piutang'],
  ['stok', 'Posisi stok', 'inventory_2', 'laporan_stok', 'Nilai persediaan & stok mati'],
  ['produksi', 'Produksi & cacat', 'precision_manufacturing', 'produksi', 'Tingkat cacat per batch/pekerja'],
  ['laba', 'Laba rugi', 'query_stats', 'laporan_keuangan', 'Omzet, HPP, biaya, laba bersih'],
  ['aruskas', 'Arus kas', 'swap_vert', 'laporan_keuangan', 'Masuk/keluar per kategori & akun'],
  ['pengeluaran', 'Pengeluaran', 'shopping_cart', 'laporan_keuangan', 'Per kategori'],
  ['penggajian', 'Penggajian', 'payments', 'laporan_keuangan', 'Rekap gaji per periode'],
  ['tren', 'Analisis tren', 'trending_up', 'laporan_keuangan', 'Bandingkan dengan periode sebelumnya']
];
function htmlPeriode(p) {
  const d = new Date(), y = d.getFullYear(), mo = d.getMonth();
  const pre = [['bulan', 'Bulan ini', isoHari(new Date(y, mo, 1)), isoHari(d)], ['lalu', 'Bulan lalu', isoHari(new Date(y, mo - 1, 1)), isoHari(new Date(y, mo, 0))], ['30', '30 hari', isoHari(tambahHari(d, -29)), isoHari(d)], ['tahun', 'Tahun ini', isoHari(new Date(y, 0, 1)), isoHari(d)]];
  const u = S.ui['per_' + p] = S.ui['per_' + p] || { dari: pre[0][2], sampai: pre[0][3] };
  return `<div class="baris bungkus" style="gap:10px;align-items:flex-end"><div class="tab-bar terang" data-pre>${pre.map(x => `<button type="button" data-d="${x[2]}" data-s="${x[3]}" class="${u.dari === x[2] && u.sampai === x[3] ? 'aktif' : ''}">${x[1]}</button>`).join('')}</div>
    <div class="field"><label for="${p}Dari">Dari</label><input type="date" id="${p}Dari" value="${u.dari}"></div><div class="field"><label for="${p}Sampai">Sampai</label><input type="date" id="${p}Sampai" value="${u.sampai}"></div>
    <button class="btn btn-primer" id="${p}Tampil">${ic('play_arrow')} Tampilkan</button></div>`;
}
function ikatPeriode(el, p, jalan) {
  const u = S.ui['per_' + p];
  const go = btn => { u.dari = el.querySelector('#' + p + 'Dari').value; u.sampai = el.querySelector('#' + p + 'Sampai').value; jalan(u.dari, u.sampai, btn); };
  el.querySelector('[data-pre]').onclick = e => { const b = e.target.closest('[data-d]'); if (!b) return; el.querySelector('#' + p + 'Dari').value = b.dataset.d; el.querySelector('#' + p + 'Sampai').value = b.dataset.s; $$('[data-pre] button', el).forEach(x => x.classList.toggle('aktif', x === b)); go(el.querySelector('#' + p + 'Tampil')); };
  el.querySelector('#' + p + 'Tampil').onclick = e => go(e.currentTarget);
  go(el.querySelector('#' + p + 'Tampil'));
}
const _cacheLap = {};
async function muatLaporan(jenis, dari, sampai, wadah, btn) {
  const k = jenis + dari + sampai;
  if (_cacheLap[k] && Date.now() - _cacheLap[k].t < 120000) { wadah.innerHTML = htmlLaporan(_cacheLap[k].d, jenis, dari, sampai); ikatLaporan(wadah, _cacheLap[k].d, jenis, dari, sampai); return; }
  wadah.innerHTML = '<div class="kerangka" style="height:80px"></div><div class="kerangka mt-1" style="height:240px"></div>';
  await denganTombol(btn, async () => {
    const d = await server('laporan', jenis, dari, sampai);
    _cacheLap[k] = { d: d, t: Date.now() };
    wadah.innerHTML = htmlLaporan(d, jenis, dari, sampai);
    ikatLaporan(wadah, d, jenis, dari, sampai);
  }).catch(e => { wadah.innerHTML = `<div class="peringatan habis">${ic('error')}${esc(e.message)}</div>`; });
}
function fmtSel(v, t) {
  if (v && typeof v === 'object') return fmtSel(v.v, v.t);
  if (t === 'rp') return rp(v);
  if (t === 'angka') return ang(v);
  if (t === 'persen') return persen(v);
  if (t === 'tgl') return tgl(v);
  return esc(v);
}
function htmlLaporan(d, jenis, dari, sampai) {
  const keu = ['laba', 'aruskas', 'pengeluaran', 'penggajian', 'tren'].includes(jenis);
  return `<div class="baris-antara bungkus mb-2"><div><h2>${esc(d.judul)}</h2><p class="kecil redup">${esc(d.periode)}</p></div>
      <div class="kumpulan-btn no-print"><button class="btn btn-sekunder btn-kecil" data-eks="xlsx">${ic('table_view')} Excel</button><button class="btn btn-sekunder btn-kecil" data-eks="pdf">${ic('picture_as_pdf')} PDF</button><button class="btn btn-sekunder btn-kecil" data-cetak-lap>${ic('print')} Cetak</button></div></div>
    <div class="grid g-kpi mb-2">${d.ringkasan.map((r, i) => `<div class="kartu kpi padat ${['k-lav', 'k-biru', 'k-hijau', 'k-pink'][i % 4]}" style="min-height:0"><div class="lbl">${esc(r[0])}</div><div class="nilai" style="font-size:20px">${fmtSel(r[1], r[2])}</div></div>`).join('')}</div>
    ${d.tabel.map((t, ti) => `<div class="mb-2"><div class="baris-antara mb-1"><h3>${esc(t.judul)} <span class="pill netral">${ang(t.baris.length)}</span></h3><button class="btn btn-hantu btn-kecil" data-csv="${ti}">${ic('download')} CSV</button></div>
      ${t.baris.length ? `<div class="tabel-wrap" style="max-height:60vh"><table class="tabel"><thead><tr>${t.kolom.map(k => `<th class="${['rp', 'angka', 'persen', 'campur'].includes(k[1]) ? 'n' : ''}">${esc(k[0])}</th>`).join('')}</tr></thead><tbody>${t.baris.slice(0, 1000).map(r => `<tr>${r.map((v, i) => `<td class="${['rp', 'angka', 'persen', 'campur'].includes(t.kolom[i][1]) ? 'n' : ''} ${/^(LABA|TOTAL)/.test(r[0]) ? 'tebal' : ''}">${fmtSel(v, t.kolom[i][1])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${t.baris.length > 1000 ? '<p class="mini redup">Menampilkan 1.000 baris pertama. Unduh Excel untuk data lengkap.</p>' : ''}` : '<p class="kecil redup">Tidak ada data.</p>'}</div>`).join('')}`;
}
function ikatLaporan(w, d, jenis, dari, sampai) {
  w.onclick = e => {
    const c = e.target.closest('[data-csv]');
    if (c) {
      const t = d.tabel[+c.dataset.csv];
      const sel = (v, tp) => { if (v && typeof v === 'object') return sel(v.v, v.t); return tp === 'persen' ? (num(v) * 100).toFixed(1) + '%' : v; };
      const csv = [t.kolom.map(k => k[0])].concat(t.baris.map(r => r.map((v, i) => sel(v, t.kolom[i][1])))).map(r => r.map(x => '"' + String(x === null || x === undefined ? '' : x).replace(/"/g, '""') + '"').join(';')).join('\n');
      unduhBlob(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }), (d.judul + ' ' + t.judul).replace(/\W+/g, '_') + '.csv');
    }
    const x = e.target.closest('[data-eks]');
    if (x) denganTombol(x, async () => { const r = await server('eksporLaporan', jenis, dari, sampai, x.dataset.eks); unduhBase64(r.base64, r.nama, r.mime); toast('Laporan diunduh & disimpan di folder Ekspor_Laporan.'); }).catch(() => { });
    if (e.target.closest('[data-cetak-lap]')) cetakHtml(`<h1>${esc(d.judul)}</h1><p>${esc(S.set.NAMA_USAHA || '')} · ${esc(d.periode)}</p><table>${d.ringkasan.map(r => `<tr><td>${esc(r[0])}</td><td class="n"><b>${fmtSel(r[1], r[2])}</b></td></tr>`).join('')}</table>${d.tabel.map(t => `<h3>${esc(t.judul)}</h3><table><thead><tr>${t.kolom.map(k => `<th>${esc(k[0])}</th>`).join('')}</tr></thead><tbody>${t.baris.slice(0, 1500).map(r => `<tr>${r.map((v, i) => `<td class="${['rp', 'angka', 'persen'].includes(t.kolom[i][1]) ? 'n' : ''}">${fmtSel(v, t.kolom[i][1])}</td>`).join('')}</tr>`).join('')}</tbody></table>`).join('')}`, d.judul);
  };
}

HAL.laporan = {
  render() {
    const boleh = JENIS_LAPORAN.filter(j => bisa(j[3]));
    const ui = S.ui.laporan = Object.assign({ jenis: (boleh[0] || [])[0] }, S.ui.laporan || {});
    if (!boleh.some(j => j[0] === ui.jenis)) ui.jenis = (boleh[0] || [])[0];
    return `<div class="judul-hal"><div><h1>${ic('monitoring', 'warna-primer')}Laporan & Analisis</h1><p>Filter periode, tampilkan, lalu ekspor ke Excel / PDF (tersimpan di Drive)</p></div></div>
      <div class="grid g-4 mb-2" id="lpJenis">${boleh.map(j => `<button class="item-baris ${ui.jenis === j[0] ? '' : ''}" data-j="${j[0]}" style="${ui.jenis === j[0] ? 'outline:2px solid var(--primer);background:var(--kaca-kuat)' : ''}"><span class="ikon-bulat">${ic(j[2])}</span><div><b>${j[1]}</b><div class="mini redup">${j[4]}</div></div></button>`).join('')}</div>
      <div class="kartu">${ui.jenis === 'stok' ? `<div class="baris-antara"><p class="kecil redup">Laporan stok menunjukkan posisi saat ini.</p><button class="btn btn-primer" id="lpStok">${ic('play_arrow')} Tampilkan</button></div>` : htmlPeriode('lp')}<div id="lpHasil" class="mt-2"></div></div>`;
  },
  setelah(el) {
    el.querySelector('#lpJenis').onclick = e => { const b = e.target.closest('[data-j]'); if (!b) return; S.ui.laporan.jenis = b.dataset.j; render('laporan'); };
    const w = el.querySelector('#lpHasil'), j = S.ui.laporan.jenis;
    if (!j) { w.innerHTML = '<div class="kosong">Tidak ada laporan yang dapat Anda akses.</div>'; return; }
    if (j === 'stok') { const b = el.querySelector('#lpStok'); b.onclick = () => muatLaporan('stok', '', '', w, b); b.click(); }
    else ikatPeriode(el, 'lp', (dari, sampai, btn) => muatLaporan(j, dari, sampai, w, btn));
  }
};


// ==================================================================
// 21. PERSETUJUAN (PEMILIK)
// ==================================================================
function bukaPersetujuan() {
  const m = modal({ judul: 'Usulan menunggu keputusan', ikon: 'approval', lebar: true, isi: '' });
  const gambar = () => {
    const isi = m.kotak.querySelector('.modal-isi');
    if (!S.persetujuan.length) { isi.innerHTML = `<div class="kosong">${ic('task_alt')}Tidak ada usulan yang menunggu.</div>`; return; }
    isi.innerHTML = `<div class="daftar">${S.persetujuan.map(p => {
      const o = p.jenis === 'BATAL_PESANAN' ? S.pesanan[p.ref] : null;
      return `<div class="perhatian ${p.jenis === 'BATAL_PESANAN' ? 'habis' : 'tipis'}" data-id="${esc(p.id)}"><div class="judul">${ic(p.jenis === 'BATAL_PESANAN' ? 'cancel' : 'shopping_cart')}${esc(p.jenis === 'BATAL_PESANAN' ? 'Pembatalan pesanan' : 'Pengeluaran di atas batas')}</div>
        <p class="kecil">${esc(p.ringkasan)}</p><p class="mini redup">Diusulkan ${esc(p.oleh)} · ${tglJam(p.waktu)}</p>
        ${o && o.dibayar > 0 ? `<div class="form-grid dua"><div class="field"><label>Perlakuan DP ${rp(o.dibayar)}</label><select data-dp><option value="refund">Refund ke pelanggan</option><option value="hangus">Hangus (pendapatan lain)</option></select></div><div class="field"><label>Akun refund</label><select data-akun>${S.akun.filter(a => a.aktif).map(a => `<option value="${esc(a.id)}">${esc(a.nama)}</option>`).join('')}</select></div></div>` : ''}
        <input data-cat placeholder="Catatan keputusan (opsional)">
        <div class="kumpulan-btn"><button class="btn btn-bahaya btn-kecil" data-putus="0">Tolak</button><button class="btn btn-primer btn-kecil" data-putus="1">${ic('check')} Setujui</button></div></div>`;
    }).join('')}</div>`;
  };
  gambar();
  m.el.addEventListener('click', e => {
    const b = e.target.closest('[data-putus]'); if (!b) return;
    const kotak = b.closest('[data-id]');
    const tambahan = {};
    const dp = kotak.querySelector('[data-dp]'); if (dp) { tambahan.aturanDp = dp.value; tambahan.akun = kotak.querySelector('[data-akun]').value; }
    denganTombol(b, async () => {
      const d = await server('putuskanPersetujuan', kotak.dataset.id, b.dataset.putus === '1', kotak.querySelector('[data-cat]').value, tambahan, kunci());
      terima(d); renderUlang(); gambar(); toast(b.dataset.putus === '1' ? 'Usulan disetujui & dijalankan.' : 'Usulan ditolak.');
    }).catch(() => { });
  });
}

// ==================================================================
// 22. LAYAR PENGATURAN
// ==================================================================
const GRUP_SET = [
  ['Identitas usaha (nota)', 'storefront', [['NAMA_USAHA', 'Nama usaha'], ['TAGLINE', 'Tagline'], ['ALAMAT', 'Alamat'], ['NO_HP_USAHA', 'No WhatsApp usaha'], ['LOGO_URL', 'URL logo (https://…)'], ['SYARAT_NOTA', 'Ketentuan di nota', 'area']]],
  ['Operasional', 'tune', [['LEAD_TIME_HARI', 'Lead time produksi (hari)', 'angka'], ['TARGET_PRODUKSI_MINGGUAN', 'Target produksi / minggu (pcs)', 'angka'], ['TARGET_OMZET_BULANAN', 'Target omzet / bulan (Rp)', 'angka'], ['HARI_STOK_MATI', 'Stok mati bila tak keluar (hari)', 'angka'], ['BATAS_PENGELUARAN_ADMIN', 'Batas pengeluaran Admin (Rp)', 'angka'], ['ATURAN_DP_BATAL', 'Aturan DP saat batal', ['tanya', 'refund', 'hangus']]]],
  ['Penomoran dokumen', 'tag', [['PREFIKS_PESANAN', 'Awalan pesanan'], ['PREFIKS_BAYAR', 'Awalan pembayaran'], ['PREFIKS_BATCH', 'Awalan batch'], ['PREFIKS_KAS', 'Awalan kas']]],
  ['Keamanan & sistem', 'shield', [['SESI_JAM', 'Masa sesi login (jam)', 'angka'], ['IDLE_MENIT', 'Logout otomatis bila diam (menit)', 'angka'], ['MAKS_GAGAL_LOGIN', 'Batas gagal login', 'angka'], ['KUNCI_MENIT', 'Lama akun terkunci (menit)', 'angka'], ['MASA_BACKUP_HARI', 'Simpan backup harian (hari)', 'angka'], ['ZONA_WAKTU', 'Zona waktu', ['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura']]]]
];
const LEVEL_LABEL = { tidak: '❌ Tidak', lihat: '👁 Lihat', usul: '📝 Usul', penuh: '✅ Penuh' };

HAL.pengaturan = {
  render() {
    const tabs = [];
    if (bisa('pengaturan')) tabs.push(['usaha', 'Usaha', 'storefront'], ['pengguna', 'Pengguna', 'group'], ['peran', 'Peran & Izin', 'admin_panel_settings'], ['warna', 'Warna', 'palette'], ['harga', 'Harga & Stok Min', 'sell'], ['backup', 'Backup', 'backup'], ['migrasi', 'Migrasi Data', 'move_up'], ['sistem', 'Sistem', 'build']);
    if (bisa('log')) tabs.push(['log', 'Log Aktivitas', 'history']);
    const ui = S.ui.pengaturan = Object.assign({ tab: tabs[0][0] }, S.ui.pengaturan || {});
    if (!tabs.some(t => t[0] === ui.tab)) ui.tab = tabs[0][0];
    return `<div class="judul-hal"><div><h1>${ic('settings', 'warna-primer')}Pengaturan</h1><p>Pengguna, peran, master data, backup & keamanan</p></div>${pemilik() && S.persetujuan.length ? `<button class="btn btn-primer" data-aksi="buka-persetujuan">${ic('approval')} ${S.persetujuan.length} usulan menunggu</button>` : ''}</div>
      <div class="tab-bar mb-2" id="psTab">${tabs.map(t => `<button type="button" data-t="${t[0]}" class="${ui.tab === t[0] ? 'aktif' : ''}">${ic(t[2])}${t[1]}</button>`).join('')}</div><div id="psIsi"></div>`;
  },
  setelah(el) {
    el.querySelector('#psTab').onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; S.ui.pengaturan.tab = b.dataset.t; render('pengaturan'); };
    const isi = el.querySelector('#psIsi');
    ({ usaha: setUsaha, pengguna: setPengguna, peran: setPeran, warna: setWarna, harga: setHarga, backup: setBackup, migrasi: setMigrasi, sistem: setSistem, log: setLog })[S.ui.pengaturan.tab](isi);
  }
};

function setUsaha(isi) {
  const k = kunci();
  isi.innerHTML = `<div class="grid g-2">${GRUP_SET.map(g => `<div class="kartu"><div class="kartu-kepala"><h3>${ic(g[1], 'warna-primer')}${g[0]}</h3></div><div class="form-grid">${g[2].map(f => {
    const v = S.set[f[0]] === undefined ? '' : S.set[f[0]];
    if (Array.isArray(f[2])) return `<div class="field"><label for="set_${f[0]}">${f[1]}</label><select id="set_${f[0]}" data-set="${f[0]}">${f[2].map(o => `<option ${String(v) === o ? 'selected' : ''}>${o}</option>`).join('')}</select></div>`;
    if (f[2] === 'area') return `<div class="field"><label for="set_${f[0]}">${f[1]}</label><textarea id="set_${f[0]}" data-set="${f[0]}" rows="4">${esc(v)}</textarea></div>`;
    return `<div class="field"><label for="set_${f[0]}">${f[1]}</label><input id="set_${f[0]}" data-set="${f[0]}" value="${esc(v)}" ${f[2] === 'angka' ? 'inputmode="numeric"' : ''}></div>`;
  }).join('')}</div></div>`).join('')}</div>
    <div class="baris mt-2" style="justify-content:flex-end"><button class="btn btn-primer btn-besar" id="setSimpan">${ic('save')} Simpan pengaturan</button></div>`;
  isi.querySelector('#setSimpan').onclick = e => {
    const kv = {};
    $$('[data-set]', isi).forEach(x => { if (String(S.set[x.dataset.set] === undefined ? '' : S.set[x.dataset.set]) !== x.value) kv[x.dataset.set] = x.value; });
    if (!Object.keys(kv).length) { toast('Tidak ada perubahan.', 'info'); return; }
    denganTombol(e.currentTarget, async () => { const d = await server('simpanPengaturan', kv, k); terima(d); terapkanMerek(); toast('Pengaturan tersimpan.'); }).catch(() => { });
  };
}

function daftarPeran() { return ['Pemilik', 'Admin', 'Produksi'].concat(Object.keys((S.admin && S.admin.peranIzin) || {}).filter(p => !['Admin', 'Produksi'].includes(p))); }

function setPengguna(isi) {
  const A = S.admin || { pengguna: [] };
  isi.innerHTML = `<div class="kartu"><div class="kartu-kepala"><div><h3>${ic('group', 'warna-primer')}Pengguna aplikasi</h3><p>Sandi disimpan sebagai hash + salt. Pengguna baru wajib ganti sandi saat login pertama.</p></div><button class="btn btn-primer btn-kecil" id="usBaru">${ic('person_add')} Pengguna</button></div>
    <div class="tabel-wrap"><table class="tabel"><thead><tr><th>Nama</th><th>Username</th><th>Peran</th><th>Login terakhir</th><th>Status</th><th></th></tr></thead><tbody>
    ${A.pengguna.map(u => `<tr><td><span class="baris"><span class="avatar" style="width:32px;height:32px;font-size:12px">${esc(inisial(u.nama))}</span><b>${esc(u.nama)}</b></span></td><td>@${esc(u.username)}</td><td><span class="pill">${esc(u.peran)}</span></td><td class="kecil">${tglJam(u.login)}</td><td>${u.aktif ? '<span class="pill aman">Aktif</span>' : '<span class="pill netral">Nonaktif</span>'}</td><td><button class="btn btn-hantu btn-kecil" data-us="${esc(u.id)}">${ic('edit')} Ubah</button></td></tr>`).join('')}</tbody></table></div></div>`;
  const form = u => {
    u = u || { aktif: true, peran: 'Admin' };
    const k = kunci();
    const m = modal({
      judul: u.id ? 'Ubah pengguna' : 'Pengguna baru', ikon: 'person',
      isi: `<div class="form-grid"><div class="field"><label for="uNama">Nama</label><input id="uNama" value="${esc(u.nama || '')}"></div>
        ${u.id ? `<div class="sub-kartu">Username: <b>@${esc(u.username)}</b></div>` : `<div class="field"><label for="uUser">Username</label><input id="uUser" autocapitalize="none" placeholder="huruf kecil, angka, titik"></div>`}
        <div class="field"><label for="uPeran">Peran</label><select id="uPeran">${daftarPeran().map(p => `<option ${u.peran === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select></div>
        <div class="field"><label for="uSandi">${u.id ? 'Reset sandi (kosongkan bila tidak diubah)' : 'Sandi awal'}</label><input id="uSandi" type="text" autocomplete="new-password"><span class="bantu">Minimal 8 karakter, huruf & angka. Pengguna akan diminta menggantinya.</span></div>
        ${u.id ? `<label class="cek-baris"><input type="checkbox" id="uAktif" ${u.aktif ? 'checked' : ''}> Akun aktif</label>` : ''}</div>`,
      kaki: `<button class="btn btn-sekunder" data-tutup>Batal</button><button class="btn btn-primer" id="uOk">${ic('save')} Simpan</button>`
    });
    m.el.querySelector('#uOk').onclick = e => {
      const nama = m.el.querySelector('#uNama'), sandi = m.el.querySelector('#uSandi');
      if (!nama.value.trim()) return tandaiGalat(nama, 'Isi nama.');
      if ((!u.id || sandi.value) && (sandi.value.length < 8 || !/[A-Za-z]/.test(sandi.value) || !/\d/.test(sandi.value))) return tandaiGalat(sandi, 'Minimal 8 karakter dengan huruf & angka.');
      denganTombol(e.currentTarget, async () => {
        const d = await server('simpanPengguna', { id: u.id, nama: nama.value, username: u.id ? u.username : m.el.querySelector('#uUser').value, peran: m.el.querySelector('#uPeran').value, aktif: u.id ? m.el.querySelector('#uAktif').checked : true, sandi: sandi.value }, k);
        terima(d); m.tutup(); render('pengaturan'); toast('Pengguna tersimpan.');
      }).catch(() => { });
    };
  };
  isi.querySelector('#usBaru').onclick = () => form();
  isi.onclick = e => { const b = e.target.closest('[data-us]'); if (b) form(A.pengguna.find(x => x.id === b.dataset.us)); };
}

function setPeran(isi) {
  const ui = S.ui.pengaturan;
  const peran = daftarPeran().filter(p => p !== 'Pemilik');
  ui.peran = peran.includes(ui.peran) ? ui.peran : peran[0];
  const iz = Object.assign({}, ((S.admin && S.admin.peranIzin) || {})[ui.peran] || {});
  isi.innerHTML = `<div class="kartu"><div class="baris-antara bungkus mb-2"><div class="tab-bar terang" id="prPilih">${peran.map(p => `<button type="button" data-p="${esc(p)}" class="${ui.peran === p ? 'aktif' : ''}">${esc(p)}</button>`).join('')}</div>
      <div class="kumpulan-btn"><button class="btn btn-sekunder btn-kecil" id="prBaru">${ic('add')} Peran baru</button>${!['Admin', 'Produksi'].includes(ui.peran) ? `<button class="btn btn-bahaya btn-kecil" id="prHapus">${ic('delete')} Hapus peran</button>` : ''}</div></div>
    <p class="kecil redup mb-2">Pemilik selalu akses penuh. Izin dicek di server pada setiap fungsi — menu yang tidak diizinkan juga disembunyikan. Keterangan: ❌ tidak · 👁 lihat · 📝 usul (perlu persetujuan) · ✅ penuh.</p>
    <div class="tabel-wrap"><table class="tabel"><thead><tr><th>Fitur</th><th>Level akses ${esc(ui.peran)}</th></tr></thead><tbody>
    ${S.fitur.map(f => `<tr><td>${esc(f[1])}</td><td><select data-f="${f[0]}" style="max-width:200px">${Object.keys(LEVEL_LABEL).map(l => `<option value="${l}" ${(iz[f[0]] || 'tidak') === l ? 'selected' : ''}>${LEVEL_LABEL[l]}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table></div>
    <div class="baris mt-2" style="justify-content:flex-end"><button class="btn btn-primer" id="prSimpan">${ic('save')} Simpan izin ${esc(ui.peran)}</button></div></div>`;
  isi.querySelector('#prPilih').onclick = e => { const b = e.target.closest('[data-p]'); if (b) { ui.peran = b.dataset.p; setPeran(isi); } };
  const simpan = (nama, izin, btn) => denganTombol(btn, async () => { const d = await server('simpanPeran', nama, izin, kunci()); terima(d); ui.peran = nama; setPeran(isi); toast('Izin peran ' + nama + ' tersimpan. Pengguna peran ini perlu login ulang.'); }).catch(() => { });
  isi.querySelector('#prSimpan').onclick = e => { const izin = {}; $$('[data-f]', isi).forEach(s => { izin[s.dataset.f] = s.value; }); simpan(ui.peran, izin, e.currentTarget); };
  isi.querySelector('#prBaru').onclick = () => {
    const m = modal({ judul: 'Peran baru', ikon: 'admin_panel_settings', isi: `<div class="field"><label for="prNama">Nama peran</label><input id="prNama" placeholder="Mis. Kasir, Gudang"></div><p class="kecil redup mt-1">Izin awal disalin dari peran ${esc(ui.peran)}; ubah setelah dibuat.</p>`, kaki: `<button class="btn btn-sekunder" data-tutup>Batal</button><button class="btn btn-primer" id="prOk">Buat</button>` });
    m.el.querySelector('#prOk').onclick = e => { const n = m.el.querySelector('#prNama').value.trim(); if (!n || n === 'Pemilik') return tandaiGalat(m.el.querySelector('#prNama'), 'Nama tidak valid.'); const izin = {}; $$('[data-f]', isi).forEach(s => { izin[s.dataset.f] = s.value; }); m.tutup(); simpan(n, izin, isi.querySelector('#prSimpan')); };
  };
  const h = isi.querySelector('#prHapus');
  if (h) h.onclick = e => konfirmasi('Hapus peran ' + esc(ui.peran) + '?', { bahaya: true, ok: 'Hapus' }).then(y => { if (y) denganTombol(h, async () => { const d = await server('hapusPeran', ui.peran, kunci()); terima(d); ui.peran = 'Admin'; setPeran(isi); toast('Peran dihapus.'); }).catch(() => { }); });
}

function setWarna(isi) {
  const ubah = {};
  isi.innerHTML = `<div class="kartu"><div class="kartu-kepala"><div><h3>${ic('palette', 'warna-primer')}Master 50 warna</h3><p>Nomor warna tetap (01–50) karena menjadi bagian kode SKU. Nama, kode HEX, dan status aktif bisa diubah.</p></div><button class="btn btn-primer btn-kecil" id="wnSimpan">${ic('save')} Simpan perubahan</button></div>
    <div class="tabel-wrap" style="max-height:65vh"><table class="tabel"><thead><tr><th>No</th><th>Warna</th><th>Nama</th><th>HEX</th><th>Aktif</th></tr></thead><tbody>
    ${S.warna.map(w => `<tr data-w="${w.no}"><td><b>${w.no}</b></td><td><input type="color" data-k="hexc" value="${esc(w.hex)}" aria-label="Pilih warna ${w.no}"></td><td><input data-k="nama" value="${esc(w.nama)}" aria-label="Nama warna ${w.no}"></td><td><input data-k="hex" value="${esc(w.hex)}" maxlength="7" style="width:110px" aria-label="HEX ${w.no}"></td><td><input type="checkbox" data-k="aktif" ${w.aktif ? 'checked' : ''} aria-label="Aktif ${w.no}"></td></tr>`).join('')}</tbody></table></div></div>`;
  isi.querySelector('tbody').addEventListener('input', e => {
    const tr = e.target.closest('[data-w]'); if (!tr) return;
    if (e.target.dataset.k === 'hexc') tr.querySelector('[data-k="hex"]').value = e.target.value.toUpperCase();
    if (e.target.dataset.k === 'hex' && /^#[0-9A-Fa-f]{6}$/.test(e.target.value)) tr.querySelector('[data-k="hexc"]').value = e.target.value;
    ubah[tr.dataset.w] = { no: tr.dataset.w, nama: tr.querySelector('[data-k="nama"]').value, hex: tr.querySelector('[data-k="hex"]').value, aktif: tr.querySelector('[data-k="aktif"]').checked };
  });
  isi.querySelector('tbody').addEventListener('change', e => { if (e.target.dataset.k === 'aktif') e.target.dispatchEvent(new Event('input', { bubbles: true })); });
  isi.querySelector('#wnSimpan').onclick = e => {
    const rows = Object.values(ubah);
    if (!rows.length) { toast('Tidak ada perubahan.', 'info'); return; }
    denganTombol(e.currentTarget, async () => { const d = await server('simpanWarna', rows, kunci()); terima(d); renderUlang(); toast(rows.length + ' warna diperbarui.'); }).catch(() => { });
  };
}

function setHarga(isi) {
  const keu = bisa('keuangan');
  const ui = S.ui.pengaturan;
  ui.hkat = ui.hkat || 'DWS';
  const uk = S.kat[ui.hkat].ukuran;
  const contoh = u => S.sku[`${ui.hkat}-01-${u}`] || {};
  isi.innerHTML = `<div class="kartu mb-2"><div class="kartu-kepala"><div><h3>${ic('sell', 'warna-primer')}Harga, HPP & stok minimum per ukuran</h3><p>Nilai diterapkan ke seluruh warna pada kategori & ukuran tersebut. Ukuran jarang laku dapat diberi stok minimum lebih rendah.</p></div>
      <div class="tab-bar terang" id="hgKat">${Object.keys(S.kat).map(k => `<button type="button" data-k="${k}" class="${ui.hkat === k ? 'aktif' : ''}">${esc(S.kat[k].nama)}</button>`).join('')}</div></div>
    <div class="tabel-wrap"><table class="tabel"><thead><tr><th>Ukuran</th><th>Harga jual</th>${keu ? '<th>HPP awal / rata-rata</th>' : ''}<th>Stok minimum</th></tr></thead><tbody>
      ${uk.map(u => `<tr data-u="${u}"><td><b>${u}</b></td><td><div class="input-rp"><input data-k="harga" inputmode="numeric" value="${num(contoh(u).h).toLocaleString('id-ID')}"></div></td>${keu ? `<td><div class="input-rp"><input data-k="hpp" inputmode="numeric" placeholder="biarkan" value=""></div></td>` : ''}<td><input data-k="min" type="number" min="0" value="${num(contoh(u).min)}" style="max-width:120px"></td></tr>`).join('')}</tbody></table></div>
    <p class="mini redup mt-1">${keu ? 'HPP diisi hanya untuk menetapkan HPP awal; setelah batch selesai, HPP dihitung otomatis (rata-rata tertimbang).' : ''}</p>
    <div class="baris mt-2" style="justify-content:flex-end"><button class="btn btn-primer" id="hgSimpan">${ic('save')} Terapkan ke semua warna ${esc(S.kat[ui.hkat].nama)}</button></div></div>
    <div class="kartu"><div class="kartu-kepala"><div><h3>${ic('tune', 'warna-primer')}Atur per SKU</h3><p>Untuk pengecualian (warna tertentu lebih mahal / nonaktif)</p></div></div>
      <div class="form-grid tiga"><div class="field"><label for="hsWarna">Warna</label><select id="hsWarna">${S.warna.map(w => `<option value="${w.no}">${w.no} ${esc(w.nama)}</option>`).join('')}</select></div></div>
      <div id="hsTabel" class="mt-2"></div></div>`;
  isi.querySelectorAll('[data-k="harga"], [data-k="hpp"]').forEach(x => x.addEventListener('input', () => formatRibuanInput(x)));
  isi.querySelector('#hgKat').onclick = e => { const b = e.target.closest('[data-k]'); if (b) { ui.hkat = b.dataset.k; setHarga(isi); } };
  isi.querySelector('#hgSimpan').onclick = e => {
    const rows = [];
    $$('tr[data-u]', isi).forEach(tr => {
      const harga = angkaInput(tr.querySelector('[data-k="harga"]')), min = num(tr.querySelector('[data-k="min"]').value), hppEl = tr.querySelector('[data-k="hpp"]');
      S.warna.forEach(w => { const r = { sku: `${ui.hkat}-${w.no}-${tr.dataset.u}`, harga: harga, min: min }; if (hppEl && hppEl.value) r.hpp = angkaInput(hppEl); rows.push(r); });
    });
    konfirmasi(`Terapkan ke ${rows.length} SKU ${esc(S.kat[ui.hkat].nama)}?`).then(y => { if (y) denganTombol(e.currentTarget, async () => { const d = await server('simpanMasterSku', rows, kunci()); terima(d); renderUlang(); toast(rows.length + ' SKU diperbarui.'); }).catch(() => { }); });
  };
  const hs = () => {
    const w = isi.querySelector('#hsWarna').value;
    const ids = []; Object.keys(S.kat).forEach(k => S.kat[k].ukuran.forEach(u => ids.push(`${k}-${w}-${u}`)));
    isi.querySelector('#hsTabel').innerHTML = `<div class="tabel-wrap"><table class="tabel"><thead><tr><th>SKU</th><th>Harga</th>${keu ? '<th>HPP</th>' : ''}<th>Stok min</th><th>Aktif</th></tr></thead><tbody>${ids.map(id => { const s = S.sku[id] || {}; return `<tr data-s="${id}"><td class="kecil">${esc(id)}</td><td><input data-k="harga" inputmode="numeric" value="${num(s.h)}" style="max-width:130px"></td>${keu ? `<td><input data-k="hpp" inputmode="numeric" value="${num(s.hpp)}" style="max-width:130px"></td>` : ''}<td><input data-k="min" type="number" min="0" value="${num(s.min)}" style="max-width:90px"></td><td><input type="checkbox" data-k="aktif" ${s.a ? 'checked' : ''}></td></tr>`; }).join('')}</tbody></table></div><div class="baris mt-2" style="justify-content:flex-end"><button class="btn btn-primer btn-kecil" id="hsSimpan">${ic('save')} Simpan warna ${w}</button></div>`;
    isi.querySelector('#hsSimpan').onclick = e => {
      const rows = $$('tr[data-s]', isi).map(tr => { const r = { sku: tr.dataset.s, harga: num(tr.querySelector('[data-k="harga"]').value), min: num(tr.querySelector('[data-k="min"]').value), aktif: tr.querySelector('[data-k="aktif"]').checked }; const h = tr.querySelector('[data-k="hpp"]'); if (h) r.hpp = num(h.value); return r; });
      denganTombol(e.currentTarget, async () => { const d = await server('simpanMasterSku', rows, kunci()); terima(d); renderUlang(); toast('SKU warna ' + w + ' tersimpan.'); }).catch(() => { });
    };
  };
  isi.querySelector('#hsWarna').onchange = hs; hs();
}

function setBackup(isi) {
  isi.innerHTML = `<div class="kolom-utama"><div class="kartu"><div class="kartu-kepala"><div><h3>${ic('backup', 'warna-primer')}Backup spreadsheet</h3><p>Otomatis setiap hari pukul 01.00 (disimpan ${esc(S.set.MASA_BACKUP_HARI || 30)} hari) + manual kapan saja.</p></div><button class="btn btn-primer btn-kecil" id="bkSekarang">${ic('backup')} Backup sekarang</button></div><div id="bkDaftar"><div class="kerangka" style="height:120px"></div></div></div>
    <div class="kartu"><div class="kartu-kepala"><h3>${ic('settings_backup_restore', 'warna-primer')}Prosedur pemulihan</h3></div><ol class="kecil" style="padding-left:18px;margin:0;display:grid;gap:8px">
      <li>Pilih backup yang akan dipulihkan dari daftar.</li><li>Sistem membuat backup kondisi saat ini terlebih dahulu.</li><li>Backup diverifikasi (sheet penting harus lengkap).</li><li>Data dipulihkan ke <b>spreadsheet baru</b> — spreadsheet lama tidak dihapus.</li><li>Aplikasi dialihkan ke spreadsheet baru; semua pengguna login ulang.</li></ol></div></div>`;
  const daftar = list => {
    isi.querySelector('#bkDaftar').innerHTML = list.length ? `<div class="daftar">${list.map(b => `<div class="item-baris" style="cursor:default"><span class="ikon-bulat">${ic('description')}</span><div class="isi-1"><b class="kecil">${esc(b.nama)}</b><div class="mini redup">${tglJam(b.waktu)}</div></div><a class="btn btn-hantu btn-kecil" href="${esc(b.url)}" target="_blank" rel="noopener">${ic('open_in_new')}</a><button class="btn btn-sekunder btn-kecil" data-pulih="${esc(b.id)}">${ic('settings_backup_restore')} Pulihkan</button></div>`).join('')}</div>` : '<p class="kecil redup">Belum ada backup.</p>';
  };
  server('daftarBackup').then(daftar).catch(e => { isi.querySelector('#bkDaftar').innerHTML = `<p class="warna-habis kecil">${esc(e.message)}</p>`; });
  isi.querySelector('#bkSekarang').onclick = e => denganTombol(e.currentTarget, async () => { const d = await server('backupSekarang'); daftar(d.backup); toast('Backup dibuat.'); }).catch(() => { });
  isi.querySelector('#bkDaftar').onclick = e => {
    const b = e.target.closest('[data-pulih]'); if (!b) return;
    const m = modal({ judul: 'Pulihkan backup', ikon: 'restore', isi: `<div class="peringatan habis mb-2">${ic('warning')}<div>Data saat ini akan digantikan isi backup (kondisi sekarang tetap di-backup dulu). Semua pengguna harus login ulang.</div></div><div class="field"><label for="pkKonf">Ketik <b>PULIHKAN</b> untuk konfirmasi</label><input id="pkKonf" autocomplete="off"></div>`, kaki: `<button class="btn btn-sekunder" data-tutup>Batal</button><button class="btn btn-bahaya" id="pkOk">${ic('settings_backup_restore')} Pulihkan</button>` });
    m.el.querySelector('#pkOk').onclick = ev => denganTombol(ev.currentTarget, async () => { const d = await server('pulihkanBackup', b.dataset.pulih, m.el.querySelector('#pkKonf').value.trim()); m.tutup(); toast(d.pesan, 'sukses', 6000); setTimeout(() => keluar(true), 1500); }).catch(() => { });
  };
}

function setMigrasi(isi) {
  isi.innerHTML = `<div class="kartu"><div class="kartu-kepala"><div><h3>${ic('move_up', 'warna-primer')}Migrasi dari spreadsheet versi lama</h3><p>Spreadsheet lama hanya dibaca (tidak diubah). Pencocokan berdasarkan nama kolom, upsert idempoten (aman diulang), dan bisa dijalankan ulang sebelum cutover (delta-sync).</p></div></div>
    <div class="form-grid"><div class="field"><label for="mgSumber">ID atau URL spreadsheet lama (akun Google yang sama)</label><input id="mgSumber" placeholder="https://docs.google.com/spreadsheets/d/…"></div></div>
    <div class="kumpulan-btn mt-2"><button class="btn btn-sekunder" id="mgPindai">${ic('search')} 1. Pindai (dry-run)</button><button class="btn btn-primer" id="mgJalan" disabled>${ic('play_arrow')} 2. Jalankan bertahap</button><button class="btn btn-sekunder" id="mgSelesai" disabled>${ic('task_alt')} 3. Selesaikan (rekonsiliasi & penomoran)</button></div>
    <div id="mgHasil" class="mt-2"></div></div>`;
  let rencana = [];
  const tabel = () => {
    isi.querySelector('#mgHasil').innerHTML = `<div class="tabel-wrap"><table class="tabel"><thead><tr><th>Sheet</th><th class="n">Baris sumber</th><th class="n">Tambah</th><th class="n">Perbarui</th><th class="n">Lewati</th><th>Status</th></tr></thead><tbody>${rencana.map(r => `<tr><td><b>${esc(r.sheet)}</b></td>${r.ada ? `<td class="n">${ang(r.sumber)}</td><td class="n warna-aman">${ang(r.tambah)}</td><td class="n warna-primer">${ang(r.ubah)}</td><td class="n">${ang(r.lewati)}</td>` : '<td colspan="4" class="redup kecil">Tidak ada di sumber</td>'}<td>${r.st ? `<span class="pill ${r.st === 'Selesai' ? 'aman' : r.st === 'Gagal' ? 'habis' : ''}">${esc(r.st)}</span>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
  };
  isi.querySelector('#mgPindai').onclick = e => denganTombol(e.currentTarget, async () => { const d = await server('migrasiPindai', isi.querySelector('#mgSumber').value); rencana = d.hasil; tabel(); isi.querySelector('#mgJalan').disabled = false; toast('Pindai "' + d.judul + '" selesai. Tidak ada data yang ditulis.', 'info'); }).catch(() => { });
  isi.querySelector('#mgJalan').onclick = e => konfirmasi('Jalankan migrasi untuk semua sheet? Proses bertahap per sheet.').then(async y => {
    if (!y) return;
    const btn = e.target.closest('button'); btn.disabled = true; btn.classList.add('sibuk');
    for (const r of rencana.filter(x => x.ada)) {
      r.st = 'Berjalan…'; tabel();
      try { Object.assign(r, await server('migrasiJalankan', isi.querySelector('#mgSumber').value, r.sheet)); r.st = 'Selesai'; } catch (er) { r.st = 'Gagal'; toast(r.sheet + ': ' + er.message, 'galat', 8000); }
      tabel();
    }
    btn.classList.remove('sibuk'); btn.disabled = false; isi.querySelector('#mgSelesai').disabled = false;
  });
  isi.querySelector('#mgSelesai').onclick = e => denganTombol(e.currentTarget, async () => { const d = await server('migrasiSelesai'); toast('Migrasi selesai. ' + d.rekonsiliasi.diperbaiki + ' saldo SKU disesuaikan dari buku stok.', 'sukses', 7000); await muatUlangDiam(); }).catch(() => { });
}

function setSistem(isi) {
  isi.innerHTML = `<div class="grid g-2"><div class="kartu"><div class="kartu-kepala"><div><h3>${ic('rule', 'warna-primer')}Rekonsiliasi stok</h3><p>Bandingkan Stok_Saldo dengan perhitungan ulang Buku_Stok. Juga berjalan otomatis setiap malam.</p></div></div>
      <div class="kumpulan-btn"><button class="btn btn-sekunder" id="rkCek">${ic('search')} Periksa</button><button class="btn btn-primer" id="rkFix">${ic('build')} Periksa & perbaiki</button></div><div id="rkHasil" class="mt-2"></div></div>
    <div class="kartu"><div class="kartu-kepala"><h3>${ic('info', 'warna-primer')}Informasi aplikasi</h3></div><div class="daftar kecil">
      <div class="baris-antara"><span class="redup">Versi</span><b>${esc(S.versi)}</b></div><div class="baris-antara"><span class="redup">Sinkron terakhir</span><b>${tglJam(S.terakhirSinkron)}</b></div>
      <div class="baris-antara"><span class="redup">SKU / warna</span><b>${Object.keys(S.sku).length} / ${S.warna.length}</b></div><div class="baris-antara"><span class="redup">Pesanan termuat</span><b>${Object.keys(S.pesanan).length}</b></div>
      <button class="btn btn-sekunder mt-1" id="sbSinkron">${ic('sync')} Sinkronkan sekarang</button></div></div></div>`;
  const rek = (fix, btn) => denganTombol(btn, async () => {
    const d = await server('rekonsiliasiStok', fix);
    isi.querySelector('#rkHasil').innerHTML = d.selisih.length ? `<div class="peringatan ${fix ? 'aman' : 'tipis'} mb-1">${ic(fix ? 'check_circle' : 'warning')}<div>${d.selisih.length} SKU berbeda${fix ? ' — sudah diperbaiki.' : '.'}</div></div><div class="tabel-wrap"><table class="tabel"><thead><tr><th>SKU</th><th class="n">Fisik saldo</th><th class="n">Fisik buku</th><th class="n">Cadang saldo</th><th class="n">Cadang buku</th></tr></thead><tbody>${d.selisih.slice(0, 100).map(x => `<tr><td>${esc(x.sku)}</td><td class="n">${x.fisikSaldo}</td><td class="n">${x.fisikBuku}</td><td class="n">${x.cadangSaldo}</td><td class="n">${x.cadangBuku}</td></tr>`).join('')}</tbody></table></div>` : `<div class="peringatan aman">${ic('verified')}<div>${ang(d.diperiksa)} SKU diperiksa — selisih 0. Saldo stok akurat.</div></div>`;
    if (fix && d.selisih.length) muatUlangDiam();
  }).catch(() => { });
  isi.querySelector('#rkCek').onclick = e => rek(false, e.currentTarget);
  isi.querySelector('#rkFix').onclick = e => rek(true, e.currentTarget);
  isi.querySelector('#sbSinkron').onclick = e => denganTombol(e.currentTarget, async () => { await muatUlangDiam(); toast('Data terbaru dimuat.'); }).catch(() => { });
}

function setLog(isi) {
  isi.innerHTML = `<div class="kartu"><div class="form-grid tiga mb-2"><div class="field"><label for="lgQ">Kata kunci</label><input id="lgQ" placeholder="no pesanan, aksi…"></div><div class="field"><label for="lgUser">Pengguna</label><input id="lgUser" placeholder="username"></div>
      <div class="field"><label for="lgModul">Modul</label><select id="lgModul"><option value="">Semua</option>${['Pesanan', 'Stok', 'Produksi', 'Keuangan', 'Penggajian', 'Persetujuan', 'Pengaturan', 'Keamanan', 'Laporan', 'Sistem'].map(x => `<option>${x}</option>`).join('')}</select></div></div>
    <div class="baris" style="justify-content:flex-end"><button class="btn btn-primer" id="lgCari">${ic('search')} Tampilkan</button></div><div id="lgHasil" class="mt-2"></div></div>`;
  const cari = btn => denganTombol(btn, async () => {
    const r = await server('logAktivitas', { q: isi.querySelector('#lgQ').value, user: isi.querySelector('#lgUser').value.trim(), modul: isi.querySelector('#lgModul').value });
    isi.querySelector('#lgHasil').innerHTML = r.length ? `<div class="tabel-wrap" style="max-height:65vh"><table class="tabel"><thead><tr><th>Waktu</th><th>Pengguna</th><th>Aksi</th><th>Modul</th><th>Ref</th><th>Sebelum → Sesudah</th></tr></thead><tbody>${r.map(x => `<tr><td class="kecil">${tglJam(x.waktu)}</td><td>${esc(x.user)}</td><td><b class="kecil">${esc(x.aksi)}</b></td><td><span class="pill netral">${esc(x.modul)}</span></td><td class="kecil">${esc(x.ref)}</td><td class="mini" style="max-width:380px;word-break:break-word">${x.sebelum ? `<span class="warna-habis">${esc(String(x.sebelum).slice(0, 160))}</span> → ` : ''}<span class="warna-aman">${esc(String(x.sesudah).slice(0, 200))}</span></td></tr>`).join('')}</tbody></table></div>` : `<div class="kosong">${ic('search_off')}Tidak ada log.</div>`;
  }).catch(() => { });
  isi.querySelector('#lgCari').onclick = e => cari(e.currentTarget);
  cari(isi.querySelector('#lgCari'));
}


// ==================================================================
// 23. INISIALISASI
// ==================================================================
function mulai() {
  window.__lebar = lebar();
  const t = localStorage.getItem('mk_tema') || (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  tema(t);
  terapkanMerek();
  $('#formLogin').addEventListener('submit', prosesLogin);
  $('#btnMata').onclick = () => { const i = $('#inSandi'); const lihat = i.type === 'password'; i.type = lihat ? 'text' : 'password'; $('#btnMata').innerHTML = ic(lihat ? 'visibility_off' : 'visibility'); };
  $('#btnTemaSb').onclick = () => tema();
  $('#btnTemaHp').onclick = () => tema();
  const inCari = $('#inCari');
  inCari.addEventListener('input', debounce(() => cariGlobal(inCari.value), 120));
  inCari.addEventListener('focus', () => { if (inCari.value.length >= 2) cariGlobal(inCari.value); });
  inCari.addEventListener('keydown', e => { if (e.key === 'Escape') { inCari.value = ''; tutupCari(); } });
  document.addEventListener('keydown', e => {
    if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && S.user) { e.preventDefault(); lebar() ? inCari.focus() : bukaCariHp(); }
    if (e.key === 'Enter' && e.target.matches && e.target.matches('[role=button][tabindex]')) e.target.click();
  });
  // Sinkron ulang saat tab kembali aktif (maks. tiap 60 detik)
  let terakhir = Date.now();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.token && Date.now() - terakhir > 60000) { terakhir = Date.now(); muatUlangDiam(); } });

  // Identitas usaha diperbarui di latar (layar login sudah tampil dari cache)
  muatPublik().then(p => { if (p && !S.user) tampilkanLogin($('#loginGalat').hidden ? '' : $('#loginGalat').textContent); else if (p) terapkanMerek(); });

  // Stale-while-revalidate: render dari cache lokal seketika, lalu segarkan di latar
  const token = ambilToken();
  let cache = null;
  if (token) {
    try {
      const kunciData = Object.keys(localStorage).find(k => k.indexOf('mk_data_') === 0);
      cache = kunciData ? JSON.parse(localStorage.getItem(kunciData)) : null;
    } catch (e) { cache = null; }
  }
  if (token && cache && cache.user) {
    S.token = token;
    muat(cache);
    masukAplikasi();
    muatUlangDiam();
  } else if (token) {
    S.token = token;
    $('#layarLogin').hidden = true;
    server('muatAwal').then(b => { muat(b); simpanLokal(); masukAplikasi(); }).catch(() => tampilkanLogin());
  } else {
    tampilkanLogin();
  }
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mulai); else mulai();
