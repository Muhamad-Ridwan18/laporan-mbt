try { if (localStorage.getItem('tema') === 'dark') document.documentElement.dataset.theme = 'dark' } catch {}
// Penghubung antara tabel (app.js) dan server.
const TABEL = { '/task-simrs': 'simrs', '/task-klikmedis': 'klikmedis', '/uat-vclaim': 'uat', '/uat-vclaim/persiapan': 'uatsiap' }[location.pathname] || 'keluhan'
const sumber = (() => {
  async function minta(cara, url, isi, tipe) {
    const r = await fetch(url, { method: cara, headers: { 'X-Laporan': '1', ...(isi ? { 'Content-Type': tipe || 'application/json' } : {}) }, body: isi && !tipe ? JSON.stringify(isi) : isi })
    if (r.status === 401) { location.href = '/'; throw {} }
    const j = await r.json().catch(() => ({}))
    if (!r.ok) throw { pesan: j.pesan }
    return j
  }
  const s = {
    status: () => {}, versi: () => {}, pdf: { terima: () => {}, unggah: f => minta('POST', '/api/pdf', f, 'application/pdf') },
    pilihan: { terima: () => {}, tambah: nama => minta('POST', '/api/pilihan', { nama }), hapus: nama => minta('DELETE', '/api/pilihan', { nama }) },
    db: {
      doc(p) { const u = `/api/${TABEL}/${p.split('/')[1]}`; return { set: d => minta('PUT', u, d), update: d => minta('PATCH', u, d), delete: () => minta('DELETE', u) } },
      collection: () => ({
        onSnapshot(terima) {
          const m = new Map(), kirim = () => terima({ docs: [...m].map(([id, d]) => ({ id, data: () => d })), metadata: { fromCache: false } })
          let putus = false
          const buka = () => {
            const e = new EventSource('/api/langganan?tabel=' + TABEL)
            e.addEventListener('semua', x => { m.clear(); for (const [id, d] of Object.entries(JSON.parse(x.data))) m.set(id, d); if (putus) { putus = false; s.status(true) } kirim() })
            e.addEventListener('versi', x => s.versi(JSON.parse(x.data)))
            e.addEventListener('pdf', x => s.pdf.terima(+x.data))
            e.addEventListener('pilihan', x => s.pilihan.terima(JSON.parse(x.data)))
            e.addEventListener('ubah', x => { const { id, isi } = JSON.parse(x.data); isi ? m.set(id, isi) : m.delete(id); kirim() })
            e.onerror = () => { putus = true; s.status(false); if (e.readyState === 2) { minta('GET', '/api/link').catch(() => {}); setTimeout(buka, 5000) } }
          }
          buka()
        }
      })
    },
    hapusNomor: n => minta('DELETE', `/api/${TABEL}/nomor/${n}`),
    assets: { upload: f => minta('POST', '/api/foto', f, f.type), delete: id => minta('DELETE', '/api/foto/' + id) },
    downloads: { async save({ filename, data }) { const a = document.createElement('a'), u = URL.createObjectURL(new Blob([data], { type: 'text/csv;charset=utf-8' })); a.href = u; a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(u), 10000) } },
    user: { can: async () => true }
  }
  const b = document.getElementById('link')
  minta('GET', '/api/link').then(l => { b.hidden = l.jalur === '/' }).catch(() => {})
  b.onclick = async () => { try { await navigator.clipboard.writeText(location.origin + (await minta('GET', '/api/link')).jalur); b.textContent = 'Link tersalin' } catch { b.textContent = 'Gagal menyalin' } setTimeout(() => { b.textContent = 'Salin link' }, 2000) }
  return s
})()
