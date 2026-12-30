{
const $=i=>document.getElementById(i),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const TUGAS={unit:'tugas',judul:['tugas'],tutup:['Sudah'],st:{'Belum':'#e2e6ea','On Progress':'#fde68a','Sudah':'#bbf7d0'},
 kolom:[['tugas','Tugas','t',560],['status','Status','o',160],['selesai','Tanggal Selesai','d',140],['pic','PIC','s',150]],tip:'Klik sel lalu ketik. Tanggal selesai terisi sendiri saat status menjadi Sudah.'}
const PRIORITAS={'High':'#fecaca','Medium':'#fde68a','Low':'#dbeafe'}
// Penjelasan panjang dibuka lewat "Lihat detail", supaya tabelnya tetap ringkas.
const DETAIL=[['diajukan','Tanggal Pengajuan','d'],['jenis','Jenis Perubahan','s'],['kondisi','Kondisi Sistem Saat Ini','t'],['masalah','Permasalahan yang Ditemukan','t'],['alasan','Alasan Perubahan','t'],['hasil','Hasil yang Diharapkan','t'],['catatan','Catatan Developer','t']]
// kunci, judul, jenis, lebar
const T={keluhan:{nama:'Laporan keluhan faskes',unit:'keluhan',judul:['masalah','faskes'],tutup:['Selesai','Dibatalkan'],st:{'Baru':'#dbeafe','Diverifikasi':'#d5dfee','Dalam Pengerjaan':'#fde68a','Menunggu Faskes':'#ffe0b0','Selesai':'#bbf7d0','Dibatalkan':'#fecaca'},
 kolom:[['tanggal','Tanggal Laporan','d',125],['faskes','Nama Faskes','s',190],['pelapor','Nama Pelapor','s',125],['masalah','Isu / Masalah','t',280],['website','Website','w',165],['before','Foto Before','p',260],['pic','PIC / Petugas','s',120],['status','Status Pengerjaan','o',185],['mulai','Tanggal Mulai','d',115],['target','Target Selesai','d',115],['selesai','Tanggal Selesai','d',115],['after','Foto After','p',260],['catatan','Catatan Pengerjaan','t',280],['update','Update Terakhir','t',240]],tip:'Klik sel lalu ketik. Status, website, dan tanggal terbuka sekali klik. Enter turun, Tab ke kanan. Klik sel foto lalu Ctrl+V untuk menempel gambar.'},
 uat:{nama:'Checklist UAT VClaim 2.0',unit:'skenario',judul:['skenario'],tutup:[],st:{},cek:true,saring:['modul','Semua modul'],
 kolom:[['kode','No. UAT','n',95],['skenario','Skenario','t',290],['siapkan','Yang harus disiapkan','t',260],['cek','Cek','c',64],['foto','Foto hasil','p',220],['harapan','Hasil yang diharapkan','t',290],['analisis','Catatan analisis','t',250],['modul','Modul','s',190],['hal','Hal. PDF','n',70],['catatan','Catatan Anda','t',250]],tip:'Klik kotak Cek untuk mencentang. Klik sel foto lalu Ctrl+V untuk menempel gambar.'},
 uatsiap:{nama:'Checklist UAT VClaim 2.0',unit:'persiapan',judul:['siapkan'],tutup:[],st:{},cek:true,saring:['kelompok','Semua kelompok'],
 kolom:[['siapkan','Yang harus disiapkan','t',520],['cek','Cek','c',64],['kelompok','Kelompok','s',170],['sumber','Sumber','s',160],['catatan','Catatan Anda','t',320]],tip:'Klik kotak Cek untuk mencentang.'},
 simrs:{...TUGAS,nama:'Task SIMRS',detail:DETAIL,kolom:[...TUGAS.kolom,['modul','Modul','s',210],['prioritas','Prioritas','o',130],['sumber','Sumber','s',170]],tip:TUGAS.tip+' Penjelasan panjang ada di Detail.'},klikmedis:{...TUGAS,nama:'Task Klikmedis'}}[TABEL]
const ST=T.st,C=T.kolom.map(([k,n,t,w])=>({k,n,t,w})),FOTO=C.filter(c=>c.t==='p').map(c=>c.k),DT=(T.detail||[]).map(([k,n,t])=>({k,n,t})),opsi=c=>c.k==='prioritas'?PRIORITAS:ST,LEBAR=TABEL==='keluhan'?'lebar':'lebar-'+TABEL
const TX=C.filter(c=>c.t!=='p').map(c=>c.k),WARNA=['#dbeafe','#e9d8fd','#ccf2ea','#fde2cf','#fbd5e5','#e2ebb5'],IMG=['image/png','image/jpeg','image/webp','image/gif'],B=$('bd'),W=$('wrap'),E=$('ed'),P=$('pop')
const FOTOSAJA=FOTO.length?'Gambar hanya bisa masuk ke kolom '+C.filter(c=>c.t==='p').map(c=>c.n).join(' atau ')+'.':'Halaman ini tidak punya kolom foto.'
let SITES=[],db=null,assets=null,dl=null,srv=new Map(),pend={},send={},run={},fresh=false,live=false,can=false,rows=[],shown=[],cache=new Map(),undo=[],cur={r:0,c:0},anc={r:0,c:0},full=false,ed=null,opt=[],hi=-1,cal=null,dragSel=false
const mint=()=>'k'+Date.now().toString(36)+Math.random().toString(36).slice(2,8)
const blanks=new Map(),noBlank=id=>{for(const [n,b] of blanks)if(b===id)return n},akhir=()=>Math.max(0,...rows.map(r=>+r.no||0)) // nomor baris kosong -> id
const store={get(k){try{return localStorage.getItem(k)}catch{return null}},set(k,v){try{localStorage.setItem(k,v)}catch{}}}
try{const w=JSON.parse(store.get(LEBAR)||'{}');for(const c of C)if(w[c.k]>=60&&w[c.k]<=900)c.w=w[c.k]}catch{}
const p2=n=>String(n).padStart(2,'0'),iso=(y,m,d)=>`${y}-${p2(m)}-${p2(d)}`
const today=()=>{const d=new Date();return iso(d.getFullYear(),d.getMonth()+1,d.getDate())}
const show=s=>/^\d{4}-\d\d-\d\d$/.test(s||'')?s.split('-').reverse().join('/'):''
function parse(s){s=s.trim();if(!s)return'';let m=/^(\d{4})-(\d\d?)-(\d\d?)$/.exec(s),y,o,d;if(m)[,y,o,d]=m;else{m=/^(\d\d?)[\/\-. ](\d\d?)(?:[\/\-. ](\d{2}|\d{4}))?$/.exec(s);if(!m)return null;[,d,o,y]=m;y=y||new Date().getFullYear();if(+y<100)y=2000+ +y}
 const t=new Date(+y,o-1,+d);return t.getMonth()===o-1&&t.getDate()===+d?iso(+y,+o,+d):null}
const clean=(c,v)=>{v=String(v??'').trim();if(c.t==='d')return parse(v);if(c.t==='o'){if(!v)return'';return Object.keys(opsi(c)).find(s=>s.toLowerCase()===v.toLowerCase())??null}if(c.t==='w')return SITES.find(s=>s.toLowerCase()===v.toLowerCase())??v.replace(/\s+/g,' ');if(c.t==='c')return /^(ya|true|1|x|v|✓|sudah)$/i.test(v)?'Ya':/^(|false|0|tidak|belum)$/i.test(v)?'':null;return c.t==='s'||c.t==='n'?v.replace(/\s*\n\s*/g,' '):v}
const src=p=>'/foto/'+encodeURIComponent(p.id),rot=p=>((+p.rot||0)%360+360)%360
const warn=t=>{$('warn').textContent=t||'';$('warn').hidden=!t;$('dnote').textContent=t||$('save').textContent}
const bad=e=>e?.pesan?'Perubahan tidak tersimpan. '+e.pesan:'Perubahan terakhir tidak tersimpan. Periksa koneksi, lalu isi lagi.'

/* data */
const get=id=>rows.find(r=>r.id===id)
function build(){const ids=new Set([...srv.keys(),...Object.keys(send).filter(i=>send[i]),...Object.keys(pend).filter(i=>pend[i])])
 rows=[...ids].map(id=>({...srv.get(id),...send[id],...pend[id],id})).sort((a,b)=>(a.no||0)-(b.no||0)||(a.id<b.id?-1:1))
 const pakai=new Set(rows.map(r=>r.no)),max=akhir();let lepas=null
 for(const [n,b] of blanks)if(pakai.has(n)||ids.has(b)||n>max+15){blanks.delete(n);if(ed?.id===b&&!ids.has(b))lepas=b}
 for(let n=1;n<=max+15;n++)if(!pakai.has(n)&&!blanks.has(n)){blanks.set(n,lepas&&n>max?lepas:mint());if(n>max)lepas=null}
 if(lepas)blanks.set(max+1,lepas)}
function save(id,u){if(!get(id)&&!srv.has(id))u={no:noBlank(id)??akhir()+1,...Object.fromEntries([...TX.map(k=>[k,'']),...FOTO.map(k=>[k,[]])]),...u}
 pend[id]={...pend[id],...u};pump(id)}
async function pump(id){if(run[id])return;run[id]=1;note()
 while(pend[id]){const u=send[id]=pend[id];pend[id]=null;try{const d=db.doc('keluhan/'+id);if(srv.has(id))await d.update(u);else{const h=await d.set(u);if(h?.no)u.no=h.no;if(!srv.has(id))srv.set(id,u)}warn()}catch(e){warn(bad(e));pend[id]=null}
  srv.has(id)&&send[id]&&$('warn').hidden&&srv.set(id,{...srv.get(id),...u});send[id]=null}
 run[id]=0;note();draw()}
function note(){$('save').textContent=Object.values(run).some(Boolean)?'Menyimpan':fresh&&can?'Semua perubahan tersimpan':'';if($('warn').hidden)$('dnote').textContent=$('save').textContent}
function otomatis(list){const o=[...list],ada=(id,k)=>list.some(x=>x.id===id&&x.k===k)
 for(const id of new Set(list.map(x=>x.id))){const r=get(id),v=k=>list.find(x=>x.id===id&&x.k===k)?.v??r?.[k]??'';let s=v('status')
  if(!r&&v('tugas')&&!s){s='Belum';o.push({id,k:'status',v:s})}
  if(ada(id,'status')&&s!==(r?.status||'')&&!(ada(id,'selesai')&&v('selesai'))){if(s==='Sudah'&&!v('selesai'))o.push({id,k:'selesai',v:today()});if(s!=='Sudah'&&r?.selesai)o.push({id,k:'selesai',v:''})}}
 return o}
function apply(list,hist=true){ // [{id,k,v}]
 if(!can)return warn('Anda hanya bisa melihat tabel ini.');if(!fresh)return warn('Data terbaru belum termuat. Tunggu sebentar, lalu coba lagi.')
 if(hist&&T.unit==='tugas')list=otomatis(list)
 const by={},old=[];for(const x of list){const v=get(x.id)?.[x.k]||'';if(v===x.v)continue;old.push({id:x.id,k:x.k,v});(by[x.id]??={})[x.k]=x.v}
 if(!old.length)return;if(hist){undo.push(old);if(undo.length>60)undo.shift()}
 const keep=shown[cur.r],ak=shown[anc.r];for(const id in by){save(id,by[id]);build()}draw();follow(keep,ak)}
function follow(id,a){const i=shown.indexOf(id),j=shown.indexOf(a);if(i>=0)cur.r=i;anc.r=j>=0?j:cur.r;paint()}

/* tabel */
let pdf=0 // versi PDF UAT di server, 0 kalau belum diunggah
const alamatPdf=h=>`/uat-vclaim/dokumen.pdf?v=${pdf}${h?'#page='+h:''}`
document.title=$('judul').textContent=T.nama;$('tip').textContent=T.tip;$('sz').hidden=!FOTO.length
document.querySelector(`nav a[href="${{simrs:'/task-simrs',klikmedis:'/task-klikmedis',uat:'/uat-vclaim',uatsiap:'/uat-vclaim'}[TABEL]||'/'}"]`).setAttribute('aria-current','page')
$('sub').hidden=!T.cek;for(const a of $('sub').children)if(a.pathname===location.pathname)a.setAttribute('aria-current','page')
{const n=document.querySelector('nav'),a=n.querySelector('[aria-current]');n.scrollLeft=a.offsetLeft+a.offsetWidth-n.clientWidth+8}
function widths(){$('cg').innerHTML='<col style="width:46px">'+C.map(c=>`<col style="width:${c.w}px">`).join('')}
$('hd').innerHTML='<th>No.</th>'+C.map((c,i)=>`<th>${c.n}<i data-w="${i}"></i></th>`).join('')
const link=t=>esc(t).replace(/https:\/\/[^\s<]+/g,u=>`<a href="${u}" target="_blank" rel="noopener">${u}</a>`)
const warna=(c,v)=>!v?'none':c.t==='o'?opsi(c)[v]||'#e2e6ea':SITES.includes(v)?WARNA[SITES.indexOf(v)%WARNA.length]:'#e2e6ea'
function cell(r,c){const v=r?.[c.k]
 if(c.t==='p')return `<td><div class="ph">${(v||[]).map((p,i)=>`<button class="th" tabindex="-1" data-ph="${i}" aria-label="Buka ${c.n} ${i+1}" style="--r:${rot(p)}deg"><img src="${esc(src(p))}" alt="" data-r="${rot(p)}"></button>`).join('')}${can&&assets?'<button class="add" tabindex="-1">+ Foto</button>':''}</div></td>`
 if(c.t==='o'||c.t==='w')return `<td><button tabindex="-1" class="st${v?' f':''}" style="--c:${warna(c,v)}">${esc(v)||'&nbsp;'}</button></td>`
 if(c.t==='c')return `<td>${r?`<button tabindex="-1" class="cb${v?' ya':''}" role="checkbox" aria-checked="${!!v}" aria-label="Sudah dicek">${v?'✓':''}</button>`:''}</td>`
 if(c.t==='d'){const l=c.k==='target'&&v&&v<today()&&!T.tutup.includes(r.status);return `<td class="d${l?' late':''}"${l?' title="Lewat target"':''}>${show(v)}</td>`}
 return `<td class="t">${link(v)}${c.k==='skenario'&&pdf&&/^\d+$/.test(r?.hal||'')?`<a class="dt" tabindex="-1" href="${alamatPdf(r.hal)}" target="_blank" rel="noopener">Lihat PDF hal. ${r.hal}</a>`:''}${c.k==='tugas'&&r&&DT.length?DT.some(d=>r[d.k])?'<button class="dt" tabindex="-1">Lihat detail</button>':can?'<button class="dt kosong" tabindex="-1">+ Detail</button>':'':''}</td>`}
function draw(){build();saring();const q=$('q').value.trim().toLowerCase(),f=$('fs').value,g=$('fm').value
 const hit=rows.filter(r=>(!g||r[T.saring[0]]===g)&&(!f||(T.cek?(f==='-')===!r.cek:(f==='-'?!T.tutup.includes(r.status):r.status===f)))&&(!q||[r.no,...TX.map(k=>C.find(c=>c.k===k).t==='d'?show(r[k]):r[k]),...DT.map(d=>r[d.k]||'')].join(' ').toLowerCase().includes(q)))
 shown=live&&can&&!q&&!f&&!g?[...hit.map(r=>[r.no,r.id]),...blanks].sort((a,b)=>a[0]-b[0]).map(x=>x[1]):hit.map(r=>r.id)
 const seen=new Set(shown);for(const [id,x] of cache)if(!seen.has(id)){x.tr.remove();cache.delete(id)}
 shown.forEach((id,i)=>{const r=get(id),h=`<th>${esc(r?r.no:noBlank(id))}</th>`+C.map(c=>cell(r,c)).join('');let x=cache.get(id)
  if(!x){x={tr:document.createElement('tr')};x.tr.dataset.id=id;cache.set(id,x)}
  if(x.h!==h){x.h=h;x.tr.innerHTML=h;x.tr.className=r?r.cek?'real done':'real':''}
  if(B.children[i]!==x.tr)B.insertBefore(x.tr,B.children[i]||null)})
 $('tb').classList.toggle('fz',shown.length<300)
 $('cnt').textContent=live?(hit.length===rows.length?`${rows.length} ${T.unit}`:`${hit.length} dari ${rows.length} ${T.unit}`)+(T.cek?`, ${hit.filter(r=>r.cek).length} sudah dicek`:''):$('cnt').textContent
 cur.r=Math.min(cur.r,Math.max(0,shown.length-1));anc.r=Math.min(anc.r,Math.max(0,shown.length-1));paint();if(ed)place();segarkan()}
// Pilihan modul mengikuti isi tabel, dengan urutan yang sama.
function saring(){if(!T.saring)return;const [k,n]=T.saring,h=`<option value="">${n}</option>`+[...new Set(rows.map(r=>r[k]).filter(Boolean))].map(m=>`<option>${esc(m)}</option>`).join('');if($('fm').h===h)return;const v=$('fm').value;$('fm').h=h;$('fm').innerHTML=h;$('fm').value=v;if($('fm').selectedIndex<0)$('fm').value=''}
const td=(r,c)=>B.children[r]?.children[c+1]
const box=()=>({a:Math.min(cur.r,anc.r),b:Math.max(cur.r,anc.r),c:full?0:Math.min(cur.c,anc.c),d:full?C.length-1:Math.max(cur.c,anc.c)})
function paint(){B.querySelectorAll('.in,.cur').forEach(e=>e.classList.remove('in','cur'));B.querySelectorAll('.on').forEach(e=>e.classList.remove('on'))
 const b=box(),many=b.a!==b.b||b.c!==b.d;if(many)for(let r=b.a;r<=b.b;r++){if(full)B.children[r]?.classList.add('on');else for(let c=b.c;c<=b.d;c++)td(r,c)?.classList.add('in')}
 td(cur.r,cur.c)?.classList.add('cur')
 $('undo').disabled=!undo.length;$('del').disabled=!can||!shown.slice(b.a,b.b+1).some(i=>get(i)||noBlank(i)<akhir())}
function go(r,c,ext,still){full=false;cur={r:Math.max(0,Math.min(shown.length-1,r)),c:Math.max(0,Math.min(C.length-1,c))};if(!ext)anc={...cur};paint();if(!still)see(td(cur.r,cur.c))}
function see(e){if(!e)return;const l=$('tb').classList.contains('fz')?46:0,t=42,x=e.offsetLeft,y=e.offsetTop
 if(x-l<W.scrollLeft)W.scrollLeft=x-l;else if(x+e.offsetWidth>W.scrollLeft+W.clientWidth)W.scrollLeft=Math.min(x-l,x+e.offsetWidth-W.clientWidth)
 if(y-t<W.scrollTop)W.scrollTop=y-t;else if(y+e.offsetHeight>W.scrollTop+W.clientHeight)W.scrollTop=Math.min(y-t,y+e.offsetHeight-W.clientHeight)}

/* isi sel */
function edit(first,val){const c=C[cur.c],id=shown[cur.r];if(!id||ed)return;if(!can)return warn('Anda hanya bisa melihat tabel ini.')
 if(c.t==='p'){return first?undefined:choose(id,c.k)}
 if(c.t==='c'){const r=get(id);if(r&&!first)apply([{id,k:c.k,v:r[c.k]?'':'Ya'}]);return}
 go(cur.r,cur.c);const v=get(id)?.[c.k]||'',s=c.t==='d'?show(v):v;ed={id,c,typed:!!first}
 E.value=val??(first?'':s);E.hidden=false;E.inputMode=touch&&!first&&'dow'.includes(c.t)?'none':c.t==='d'?'numeric':'text';E.placeholder='';place();E.focus({preventScroll:true});'dow'.includes(c.t)&&!first?E.select():E.setSelectionRange(E.value.length,E.value.length)
 cal=c.t==='d'?(parse(E.value)||today()).slice(0,7):null;menu()}
function place(){const e=td(shown.indexOf(ed.id),C.indexOf(ed.c));if(!e){shutEd();return}
 E.style.left=e.offsetLeft-1+'px';E.style.top=e.offsetTop-1+'px';E.style.width=e.offsetWidth+1+'px';E.style.height='0';E.style.height=Math.max(e.offsetHeight+1,E.scrollHeight+4)+'px';pop()}
function pop(){if(P.hidden)return;const x=E.offsetLeft,y=E.offsetTop,h=P.offsetHeight;P.style.minWidth=E.offsetWidth+'px'
 P.style.left=Math.max(W.scrollLeft+4,Math.min(x,W.scrollLeft+W.clientWidth-P.offsetWidth-4))+'px'
 P.style.top=(y+E.offsetHeight+h>W.scrollTop+W.clientHeight&&y-h>W.scrollTop+42?y-h:y+E.offsetHeight)+'px'}
function menu(){const c=ed.c,q=E.value.trim().toLowerCase();hi=-1;opt=[]
 if(c.t==='d'){const [y,m]=cal.split('-').map(Number),d1=(new Date(y,m-1,1).getDay()+6)%7,n=new Date(y,m,0).getDate(),pk=parse(E.value),t=today()
  P.innerHTML=`<div class="cal"><div><button data-m="-1" tabindex="-1" aria-label="Bulan sebelumnya">‹</button>${new Date(y,m-1,1).toLocaleDateString('id-ID',{month:'long',year:'numeric'})}<button data-m="1" tabindex="-1" aria-label="Bulan berikutnya">›</button></div><section>${['Sn','Sl','Rb','Km','Jm','Sb','Mg'].map(x=>`<span>${x}</span>`).join('')}${'<span></span>'.repeat(d1)}${Array.from({length:n},(_,i)=>{const s=iso(y,m,i+1);return `<button tabindex="-1" data-d="${s}" class="${s===pk?'pick':s===t?'now':''}">${i+1}</button>`}).join('')}</section><button data-d="${t}" tabindex="-1">Hari ini</button></div>`;P.hidden=false}
 else if(c.t==='o'||c.t==='s'){const all=c.t==='o'?Object.keys(opsi(c)):[...new Set(rows.map(r=>r[c.k]).filter(Boolean))]
  opt=all.filter(o=>!ed.typed||!q||o.toLowerCase().includes(q));if(c.t==='s'&&opt.length===1&&opt[0].toLowerCase()===q)opt=[]
  if(c.t==='o'){if(ed.typed&&q&&opt.length)hi=0;if(!ed.typed)opt=[...opt,'']}opt=opt.slice(0,40)
  P.innerHTML=opt.map((o,i)=>`<button data-o="${i}" tabindex="-1" class="${i===hi?'hi':''}">${c.t==='o'?(o?`<span style="--c:${opsi(c)[o]}">${esc(o)}</span>`:'Kosongkan'):esc(o)}</button>`).join('');P.hidden=!opt.length}
 else if(c.t==='w'){const same=SITES.some(o=>o.toLowerCase()===q);opt=SITES.filter(o=>!ed.typed||!q||o.toLowerCase().includes(q));if(ed.typed&&q){if(!same)opt.push({add:E.value.trim().replace(/\s+/g,' ')});hi=Math.max(0,opt.findIndex(o=>o.add||o.toLowerCase()===q))}else opt.push('',{ask:1})
  P.innerHTML=opt.map((o,i)=>o.ask||o.add?`<button data-o="${i}" tabindex="-1" class="plus${i===hi?' hi':''}">${o.add?'Tambah "'+esc(o.add)+'"':'+ Tambah pilihan'}</button>`:o?`<div class="op"><button data-o="${i}" tabindex="-1" class="${i===hi?'hi':''}"><span style="--c:${warna(c,o)}">${esc(o)}</span></button><button data-x="${esc(o)}" tabindex="-1" aria-label="Hapus pilihan ${esc(o)}" title="Hapus dari pilihan">×</button></div>`:`<button data-o="${i}" tabindex="-1">Kosongkan</button>`).join('');P.hidden=false}
 else P.hidden=true
 pop()}
function shutEd(){ed=null;E.hidden=true;P.hidden=true}
function commit(dr=0,dc=0,strict=true){if(!ed)return true;const {id,c}=ed;let raw=hi>=0&&(c.t!=='w'||strict)?opt[hi]:E.value
 if(raw?.ask){const x=ed;ed=null;E.blur();ed=x;ed.typed=true;E.inputMode='text';E.value='';E.placeholder='Nama website';E.focus({preventScroll:true});menu();return false}
 if(raw?.add){raw=raw.add;tambah(raw)}
 let v=clean(c,raw);if(c.t==='w'&&v&&!SITES.includes(v)&&v!==(get(id)?.[c.k]||''))v=null
 
 if(v===null){warn(c.t==='d'?'Tanggal belum dikenali. Contoh penulisan: 28/12/2026.':c.t==='w'?'Website belum ada di daftar. Pilih "Tambah" di dropdown untuk menambahkannya.':`Pilih salah satu ${c.n.toLowerCase()} di daftar.`);if(strict)return false;shutEd();return true}
 warn();shutEd();apply([{id,k:c.k,v}]);if(dr||dc)go(cur.r+dr,cur.c+dc);if(strict)W.focus({preventScroll:true});return true}
function tambah(n){if(!SITES.some(s=>s.toLowerCase()===n.toLowerCase()))SITES=[...SITES,n];sumber.pilihan.tambah(n).catch(e=>warn(e?.pesan||'Pilihan website belum tersimpan. Coba lagi.'))}
sumber.pilihan.terima=l=>{SITES=l;if(live)draw();if(ed?.c.t==='w')menu()}
E.oninput=()=>{ed.typed=true;if(ed.c.t==='d'){const p=parse(E.value);if(p)cal=p.slice(0,7)}place();menu()}
E.onblur=()=>{if(ed)commit(0,0,false)}
E.onkeydown=e=>{e.stopPropagation();if(e.isComposing)return;const k=e.key
 if(k==='Escape'){e.preventDefault();shutEd();warn();W.focus({preventScroll:true})}
 else if(k==='Enter'&&(e.altKey||e.shiftKey)&&ed.c.t==='t'){e.preventDefault();E.setRangeText('\n',E.selectionStart,E.selectionEnd,'end');E.oninput()}
 else if(k==='Enter'){e.preventDefault();commit(1,0)}
 else if(k==='Tab'){e.preventDefault();commit(0,e.shiftKey?-1:1)}
 else if((k==='ArrowDown'||k==='ArrowUp')&&opt.length){e.preventDefault();hi=(hi+(k==='ArrowDown'?1:-1)+opt.length)%opt.length;P.querySelectorAll('[data-o]').forEach((b,i)=>{b.classList.toggle('hi',i===hi);if(i===hi)b.scrollIntoView({block:'nearest'})})}}
P.onpointerdown=P.onmousedown=e=>e.preventDefault()
P.onclick=e=>{const b=e.target.closest('button');if(!b||!ed)return;if(b.dataset.x){sumber.pilihan.hapus(b.dataset.x).catch(e=>warn(e?.pesan||'Pilihan belum terhapus. Coba lagi.'));return}if(b.dataset.o){hi=+b.dataset.o;commit()}else if(b.dataset.d){hi=-1;E.value=show(b.dataset.d);commit()}else if(b.dataset.m){const [y,m]=cal.split('-').map(Number),d=new Date(y,m-1+ +b.dataset.m,1);cal=iso(d.getFullYear(),d.getMonth()+1,1).slice(0,7);menu();E.focus({preventScroll:true})}}

/* tetikus dan sentuh */
const at=e=>{const t=e.target.closest?.('td,tbody th'),tr=t?.parentNode;return t&&B.contains(t)?{t,r:[...B.children].indexOf(tr),c:t.cellIndex-1}:null}
let was=null
B.addEventListener('mousedown',e=>{if(e.button)return;const p=at(e);if(!p)return;if(ed)commit(0,0,false);e.preventDefault();W.focus({preventScroll:true});was={...cur,n:anc.r===cur.r&&anc.c===cur.c}
 if(p.c<0){cur={r:p.r,c:0};if(!e.shiftKey)anc={r:p.r,c:0};full=true;paint();return}
 go(p.r,p.c,e.shiftKey,true);dragSel=!e.shiftKey})
B.addEventListener('mouseover',e=>{if(!dragSel||!(e.buttons&1))return;const p=at(e);if(p&&p.c>=0&&(p.r!==cur.r||p.c!==cur.c)){cur={r:p.r,c:p.c};paint()}})
addEventListener('mouseup',()=>dragSel=false)
let touch=false;B.addEventListener('pointerdown',e=>touch=e.pointerType!=='mouse')
B.addEventListener('click',e=>{const p=at(e);if(!p||p.c<0||e.target.closest('a'))return;const c=C[p.c],h=e.target.closest('.th')
 if(h)return openView(shown[p.r],c.k,+h.dataset.ph)
 if(e.target.closest('.dt'))return bukaDetail(shown[p.r])
 if(e.target.closest('.add'))return choose(shown[p.r],c.k)
 if('dowc'.includes(c.t)&&can&&!e.shiftKey&&!ed)return edit()
 if(touch&&was&&was.n&&was.r===p.r&&was.c===p.c&&c.t!=='p')edit()})
B.addEventListener('dblclick',e=>{const p=at(e);if(p&&p.c>=0&&C[p.c].t!=='c'&&!e.target.closest('.th,.add,.dt,a')&&!ed)edit()})
B.addEventListener('load',e=>{const i=e.target,w=i.naturalWidth,h=i.naturalHeight;if(!w)return;const s=i.dataset.r%180,b=i.parentNode;b.style.setProperty('--ar',s?h/w:w/h);b.style.setProperty('--w',s?w/h*100+'%':'100%');if(ed)place()},true)
B.addEventListener('error',e=>{if(e.target.tagName==='IMG')e.target.parentNode.textContent='Foto gagal dimuat'},true)
$('hd').onpointerdown=e=>{const i=e.target.dataset.w;if(i==null)return;e.preventDefault();const c=C[i],x=e.clientX,w=c.w,t=e.target;t.setPointerCapture(e.pointerId);t.onpointermove=m=>{c.w=Math.max(60,Math.min(900,w+m.clientX-x));widths();if(ed)place()};t.onpointerup=t.onpointercancel=()=>{t.onpointermove=null;store.set(LEBAR,JSON.stringify(Object.fromEntries(C.map(c=>[c.k,c.w]))))}}

/* papan ketik */
W.addEventListener('keydown',e=>{if(e.target!==W||e.isComposing)return;const k=e.key,m=e.ctrlKey||e.metaKey,s=e.shiftKey
 const mv={ArrowUp:[-1,0],ArrowDown:[1,0],ArrowLeft:[0,-1],ArrowRight:[0,1],PageDown:[8,0],PageUp:[-8,0]}[k]
 if(mv){e.preventDefault();if(m){const last=Math.max(0,shown.findLastIndex(get));return go(mv[0]?(mv[0]>0?last:0):cur.r,mv[1]?(mv[1]>0?C.length-1:0):cur.c,s)}return go(cur.r+mv[0],cur.c+mv[1],s)}
 if(k==='Tab'){const n=cur.c+(s?-1:1);if(n>=0&&n<C.length){e.preventDefault();go(cur.r,n)}return}
 if(k==='Home'||k==='End'){e.preventDefault();return go(m?(k==='Home'?0:shown.length-1):cur.r,k==='Home'?0:C.length-1,s)}
 if(m&&k.toLowerCase()==='z'){e.preventDefault();return back()}
 if(m&&k.toLowerCase()==='a'){e.preventDefault();anc={r:0,c:0};cur={r:Math.max(0,shown.findLastIndex(get)),c:C.length-1};return paint()}
 if(m&&k==='Enter'&&DT.length&&get(shown[cur.r])){e.preventDefault();return bukaDetail(shown[cur.r])}
 if(m||e.altKey)return
 if(k==='Enter'||k==='F2'){e.preventDefault();return edit()}
 if(k==='Delete'||k==='Backspace'){e.preventDefault();return wipe()}
 if(k.length===1){if(k===' ')e.preventDefault();edit(k!==' '||C[cur.c].t!=='c')}})
function cells(){const b=box(),o=[];for(let r=b.a;r<=b.b;r++)for(let c=b.c;c<=b.d;c++)o.push({id:shown[r],c:C[c]});return o}
function wipe(){const x=cells();apply(x.filter(y=>TX.includes(y.c.k)&&get(y.id)).map(y=>({id:y.id,k:y.c.k,v:''})));if(x.length===1&&x[0].c.t==='p'&&(get(x[0].id)?.[x[0].c.k]||[]).length)warn('Untuk menghapus foto, klik fotonya lalu pilih Hapus foto.')}
function back(){const o=undo.pop();if(o){apply(o,false);const i=shown.indexOf(o[0].id);if(i>=0)go(i,C.findIndex(c=>c.k===o[0].k))}paint()}
$('undo').onclick=()=>{back();W.focus({preventScroll:true})}
W.addEventListener('copy',e=>{if(e.target===E)return;e.preventDefault();e.clipboardData.setData('text/plain',tsv())})
W.addEventListener('cut',e=>{if(e.target===E)return;e.preventDefault();e.clipboardData.setData('text/plain',tsv());wipe()})
function tsv(){const b=box(),o=[];for(let r=b.a;r<=b.b;r++){const x=get(shown[r]);o.push(C.slice(b.c,b.d+1).map(c=>{const v=c.t==='d'?show(x?.[c.k]):TX.includes(c.k)?x?.[c.k]||'':'';return /[\t\n"]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v}).join('\t'))}return o.join('\n')}
function untsv(s){const R=[[]];let f='',q=false;s=s.replace(/\r\n?/g,'\n').replace(/\n$/,'');for(let i=0;i<s.length;i++){const h=s[i];if(q){if(h==='"'){if(s[i+1]==='"'){f+='"';i++}else q=false}else f+=h}else if(h==='"'&&!f)q=true;else if(h==='\t'){R.at(-1).push(f);f=''}else if(h==='\n'){R.at(-1).push(f);R.push([]);f=''}else f+=h}R.at(-1).push(f);return R}
W.addEventListener('paste',e=>{const fs=[...(e.clipboardData?.files||[])],c=C[cur.c]
 if(e.target===E&&!ed.typed&&'dow'.includes(ed.c.t)&&!fs.length){shutEd();W.focus({preventScroll:true})}else if(e.target===E){if(fs.length&&!e.clipboardData.getData('text/plain')){e.preventDefault();warn(FOTOSAJA)}return}
 e.preventDefault();if(c.t==='p'&&fs.length)return upload(shown[cur.r],c.k,fs)
 const s=e.clipboardData.getData('text/plain');if(!s)return fs.length?warn(FOTOSAJA):0
 let R=untsv(s);const b=box(),o=[];let skip=0;if(R.length===1&&R[0].length===1)R=Array.from({length:b.b-b.a+1},()=>Array(b.d-b.c+1).fill(R[0][0]))
 R.forEach((l,i)=>l.forEach((v,j)=>{const id=shown[b.a+i],k=C[b.c+j];if(!id||!k){if(v)skip++;return}if(!TX.includes(k.k)){if(v)skip++;return}const n=clean(k,v);if(n===null)skip++;else o.push({id,k:k.k,v:n})}))
 for(const n of new Set(o.filter(x=>x.k==='website'&&x.v&&!SITES.includes(x.v)).map(x=>x.v)))tambah(n)
 warn();apply(o.filter(x=>x.v||get(x.id)));if(skip)warn(skip+' sel tidak ditempel karena isinya tidak cocok dengan kolomnya atau melewati batas tabel.')})

/* foto */
let tgt=null
function choose(id,k){if(!can||!assets)return warn('Unggah foto tidak tersedia saat ini.');tgt=[id,k];$('pick').value='';$('pick').click()}
$('pick').onchange=()=>tgt&&upload(...tgt,[...$('pick').files])
async function upload(id,k,fs){if(!can||!assets)return warn('Unggah foto tidak tersedia saat ini.');if(!fresh)return warn('Data terbaru belum termuat. Tunggu sebentar, lalu coba lagi.')
 const ok=fs.filter(f=>IMG.includes(f.type)&&f.size<=32*1048576);warn(ok.length<fs.length?'Gunakan gambar PNG, JPG, WEBP, atau GIF, maksimal 32 MB.':'');let n=0
 for(const f of ok){$('save').textContent=`Mengunggah foto ${++n} dari ${ok.length}`
  try{const a=await assets.upload(f),keep=shown[cur.r];save(id,{[k]:[...(get(id)?.[k]||[]),{id:a.id,rot:0}]});draw();follow(keep,keep)}catch(e){warn(e?.pesan||'Foto belum terunggah. Periksa koneksi, lalu coba lagi.');break}}note()}
W.addEventListener('dragover',e=>e.preventDefault())
W.addEventListener('drop',e=>{e.preventDefault();const p=at(e),fs=[...(e.dataTransfer?.files||[])];if(!fs.length)return;if(p&&C[p.c]?.t==='p'){go(p.r,p.c);upload(shown[p.r],C[p.c].k,fs)}else warn(FOTOSAJA)})
let V={list:[],i:0,z:1,x:0,y:0,a:0},pts=new Map(),gap=0
const S=$('stage')
function openView(id,k,i){const r=get(id);if(!r)return;V.id=id;V.list=FOTO.flatMap(k=>(r[k]||[]).map(p=>({...p,k})));$('vdel').hidden=!can||!assets;$('view').showModal();pic(i+V.list.findIndex(p=>p.k===k))}
function pic(i){const n=V.list.length;V.i=(i+n)%n;const p=V.list[V.i];V.a=rot(p);V.z=1;V.x=V.y=0;$('vimg').onload=fit;$('vimg').src=src(p);$('vcap').textContent=`${C.find(c=>c.k===p.k).n}, ${V.i+1} dari ${n}`;$('vprev').hidden=$('vnext').hidden=n<2;fit()}
function fit(){const m=$('vimg'),w=m.naturalWidth,h=m.naturalHeight;if(!w)return;const s=V.a%180,b=Math.min(S.clientWidth/(s?h:w),S.clientHeight/(s?w:h));m.style.width=w*b*V.z+'px';m.style.transform=`translate(calc(-50% + ${V.x}px),calc(-50% + ${V.y}px)) rotate(${V.a}deg)`}
function zoom(f,cx=0,cy=0){const z=Math.min(12,Math.max(1,V.z*f)),q=z/V.z;V.x=cx-(cx-V.x)*q;V.y=cy-(cy-V.y)*q;V.z=z;if(z===1)V.x=V.y=0;fit()}
const mid=(x,y)=>{const b=S.getBoundingClientRect();return[x-b.left-b.width/2,y-b.top-b.height/2]}
$('vin').onclick=()=>zoom(1.5);$('vout').onclick=()=>zoom(1/1.5);$('vprev').onclick=()=>pic(V.i-1);$('vnext').onclick=()=>pic(V.i+1);$('vclose').onclick=()=>$('view').close()
$('vrot').onclick=()=>{V.a=(V.a+90)%360;V.list[V.i].rot=V.a;V.x=V.y=0;fit()}
$('view').addEventListener('close',()=>{const r=get(V.id);W.focus({preventScroll:true});if(!r||!can)return;const u={};for(const k of FOTO){const a=(r[k]||[]).map(p=>({id:p.id,rot:rot(V.list.find(q=>q.id===p.id)||p)}));if(a.some((p,i)=>p.rot!==rot(r[k][i])))u[k]=a}if(Object.keys(u).length){save(V.id,u);draw()}})
$('view').addEventListener('keydown',e=>{const f={ArrowLeft:()=>pic(V.i-1),ArrowRight:()=>pic(V.i+1),'+':()=>zoom(1.5),'=':()=>zoom(1.5),'-':()=>zoom(1/1.5)}[e.key];if(f){e.preventDefault();f()}})
$('vdel').onclick=()=>ask('Hapus foto ini?','Foto dihapus permanen dan tidak bisa diurungkan.',async()=>{const p=V.list[V.i],r=get(V.id);if(r){save(V.id,{[p.k]:(r[p.k]||[]).filter(q=>q.id!==p.id)});draw()}$('view').close();await assets.delete(p.id).catch(()=>{})})
S.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-e.deltaY/400),...mid(e.clientX,e.clientY))},{passive:false})
S.ondblclick=e=>V.z>1?zoom(1/V.z):zoom(2.5,...mid(e.clientX,e.clientY))
S.onpointerdown=e=>{S.setPointerCapture(e.pointerId);pts.set(e.pointerId,[e.clientX,e.clientY]);gap=0}
S.onpointermove=e=>{const o=pts.get(e.pointerId);if(!o)return;pts.set(e.pointerId,[e.clientX,e.clientY]);const p=[...pts.values()]
 if(p.length===1){if(V.z>1){V.x+=e.clientX-o[0];V.y+=e.clientY-o[1];fit()}}else{const g=Math.hypot(p[0][0]-p[1][0],p[0][1]-p[1][1]);if(gap)zoom(g/gap,...mid((p[0][0]+p[1][0])/2,(p[0][1]+p[1][1])/2));gap=g}}
S.onpointerup=S.onpointercancel=e=>{pts.delete(e.pointerId);gap=0}
addEventListener('resize',()=>$('view').open&&fit())

/* detail tugas */
let dId=null,dTahu={}
const dIsi=k=>$('d-'+k),tinggi=e=>{if(e.tagName==='TEXTAREA'){e.style.height='0';e.style.height=e.scrollHeight+2+'px'}}
$('dform').innerHTML=DT.map(d=>`<label class="${d.t==='t'?'':'pendek'}">${d.n}${d.t==='t'?`<textarea id="d-${d.k}" rows="1" spellcheck="false"></textarea>`:`<input id="d-${d.k}" type="text"${d.t==='d'?' inputmode="numeric" placeholder="hh/bb/tttt"':''}>`}</label>`).join('')
function bukaDetail(id){if(!get(id))return;dId=id;for(const d of DT){dTahu[d.k]=null;dIsi(d.k).readOnly=!can}$('detail').showModal();segarkan();$('detail').scrollTop=0;$('dclose').focus()}
// Isian yang belum tersimpan tidak ditimpa data dari server.
function segarkan(){if(!dId)return;const r=get(dId);if(!r){dId=null;$('detail').close();return}
 $('dt').textContent=`${r.no}. ${r.tugas||'Tanpa judul'}`;$('dm').textContent=[r.modul,r.prioritas&&'Prioritas '+r.prioritas,r.status,r.pic&&'PIC '+r.pic,r.sumber].filter(Boolean).join(' · ')
 for(const d of DT){const e=dIsi(d.k),v=srv.get(dId)?.[d.k]||'',s=d.t==='d'?show(v):v;if(dTahu[d.k]===null||e.value===dTahu[d.k]){if(e.value!==s||dTahu[d.k]===null){e.value=s;tinggi(e)}}dTahu[d.k]=s}}
function simpanDetail(){if(!dId||!get(dId))return;const u=DT.filter(d=>dIsi(d.k).value!==dTahu[d.k]).map(d=>{const v=dIsi(d.k).value;return{id:dId,k:d.k,v:d.t==='d'?parse(v):v.trim()?v:''}}),b=u.filter(x=>x.v!==null)
 if(b.length)apply(b);if(b.length<u.length)warn('Tanggal pengajuan belum dikenali. Contoh penulisan: 28/12/2026.')}
$('dform').oninput=e=>tinggi(e.target)
$('dform').onchange=simpanDetail
$('dform').onsubmit=e=>e.preventDefault()
$('dclose').onclick=()=>$('detail').close()
$('detail').onclose=()=>{simpanDetail();dId=null;W.focus({preventScroll:true})}
addEventListener('resize',()=>dId&&DT.forEach(d=>tinggi(dIsi(d.k))))

/* alat */
function ask(t,p,fn,ya='Hapus'){$('askyes').textContent=ya;$('askt').textContent=t;$('askp').textContent=p;$('askyes').onclick=async()=>{$('askyes').disabled=true;try{await fn();$('ask').close()}catch(e){$('askp').textContent=ya==='Unggah'?e?.pesan||'PDF belum terunggah. Periksa koneksi, lalu coba lagi.':bad(e)}finally{$('askyes').disabled=false}};$('ask').showModal()}
$('askno').onclick=()=>$('ask').close()
$('del').onclick=()=>{const b=box(),x=shown.slice(b.a,b.b+1).map(i=>get(i)||{id:i,no:noBlank(i),kosong:1}).filter(r=>!r.kosong||r.no<akhir()).sort((a,b)=>b.no-a.no),isi=x.filter(r=>!r.kosong).reverse();if(!x.length)return
 const hapus=async()=>{for(const r of x){if(r.kosong){await sumber.hapusNomor(r.no);continue}await db.doc('keluhan/'+r.id).delete();srv.delete(r.id);undo=undo.map(o=>o.filter(y=>y.id!==r.id)).filter(o=>o.length)}draw()}
 if(!isi.length)return hapus().catch(e=>warn(bad(e)))
 ask(isi.length>1?`Hapus ${isi.length} baris?`:`Hapus baris No. ${isi[0].no}?`,`${isi.map(r=>T.judul.map(k=>r[k]).find(Boolean)||'Tanpa judul').slice(0,3).join('; ')}${isi.length>3?'; dan lainnya':''}. ${FOTO.length?'Baris dan fotonya':'Baris'} dihapus, lalu nomor di bawahnya naik.`,hapus)}
$('fs').innerHTML=T.cek?'<option value="">Semua</option><option value="-">Belum dicek</option><option value="Ya">Sudah dicek</option>':'<option value="">Semua status</option><option value="-">Belum selesai</option>'+Object.keys(ST).map(s=>`<option>${s}</option>`).join('')
$('fm').hidden=!T.saring;if(T.saring)$('fm').setAttribute('aria-label','Filter '+T.saring[0])
$('q').oninput=$('fs').onchange=$('fm').onchange=()=>{cur.r=anc.r=0;draw()}
if(TABEL==='uat'){
 sumber.pdf.terima=v=>{pdf=v;$('pdf').hidden=!v;$('pdf').href=alamatPdf();$('pdfu').hidden=false;$('pdfu').textContent=v?'Ganti PDF':'Unggah PDF';if(live)draw()}
 // PDF dibuka di modal. HP tidak bisa menampilkan PDF di dalam halaman, jadi di sana tetap lewat tab baru.
 const modal=navigator.pdfViewerEnabled!==false&&!/iPhone|iPad|iPod|Android/.test(navigator.userAgent)&&!(/Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1)
 addEventListener('click',e=>{const a=e.target.closest?.('a[href^="/uat-vclaim/dokumen.pdf"]');if(!a||a.id==='pvn'||!modal||e.ctrlKey||e.metaKey||e.shiftKey)return;e.preventDefault()
  const h=a.getAttribute('href'),r=get(a.closest('tr')?.dataset.id),f=document.createElement('iframe');$('pvt').textContent=r?`${r.kode} ${r.skenario} (hal. ${r.hal})`:'PDF UAT VClaim';$('pvn').href=h;f.src=h;f.title='PDF UAT VClaim';$('pvi').replaceChildren(f);$('pv').showModal()})
 $('pvc').onclick=()=>$('pv').close();$('pv').onclick=e=>{if(e.target===$('pv'))$('pv').close()}
 $('pv').onclose=()=>{$('pvi').replaceChildren();W.focus({preventScroll:true})}
 $('pdfu').onclick=()=>{$('pickpdf').value='';$('pickpdf').click()}
 $('pickpdf').onchange=()=>{const f=$('pickpdf').files[0];if(!f)return;if(f.size>32*1048576)return warn('PDF maksimal 32 MB. Kecilkan dulu ukurannya, lalu coba lagi.')
  ask(pdf?'Ganti PDF yang ada?':'Unggah PDF ini?','Situs ini terbuka tanpa login, jadi siapa saja yang tahu alamatnya bisa membuka PDF ini. Pastikan nama, nomor kartu, dan data pasien lain sudah disamarkan.',async()=>{$('askp').textContent='Mengunggah PDF. Jangan tutup halaman ini.';await sumber.pdf.unggah(f);warn()},'Unggah')}
}
const tema=()=>document.documentElement.dataset.theme==='dark',labelTema=()=>$('tema').textContent=tema()?'Mode terang':'Mode gelap';labelTema()
$('tema').onclick=()=>{const t=tema()?'light':'dark';document.documentElement.dataset.theme=t;store.set('tema',t);labelTema()}
$('sz').value=store.get('foto')||'110';if(!$('sz').value)$('sz').value='110'
const size=()=>document.documentElement.style.setProperty('--h',$('sz').value+'px');size()
$('sz').onchange=()=>{store.set('foto',$('sz').value);size()}
$('csv').onclick=async()=>{const c=v=>{v=String(v??'');if(/^[=+\-@\t]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"'},K=[...C.filter(c=>TX.includes(c.k)),...DT]
 const o=[['No.',...K.map(k=>k.n)],...rows.map(r=>[r.no,...K.map(k=>k.t==='d'?show(r[k.k]):r[k.k])])].map(r=>r.map(c).join(';')).join('\r\n')
 try{await dl.save({filename:({keluhan:'keluhan-faskes',simrs:'task-simrs',klikmedis:'task-klikmedis',uat:'uat-vclaim',uatsiap:'uat-vclaim-persiapan'})[TABEL]+'-'+today()+'.csv',data:'\ufeff'+o})}catch(e){if(e?.code!=='declined')warn('File belum bisa diunduh di sini.')}}

async function start(d){d=d||{};widths();if(d.q)$('q').value=d.q;if(d.f)$('fs').value=d.f;let back=d.ed
 const timer=setTimeout(()=>live?warn('Data mungkin belum yang terbaru. Masih mencoba menghubungi penyimpanan.'):warn('Data belum bisa dimuat. Periksa koneksi internet Anda.'),10000)
 const use=async n=>sumber[n]||null
 const redo=()=>{draw();if(back&&fresh&&can){const x=back;back=null;const r=shown.indexOf(x.id),c=C.findIndex(c=>c.k===x.k);if(r>=0&&c>=0){go(r,c);edit(false,x.v);ed.typed=true}}}
 use('assets').then(a=>{assets=a;draw()});use('downloads').then(x=>{dl=x;$('csv').hidden=!x});const who=use('user')
 db=await use('db');if(!db){clearTimeout(timer);$('cnt').textContent='';return warn('Data tidak bisa dibuka. Muat ulang halaman ini.')}
 db.collection('keluhan').onSnapshot(s=>{srv=new Map(s.docs.map(x=>[x.id,x.data()]));if(!s.metadata.fromCache){if(!fresh)warn();fresh=true;clearTimeout(timer)}if(fresh||srv.size)live=true
  const k=shown[cur.r],a=shown[anc.r];redo();if(!ed&&k)follow(k,a);note()},()=>{clearTimeout(timer);warn('Sambungan ke data terputus. Buka ulang halaman ini.')})
 const u=await who,w=u?await u.can('data.write').catch(()=>null):null;can=w!==false;redo();note();if(!ed)W.focus({preventScroll:true})}
// Tampilan baru di server: muat ulang begitu tidak ada yang sedang diisi, disimpan, atau dibuka.
let versi='',tunggu
sumber.versi=v=>{if(!versi)versi=v;if(v===versi||tunggu)return;tunggu=setInterval(()=>{if(!ed&&!$('save').textContent.startsWith('Meng')&&!Object.values(run).some(Boolean)&&!document.querySelector('dialog[open]')&&$('warn').hidden)location.reload()},2000)}
sumber.status=ok=>warn(ok?'':'Sambungan ke server terputus. Sedang menyambung lagi.')
start()
}
