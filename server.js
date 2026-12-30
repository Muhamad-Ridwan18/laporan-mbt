// Server laporan keluhan faskes. Tanpa dependensi, butuh Node 18 ke atas.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

const PUBLIK = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public')
// pilihan: kolom yang isinya hanya boleh salah satu dari daftar (atau kosong).
const TUGAS = { teks: ['tugas', 'status', 'selesai', 'pic'], tanggal: ['selesai'], pilihan: { status: ['Belum', 'On Progress', 'Sudah'] }, foto: [] }
// Task SIMRS juga menampung permintaan client, lengkap dengan penjelasannya.
const SIMRS = {
  ...TUGAS, pilihan: { ...TUGAS.pilihan, prioritas: ['High', 'Medium', 'Low'] },
  teks: [...TUGAS.teks, 'modul', 'prioritas', 'sumber', 'diajukan', 'jenis', 'kondisi', 'masalah', 'alasan', 'hasil', 'catatan'], tanggal: ['selesai', 'diajukan']
}
// Tiap tabel punya file sendiri di DATA_DIR, jadi datanya tidak bercampur.
const TABEL = {
  keluhan: {
    teks: ['tanggal', 'faskes', 'pelapor', 'masalah', 'website', 'pic', 'status', 'mulai', 'target', 'selesai', 'catatan', 'update'],
    tanggal: ['tanggal', 'mulai', 'target', 'selesai'], foto: ['before', 'after'],
    pilihan: { status: ['Baru', 'Diverifikasi', 'Dalam Pengerjaan', 'Menunggu Faskes', 'Selesai', 'Dibatalkan'] }
  },
  simrs: SIMRS,
  klikmedis: TUGAS,
  // Checklist UAT VClaim: skenario uji dan daftar persiapannya.
  // Kolom lama (tanda di PDF lama) tidak lagi ditampilkan, tetapi isinya tetap disimpan.
  uat: { teks: ['kode', 'skenario', 'siapkan', 'cek', 'lama', 'harapan', 'analisis', 'modul', 'hal', 'catatan'], tanggal: [], pilihan: { cek: ['Ya'], lama: ['Dicentang', 'Kosong'] }, foto: ['foto'] },
  uatsiap: { teks: ['siapkan', 'cek', 'kelompok', 'sumber', 'catatan'], tanggal: [], pilihan: { cek: ['Ya'] }, foto: [] }
}
const HALAMAN = ['/', '/task-simrs', '/task-klikmedis', '/uat-vclaim', '/uat-vclaim/persiapan']
const JENIS = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' }
// Berkas untuk memasang situs sebagai aplikasi. Tidak memuat data, jadi boleh dibuka tanpa kunci.
const APLIKASI = {
  '/sw.js': 'text/javascript; charset=utf-8', '/pasang.js': 'text/javascript; charset=utf-8', '/luring.html': 'text/html; charset=utf-8',
  '/aplikasi.webmanifest': 'application/manifest+json; charset=utf-8',
  '/ikon-180.png': 'image/png', '/ikon-192.png': 'image/png', '/ikon-512.png': 'image/png', '/ikon-penuh-512.png': 'image/png'
}
// Berubah setiap kali tampilan berubah, supaya aplikasi yang dibiarkan terbuka tahu harus memuat ulang.
const VERSI = crypto.createHash('sha256').update(Buffer.concat(fs.readdirSync(PUBLIK).sort().map(n => fs.readFileSync(path.join(PUBLIK, n))))).digest('hex').slice(0, 12)
const MAKS_FOTO = 32 * 1024 * 1024

class Galat extends Error { constructor(kode, pesan) { super(pesan); this.kode = kode } }

export function tulisAman(file, isi) {
  const tmp = file + '.tmp'
  const fd = fs.openSync(tmp, 'w', 0o600)
  try { fs.writeSync(fd, isi); fs.fsyncSync(fd) } finally { fs.closeSync(fd) }
  fs.renameSync(tmp, file)
}
const baca = (file, kosong) => {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch (e) { if (e.code === 'ENOENT') return kosong; throw e }
}

function jenisFoto(b) {
  if (b.length < 12) return null
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png'
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg'
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'webp'
  if (/^GIF8[79]a/.test(b.toString('latin1', 0, 6))) return 'gif'
  return null
}

function periksa(isi, t) {
  if (!isi || typeof isi !== 'object' || Array.isArray(isi)) throw new Galat(400, 'Data tidak dikenali.')
  const hasil = {}
  for (const [k, v] of Object.entries(isi)) {
    if (t.teks.includes(k)) {
      if (typeof v !== 'string' || v.length > 10000) throw new Galat(400, `Isi ${k} tidak valid.`)
      if (t.tanggal.includes(k) && v && !/^\d{4}-\d\d-\d\d$/.test(v)) throw new Galat(400, 'Tanggal tidak valid.')
      if (v && t.pilihan[k]?.includes(v) === false) throw new Galat(400, `Isi ${k} tidak valid.`)
      hasil[k] = v
    } else if (t.foto.includes(k)) {
      if (!Array.isArray(v) || v.length > 100 || v.some(p => !/^[a-f0-9]{32}$/.test(p?.id))) throw new Galat(400, 'Daftar foto tidak valid.')
      hasil[k] = v.map(p => ({ id: p.id, rot: [90, 180, 270].includes(p.rot) ? p.rot : 0 }))
    }
  }
  return hasil
}

// kunci: teks acak di link rahasia /b/<kunci>. Kosong berarti terbuka untuk siapa saja.
export function buatServer({ data, kunci = '', aman = true }) {
  if (kunci && !/^[A-Za-z0-9_-]{20,100}$/.test(kunci)) throw new Error('KUNCI_LINK harus 20 sampai 100 huruf atau angka.')
  const dirFoto = path.join(data, 'foto'), dirCadangan = path.join(data, 'cadangan'), dirBuang = path.join(dirCadangan, 'foto')
  for (const d of [data, dirFoto, dirCadangan, dirBuang]) fs.mkdirSync(d, { recursive: true, mode: 0o700 })
  const isiTabel = Object.fromEntries(Object.keys(TABEL).map(n => [n, new Map(Object.entries(baca(path.join(data, n + '.json'), {})))]))
  const fPilihan = path.join(data, 'pilihan.json')
  let website = baca(fPilihan, { website: ['KLIKMEDIS', 'KLIKSIMPUS', 'V3 KLIKMEDIS'] }).website
  // Dokumen PDF UAT disimpan di DATA_DIR, bukan di repo. Nilainya 0 kalau belum ada.
  const fPdf = path.join(data, 'uat.pdf'), versiPdf = () => { try { return Math.round(fs.statSync(fPdf).mtimeMs) } catch { return 0 } }
  const pendengar = new Set(), COOKIE = aman ? '__Host-akses' : 'akses'

  function simpan(nama, baru) {
    const file = path.join(data, nama + '.json'), hari = path.join(dirCadangan, `${nama}-${new Date().toISOString().slice(0, 10)}.json`)
    if (fs.existsSync(file) && !fs.existsSync(hari)) {
      fs.copyFileSync(file, hari)
      for (const f of fs.readdirSync(dirCadangan).filter(f => f.startsWith(nama + '-') && f.endsWith('.json')).sort().slice(0, -30)) fs.unlinkSync(path.join(dirCadangan, f))
    }
    tulisAman(file, JSON.stringify(Object.fromEntries(baru)))
    isiTabel[nama] = baru
  }
  const nomorAkhir = m => Math.max(0, ...[...m.values()].map(k => k.no || 0))
  // Seperti menghapus baris di spreadsheet: nomor di bawahnya naik satu.
  const naikkan = (m, n) => new Map([...m].map(([id, k]) => [id, k.no > n ? { ...k, no: k.no - 1 } : k]))
  const kabari = (nama, jenis, isi) => { for (const p of pendengar) if (p.nama === nama) p.res.write(`event: ${jenis}\ndata: ${JSON.stringify(isi)}\n\n`) }
  const sidik = t => crypto.createHash('sha256').update(t).digest()
  const izin = kunci && sidik('akses ' + kunci).toString('hex')
  const samaKunci = t => crypto.timingSafeEqual(sidik(t), sidik(kunci))
  const boleh = req => !kunci || crypto.timingSafeEqual(sidik(new RegExp(`(?:^|; )${COOKIE}=([a-f0-9]{64})`).exec(req.headers.cookie || '')?.[1] || ''), sidik(izin))
  const badan = (req, maks) => new Promise((ok, tolak) => {
    const potong = []; let n = 0
    if (+req.headers['content-length'] > maks) { req.resume(); return tolak(new Galat(413, 'Ukuran terlalu besar.')) }
    req.on('data', b => { n += b.length; if (n > maks) { tolak(new Galat(413, 'Ukuran terlalu besar.')); req.destroy() } else potong.push(b) })
    req.on('end', () => ok(Buffer.concat(potong))); req.on('error', tolak); req.on('aborted', () => tolak(new Galat(400, 'Terputus.')))
  })
  const json = async req => { try { return JSON.parse(await badan(req, 512 * 1024)) } catch (e) { throw e instanceof Galat ? e : new Galat(400, 'Data tidak dikenali.') } }
  const kirim = (res, kode, isi, kepala = {}) => { res.writeHead(kode, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...kepala }); res.end(JSON.stringify(isi)) }
  const file = (res, nama, tipe) => { res.writeHead(200, { 'Content-Type': tipe, 'Cache-Control': 'no-cache' }); fs.createReadStream(path.join(PUBLIK, nama)).pipe(res) }
  const letakFoto = id => Object.keys(JENIS).map(e => [path.join(dirFoto, `${id}.${e}`), JENIS[e]]).find(([f]) => fs.existsSync(f))
  const hapusFoto = id => { const f = letakFoto(id); if (f) { const ke = path.join(dirBuang, path.basename(f[0])); fs.renameSync(f[0], ke); fs.utimesSync(ke, new Date(), new Date()) } }
  // Foto yang dihapus disimpan dulu 30 hari di cadangan/foto.
  const bersihkan = () => { for (const n of fs.readdirSync(dirBuang)) { const f = path.join(dirBuang, n); if (Date.now() - fs.statSync(f).mtimeMs > 30 * 86400e3) fs.unlinkSync(f) } }
  bersihkan()
  const harian = setInterval(bersihkan, 86400e3); harian.unref()

  async function layani(req, res) {
    const alamat = new URL(req.url, 'http://x'), url = alamat.pathname, m = req.method
    res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('X-Frame-Options', 'DENY'); res.setHeader('Referrer-Policy', 'no-referrer'); res.setHeader('X-Robots-Tag', 'noindex')
    res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob:; connect-src 'self'; frame-src 'self'; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'")
    if (aman) res.setHeader('Strict-Transport-Security', 'max-age=31536000')
    const masuk = boleh(req)

    if (m === 'GET' && url === '/sehat') return kirim(res, 200, { ok: true })
    if (m === 'GET' && url === '/robots.txt') { res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end('User-agent: *\nDisallow: /\n') }
    if (m === 'GET' && HALAMAN.includes(url)) return file(res, masuk ? 'index.html' : 'tutup.html', 'text/html; charset=utf-8')
    if (kunci && m === 'GET' && url.startsWith('/b/') && samaKunci(url.slice(3))) {
      res.writeHead(303, { Location: '/', 'Cache-Control': 'no-store', 'Set-Cookie': `${COOKIE}=${izin}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${aman ? '; Secure' : ''}` }); return res.end()
    }
    if (m === 'GET' && /^\/(app|data)\.js$/.test(url)) return file(res, url.slice(1), 'text/javascript; charset=utf-8')
    if (m === 'GET' && url === '/halaman.css') return file(res, 'halaman.css', 'text/css; charset=utf-8')
    if (m === 'GET' && Object.hasOwn(APLIKASI, url)) return file(res, url.slice(1), APLIKASI[url])
    // Header khusus ini tidak bisa dikirim situs lain tanpa izin CORS.
    if (m !== 'GET' && req.headers['x-laporan'] !== '1') throw new Galat(403, 'Permintaan ditolak.')

    if (!masuk) throw new Galat(401, 'Buka lewat link yang diberikan.')
    if (m === 'GET' && url === '/api/link') return kirim(res, 200, { jalur: kunci ? '/b/' + kunci : '/' })

    if (m === 'GET' && url === '/api/langganan') {
      const nama = alamat.searchParams.get('tabel') || 'keluhan'
      if (!Object.hasOwn(TABEL, nama)) throw new Galat(404, 'Tabel tidak ditemukan.')
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' })
      res.write(`retry: 3000\nevent: versi\ndata: "${VERSI}"\n\nevent: pilihan\ndata: ${JSON.stringify(website)}\n\n${nama === 'uat' ? `event: pdf\ndata: ${versiPdf()}\n\n` : ''}event: semua\ndata: ${JSON.stringify(Object.fromEntries(isiTabel[nama]))}\n\n`)
      const p = { res, nama }; pendengar.add(p); res.on('close', () => pendengar.delete(p)); return
    }
    if (url === '/api/pilihan' && (m === 'POST' || m === 'DELETE')) {
      const nama = String((await json(req))?.nama ?? '').trim().replace(/\s+/g, ' ')
      if (!nama || nama.length > 60) throw new Galat(400, 'Nama pilihan 1 sampai 60 karakter.')
      const sama = w => w.toLowerCase() === nama.toLowerCase(), baru = m === 'DELETE' ? website.filter(w => !sama(w)) : website.some(sama) ? website : [...website, nama]
      if (baru.length > 100) throw new Galat(400, 'Pilihan maksimal 100.')
      tulisAman(fPilihan, JSON.stringify({ website: baru })); website = baru; kabari('keluhan', 'pilihan', website); return kirim(res, 200, website)
    }
    const [, nama, id, urut] = /^\/api\/(keluhan|simrs|klikmedis|uatsiap|uat)\/(?:nomor\/(\d{1,6})$|([a-z0-9]{1,40})$)/.exec(url)?.map((v, i, a) => [v, a[1], a[3], +a[2] || 0][i]) || []
    const tabel = TABEL[nama], isian = isiTabel[nama]
    if (id && (m === 'PUT' || m === 'PATCH')) {
      const mentah = await json(req), isi = periksa(mentah, tabel), kini = isiTabel[nama], ada = kini.get(id)
      if (m === 'PATCH' && !ada) throw new Galat(404, 'Baris ini sudah dihapus.')
      const akhir = nomorAkhir(kini), mau = mentah.no, bebas = Number.isInteger(mau) && mau > 0 && mau <= akhir + 50 && ![...kini.values()].some(k => k.no === mau)
      const no = ada?.no ?? (bebas ? mau : akhir + 1)
      const jadi = { ...Object.fromEntries([...tabel.teks.map(k => [k, '']), ...tabel.foto.map(k => [k, []])]), ...ada, ...isi, no, diubah: Date.now() }
      simpan(nama, new Map(kini).set(id, jadi)); kabari(nama, 'ubah', { id, isi: jadi }); return kirim(res, 200, jadi)
    }
    if (id && m === 'DELETE') {
      const ada = isian.get(id)
      if (ada) {
        fs.appendFileSync(path.join(dirCadangan, 'terhapus.jsonl'), JSON.stringify({ tabel: nama, id, dihapus: new Date().toISOString(), isi: ada }) + '\n', { mode: 0o600 })
        const baru = new Map(isian); baru.delete(id); simpan(nama, naikkan(baru, ada.no)); kabari(nama, 'semua', Object.fromEntries(isiTabel[nama]))
        for (const k of tabel.foto) for (const p of ada[k] || []) hapusFoto(p.id)
      }
      return kirim(res, 200, { ok: true })
    }
    if (urut && m === 'DELETE') {
      if ([...isian.values()].some(k => k.no === urut)) throw new Galat(409, 'Baris ini sudah terisi.')
      if (urut < nomorAkhir(isian)) { simpan(nama, naikkan(isian, urut)); kabari(nama, 'semua', Object.fromEntries(isiTabel[nama])) }
      return kirim(res, 200, { ok: true })
    }
    if (m === 'POST' && url === '/api/foto') {
      const b = await badan(req, MAKS_FOTO), e = jenisFoto(b)
      if (!e) throw new Galat(415, 'Gunakan gambar PNG, JPG, WEBP, atau GIF.')
      const baru = crypto.randomBytes(16).toString('hex'); await fs.promises.writeFile(path.join(dirFoto, `${baru}.${e}`), b, { mode: 0o600 }); return kirim(res, 200, { id: baru })
    }
    if (m === 'POST' && url === '/api/pdf') {
      const b = await badan(req, MAKS_FOTO)
      if (b.toString('latin1', 0, 5) !== '%PDF-') throw new Galat(415, 'File ini bukan PDF.')
      const tmp = fPdf + '.tmp'; await fs.promises.writeFile(tmp, b, { mode: 0o600 })
      // PDF sebelumnya disimpan 30 hari di cadangan/foto, sama seperti foto yang dihapus.
      if (versiPdf()) { const ke = path.join(dirBuang, `uat-${Date.now()}.pdf`); fs.renameSync(fPdf, ke); fs.utimesSync(ke, new Date(), new Date()) }
      fs.renameSync(tmp, fPdf); kabari('uat', 'pdf', versiPdf()); return kirim(res, 200, { versi: versiPdf() })
    }
    if (m === 'GET' && url === '/uat-vclaim/dokumen.pdf') {
      if (!versiPdf()) throw new Galat(404, 'PDF belum diunggah.')
      const n = fs.statSync(fPdf).size, p = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || ''), a = p ? +p[1] : 0, z = p && p[2] ? Math.min(+p[2], n - 1) : n - 1
      if (a > z) { res.writeHead(416, { 'Content-Range': `bytes */${n}` }); return res.end() }
      // Penampil PDF bawaan browser tidak jalan dengan CSP halaman yang ketat.
      res.setHeader('Content-Security-Policy', "frame-ancestors 'self'"); res.setHeader('X-Frame-Options', 'SAMEORIGIN')
      res.writeHead(p ? 206 : 200, { 'Content-Type': 'application/pdf', 'Content-Disposition': 'inline; filename="uat-vclaim.pdf"', 'Cache-Control': alamat.searchParams.has('v') ? 'private, max-age=86400' : 'private, no-store', 'Accept-Ranges': 'bytes', 'Content-Length': z - a + 1, ...(p ? { 'Content-Range': `bytes ${a}-${z}/${n}` } : {}) })
      return void fs.createReadStream(fPdf, { start: a, end: z }).on('error', () => res.destroy()).pipe(res)
    }
    const foto = /^\/(?:api\/)?foto\/([a-f0-9]{32})$/.exec(url)?.[1]
    if (foto && m === 'DELETE' && url.startsWith('/api/')) {
      if (Object.entries(TABEL).some(([n, t]) => t.foto.some(f => [...isiTabel[n].values()].some(k => k[f]?.some(p => p.id === foto))))) throw new Galat(409, 'Foto masih dipakai.')
      hapusFoto(foto); return kirim(res, 200, { ok: true })
    }
    if (foto && m === 'GET') {
      const f = letakFoto(foto); if (!f) throw new Galat(404, 'Foto tidak ditemukan.')
      res.writeHead(200, { 'Content-Type': f[1], 'Cache-Control': 'private, max-age=31536000, immutable' }); return void fs.createReadStream(f[0]).on('error', () => res.destroy()).pipe(res)
    }
    throw new Galat(404, 'Halaman tidak ditemukan.')
  }
  const s = http.createServer((req, res) => layani(req, res).catch(e => {
    if (!(e instanceof Galat)) console.error(e)
    if (res.headersSent) return res.destroy()
    kirim(res, e instanceof Galat ? e.kode : 500, { pesan: e instanceof Galat ? e.message : 'Server bermasalah. Coba lagi.' })
  }))
  const detak = setInterval(() => { for (const p of pendengar) p.res.write(': detak\n\n') }, 25000)
  s.on('close', () => { clearInterval(detak); clearInterval(harian) })
  return s
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = +(process.env.PORT || 3000), alamat = process.env.HOST || '127.0.0.1'
  const kunci = process.env.KUNCI_LINK || ''
  if (!kunci && process.env.TERBUKA !== '1') { console.error('Isi KUNCI_LINK, atau TERBUKA=1 kalau semua orang memang boleh membuka dan mengubah data.'); process.exit(1) }
  buatServer({ data: process.env.DATA_DIR || './data', kunci, aman: process.env.TANPA_HTTPS !== '1' }).listen(port, alamat, () => console.log(`Berjalan di http://${alamat}:${port}`))
}
