import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { buatServer } from '../server.js'
import { bukaAkun } from '../akun.js'

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'laporan-')), PNG = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(20)])
await bukaAkun(dir).atur('admin', 'sandi-admin-1', true)
const s = buatServer({ data: dir, aman: false }); await new Promise(r => s.listen(0, '127.0.0.1', r))
const asal = `http://127.0.0.1:${s.address().port}`
test.after(() => { s.closeAllConnections(); s.close(); fs.rmSync(dir, { recursive: true }) })
const minta = (cara, url, isi, kue, kepala = { 'X-Laporan': '1' }) => fetch(asal + url, { method: cara, headers: { ...kepala, ...(kue ? { cookie: kue } : {}) }, body: isi instanceof Buffer ? isi : isi && JSON.stringify(isi) })
const masuk = async (nama, sandi) => (await minta('POST', '/api/masuk', { nama, sandi })).headers.get('set-cookie')?.split(';')[0]

test('tanpa login semua data tertutup', async () => {
  for (const u of ['/api/langganan', '/api/saya', '/api/akun', '/foto/' + 'a'.repeat(32)]) assert.equal((await minta('GET', u)).status, 401, u)
  assert.equal((await minta('PUT', '/api/keluhan/k1', {})).status, 401)
  assert.equal((await minta('POST', '/api/foto', PNG)).status, 401)
  assert.match(await (await minta('GET', '/')).text(), /Kata sandi/)
  for (const u of ['/data/akun.json', '/../server.js', '/server.js']) assert.notEqual((await minta('GET', u)).status, 200, u)
})
test('baris: buat, ubah, tolak isi salah, hapus beserta foto', async () => {
  const k = await masuk('admin', 'sandi-admin-1')
  assert.equal((await minta('PUT', '/api/keluhan/k1', {}, k, {})).status, 403)
  const { id } = await (await minta('POST', '/api/foto', PNG, k)).json()
  assert.equal((await minta('POST', '/api/foto', Buffer.from('<svg onload=alert(1)></svg>'), k)).status, 415)
  const a = await (await minta('PUT', '/api/keluhan/k1', { faskes: 'Klinik Contoh', before: [{ id, rot: 90 }], jahat: 1 }, k)).json()
  assert.deepEqual([a.no, a.faskes, a.before[0].rot, a.jahat, a.oleh], [1, 'Klinik Contoh', 90, undefined, 'admin'])
  assert.equal((await (await minta('PUT', '/api/keluhan/k2', {}, k)).json()).no, 2)
  assert.equal((await (await minta('PATCH', '/api/keluhan/k1', { status: 'Selesai' }, k)).json()).faskes, 'Klinik Contoh')
  for (const x of [{ status: 'Aneh' }, { tanggal: '29/12' }, { before: [{ id: '../x' }] }]) assert.equal((await minta('PATCH', '/api/keluhan/k1', x, k)).status, 400)
  assert.equal((await minta('PATCH', '/api/keluhan/kosong', {}, k)).status, 404)
  assert.equal((await minta('DELETE', '/api/foto/' + id, null, k)).status, 409)
  assert.equal((await minta('GET', '/foto/' + id, null, k)).headers.get('content-type'), 'image/png')
  await minta('DELETE', '/api/keluhan/k1', null, k)
  assert.equal((await minta('GET', '/foto/' + id, null, k)).status, 404)
  assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(path.join(dir, 'keluhan.json')))), ['k2'])
})
test('akun: hanya admin yang mengatur, akun terhapus langsung keluar', async () => {
  const k = await masuk('admin', 'sandi-admin-1')
  assert.equal((await minta('POST', '/api/akun', { nama: 'staf', sandi: 'pendek' }, k)).status, 400)
  assert.equal((await minta('POST', '/api/akun', { nama: 'staf', sandi: 'sandi-staf-12' }, k)).status, 200)
  const st = await masuk('Staf', 'sandi-staf-12')
  assert.equal((await minta('POST', '/api/akun', { nama: 'x1', sandi: 'sandi-staf-12' }, st)).status, 403)
  await minta('DELETE', '/api/akun/staf', null, k)
  assert.equal((await minta('GET', '/api/saya', null, st)).status, 401)
  await minta('POST', '/api/keluar', null, k)
  assert.equal((await minta('GET', '/api/saya', null, k)).status, 401)
})
test('percobaan masuk dibatasi', async () => {
  let r; for (let i = 0; i < 11; i++) r = await minta('POST', '/api/masuk', { nama: 'korban', sandi: 'salah' })
  assert.equal(r.status, 429)
})
