# Laporan keluhan faskes

Tabel pencatatan keluhan faskes yang diisi seperti spreadsheet, dengan foto before dan after ukuran asli. Tanpa dependensi, hanya butuh Node 18 ke atas.

## Menjalankan di komputer sendiri

```sh
echo 'kata-sandi-anda' | node akun.js nama-anda --admin
TANPA_HTTPS=1 npm start
```

Buka http://127.0.0.1:3000. Jalankan `npm test` untuk pengujian.

## Pengaturan

| Variabel | Bawaan | Guna |
| --- | --- | --- |
| `PORT` | `3000` | Port server |
| `HOST` | `127.0.0.1` | Alamat server, biarkan lokal kalau memakai proxy |
| `DATA_DIR` | `./data` | Tempat data, foto, akun, dan sesi |
| `TANPA_HTTPS` | kosong | Isi `1` hanya untuk mencoba di komputer sendiri |

Di server, letakkan aplikasi di belakang proxy HTTPS (misalnya nginx) yang mengirim `X-Real-IP`, menerima unggahan sampai 32 MB, dan mematikan buffering untuk `/api/langganan`.

## Data

Semua data ada di `DATA_DIR` dan tidak pernah masuk repo ini. Foto bisa memuat data pasien. Salinan `keluhan.json` dibuat setiap hari di `DATA_DIR/cadangan` dan disimpan 30 hari. Foto tidak ikut dicadangkan, jadi cadangkan seluruh `DATA_DIR` secara berkala.

Akun baru ditambahkan admin lewat halaman Akun.
