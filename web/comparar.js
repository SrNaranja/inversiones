const comparisonState = {asset:0, other:-1, benchmark:0, months:24, base:0}
const strokes = ['#992950','#167776','#bc6c23','#5c57b9']
const dashes = ['','8 4','2 5','10 4 2 4']
const visibleLines = [true,true,true,true]
const pctSigned = n => n===null?'—':(n>=0.005?'+':'')+pct(n)
const pointsLabel = n => (n>=0.005?'+':'')+n.toFixed(2).replace('.',',')+' pp'
const periodName = t => date(t).slice(0,3)+' '+date(t).slice(-4)
const chartValue = n => comparisonState.base ? (100*n).toFixed(2).replace('.',',') : pctSigned((n-1)*100)
const swatch = i => `<svg width="23" height="10" aria-hidden="true"><path d="M2 5H21" stroke="${strokes[i]}" stroke-width="3" stroke-linecap="round" stroke-dasharray="${dashes[i]}"/></svg>`

function compareAsset(i){
  $('dialog').close()
  comparisonState.asset=i
  comparisonState.other=-1
  visibleLines.fill(true)
  go(5)
}
function updateComparison(key,value){
  comparisonState[key]=Number(value)
  if(comparisonState.asset===comparisonState.other) comparisonState.other=-1
  if(key!=='base') visibleLines.fill(true)
  render()
  document.querySelector(`[data-control="${key}"]:is(select,[aria-pressed=true])`)?.focus({preventScroll:true})
}
function compareSeries(){
  if(ledger) return bookCompare()
  const {asset,benchmark,months}=comparisonState
  const start=Math.max(0,end-months)
  const rates=[[],[],[]]
  for(let t=start+1;t<=end;t++){
    const days=new Date(2024,t,0).getDate()
    const position=snapshots[t][asset]
    rates[0].push(rendimientoMensual(snapshots[t-1][asset].value,position.value,position.flow,flowDay,days))
    rates[1].push(rendimientoMensual(values[t-1],values[t],contribution,flowDay,days))
    const bp=benchmarks[benchmark][1][t-1]
    rates[2].push(Number.isFinite(bp)?bp/10000:null)
  }
  const names=[assets[asset].name,'Mi cartera',benchmarks[benchmark][0]]
  if(comparisonState.other>=0){
    const j=comparisonState.other
    names.push(assets[j].name)
    rates.push(Array.from({length:end-start},(_,i)=>{
      const t=start+1+i, p=snapshots[t][j]
      return rendimientoMensual(snapshots[t-1][j].value,p.value,p.flow,flowDay,new Date(2024,t,0).getDate())
    }))
  }
  const factors=rates.map(acumular)
  if(factors.some(line=>line===null)) return null
  return names.map((name,i)=>{
    const line=factors[i], last=line.at(-1), annual=anualizar(last,end-start)
    return {name,line,start,gross:100*(last-1),annual:annual===null?null:100*annual}
  })
}
function switcher(key,labels){
  return `<div class="ranges">${labels.map(([value,label])=>{
    const active=value===comparisonState[key]
    return `<button data-control="${key}" aria-pressed="${active}" class="${active?'on':''}" onclick="updateComparison('${key}',${value})">${label}</button>`
  }).join('')}</div>`
}
function compareSelect(key,label,names){
  return `<label>${label}<select data-control="${key}" onchange="updateComparison('${key}',this.value)">
    ${names.map((name,i)=>`<option value="${i}" ${i===comparisonState[key]?'selected':''}>${name}</option>`).join('')}
    </select></label>`
}
function annualBars(series){
  if(series[0].annual===null) return `<div class="short-period">Para calcular la rentabilidad anualizada hacen falta al menos 12 meses.
    <button class="link" onclick="updateComparison('months',12)">Ver últimos 12 meses →</button></div>`
  const rates=series.map(item=>item.annual)
  const low=Math.min(0,...rates),high=Math.max(0,...rates)
  const scale=100/(high-low||1),zero=-low*scale
  return `<div class="annual-bars">${series.map(({name,annual},i)=>`
    <div><div class="row"><span>${name}</span><b>${pctSigned(annual)}</b></div>
    <div class="track"><i style="left:${zero}%;"></i>
      <span style="left:${zero+Math.min(0,annual)*scale}%;width:${Math.abs(annual)*scale}%;background:${strokes[i]}"></span>
    </div></div>`).join('')}</div>`
}
function comparison(){
  const choices=ledger?current().funds.map(f=>({name:escapeName(f.name)})):assets
  const series=compareSeries()
  const controls=`<section class="compare-controls">
    ${compareSelect('asset','Inversión',choices.map(p=>p.name))}
    <label>Otra inversión (opcional)<select data-control="other" onchange="updateComparison('other',this.value)">
      <option value="-1">Ninguna</option>
      ${choices.map((p,i)=>i===comparisonState.asset?'':`<option value="${i}" ${comparisonState.other===i?'selected':''}>${p.name}</option>`).join('')}
    </select></label>
    ${compareSelect('benchmark','Índice de referencia · simulado',benchmarks.map(b=>b[0]))}
    <div>Periodo${switcher('months',[[1,'1M'],[3,'3M'],[6,'6M'],[12,'1A'],[24,'Desde inicio']])}</div>
    </section>`
  if(!series) return controls+(ledger?'<section>Sin periodo común. Se necesitan cierres consecutivos del fondo, la cartera y el índice simulado. Los índices cubren 2024 y 2025.</section>':'<section>Sin periodo común</section>')
  const period=periodName(series[0].start)+' – '+periodName(end)
  const legend=series.map(({name},i)=>`<button aria-pressed="${visibleLines[i]}" onclick="toggleLine(${i})">${swatch(i)}${name}</button>`).join('')
  const compareTable=table('Resultados del periodo',
    ['Serie',ledger?'Simple enlazada':'Bruta acumulada','Anualizada','Frente al índice¹'],
    series.map(({name,gross,annual},i)=>[
      '<span class="name">'+swatch(i)+name+'</span>',pctSigned(gross),pctSigned(annual),
      i===2?'Referencia':`<b class="${tone(gross-series[2].gross)}">${pointsLabel(gross-series[2].gross)}</b>`]),
    '<small>'+period+'</small>')
  return `${controls}
  <div class="compare-charts">
    <section>
      <div class="row"><h2>${ledger?'Rentabilidad acumulada':'Rentabilidad bruta acumulada'}</h2>${switcher('base',[[0,'%'],[1,'Base 100']])}</div>
      <div class="series-key" role="group" aria-label="Series visibles en el gráfico acumulado">${legend}</div>
      <div class="return-plot" tabindex="0" aria-label="Consultar rentabilidades por mes con las flechas izquierda y derecha"></div>
    </section>
    <section class="annual"><h2>Rentabilidad anualizada</h2>
      <small>${period} · ${end-series[0].start} meses</small>${annualBars(series)}
    </section>
  </div>
  <div class="comparison-table">${compareTable}</div>
  ${ledger?'<small class="compare-note">¹ Tramo común de cierres consecutivos hasta el mes seleccionado. Fondos y cartera usan rentabilidades simples mensuales enlazadas, con flujos netos. El índice es ficticio y cubre 2024 y 2025. Diferencias en puntos porcentuales.</small>':`
  <small class="compare-note">¹ Diferencia de rentabilidad bruta acumulada en puntos porcentuales (pp). Las series son ficticias.</small>
  <details class="method"><summary>Cómo se calculan las rentabilidades</summary>
    <p>En esta simulación no hay gastos, comisiones ni impuestos. Los índices representan escenarios inventados en euros, sin cotizaciones reales.</p>
    <p><b>Bruta acumulada.</b> Estimamos la rentabilidad mensual de la posición y la cartera con el método Dietz modificado. Restamos la apertura y la aportación al cierre y dividimos por la apertura más la aportación ponderada por los días que estuvo invertida. Las aportaciones se realizan el día ${flowDay}. La cartera excluye el líquido en cuentas.</p>
    <p>Enlazamos los rendimientos mensuales multiplicando sus factores (1 + rentabilidad) desde el mismo cierre inicial. En base 100, un valor de 108 equivale a ganar un 8 %. La rentabilidad simple de la tabla de inversiones divide el beneficio entre el capital total aportado y puede diferir.</p>
    <p><b>Anualizada.</b> Para periodos de al menos un año usamos (1 + rentabilidad acumulada) elevado a (12 / meses) menos 1. Es una tasa compuesta del periodo, distinta de la TIR personal.</p>
  </details>`}`
}
function toggleLine(i){
  if(visibleLines[i] && document.querySelectorAll('.series-key button[aria-pressed=true]').length===1) return
  visibleLines[i]=!visibleLines[i]
  document.querySelectorAll('.series-key button')[i].setAttribute('aria-pressed',String(visibleLines[i]))
  drawReturns()
}
function drawReturns(){
  const plot=$('.return-plot')
  if(!plot) return
  const series=compareSeries(), {start}=series[0], count=end-start
  const w=plot.clientWidth, h=plot.clientHeight, left=48, right=w-12, bottom=h-29
  const numbers=series.flatMap(({line},i)=>visibleLines[i]?line.map(f=>(f-1)*100):[])
  const min=Math.min(...numbers),max=Math.max(...numbers)
  const step=[.1,.2,.5,1,2,2.5,5,10,20,25,50,100].find(s=>s>=(max-min)/5)||Math.max(100,(max-min)/5)
  const lo=Math.min(-step,Math.floor(min/step)*step),hi=Math.max(step,Math.ceil(max/step)*step)
  const x=j=>left+(right-left)*j/count
  const y=p=>bottom-(p-lo)*(bottom-12)/(hi-lo)
  const grid=[]
  for(let k=0;k<=Math.round((hi-lo)/step);k++){
    const v=lo+k*step
    const text=Number((v+(comparisonState.base?100:0)).toFixed(2)).toLocaleString('es-ES')+(comparisonState.base?'':' %')
    grid.push(`<text x="${left-7}" y="${y(v)+4}" text-anchor="end">${text}</text>
      <path d="M${left} ${y(v)}H${right}" stroke="${Math.abs(v)<.00001?'#bbb7bb':'#edecee'}"/>`)
  }
  const labels=Math.min(count,Math.max(2,Math.floor((right-left)/83)))
  for(let k=0;k<=labels;k++){
    const j=Math.round(count*k/labels)
    grid.push(`<text x="${x(j)}" y="${h-5}" text-anchor="${k===labels?'end':'middle'}">${date(j+start).slice(0,3)} ${date(j+start).slice(-2)}</text>`)
  }
  const lines=series.map(({line,gross},i)=>{
    if(!visibleLines[i]) return ''
    const coords=line.map((v,j)=>x(j)+','+y(100*(v-1))).join(' ')
    return `<polyline points="${coords}" stroke="${strokes[i]}" stroke-width="2.6" fill="none" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="${dashes[i]}"/>
      <circle cx="${right}" cy="${y(gross)}" r="4" fill="${strokes[i]}" stroke="white"/>`
  }).reverse().join('')
  plot.innerHTML=`<svg width="100%" height="100%" font-size="11" fill="#666572" aria-hidden="true">
    ${grid.join('')}${lines}<line y1="8" y2="${bottom}" stroke="#aaa" stroke-dasharray="3 3" opacity="0"/></svg>
    <div class="tip" aria-live="polite" hidden></div>`
  const cursor=plot.querySelector('line'), tip=plot.querySelector('.tip')
  let j=count
  function show(index){
    j=Math.max(0,Math.min(count,index))
    cursor.setAttribute('x1',x(j))
    cursor.setAttribute('x2',x(j))
    cursor.setAttribute('opacity',1)
    tip.innerHTML='<b>'+date(j+start)+'</b>'+series.map(({name,line},i)=>
      visibleLines[i]?`<div class="row"><span>${name}</span><b>${chartValue(line[j])}</b></div>`:'').join('')
    tip.hidden=false
    tip.style.left=Math.max(0,Math.min(w-tip.offsetWidth,x(j)>w/2?x(j)-tip.offsetWidth-9:x(j)+9))+'px'
  }
  function hide(){tip.hidden=true;cursor.setAttribute('opacity',0)}
  plot.onpointermove=plot.onpointerdown=e=>show(Math.round(count*(e.clientX-plot.getBoundingClientRect().left-left)/(right-left)))
  plot.onpointerleave=e=>{if(e.pointerType==='mouse')hide()}
  plot.onblur=hide
  plot.onkeydown=e=>{
    if(e.key==='Escape') hide()
    if(['ArrowRight','ArrowLeft','Home','End'].includes(e.key)){
      e.preventDefault()
      show(({ArrowRight:j+1,ArrowLeft:j-1,Home:0,End:count})[e.key])
    }
  }
}
