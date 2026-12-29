// Server laporan keluhan faskes. Tanpa dependensi, butuh Node 18 ke atas.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

const PUBLIK = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public')
const TEKS = ['tanggal', 'faskes', 'pelapor', 'masalah', 'website', 'pic', 'status', 'mulai', 'target', 'selesai', 'catatan', 'update']
const TANGGAL = ['tanggal', 'mulai', 'target', 'selesai']
const STATUS = ['', 'Baru', 'Diverifikasi', 'Dalam Pengerjaan', 'Menunggu Faskes', 'Selesai', 'Dibatalkan']
const JENIS = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' }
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

function periksa(isi) {
  if (!isi || typeof isi !== 'object' || Array.isArray(isi)) throw new Galat(400, 'Data tidak dikenali.')
  const hasil = {}
  for (const [k, v] of Object.entries(isi)) {
    if (TEKS.includes(k)) {
      if (typeof v !== 'string' || v.length > 10000) throw new Galat(400, `Isi ${k} tidak valid.`)
      if (TANGGAL.includes(k) && v && !/^\d{4}-\d\d-\d\d$/.test(v)) throw new Galat(400, 'Tanggal tidak valid.')
      if (k === 'status' && !STATUS.includes(v)) throw new Galat(400, 'Status tidak valid.')
      hasil[k] = v
    } else if (k === 'before' || k === 'after') {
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
  const fKeluhan = path.join(data, 'keluhan.json')
  let keluhan = new Map(Object.entries(baca(fKeluhan, {})))
  const fPilihan = path.join(data, 'pilihan.json')
  let website = baca(fPilihan, { website: ['KLIKMEDIS', 'KLIKSIMPUS', 'V3 KLIKMEDIS'] }).website
  const pendengar = new Set(), COOKIE = aman ? '__Host-akses' : 'akses'

  function simpan(baru) {
    const hari = path.join(dirCadangan, `keluhan-${new Date().toISOString().slice(0, 10)}.json`)
    if (fs.existsSync(fKeluhan) && !fs.existsSync(hari)) {
      fs.copyFileSync(fKeluhan, hari)
      for (const f of fs.readdirSync(dirCadangan).filter(f => /^keluhan-.*\.json$/.test(f)).sort().slice(0, -30)) fs.unlinkSync(path.join(dirCadangan, f))
    }
    tulisAman(fKeluhan, JSON.stringify(Object.fromEntries(baru)))
    keluhan = baru
  }
  const nomorAkhir = () => Math.max(0, ...[...keluhan.values()].map(k => k.no || 0))
  // Seperti menghapus baris di spreadsheet: nomor di bawahnya naik satu.
  const naikkan = (m, n) => new Map([...m].map(([id, k]) => [id, k.no > n ? { ...k, no: k.no - 1 } : k]))
  const kabari = (jenis, isi) => { for (const p of pendengar) p.res.write(`event: ${jenis}\ndata: ${JSON.stringify(isi)}\n\n`) }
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
  const file = (res, nama, tipe) => { res.writeHead(200, { 'Content-Type': tipe + '; charset=utf-8', 'Cache-Control': 'no-cache' }); fs.createReadStream(path.join(PUBLIK, nama)).pipe(res) }
  const letakFoto = id => Object.keys(JENIS).map(e => [path.join(dirFoto, `${id}.${e}`), JENIS[e]]).find(([f]) => fs.existsSync(f))
  const hapusFoto = id => { const f = letakFoto(id); if (f) { const ke = path.join(dirBuang, path.basename(f[0])); fs.renameSync(f[0], ke); fs.utimesSync(ke, new Date(), new Date()) } }
  // Foto yang dihapus disimpan dulu 30 hari di cadangan/foto.
  const bersihkan = () => { for (const n of fs.readdirSync(dirBuang)) { const f = path.join(dirBuang, n); if (Date.now() - fs.statSync(f).mtimeMs > 30 * 86400e3) fs.unlinkSync(f) } }
  bersihkan()
  const harian = setInterval(bersihkan, 86400e3); harian.unref()

  async function layani(req, res) {
    const url = new URL(req.url, 'http://x').pathname, m = req.method
    res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('X-Frame-Options', 'DENY'); res.setHeader('Referrer-Policy', 'no-referrer'); res.setHeader('X-Robots-Tag', 'noindex')
    res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'")
    if (aman) res.setHeader('Strict-Transport-Security', 'max-age=31536000')
    const masuk = boleh(req)

    if (m === 'GET' && url === '/sehat') return kirim(res, 200, { ok: true })
    if (m === 'GET' && url === '/robots.txt') { res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end('User-agent: *\nDisallow: /\n') }
    if (m === 'GET' && url === '/') return file(res, masuk ? 'index.html' : 'tutup.html', 'text/html')
    if (kunci && m === 'GET' && url.startsWith('/b/') && samaKunci(url.slice(3))) {
      res.writeHead(303, { Location: '/', 'Cache-Control': 'no-store', 'Set-Cookie': `${COOKIE}=${izin}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${aman ? '; Secure' : ''}` }); return res.end()
    }
    if (m === 'GET' && /^\/(app|data)\.js$/.test(url)) return file(res, url.slice(1), 'text/javascript')
    if (m === 'GET' && url === '/halaman.css') return file(res, 'halaman.css', 'text/css')
    // Header khusus ini tidak bisa dikirim situs lain tanpa izin CORS.
    if (m !== 'GET' && req.headers['x-laporan'] !== '1') throw new Galat(403, 'Permintaan ditolak.')

    if (!masuk) throw new Galat(401, 'Buka lewat link yang diberikan.')
    if (m === 'GET' && url === '/api/link') return kirim(res, 200, { jalur: kunci ? '/b/' + kunci : '/' })

    if (m === 'GET' && url === '/api/langganan') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' })
      res.write(`retry: 3000\nevent: pilihan\ndata: ${JSON.stringify(website)}\n\nevent: semua\ndata: ${JSON.stringify(Object.fromEntries(keluhan))}\n\n`)
      const p = { res }; pendengar.add(p); res.on('close', () => pendengar.delete(p)); return
    }
    if (url === '/api/pilihan' && (m === 'POST' || m === 'DELETE')) {
      const nama = String((await json(req))?.nama ?? '').trim().replace(/\s+/g, ' ')
      if (!nama || nama.length > 60) throw new Galat(400, 'Nama pilihan 1 sampai 60 karakter.')
      const sama = w => w.toLowerCase() === nama.toLowerCase(), baru = m === 'DELETE' ? website.filter(w => !sama(w)) : website.some(sama) ? website : [...website, nama]
      if (baru.length > 100) throw new Galat(400, 'Pilihan maksimal 100.')
      tulisAman(fPilihan, JSON.stringify({ website: baru })); website = baru; kabari('pilihan', website); return kirim(res, 200, website)
    }
    const id = /^\/api\/keluhan\/([a-z0-9]{1,40})$/.exec(url)?.[1]
    if (id && (m === 'PUT' || m === 'PATCH')) {
      const mentah = await json(req), isi = periksa(mentah), ada = keluhan.get(id)
      if (m === 'PATCH' && !ada) throw new Galat(404, 'Baris ini sudah dihapus.')
      const akhir = nomorAkhir(), mau = mentah.no, bebas = Number.isInteger(mau) && mau > 0 && mau <= akhir + 50 && ![...keluhan.values()].some(k => k.no === mau)
      const no = ada?.no ?? (bebas ? mau : akhir + 1)
      const jadi = { ...Object.fromEntries(TEKS.map(k => [k, ''])), before: [], after: [], ...ada, ...isi, no, diubah: Date.now() }
      simpan(new Map(keluhan).set(id, jadi)); kabari('ubah', { id, isi: jadi }); return kirim(res, 200, jadi)
    }
    if (id && m === 'DELETE') {
      const ada = keluhan.get(id)
      if (ada) { fs.appendFileSync(path.join(dirCadangan, 'terhapus.jsonl'), JSON.stringify({ id, dihapus: new Date().toISOString(), isi: ada }) + '\n', { mode: 0o600 }); const baru = new Map(keluhan); baru.delete(id); simpan(naikkan(baru, ada.no)); kabari('semua', Object.fromEntries(keluhan)); for (const p of [...ada.before, ...ada.after]) hapusFoto(p.id) }
      return kirim(res, 200, { ok: true })
    }
    const kosong = +(/^\/api\/nomor\/(\d{1,6})$/.exec(url)?.[1] || 0)
    if (kosong && m === 'DELETE') {
      if ([...keluhan.values()].some(k => k.no === kosong)) throw new Galat(409, 'Baris ini sudah terisi.')
      if (kosong < nomorAkhir()) { simpan(naikkan(keluhan, kosong)); kabari('semua', Object.fromEntries(keluhan)) }
      return kirim(res, 200, { ok: true })
    }
    if (m === 'POST' && url === '/api/foto') {
      const b = await badan(req, MAKS_FOTO), e = jenisFoto(b)
      if (!e) throw new Galat(415, 'Gunakan gambar PNG, JPG, WEBP, atau GIF.')
      const baru = crypto.randomBytes(16).toString('hex'); await fs.promises.writeFile(path.join(dirFoto, `${baru}.${e}`), b, { mode: 0o600 }); return kirim(res, 200, { id: baru })
    }
    const foto = /^\/(?:api\/)?foto\/([a-f0-9]{32})$/.exec(url)?.[1]
    if (foto && m === 'DELETE' && url.startsWith('/api/')) {
      if ([...keluhan.values()].some(k => [...k.before, ...k.after].some(p => p.id === foto))) throw new Galat(409, 'Foto masih dipakai.')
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
