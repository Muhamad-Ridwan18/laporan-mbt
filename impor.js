// node impor.js <simrs|klikmedis> <alamat server> < tugas.tsv   (tugas, status, hh/bb/tttt, PIC)
import fs from 'node:fs'
const [tabel, asal] = process.argv.slice(2), henti = t => { console.error(t); process.exit(1) }
if (!['simrs', 'klikmedis'].includes(tabel) || !asal) henti('Pakai: node impor.js <simrs|klikmedis> <alamat server> < tugas.tsv')
const baris = fs.readFileSync(0, 'utf8').split(/\r?\n/).filter(b => b.trim()).map((b, i) => {
  const [tugas, status = '', tanggal = '', pic = '', ...lebih] = b.split('\t').map(x => x.trim()), t = /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(tanggal)
  if (!tugas || lebih.length || !['Belum', 'On Progress', 'Sudah'].includes(status) || (tanggal && !t)) henti(`Baris ${i + 1} tidak sesuai, tidak ada yang dimasukkan.`)
  return { tugas, status, selesai: t ? `${t[3]}-${t[2]}-${t[1]}` : '', pic }
})
const r = await fetch(`${asal}/api/langganan?tabel=${tabel}`); let teks = ''
if (!r.ok) henti('Tabel tidak bisa dibaca: ' + r.status)
for await (const p of r.body.pipeThrough(new TextDecoderStream())) { teks += p; if (/event: semua\ndata: .*\n\n/.test(teks)) break }
if (/event: semua\ndata: (.*)\n\n/.exec(teks)[1] !== '{}') henti('Tabel sudah berisi, tidak ada yang dimasukkan.')
for (const [i, b] of baris.entries()) {
  const h = await fetch(`${asal}/api/${tabel}/i${i + 1}`, { method: 'PUT', headers: { 'X-Laporan': '1' }, body: JSON.stringify({ ...b, no: i + 1 }) })
  if (!h.ok) henti(`Berhenti di baris ${i + 1}: ${h.status}`)
}
console.log(`${baris.length} tugas masuk ke ${tabel}`)
