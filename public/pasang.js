// Memasang situs sebagai aplikasi di komputer dan HP.
(() => {
  const tombol = document.getElementById('pasang'), cara = document.getElementById('cara'), ua = navigator.userAgent
  const terpasang = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {})
  let tawaran = null
  const petunjuk = () => {
    if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'Buka situs ini di Safari, ketuk tombol Bagikan (kotak dengan panah ke atas), pilih "Tambah ke Layar Utama", lalu ketuk Tambah. Kalau tombol Bagikan tidak terlihat, ketuk tombol titik tiga dulu.'
    if (/Android/.test(ua)) return 'Buka situs ini di Chrome, ketuk menu tiga titik di pojok kanan atas, lalu pilih "Tambahkan ke layar utama" atau "Instal aplikasi".'
    if (/Macintosh/.test(ua) && !/Chrome|Firefox/.test(ua)) return 'Di Safari, buka menu File, lalu pilih "Tambah ke Dock".'
    return 'Buka situs ini di Chrome atau Edge, lalu klik ikon pasang di ujung kanan kolom alamat. Kalau ikonnya tidak ada, aplikasi mungkin sudah terpasang di komputer ini.'
  }
  tombol.hidden = terpasang()
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); tawaran = e; tombol.hidden = false })
  addEventListener('appinstalled', () => { tawaran = null; tombol.hidden = true })
  tombol.onclick = async () => {
    if (tawaran) { const t = tawaran; tawaran = null; await t.prompt(); return }
    document.getElementById('carap').textContent = petunjuk(); cara.showModal()
  }
  document.getElementById('caraok').onclick = () => cara.close()
})()
