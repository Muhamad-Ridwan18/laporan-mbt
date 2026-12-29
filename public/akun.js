const $ = i => document.getElementById(i)
async function minta(cara, url, isi) {
  const r = await fetch(url, { method: cara, headers: { 'Content-Type': 'application/json', 'X-Laporan': '1' }, body: isi && JSON.stringify(isi) })
  if (r.status === 401) { location.reload(); return new Promise(() => {}) }
  const j = await r.json(); if (!r.ok) throw new Error(j.pesan); return j
}
const kirim = (form, pesan, kerja, sukses) => { $(form).onsubmit = async e => { e.preventDefault(); const p = $(pesan); try { await kerja(); e.target.reset(); p.className = ''; p.textContent = sukses } catch (x) { p.className = 'bad'; p.textContent = x.message } } }
let aku
async function daftar() {
  $('d').replaceChildren(...(await minta('GET', '/api/akun')).map(a => {
    const li = document.createElement('li'); li.append(a.nama + (a.admin ? ' (admin)' : ''))
    if (a.nama !== aku.nama) { const b = document.createElement('button'); b.textContent = 'Hapus'; b.onclick = async () => { if (confirm(`Hapus akun ${a.nama}?`)) { await minta('DELETE', '/api/akun/' + encodeURIComponent(a.nama)); daftar() } }; li.append(b) }
    return li
  }))
}
kirim('fs', 'ps', () => minta('POST', '/api/sandi', { lama: $('lama').value, baru: $('baru').value }), 'Kata sandi sudah diganti.')
kirim('fa', 'pa', async () => { await minta('POST', '/api/akun', { nama: $('nama').value, sandi: $('sandi').value }); await daftar() }, 'Akun tersimpan.')
minta('GET', '/api/saya').then(a => { aku = a; $('aku').textContent = a.nama; if (a.admin) { $('fa').hidden = $('sd').hidden = false; daftar() } })
