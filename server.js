// Server laporan keluhan faskes. Tanpa dependensi, butuh Node 18 ke atas.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { bukaAkun } from './akun.js'

const PUBLIK = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public')
const TEKS = ['tanggal', 'faskes', 'pelapor', 'masalah', 'website', 'pic', 'status', 'mulai', 'target', 'selesai', 'catatan']
const TANGGAL = ['tanggal', 'mulai', 'target', 'selesai']
const STATUS = ['', 'Baru', 'Diverifikasi', 'Dalam Pengerjaan', 'Menunggu Faskes', 'Selesai', 'Dibatalkan']
const JENIS = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' }
const MAKS_FOTO = 32 * 1024 * 1024
const UMUR_SESI = 30 * 86400e3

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

export function buatServer({ data, aman = true }) {
  const dirFoto = path.join(data, 'foto'), dirCadangan = path.join(data, 'cadangan')
  for (const d of [data, dirFoto, dirCadangan]) fs.mkdirSync(d, { recursive: true, mode: 0o700 })
  const fKeluhan = path.join(data, 'keluhan.json'), fSesi = path.join(data, 'sesi.json')
  let keluhan = new Map(Object.entries(baca(fKeluhan, {})))
  let sesi = baca(fSesi, {})
  const akun = bukaAkun(data), pendengar = new Set(), gagal = new Map()
  const COOKIE = aman ? '__Host-sesi' : 'sesi'

  function simpan(baru) {
    const hari = path.join(dirCadangan, `keluhan-${new Date().toISOString().slice(0, 10)}.json`)
    if (fs.existsSync(fKeluhan) && !fs.existsSync(hari)) {
      fs.copyFileSync(fKeluhan, hari)
      for (const f of fs.readdirSync(dirCadangan).filter(f => /^keluhan-.*\.json$/.test(f)).sort().slice(0, -30)) fs.unlinkSync(path.join(dirCadangan, f))
    }
    tulisAman(fKeluhan, JSON.stringify(Object.fromEntries(baru)))
    keluhan = baru
  }
  const kabari = (jenis, isi) => { for (const p of pendengar) p.res.write(`event: ${jenis}\ndata: ${JSON.stringify(isi)}\n\n`) }
  const sidik = t => crypto.createHash('sha256').update(t).digest('hex')
  function siapa(req) {
    const t = new RegExp(`(?:^|; )${COOKIE}=([a-f0-9]{64})`).exec(req.headers.cookie || '')?.[1]
    const s = t && sesi[sidik(t)]
    if (!s || s.sampai < Date.now()) return null
    const a = akun.cari(s.nama)
    return a ? { nama: a.nama, admin: !!a.admin, token: sidik(t) } : null
  }
  const kue = (nilai, umur) => `${COOKIE}=${nilai}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${umur}${aman ? '; Secure' : ''}`
  function cabut(cocok) {
    sesi = Object.fromEntries(Object.entries(sesi).filter(([k, s]) => s.sampai > Date.now() && !cocok(k, s)))
    tulisAman(fSesi, JSON.stringify(sesi))
    for (const p of pendengar) if (!sesi[p.token]) p.res.end()
  }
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
  const hapusFoto = id => { const f = letakFoto(id); if (f) fs.unlinkSync(f[0]) }

  async function layani(req, res) {
    const url = new URL(req.url, 'http://x').pathname, m = req.method
    res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('X-Frame-Options', 'DENY'); res.setHeader('Referrer-Policy', 'no-referrer'); res.setHeader('X-Robots-Tag', 'noindex')
    res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'")
    if (aman) res.setHeader('Strict-Transport-Security', 'max-age=31536000')
    const saya = siapa(req)

    if (m === 'GET' && url === '/sehat') return kirim(res, 200, { ok: true })
    if (m === 'GET' && url === '/') return file(res, saya ? 'index.html' : 'masuk.html', 'text/html')
    if (m === 'GET' && url === '/akun') return file(res, saya ? 'akun.html' : 'masuk.html', 'text/html')
    if (m === 'GET' && /^\/(app|data|masuk|akun)\.js$/.test(url)) return file(res, url.slice(1), 'text/javascript')
    if (m === 'GET' && url === '/halaman.css') return file(res, 'halaman.css', 'text/css')
    // Header khusus ini tidak bisa dikirim situs lain tanpa izin CORS.
    if (m !== 'GET' && req.headers['x-laporan'] !== '1') throw new Galat(403, 'Permintaan ditolak.')

    if (m === 'POST' && url === '/api/masuk') {
      const { nama, sandi } = await json(req)
      if (typeof nama !== 'string' || typeof sandi !== 'string' || nama.length > 60 || sandi.length > 200) throw new Galat(400, 'Isi nama dan kata sandi.')
      const kini = Date.now(), kunci = [`ip ${req.headers['x-real-ip'] || req.socket.remoteAddress}`, `nama ${nama.trim().toLowerCase()}`]
      for (const [k, g] of gagal) if (g.sampai < kini) gagal.delete(k)
      if (kunci.some((k, i) => gagal.get(k)?.n >= (i ? 10 : 20))) throw new Galat(429, 'Terlalu banyak percobaan. Coba lagi 15 menit lagi.')
      for (const k of kunci) { const g = gagal.get(k) || { n: 0, sampai: kini + 15 * 60e3 }; g.n++; gagal.set(k, g) }
      const a = await akun.cocok(nama, sandi)
      if (!a) throw new Galat(401, 'Nama atau kata sandi salah.')
      for (const k of kunci) gagal.delete(k)
      const t = crypto.randomBytes(32).toString('hex')
      sesi[sidik(t)] = { nama: a.nama, sampai: kini + UMUR_SESI }; cabut(() => false)
      return kirim(res, 200, { ok: true }, { 'Set-Cookie': kue(t, UMUR_SESI / 1000) })
    }
    if (!saya) throw new Galat(401, 'Silakan masuk lagi.')
    if (m === 'POST' && url === '/api/keluar') { cabut(k => k === saya.token); return kirim(res, 200, { ok: true }, { 'Set-Cookie': kue('', 0) }) }
    if (m === 'GET' && url === '/api/saya') return kirim(res, 200, { nama: saya.nama, admin: saya.admin })

    if (m === 'POST' && url === '/api/sandi') {
      const { lama, baru } = await json(req)
      if (!await akun.cocok(saya.nama, String(lama ?? ''))) throw new Galat(400, 'Kata sandi lama salah.')
      await akun.atur(saya.nama, baru); cabut((k, s) => s.nama === saya.nama && k !== saya.token)
      return kirim(res, 200, { ok: true })
    }
    if (url === '/api/akun' || url.startsWith('/api/akun/')) {
      if (!saya.admin) throw new Galat(403, 'Hanya admin yang bisa mengatur akun.')
      if (m === 'GET') return kirim(res, 200, akun.daftar())
      if (m === 'POST') { const { nama, sandi } = await json(req); const ada = akun.cari(nama); const a = await akun.atur(nama, sandi); if (ada && a.nama !== saya.nama) cabut((k, s) => s.nama === a.nama); return kirim(res, 200, { ok: true }) }
      if (m === 'DELETE') {
        const nama = decodeURIComponent(url.slice(10)); if (nama === saya.nama) throw new Galat(400, 'Akun yang sedang dipakai tidak bisa dihapus.')
        akun.hapus(nama); cabut((k, s) => s.nama === nama); return kirim(res, 200, { ok: true })
      }
    }

    if (m === 'GET' && url === '/api/langganan') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' })
      res.write(`retry: 3000\nevent: semua\ndata: ${JSON.stringify(Object.fromEntries(keluhan))}\n\n`)
      const p = { res, token: saya.token }; pendengar.add(p); res.on('close', () => pendengar.delete(p)); return
    }
    const id = /^\/api\/keluhan\/([a-z0-9]{1,40})$/.exec(url)?.[1]
    if (id && (m === 'PUT' || m === 'PATCH')) {
      const isi = periksa(await json(req)), ada = keluhan.get(id)
      if (m === 'PATCH' && !ada) throw new Galat(404, 'Baris ini sudah dihapus.')
      const no = ada?.no ?? Math.max(0, ...[...keluhan.values()].map(k => k.no || 0)) + 1
      const jadi = { ...Object.fromEntries(TEKS.map(k => [k, ''])), before: [], after: [], ...ada, ...isi, no, diubah: Date.now(), oleh: saya.nama }
      simpan(new Map(keluhan).set(id, jadi)); kabari('ubah', { id, isi: jadi }); return kirim(res, 200, jadi)
    }
    if (id && m === 'DELETE') {
      const ada = keluhan.get(id)
      if (ada) { const baru = new Map(keluhan); baru.delete(id); simpan(baru); kabari('ubah', { id, isi: null }); for (const p of [...ada.before, ...ada.after]) hapusFoto(p.id) }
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
    if (e.pesan) e = new Galat(400, e.pesan)
    if (!(e instanceof Galat)) console.error(e)
    if (res.headersSent) return res.destroy()
    kirim(res, e instanceof Galat ? e.kode : 500, { pesan: e instanceof Galat ? e.message : 'Server bermasalah. Coba lagi.' })
  }))
  const detak = setInterval(() => { for (const p of pendengar) p.res.write(': detak\n\n') }, 25000)
  s.on('close', () => clearInterval(detak))
  return s
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = +(process.env.PORT || 3000), alamat = process.env.HOST || '127.0.0.1'
  buatServer({ data: process.env.DATA_DIR || './data', aman: process.env.TANPA_HTTPS !== '1' }).listen(port, alamat, () => console.log(`Berjalan di http://${alamat}:${port}`))
}
