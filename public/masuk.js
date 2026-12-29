const $ = i => document.getElementById(i)
$('f').onsubmit = async e => {
  e.preventDefault(); const b = e.target.querySelector('button'); b.disabled = true; $('p').textContent = ''
  try {
    const r = await fetch('/api/masuk', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Laporan': '1' }, body: JSON.stringify({ nama: $('nama').value, sandi: $('sandi').value }) })
    if (r.ok) return location.reload()
    $('p').textContent = (await r.json()).pesan
  } catch { $('p').textContent = 'Server tidak bisa dihubungi. Coba lagi.' }
  b.disabled = false
}
