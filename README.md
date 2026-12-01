# Dokumentasi Pengiriman

Aplikasi web (PWA) untuk mengubah kumpulan foto bukti pengiriman koran atau dokumen menjadi **PDF A4 Portrait** yang rapi dan siap cetak. Seluruh proses berjalan di HP/PC pengguna: tanpa login, tanpa server, tanpa upload foto.

- Penyimpanan: IndexedDB (local-first), data tetap ada setelah aplikasi ditutup.
- Teknologi: HTML, CSS, JavaScript vanilla, Service Worker, Web App Manifest. Tidak memakai library eksternal.
- Hosting: GitHub Pages (situs statis).

## Cara deployment ke GitHub Pages

1. Buat repository baru di GitHub (misalnya `dokumentasi-pengiriman`), publik atau privat sesuai paket akun Anda.
2. Ekstrak `dokumentasi-pengiriman.zip`. Semua file berada langsung di root ZIP, jadi isinya bisa langsung dimasukkan ke root repository:
   `index.html`, `style.css`, `script.js`, `db.js`, `photo.js`, `pdf.js`, `backup.js`, `feedback.js`, `manifest.json`, `sw.js`, `README.md`, dan folder `icons/`.
3. Unggah semua file tersebut ke repository (tombol **Add file → Upload files**, atau lewat `git add . && git commit && git push`).
4. Buka **Settings → Pages**. Pada **Build and deployment**, pilih **Deploy from a branch**, branch `main`, folder `/ (root)`, lalu **Save**.
5. Tunggu 1–2 menit. Alamat aplikasi: `https://<username>.github.io/<nama-repository>/`.

Semua alamat dalam aplikasi bersifat relatif, jadi aplikasi berjalan baik di subfolder `/<nama-repository>/` maupun di domain sendiri.

## Memasang sebagai aplikasi (PWA)

- **Android (Chrome):** buka alamat aplikasi, lalu tekan tombol **Pasang aplikasi ke layar utama** di halaman utama (memakai dialog pemasangan bawaan browser), atau menu ⋮ → **Instal aplikasi**.
- **iPhone/iPad (Safari):** iOS tidak menyediakan dialog pemasangan otomatis; tombol yang sama menampilkan petunjuk **Bagikan → Tambahkan ke Layar Utama**.
- Tombol **tampil bila aplikasi dibuka di browser** dan **tersembunyi bila dibuka sebagai aplikasi terpasang** (dari layar utama). Bila browser tidak memberi dialog pemasangan otomatis, tombol menampilkan petunjuk manual sesuai perangkat. Pemasangan membutuhkan HTTPS (GitHub Pages sudah HTTPS).
- **Desktop (Chrome/Edge):** klik ikon pasang di ujung kanan kolom alamat, atau menu → **Instal Dokumentasi Pengiriman**.

Setelah dibuka sekali dengan internet, aplikasi bisa dipakai tanpa koneksi.

## Cara memakai

Prinsipnya: **1 proyek = 1 PDF**. Setiap proyek punya foto, keterangan, pengaturan PDF, dan logo sendiri; data antarproyek terpisah.

1. Halaman utama adalah **daftar proyek**. Ketuk **+ Buat Proyek**, isi nama (tanggal dibuat otomatis). Kartu proyek menampilkan nama, jumlah foto, tanggal dibuat, terakhir diperbarui, dan status PDF.
2. Ketuk kartu untuk membuka **ruang kerja** proyek. Tombol panah di kiri atas kembali ke daftar. Menu titik tiga (di kartu maupun ruang kerja): **Edit Nama**, **Arsipkan**, **Hapus Proyek**.
3. **Upload Foto** dari galeri (pilih 20–40 foto sekaligus) atau **Ambil Foto** dengan kamera. Foto selalu masuk ke proyek yang sedang dibuka.
4. **Kelola Foto**: periksa timestamp, edit keterangan dan waktu, ganti, hapus, dan atur urutan (tombol naik/turun, atau seret di desktop; kolom **Posisi urutan** di dialog Edit untuk memindahkan jauh).
5. **Pengaturan PDF**: judul dan tagline, **logo perusahaan**, foto per halaman (**1–24**), margin, border, tampil/sembunyi timestamp. Proyek baru meniru pengaturan dan logo proyek yang terakhir diubah; foto tidak pernah ikut disalin.
6. **Generate PDF**: seluruh foto proyek menjadi satu dokumen. Aplikasi menyusun halaman lalu membuka pratinjau cetak browser; pilih **Save as PDF**, kertas **A4**, **Portrait**, skala **100%**. Setelah foto, keterangan, atau timestamp diubah, generate ulang untuk memperbarui PDF.

Tombol **Kembali ke aplikasi** ada di layar pratinjau; proyek tidak hilang.

### Status PDF

- **Belum Dibuat**: PDF belum pernah dibuat.
- **Sudah Dibuat**: dialog cetak ditutup setelah Generate dan belum ada perubahan sesudahnya.
- **Perlu Diperbarui**: ada foto/keterangan/timestamp/pengaturan yang berubah setelah PDF terakhir.

Catatan: browser tidak memberi tahu apakah berkas benar-benar disimpan, jadi status dicatat saat dialog cetak ditutup. Aplikasi tidak menyimpan salinan PDF; PDF dibuat ulang dari data proyek kapan saja.

### Arsip

**Arsipkan** memindahkan proyek ke tab **Arsip**. Foto dan datanya tetap tersimpan dan proyek bisa dibuka lagi; **Aktifkan Kembali** mengembalikannya ke daftar aktif. **Hapus Proyek** menghapus permanen proyek beserta fotonya setelah konfirmasi.

## Keterangan foto (opsional)

Di **Kelola Foto → Edit**, centang **Tambahkan Keterangan** untuk menampilkan kolom teks (maks. 120 karakter). Bila tidak dicentang, kolom disembunyikan dan foto tampil seperti biasa (default: tanpa keterangan).

- Keterangan disimpan **per foto** (ikut Backup dan Restore) dan tidak mengubah foto maupun timestamp aslinya. Teks yang sudah diketik tetap tersimpan bila kotak dicentang ulang.
- Di PDF urutannya: **foto → keterangan → timestamp**, rata tengah. Keterangan hanya tampil bila **diaktifkan dan diisi**.
- Foto tanpa keterangan memakai tata letak yang sama seperti sebelumnya; hanya foto berketerangan yang sedikit lebih pendek untuk memberi ruang teks.
- Ukuran huruf keterangan menyesuaikan lebar kotak (11 → 6,5 pt) dan maksimal 3 baris. Bila foto per halaman sangat banyak dan teks terlalu panjang, teks dipotong dengan "…" dan aplikasi memberi peringatan di layar pratinjau.

## Logo perusahaan di header

Di **Pengaturan PDF → Logo perusahaan**, pilih gambar PNG, JPG, atau WebP (PNG transparan paling rapi). Setelah diunggah, atur:

- **Tampilkan logo di header** (sakelar), **posisi** kiri / tengah / kanan, dan **tinggi** 8–30 mm.
- Posisi kiri/kanan: judul tetap berada di tengah halaman; posisi tengah: logo di atas judul.
- Lebar logo dibatasi otomatis agar tidak mendesak judul; rasio asli tidak diubah. Ruang header ikut dihitung sehingga foto tidak bergeser ke area header.
- Logo disimpan di proyek (IndexedDB), ikut **Backup** (ZIP: `logo/logo.*`; JSON: Base64) dan dipulihkan saat **Restore**. Logo di atas 1200 px diperkecil saat diunggah.

## Timestamp foto

Urutan deteksi:

| Sumber | Arti |
| --- | --- |
| **EXIF** | `DateTimeOriginal`, lalu `DateTimeDigitized`: waktu asli dari metadata foto. |
| **FILE** | Waktu file diterima/tersimpan di perangkat (`lastModified`). Hanya **perkiraan**, bukan jaminan waktu pengambilan foto. |
| **MANUAL** | Diisi atau diedit pengguna. Tidak pernah diubah otomatis setelahnya. |
| **KOSONG** | Tidak ada sumber waktu sama sekali; isi manual. |

WhatsApp umumnya menghapus EXIF saat foto dikirim sebagai gambar biasa, sehingga kebanyakan foto akan memakai sumber **FILE**. Periksa dan koreksi bila perlu. Untuk mempertahankan waktu asli, minta pengirim memakai opsi **Dokumen** saat mengirim foto.

Waktu ditampilkan pada zona **Asia/Jakarta** dengan format `28 November 2026 | 08:35:12`. Di dialog Edit, tombol **Kembalikan deteksi awal** mengembalikan nilai hasil deteksi otomatis.

## Backup dan Restore

Data hanya tersimpan di browser perangkat ini. Lakukan backup rutin; data bisa hilang bila data situs/aplikasi dibersihkan. Backup mencakup **seluruh proyek** (aktif dan arsip).

- **ZIP (disarankan):** `backup.json` di root, dan satu folder per proyek `projects/NN_nama/` berisi `project.json`, `settings.json`, `photos/` (foto sebagai file terpisah), dan `logo/` bila ada.
- **JSON:** satu file mandiri, foto dalam Base64 (sekitar sepertiga lebih besar). Dibatasi 150 MB; di atas itu gunakan ZIP.
- **Restore:** pilih file ZIP atau JSON. Dialog konfirmasi mencantumkan tiap proyek di file: proyek baru ditambahkan, proyek dengan ID yang sama **diganti isinya** setelah Anda setuju, proyek lain tidak disentuh. Restore per proyek bersifat atomik, foto rusak dilewati dan dilaporkan. Backup versi lama (satu proyek) tetap bisa dipulihkan sebagai proyek baru.
- Halaman **Pengaturan** menampilkan pemakaian penyimpanan; peringatan muncul bila hampir penuh.

## Splash screen, getar, dan suara

- **Splash screen** tampil saat aplikasi dibuka, dengan spinner, bilah kemajuan, dan teks status ("Mempersiapkan aplikasi…", "Membuka penyimpanan…", "Memuat foto…"). Beranda muncul dengan transisi halus begitu penyimpanan dan data siap; splash ditahan paling lama sekitar 0,8 detik agar tidak berkedip. Pada Android, layar pembuka bawaan sistem memakai ikon dan warna dari `manifest.json`.
- **Getar dan suara** untuk tombol ditekan, proses berhasil, gagal, dan notifikasi. Suara disintesis lewat Web Audio (tidak ada berkas audio, tetap bekerja offline). Keduanya bisa dinyalakan atau dimatikan terpisah di kartu **Getar dan suara** pada Beranda; pilihan tersimpan di perangkat.
- Getar memakai Vibration API yang didukung Chrome/Edge/Firefox di Android; iPhone tidak mendukungnya sehingga pengaturan getar dinonaktifkan di sana. Suara mengikuti volume media perangkat.

## Tampilan

Antarmuka mobile-first: navigasi bawah (Beranda, Upload, Foto, PDF, Backup; menjadi rel samping di layar lebar), ikon garis konsisten, tombol minimal 44 px, bilah aksi menempel di bawah, dialog berbentuk bottom sheet di HP, serta mode gelap otomatis mengikuti pengaturan perangkat.

## Catatan teknis

- Foto asli disimpan apa adanya di IndexedDB dan di backup (tanpa kompresi ulang). Hanya saat menyusun halaman cetak, foto yang resolusinya jauh melebihi kebutuhan diperkecil sementara ke ±300 dpi pada ukuran tampilnya di kertas (batas 1200–2400 px sisi terpanjang), supaya memori HP dan ukuran PDF tetap wajar. Contoh: 40 foto 12 MP dengan 4 foto per halaman menghasilkan PDF sekitar 8 MB. Foto yang resolusinya sudah mendekati kebutuhan dipakai tanpa perubahan.
- Tata letak dihitung dalam milimeter dengan `@page { size: A4 portrait; margin: 0 }`; margin halaman diatur lewat pengaturan aplikasi (5–25 mm). Header, timestamp, dan nomor halaman ikut tercetak; elemen antarmuka aplikasi tidak.
- **Layout otomatis 1–24 foto per halaman.** Untuk jumlah yang dipilih, aplikasi mencoba semua susunan kolom × baris (sampai 8 kolom) dan memilih yang menghasilkan foto paling besar, dihitung dari rasio foto yang sebenarnya. Foto landscape cenderung mendapat lebih banyak baris (contoh 24 foto: 4 kolom × 6 baris), foto portrait lebih banyak kolom (6 kolom × 4 baris). Rasio asli foto selalu dipertahankan; foto tidak dipotong atau ditarik.
- **Keterbacaan saat foto banyak:** jarak antarfoto mengecil bertahap (4 → 3 → 2,5 mm), ukuran huruf timestamp menyesuaikan lebar sel (maksimum 8,5 pt), dan bila sel terlalu sempit timestamp dibuat dua baris (tanggal / jam). Aplikasi memberi peringatan bila foto menjadi sangat kecil (di bawah ±25 mm).
- Halaman terakhir memakai ukuran sel yang sama dengan halaman lain, baris terakhir yang tidak penuh dipusatkan, dan tidak ada kotak kosong untuk foto yang tidak ada.
- Pengaturan lama (1–6 foto per halaman) tetap valid saat Restore atau pembaruan aplikasi.
- Format foto: JPG, PNG, WebP. HEIC/HEIF tidak didukung browser; ubah dulu ke JPG.
- ZIP64 (arsip di atas 4 GB) tidak didukung.
- Memperbarui aplikasi: unggah file baru ke repository. Service worker memuat versi terbaru pada pembukaan berikutnya. Untuk memaksa pembersihan cache lama, ubah `CACHE_VERSION` di `sw.js`.

## Struktur file

```
index.html      Halaman dan kerangka antarmuka
style.css       Gaya (mobile-first, bahasa visual Material 3, mode gelap), termasuk @media print dan @page
script.js       Routing, upload, kelola foto, pengaturan, backup, cetak
db.js           IndexedDB (proyek dan foto)
photo.js        Deteksi format, pembaca EXIF, timestamp, thumbnail
pdf.js          Penyusun halaman A4 untuk print
backup.js       Backup/restore JSON dan ZIP (penulis dan pembaca ZIP sendiri)
manifest.json   Web App Manifest
feedback.js     Getar dan suara (Vibration API, Web Audio)
sw.js           Service worker (offline)
icons/          icon-192.png, icon-512.png
```

## Menjalankan secara lokal

Service worker dan IndexedDB membutuhkan `http://localhost` atau HTTPS, jadi jangan membuka `index.html` langsung dari folder. Dari folder aplikasi:

```
python3 -m http.server 8000
```

Lalu buka `http://localhost:8000`.
