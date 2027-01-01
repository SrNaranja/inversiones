const $ = selector => document.querySelector(selector)
const money = n => n.toLocaleString('es-ES',{style:'currency',currency:'EUR',useGrouping:'always'})
const pct = n => n.toFixed(2).replace('.',',')+' %'
const signed = n => (n>0?'+':'')+money(n)
const tone = n => n<0?'negative':'positive'
const months = 'Enero Febrero Marzo Abril Mayo Junio Julio Agosto Septiembre Octubre Noviembre Diciembre'.split(' ')
const date = i => ledger?monthLabel(ledger.periods[i].month):months[(i+11)%12]+' '+(2023+Math.ceil(i/12))
const dot = i => `<span class="dot" style="background:${palette[i]}"></span>`
const titles = ['Resumen','Inversiones','Movimientos','Datos e informes','Patrimonio','Comparativa','Distribución','Riesgo','Cuentas','Planificación','Rentabilidad','Calendario','Importar CSV']
const routes = ['resumen','inversiones','movimientos','informes','patrimonio','comparar','reparto','riesgo','cuentas','objetivos','rentabilidad','calendario','importar']
const sections = [0,1,10,2,4,9,3]
const subpages = {3:[3,12],10:[10,5,7,11],4:[4,6,8]}
function currentPage(){
  const slug=location.hash.slice(1)
  if(slug==='planificacion') return 9
  return Math.max(0,routes.indexOf(slug))
}
let end=24, range=12, page=currentPage(), filter=-1
let order='value', direction=-1
function go(i,type=-1,dataStatus=false){
  filter=type
  if(page!==i||dataStatus!==!!history.state?.dataStatus) history.pushState({dataStatus},'','#'+routes[i])
  page=i
  render()
  scrollTo(0,0)
}
window.onpopstate=()=>{page=currentPage(); filter=-1; render()}
function sortBy(key){
  direction = key===order ? -direction : key==='name'?1:-1
  order=key
  render()
  $('#sort-'+key).focus({preventScroll:true})
}
function choose(type){
  filter=type
  render()
  $('.filter [aria-pressed=true]').focus({preventScroll:true})
}
function spark(position){
  const points=snapshots.slice(end-12,end+1).map(rows=>rows[position.i].value)
  const min=Math.min(...points),max=Math.max(...points)
  const coords=points.map((v,j)=>j*7+','+(21-19*(v-min)/(max-min||1))).join(' ')
  return `<svg class="spark" width="86" height="23" aria-label="Valor en los últimos doce meses"><polyline fill="none" stroke="${palette[position.type]}" stroke-width="2" points="${coords}"/></svg>`
}
function filters(){
  const tabs=['Todas',...categories]
  return `<div class="filter" role="group" aria-label="Tipo de inversión">${tabs.map((name,i)=>{
    const count=assets.filter(a=>i===0||a.type===i-1).length
    return `<button onclick="choose(${i-1})" aria-pressed="${filter===i-1}">${name}<span>${count}</span></button>`
  }).join('')}</div>`
}
function positions(){
  const rows=snapshots[end].filter(p=>filter===-1||p.type===filter)
  rows.sort((a,b)=>direction*(order==='name'?a.name.localeCompare(b.name):a[order]-b[order]))
  const columns=[['name','Inversión'],['weight','Peso'],['','Evolución 1A'],['invested','Aportado'],
                 ['value','Valor actual'],['gain','Beneficio'],['rate','R. simple']]
  const sum=key=>rows.reduce((s,p)=>s+p[key],0)
  const summary=filter===-1?'Total':'Subtotal'
  const headers=columns.map(([key,label])=>{
    if(!key) return '<th class="optional">Evolución 1A</th>'
    const selected=key===order
    const sort=selected?(direction===1?'ascending':'descending'):'none'
    return `<th aria-sort="${sort}"><button id="sort-${key}" onclick="sortBy('${key}')">${label}${selected?(direction===1?' ↑':' ↓'):''}</button></th>`
  }).join('')
  const action=page?'<small>Peso sobre el total invertido</small>':'<button class="link" onclick="go(1)">Ver inversiones →</button>'
  return `<section class="table positions"><div class="row"><h2>${filter<0?'Mis inversiones':categories[filter]}</h2>${action}</div>
    <div class="scroll"><table><thead><tr>${headers}</tr></thead>
    <tbody>${rows.map(p=>`<tr>
      <td><button class="name" onclick="detail(${p.i})">${dot(p.type)}<span>${p.name}<small class="type">${types[p.type]}</small></span></button></td>
      <td>${pct(p.weight)}</td><td class="optional">${spark(p)}</td>
      <td>${money(p.invested)}</td><td><b>${money(p.value)}</b></td>
      <td class="${tone(p.gain)}">${signed(p.gain)}</td><td><span class="${tone(p.gain)} pill">${pct(p.rate)}</span></td>
    </tr>`).join('')}</tbody>
    <tfoot><tr><td>${summary}</td><td>${pct(sum('weight'))}</td><td class="optional"></td>
    <td>${money(sum('invested'))}</td><td>${money(sum('value'))}</td>
    <td>${signed(sum('gain'))}</td><td>${pct(100*sum('gain')/sum('invested'))}</td></tr></tfoot>
    </table></div></section>`
}
function detail(i){
  const d=$('dialog'), p=snapshots[end][i]
  const unit=p.type===3?'acciones':p.type===2?'títulos':'participaciones'
  const subtitle=p.quantity
    ? p.quantity+' '+unit+' × '+(p.value/p.quantity).toLocaleString('es-ES',{maximumFractionDigits:6})+' €'
    : 'Valor de la cartera gestionada. Sus componentes ya están incluidos.'
  const stats=[
    ['Peso en inversiones',pct(p.weight)],
    ['Capital aportado',money(p.invested)],
    ['Aportación del mes',money(p.flow)],
    ['Resultado del mes',signed(p.value-snapshots[end-1][i].value-p.flow)],
    ['Beneficio acumulado',signed(p.gain)],
    ['Rentabilidad simple',pct(p.rate)]
  ]
  d.innerHTML=`<div class="row"><h2 id="detailTitle">${p.name}</h2><button aria-label="Cerrar" onclick="this.closest('dialog').close()">✕</button></div>
    <small>${types[p.type]} · ${date(end)} · Datos ficticios</small><div class="big">${money(p.value)}</div>
    <p>${subtitle}</p><dl class="detail-list">${stats.map(([k,v])=>`<div class="row"><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
    <button class="primary compare-now" onclick="compareAsset(${i})">Comparar con mi cartera e índice →</button>`
  d.showModal()
}
function table(title,heads,rows,action=''){
  return `<section class="table"><div class="row"><h2>${title}</h2>${action}</div>
    <div class="scroll"><table><thead><tr>${heads.map(h=>'<th>'+h+'</th>').join('')}</tr></thead>
    <tbody>${rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')}</tbody></table></div></section>`
}
function metrics(items,css=''){
  return `<section class="kpis ${css}">${items.map(([label,value,note,cls])=>
    `<div><small>${label}</small><b class="${cls||''}">${value}</b><small>${note}</small></div>`
  ).join('')}</section>`
}
function distribution(){
  let to=0
  const gradient=palette.map((color,i)=>{
    const from=to
    to+=groupValue(i,end)*100/values[end]
    return color+' '+from+'% '+(to-.5)+'%,white '+(to-.5)+'% '+to+'%'
  }).join(',')
  return `<section><h2>Reparto por tipo</h2><div class="split">
    <div class="ring" style="background:conic-gradient(${gradient})"><div class="hole"><b>${assets.length}</b><small>Posiciones</small></div></div>
    <div>${categories.map((name,i)=>`<button class="row allocation" onclick="go(1,${i})">
      <span class="name">${dot(i)}${name}</span><b>${pct(groupValue(i,end)*100/values[end])}</b></button>`).join('')}</div></div></section>`
}
function patrimony(){
  const total=wealth(end), liquid=cash(end), invested=values[end]
  const pctOfTotal=v=>pct(100*v/total)
  const overview=metrics([
    ['Patrimonio total',money(total),signed(total-wealth(end-1))+' este mes'],
    [dot(0)+'Inversiones',money(invested),pctOfTotal(invested)],
    [dot(2)+'Líquido en cuentas',money(liquid),pctOfTotal(liquid)]
  ],'wealth')
  const bank=table('Líquido en cuentas',['Cuenta','Saldo','Cambio mensual','Peso total'],
    accountsAt(end).map(a=>[escapeName(a.name),money(a.cents/100),accountChange(a,end),pctOfTotal(a.cents/100)]),
    '<button class="link" onclick="go(8)">Editar saldos →</button>')
  const groups=table('Inversiones',['Tipo','Valor','Peso total'],
    categories.map((name,k)=>[`<button class="name" onclick="go(1,${k})">${dot(k)}${name}</button>`,
      money(groupValue(k,end)),pctOfTotal(groupValue(k,end))]),
    '<button class="link" onclick="go(1)">Ver posiciones →</button>')
  const headline=`${overview}<div class="balance" style="background:linear-gradient(to right,var(--wine) ${100*invested/total}%,#427e80 0)"></div>`
  return `${headline}<div class="wealth-grid">${evolution()}${groups}</div>${bank}`
}
function movements(){
  const day=String(flowDay).padStart(2,'0')+'/'+String((end-1)%12+1).padStart(2,'0')+'/'+date(end).slice(-4)
  return table('Aportaciones del mes',['Inversión','Operación','Fecha','Importe'],
    snapshots[end].map(p=>[p.name,p.type===1?'Aportación':'Compra',day,money(p.flow)]))
}
function report(){
  const lines=['Datos ficticios · EUR · Inversiones','Apertura: '+money(values[end-1]),
    'Entradas: '+money(contribution),'Retiradas: 0,00 €','Resultado mensual: '+signed(result(end)),
    'Cierre: '+money(values[end]),'',...snapshots[end].map(p=>p.name+' · '+money(p.value)),'',
    'Líquido en cuentas: '+money(cash(end)),'Patrimonio total: '+money(wealth(end))]
  return `<section><h2>${date(end)}</h2><pre>${lines.join('\n')}</pre>
    <button class="primary" onclick="copyReport(this)">Copiar resumen para ChatGPT</button>
    <button onclick="downloadReport('md')">Descargar Markdown</button>
    <button onclick="downloadReport('csv')">Descargar CSV</button></section>`
}
async function copyReport(b){
  try{
    await navigator.clipboard.writeText($('h2').textContent+'\n'+$('pre').textContent)
    b.textContent='Copiado'
  }catch{
    getSelection().selectAllChildren($('pre'))
    b.textContent='Texto seleccionado · Copia manualmente'
  }
}
function evolution(){
  const total=page===4||page===0
  const labels=ledger&&page===1?['Valor de mercado','Capital invertido']:total?['Total financiero','Inversiones']:['Valor de cartera',ledger?'Capital neto':'Capital aportado']
  return `<section><div class="row"><h2>${total?'Evolución patrimonial':'Capital y valoración'}</h2>
    ${ledger&&[0,1,4,10].includes(page)?'':`<div class="ranges">${[3,6,12,24].map(r=>`<button aria-pressed="${r===range}" class="${r===range?'on':''}" onclick="range=${r};render()">${({3:'3M',6:'6M',12:'1A',24:'Todo'})[r]}</button>`).join('')}</div>`}</div>
    <div class="plot" tabindex="0" aria-label="Evolución mensual. Usa las flechas para consultar valores"></div>
    <div class="legend"><span>${labels[0]}</span><span>${labels[1]}</span></div>
    ${ledger?'<p class="footnote">La línea gris discontinua muestra '+labels[1].toLowerCase()+'. El último tramo punteado indica una estimación del mes en curso.</p>':''}</section>`
}
function inspectBar(t){
 $('.readout').textContent=date(t)+' · '+signed(result(t))+' · '+signedRate(rentabilidadCartera(t))
 document.querySelectorAll('.bars button').forEach(b=>b.classList.toggle('active',+b.dataset.t===t))
}
function monthly(){
 const ts=Array.from({length:12},(_,i)=>end-11+i)
 const max=Math.max(...ts.map(t=>Math.abs(result(t))))
 return `<section><h2>Beneficio mensual</h2><div class="bars">${ts.map(t=>{
 let n=result(t),h=Math.abs(n)/max*36
 return `<button data-t="${t}" aria-label="${date(t)} ${signed(n)}" onfocus="inspectBar(${t})" onpointerenter="inspectBar(${t})" onclick="inspectBar(${t})"><i class="${n<0?'loss':''}" style="top:${n<0?50:50-h}%;height:${h}%"></i>${date(t)[0]}</button>`
 }).join('')}</div><div class="readout" aria-live="polite"></div></section>`
}
function chart(){
if(ledger) return bookChart()
const total=page===4||page===0
const primary=t=>total?wealth(t):values[t]
const secondary=t=>total?values[t]:cap(t)
let p=$('.plot'),w=p.clientWidth-64,h=p.clientHeight-40,a=Math.max(0,end-range),n=end-a,lo=Math.floor(Math.min(...values.slice(a,end+1).map((_,i)=>secondary(i+a)))/2000)*2000,step=Math.ceil((Math.max(...values.slice(a,end+1).map((_,i)=>primary(i+a)))-lo)/4000)*1000
let x=i=>54+w*(i-a)/n,y=v=>12+h*(1-(v-lo)/(step*4)),seq=Array.from({length:n+1},(_,i)=>a+i),path=fn=>seq.map(i=>x(i)+','+y(fn(i))).join(' L')
let line=path(primary)
p.innerHTML=`<svg role="img" aria-label="${total?'Patrimonio e inversiones':'Valor y capital aportado'}" font-size="11" fill="#71717a"><defs><linearGradient id="shade" x2="0" y2="1"><stop stop-color="#b13561" stop-opacity=".21"/><stop offset="1" stop-color="#b13561" stop-opacity=".01"/></linearGradient></defs>
${[0,1,2,3,4].map(i=>'<text y="'+(y(lo+i*step)+4)+'">'+axisMoney(lo+i*step)+'</text><path stroke="#eee" d="M54 '+y(lo+i*step)+'h'+w+'"/>').join('')}
<path fill="url(#shade)" d="M${line} V${h+12} H54Z"/><path fill="none" stroke="#9696a1" stroke-width="2" stroke-dasharray="6 5" d="M${path(secondary)}"/><path fill="none" stroke="#992950" stroke-linejoin="round" stroke-width="3" d="M${line}"/><circle cx="${x(end)}" cy="${y(primary(end))}" r="5" fill="#992950" stroke="white" stroke-width="2"/>
${seq.filter(i=>i===end||((i-a)%Math.ceil(n/(w<400?3:6))===0&&end-i>=Math.ceil(n/(w<400?3:6)))).map(i=>'<text text-anchor="'+(i===end?'end':'middle')+'" x="'+x(i)+'" y="'+(h+37)+'">'+date(i).slice(0,3)+' '+date(i).slice(-2)+'</text>').join('')}</svg><div class="tip" hidden></div>`
let t=$('.tip'),idx=end
function show(i){idx=Math.max(a,Math.min(end,i));t.hidden=false;t.innerHTML=date(idx)+(total?'<br>Total financiero · '+money(wealth(idx))+'<br>Invertido · '+money(values[idx])+'<br>Líquido · '+money(cash(idx)):'<br>Valor · '+money(values[idx])+'<br>Aportado · '+money(cap(idx)));t.style.left=Math.min(x(idx),p.clientWidth-t.offsetWidth)+'px'}
p.onpointermove=e=>show(a+Math.round((e.clientX-p.getBoundingClientRect().left-54)*n/w));p.onpointerleave=p.onblur=()=>t.hidden=true;p.onkeydown=e=>{if(e.key.startsWith('Arrow'))show(idx+(e.key==='ArrowLeft'?-1:1))}}
function render(){
  if(!loadedDemo) return
  const active=sections.find(i=>i===page||subpages[i]?.includes(page))
  $('nav').innerHTML=sections.map(i=>`<button ${active===i?'aria-current="page" class="on"':''} onclick="go(${i}${i===3&&ledger?',-1,true':''})">${titles[i]}</button>`).join('')
  $('h1').textContent=page===0?'Mi cartera':titles[active]
  document.title='Inversiones · '+titles[page]
  const empty=personal&&!ledger
  $('.date').hidden=empty
  const status=page===3&&ledger&&history.state?.dataStatus
  const dataTabs=active===3?`<div class="wealth-tabs" role="group" aria-label="Datos e informes">
    <button onclick="go(3,-1,true)" aria-pressed="${!!status||empty&&page===3}" ${!ledger?'disabled':''}>Estado de los datos</button>
    <button onclick="go(12)" aria-pressed="${page===12}">Importar</button>
    <button onclick="go(3)" aria-pressed="${page===3&&!status&&!empty}" ${empty?'disabled':''}>Informes</button></div>`:''
  if(empty && page!==12){
    $('#statusLine').textContent='Cartera privada'
    $('#content').innerHTML=dataTabs+'<section><h2>Sin cierres guardados</h2><p>Importa tu primer CSV o pulsa Ver demo para explorar la aplicación.</p><button class="primary" onclick="go(12)">Importar CSV</button></section>'
    return
  }
  const coverage=ledger?bookStatus():page===5?'Índices simulados en EUR':accountCoverage(end)
  $('#statusLine').textContent=ledger?coverage:'Cierre del '+new Date(2024,end,0).toLocaleDateString('es-ES')+' · '+coverage
  if(page===12) $('#statusLine').textContent=tour?'Ejemplo temporal':personal?'Cartera privada':'Entorno de prueba'
  const views=ledger?bookViews:[homePage,investmentPage,movements,report,patrimony,comparison,allocationPage,riskDetails,accountPage,planningPage,performancePage,calendarPage,importPage]
  const tabs=active!==3&&subpages[active]?.map(i=>{
    const label=i===4?'General':i===10?'Evolución':titles[i]
    return `<button onclick="go(${i})" aria-pressed="${page===i}">${label}</button>`
  }).join('')
  document.body.dataset.view=routes[page]
  const navigation=tabs?`<div class="wealth-tabs" role="group" aria-label="${titles[active]}">${tabs}</div>`:dataTabs
  $('#content').innerHTML=navigation+(status?dataOverview():views[page]())
  if(ledger&&page===2) filterMoves()
  if(page===12) startImports()
  else if(personal&&ledger&&[0,1,4].includes(page)) $('#content').insertAdjacentHTML('afterbegin',valuationControls())
  if($('.plot')) chart()
  if(page===5) drawReturns()
  if(page===10) ledger?bookInspect($('.bars button:last-child')):inspectBar(end)
}
for(let i=24;i>=12;i--) $('select').add(new Option(date(i),i))
$('.date select').onchange=e=>{
  if(ledger) selectPeriod(ledger.periods[+e.target.value].month)
  else end=+e.target.value
  render()
}
window.onresize=()=>{if($('.plot')) chart()
  if(page===5) drawReturns()}
loadDemo()

function downloadReport(format){
  const csv=['mes;inversion;valor_eur',...snapshots[end].map(p=>[date(end),p.name,p.value.toFixed(2)].join(';'))]
  const text=format==='csv'?csv.join('\r\n'):'# '+date(end)+'\n\n'+$('pre').textContent.replaceAll('\n','  \n')
  const link=document.createElement('a')
  link.download='Cierre-'+periodName(end)+'.'+format
  link.href=URL.createObjectURL(new Blob([text],{type:format==='csv'?'text/csv':'text/markdown'}))
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
