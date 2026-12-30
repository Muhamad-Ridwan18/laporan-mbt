# Laporan keluhan faskes

Halaman terpisah dengan data sendiri-sendiri: keluhan faskes (`/`), Task SIMRS (`/task-simrs`), Task Klikmedis (`/task-klikmedis`), dan checklist UAT VClaim (`/uat-vclaim`, dengan daftar persiapan di `/uat-vclaim/persiapan`).

Tabel pencatatan keluhan faskes yang diisi seperti spreadsheet, dengan foto before dan after ukuran asli. Tanpa dependensi, hanya butuh Node 18 ke atas.

## Menjalankan di komputer sendiri

```sh
TERBUKA=1 TANPA_HTTPS=1 npm start
```

Buka http://127.0.0.1:3000. Jalankan `npm test` untuk pengujian.

## Pengaturan

| Variabel | Bawaan | Guna |
| --- | --- | --- |
| `PORT` | `3000` | Port server |
| `HOST` | `127.0.0.1` | Alamat server, biarkan lokal kalau memakai proxy |
| `DATA_DIR` | `./data` | Tempat data dan foto |
| `KUNCI_LINK` | kosong | Teks acak minimal 20 karakter. Aplikasi hanya terbuka lewat `/b/<kunci>`, lalu diingat di perangkat itu selama setahun |
| `TERBUKA` | kosong | Isi `1` kalau siapa saja boleh membuka dan mengubah data tanpa kunci |
| `TANPA_HTTPS` | kosong | Isi `1` hanya untuk mencoba di komputer sendiri |

Di server, letakkan aplikasi di belakang proxy HTTPS (misalnya nginx) yang mengirim `X-Real-IP`, menerima unggahan sampai 32 MB, dan mematikan buffering untuk `/api/langganan`.

## Data

Semua data ada di `DATA_DIR` dan tidak pernah masuk repo ini. Foto bisa memuat data pasien. Tiap halaman punya file sendiri: `keluhan.json`, `simrs.json`, `klikmedis.json`, `uat.json`, dan `uatsiap.json`. Salinannya dibuat setiap hari di `DATA_DIR/cadangan` dan disimpan 30 hari. Baris yang dihapus dicatat di `cadangan/terhapus.jsonl`, dan foto yang dihapus disimpan 30 hari di `cadangan/foto`. Semua itu ada di server yang sama, jadi cadangkan juga seluruh `DATA_DIR` secara berkala.

Tidak ada login. Mengganti `KUNCI_LINK` mematikan link lama di semua perangkat.

## Permintaan client di Task SIMRS

Selain Tugas, Status, Tanggal Selesai, dan PIC, halaman ini punya kolom Modul, Prioritas, dan Sumber. Penjelasan panjang (kondisi, masalah, alasan, hasil yang diharapkan, dan catatan developer) dibuka lewat "Lihat detail" di baris tugas.

## PDF UAT

Di tab UAT VClaim, "Unggah PDF" menyimpan satu dokumen (maksimal 32 MB) ke `DATA_DIR/uat.pdf`. Setelah itu tiap skenario punya tautan yang membuka PDF di halaman pada kolom Hal. PDF. PDF yang diganti disimpan 30 hari di `cadangan/foto`.

## Dipasang sebagai aplikasi

Tombol "Pasang aplikasi" memasang situs ini di komputer atau HP dengan ikon sendiri (butuh HTTPS). Aplikasi selalu mengambil tampilan dan data dari server. Yang disimpan `sw.js` untuk dipakai tanpa koneksi hanya halaman pemberitahuan `luring.html`, bukan data atau foto.

## Memasukkan daftar tugas

```sh
node impor.js simrs http://127.0.0.1:3000 < tugas.tsv
```

Tiap baris berisi tugas, status, tanggal selesai (hh/bb/tttt), dan PIC, dipisah tab. Hanya berjalan kalau tabel tujuannya masih kosong.
