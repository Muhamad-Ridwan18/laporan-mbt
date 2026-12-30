import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { buatServer } from '../server.js'

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'laporan-')), PNG = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(20)])
const KUNCI = 'kunci-uji-yang-cukup-panjang'
const s = buatServer({ data: dir, kunci: KUNCI, aman: false }); await new Promise(r => s.listen(0, '127.0.0.1', r))
const asal = `http://127.0.0.1:${s.address().port}`
test.after(() => { s.closeAllConnections(); s.close(); fs.rmSync(dir, { recursive: true }) })
const minta = (cara, url, isi, kue, kepala = { 'X-Laporan': '1' }) => fetch(asal + url, { method: cara, headers: { ...kepala, ...(kue ? { cookie: kue } : {}) }, body: isi instanceof Buffer ? isi : isi && JSON.stringify(isi) })
const masuk = async () => (await fetch(asal + '/b/' + KUNCI, { redirect: 'manual' })).headers.get('set-cookie').split(';')[0]

test('tanpa link rahasia semua data tertutup', async () => {
  for (const u of ['/api/langganan', '/api/link', '/foto/' + 'a'.repeat(32)]) assert.equal((await minta('GET', u)).status, 401, u)
  assert.equal((await minta('PUT', '/api/keluhan/k1', {})).status, 401)
  assert.equal((await minta('POST', '/api/foto', PNG)).status, 401)
  assert.match(await (await minta('GET', '/')).text(), /Buka lewat link/)
  for (const u of ['/b/salah', '/b/', '/data/keluhan.json', '/../server.js', '/server.js']) assert.notEqual((await minta('GET', u)).status, 200, u)
})
test('baris: buat, ubah, tolak isi salah, hapus beserta foto', async () => {
  const k = await masuk()
  assert.equal((await minta('PUT', '/api/keluhan/k1', {}, k, {})).status, 403)
  const { id } = await (await minta('POST', '/api/foto', PNG, k)).json()
  assert.equal((await minta('POST', '/api/foto', Buffer.from('<svg onload=alert(1)></svg>'), k)).status, 415)
  const a = await (await minta('PUT', '/api/keluhan/k1', { faskes: 'Klinik Contoh', before: [{ id, rot: 90 }], jahat: 1 }, k)).json()
  assert.deepEqual([a.no, a.faskes, a.before[0].rot, a.jahat], [1, 'Klinik Contoh', 90, undefined])
  assert.equal((await (await minta('PUT', '/api/keluhan/k2', {}, k)).json()).no, 2)
  assert.equal((await (await minta('PATCH', '/api/keluhan/k1', { status: 'Selesai' }, k)).json()).faskes, 'Klinik Contoh')
  for (const x of [{ status: 'Aneh' }, { tanggal: '29/12' }, { before: [{ id: '../x' }] }]) assert.equal((await minta('PATCH', '/api/keluhan/k1', x, k)).status, 400)
  assert.equal((await minta('PATCH', '/api/keluhan/kosong', {}, k)).status, 404)
  assert.equal((await minta('DELETE', '/api/foto/' + id, null, k)).status, 409)
  assert.equal((await minta('GET', '/foto/' + id, null, k)).headers.get('content-type'), 'image/png')
  await minta('DELETE', '/api/keluhan/k1', null, k)
  assert.equal((await minta('GET', '/foto/' + id, null, k)).status, 404)
  assert.ok(fs.existsSync(path.join(dir, 'cadangan/foto', id + '.png')))
  assert.match(fs.readFileSync(path.join(dir, 'cadangan/terhapus.jsonl'), 'utf8'), /Klinik Contoh/)
  assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(path.join(dir, 'keluhan.json')))), ['k2'])
})
test('nomor: mengikuti baris yang diisi, naik saat baris dihapus', async () => {
  const k = await masuk(), nomor = () => Object.fromEntries(Object.entries(JSON.parse(fs.readFileSync(path.join(dir, 'keluhan.json')))).map(([i, d]) => [i, d.no]))
  const awal = Math.max(...Object.values(nomor())), buat = async (id, no) => (await (await minta('PUT', '/api/keluhan/' + id, { no }, k)).json()).no
  assert.deepEqual([await buat('n1', awal + 1), await buat('n3', awal + 3), await buat('n4', awal + 3), await buat('n5', 9999)], [awal + 1, awal + 3, awal + 4, awal + 5])
  assert.equal((await minta('DELETE', '/api/keluhan/nomor/' + (awal + 1), null, k)).status, 409)
  await minta('DELETE', '/api/keluhan/nomor/' + (awal + 2), null, k); await minta('DELETE', '/api/keluhan/n1', null, k)
  const n = nomor(); assert.deepEqual([n.n3, n.n4, n.n5], [awal + 1, awal + 2, awal + 3])
})
test('tabel tugas terpisah dari keluhan', async () => {
  const k = await masuk(), sebelum = fs.readFileSync(path.join(dir, 'keluhan.json'), 'utf8')
  const a = await (await minta('PUT', '/api/simrs/t1', { tugas: 'Contoh', status: 'Belum', faskes: 'x', before: [] }, k)).json()
  assert.deepEqual([a.no, a.tugas, a.faskes, a.before], [1, 'Contoh', undefined, undefined])
  assert.equal((await (await minta('PUT', '/api/klikmedis/t1', { tugas: 'Lain' }, k)).json()).no, 1)
  assert.equal((await minta('PUT', '/api/simrs/t2', { status: 'Selesai' }, k)).status, 400)
  assert.equal((await minta('PUT', '/api/lain/t2', {}, k)).status, 404)
  await minta('DELETE', '/api/klikmedis/t1', null, k)
  assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(path.join(dir, 'simrs.json')))), ['t1'])
  assert.equal(fs.readFileSync(path.join(dir, 'keluhan.json'), 'utf8'), sebelum)
})
test('pilihan website: tambah tanpa ganda, hapus', async () => {
  const k = await masuk(), ubah = async (cara, nama) => (await minta(cara, '/api/pilihan', { nama }, k)).json()
  assert.deepEqual((await ubah('POST', ' Situs  Baru ')).at(-1), 'Situs Baru')
  assert.equal((await ubah('POST', 'situs baru')).filter(w => /situs baru/i.test(w)).length, 1)
  assert.equal((await ubah('DELETE', 'Situs Baru')).includes('Situs Baru'), false)
  assert.equal((await minta('POST', '/api/pilihan', { nama: ' ' }, k)).status, 400)
  assert.equal((await minta('POST', '/api/pilihan', { nama: 'x' })).status, 401)
})
test('mode terbuka bisa dibuka tanpa link', async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'laporan-')), t = buatServer({ data: d, aman: false }); await new Promise(r => t.listen(0, '127.0.0.1', r))
  try { assert.equal((await fetch(`http://127.0.0.1:${t.address().port}/api/link`)).status, 200) } finally { t.closeAllConnections(); t.close(); fs.rmSync(d, { recursive: true }) }
})
test('bisa dipasang sebagai aplikasi', async () => {
  const m = await minta('GET', '/aplikasi.webmanifest'), isi = await m.json()
  assert.match(m.headers.get('content-type'), /^application\/manifest\+json/)
  for (const i of isi.icons) {
    const b = Buffer.from(await (await minta('GET', i.src)).arrayBuffer())
    assert.equal(`${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`, i.sizes, i.src)
  }
  for (const u of ['/sw.js', '/pasang.js', '/luring.html', '/ikon-180.png']) assert.equal((await minta('GET', u)).status, 200, u)
  assert.match((await minta('GET', '/sw.js')).headers.get('content-type'), /javascript/)
})
test('Task SIMRS menyimpan detail permintaan client, Task Klikmedis tidak', async () => {
  const k = await masuk(), isi = { tugas: 'Dari client', modul: 'Pendaftaran', prioritas: 'High', sumber: 'SCR', diajukan: '2026-12-23', hasil: 'baris 1\nbaris 2' }
  const a = await (await minta('PUT', '/api/simrs/d1', isi, k)).json()
  for (const [n, v] of Object.entries(isi)) assert.equal(a[n], v, n)
  for (const x of [{ prioritas: 'Urgent' }, { diajukan: '23/12/2026' }]) assert.equal((await minta('PATCH', '/api/simrs/d1', x, k)).status, 400)
  assert.equal((await (await minta('PUT', '/api/klikmedis/d1', isi, k)).json()).hasil, undefined)
})
test('checklist UAT: centang, foto, dan terpisah dari tabel lain', async () => {
  const k = await masuk(), sebelum = fs.readFileSync(path.join(dir, 'simrs.json'), 'utf8')
  for (const u of ['/uat-vclaim', '/uat-vclaim/persiapan']) assert.match(await (await minta('GET', u, null, k)).text(), /<table/, u)
  const { id } = await (await minta('POST', '/api/foto', PNG, k)).json()
  const a = await (await minta('PUT', '/api/uat/u1', { kode: '1.1.1', skenario: 'Contoh', lama: 'Dicentang', foto: [{ id, rot: 0 }] }, k)).json()
  assert.deepEqual([a.no, a.kode, a.cek, a.foto.length], [1, '1.1.1', '', 1])
  assert.equal((await (await minta('PATCH', '/api/uat/u1', { cek: 'Ya' }, k)).json()).cek, 'Ya')
  for (const x of [{ cek: 'mungkin' }, { lama: 'x' }]) assert.equal((await minta('PATCH', '/api/uat/u1', x, k)).status, 400)
  assert.equal((await minta('DELETE', '/api/foto/' + id, null, k)).status, 409)
  assert.equal((await (await minta('PUT', '/api/uatsiap/p1', { siapkan: 'Dokumen', cek: '' }, k)).json()).no, 1)
  await minta('DELETE', '/api/uat/u1', null, k)
  assert.equal((await minta('GET', '/foto/' + id, null, k)).status, 404)
  assert.equal(fs.readFileSync(path.join(dir, 'simrs.json'), 'utf8'), sebelum)
})
test('PDF UAT: tolak selain PDF, sajikan sebagian, simpan yang lama', async () => {
  const k = await masuk(), P = Buffer.from('%PDF-1.4 isi pertama'), alamat = '/uat-vclaim/dokumen.pdf'
  assert.equal((await minta('GET', alamat, null, k)).status, 404)
  assert.equal((await minta('POST', '/api/pdf', PNG, k)).status, 415)
  assert.equal((await minta('POST', '/api/pdf', P)).status, 401)
  assert.equal((await minta('POST', '/api/pdf', P, k)).status, 200)
  assert.equal((await minta('GET', alamat)).status, 401)
  const a = await minta('GET', alamat, null, k); assert.equal(a.headers.get('content-type'), 'application/pdf'); assert.equal(await a.text(), P.toString())
  const b = await minta('GET', alamat, null, k, { Range: 'bytes=0-4' }); assert.deepEqual([b.status, b.headers.get('content-range'), await b.text()], [206, `bytes 0-4/${P.length}`, '%PDF-'])
  assert.equal((await minta('GET', alamat, null, k, { Range: 'bytes=999-' })).status, 416)
  await minta('POST', '/api/pdf', Buffer.from('%PDF-1.4 kedua'), k)
  assert.equal(fs.readdirSync(path.join(dir, 'cadangan/foto')).filter(f => f.endsWith('.pdf')).length, 1)
})
