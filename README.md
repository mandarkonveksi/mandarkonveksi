# MANDAR KONVEKSI — Frontend (GitHub Pages)

Sistem manajemen usaha konveksi (stok 700 SKU, pesanan matriks, produksi & HPP, keuangan, penggajian, laporan).
Frontend statis ini memanggil backend **Google Apps Script (REST API JSON)** lewat `fetch()`.

```
index.html        ← kerangka aplikasi (SPA)
css/style.css     ← desain glassmorphism, mode terang/gelap
js/config.js      ← ISI GAS_URL di sini (URL Web App …/exec)
js/app.js         ← logika aplikasi
.nojekyll         ← GitHub Pages menyajikan berkas apa adanya
```

Backend (`Kode.gs`) **tidak** disimpan di repo ini — tetap di script.google.com.

Update tampilan: ubah berkas → `git add .` → `git commit -m "pesan"` → `git push`.
Bila tampilan tidak berubah, naikkan angka `?v=` di index.html lalu tekan Ctrl+Shift+R.
