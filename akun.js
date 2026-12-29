// Penyimpanan akun. Dari terminal: node akun.js <nama> [--admin]  (kata sandi dibaca dari stdin)
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'
const scrypt = promisify(crypto.scrypt), OPSI = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }

export function bukaAkun(data) {
  const file = path.join(data, 'akun.json')
  const semua = () => { try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch (e) { if (e.code === 'ENOENT') return []; throw e } }
  const tulis = a => { fs.writeFileSync(file + '.tmp', JSON.stringify(a), { mode: 0o600 }); fs.renameSync(file + '.tmp', file) }
  const rapi = n => String(n ?? '').trim().toLowerCase()
  const cari = n => semua().find(a => a.nama === rapi(n))
  const hash = async (sandi, garam) => (await scrypt(sandi, Buffer.from(garam, 'hex'), 32, OPSI))
  return {
    cari,
    daftar: () => semua().map(({ nama, admin }) => ({ nama, admin: !!admin })),
    async cocok(nama, sandi) {
      const a = cari(nama), h = await hash(sandi, a?.garam || '00'.repeat(16))
      return a && crypto.timingSafeEqual(h, Buffer.from(a.hash, 'hex')) ? a : null
    },
    async atur(nama, sandi, admin) {
      nama = rapi(nama)
      const salah = t => { throw Object.assign(new Error(t), { pesan: t }) }
      if (!/^[a-z0-9._-]{2,40}$/.test(nama)) salah('Nama akun 2 sampai 40 karakter: huruf, angka, titik, atau strip.')
      if (typeof sandi !== 'string' || sandi.length < 10 || sandi.length > 200) salah('Kata sandi minimal 10 karakter.')
      const garam = crypto.randomBytes(16).toString('hex'), h = (await hash(sandi, garam)).toString('hex')
      const a = semua(), lama = a.find(x => x.nama === nama), baru = { nama, garam, hash: h, admin: admin ?? !!lama?.admin }
      tulis([...a.filter(x => x.nama !== nama), baru]); return baru
    },
    hapus: nama => tulis(semua().filter(a => a.nama !== rapi(nama)))
  }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [nama, ...opsi] = process.argv.slice(2), dir = process.env.DATA_DIR || './data'
  if (!nama) { console.error('Pakai: node akun.js <nama> [--admin]   (kata sandi lewat stdin)'); process.exit(1) }
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
  if (process.stdin.isTTY) console.log('Ketik kata sandi, lalu Enter dan Ctrl+D:')
  try { await bukaAkun(dir).atur(nama, fs.readFileSync(0, 'utf8').replace(/\r?\n$/, ''), opsi.includes('--admin') || undefined); console.log('Akun tersimpan: ' + nama) } catch (e) { console.error(e.message); process.exit(1) }
}
