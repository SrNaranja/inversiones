const numberES = (n,digits=1)=>n.toLocaleString('es-ES',{maximumFractionDigits:digits,minimumFractionDigits:digits})
const signedRate = r=>r==null?'—':pctSigned(100*r)
const cierreUTC = t=>Date.UTC(2024,t,0)
function rentabilidadCartera(t){
  return rendimientoMensual(values[t-1],values[t],contribution,flowDay,new Date(2024,t,0).getDate())
}
function calcularIndicadores(t,objetivo){
  const indices=Array.from({length:t},(_,i)=>i+1)
  const tasas=indices.map(rentabilidadCartera)
  const factores=acumular(tasas)
  const compras=[[cierreUTC(0),values[0]],...indices.map(m=>[Date.UTC(2024,m-1,flowDay),contribution])]
  const ultimos=tasas.slice(-12)
  const rentabilidad=acumular(ultimos)?.at(-1)
  const referencia=benchmarks[objetivo.indice][1].slice(t-12,t).map(bp=>Number.isFinite(bp)?bp/10000:null)
  const factorIndice=acumular(referencia)?.at(-1)
  const posiciones=[...snapshots[t]].sort((a,b)=>b.value-a.value)
  const coste=posiciones.reduce((s,p)=>s+p.value*costesDemo[p.i]/10000,0)
  const disponible=Math.max(0,cash(t)-objetivo.reserva)
  const plan=objetivo.mensual
  return {
    tir:tirPersonal(compras,cierreUTC(t),values[t]),
    acumulada:factores?factores.at(-1)-1:null,
    anualizada:factores?anualizar(factores.at(-1),t):null,
    caida:analizarCaidas(factores),
    doce:rentabilidad==null?null:rentabilidad-1,
    diferencia:rentabilidad==null||factorIndice==null||referencia.length!==12?null:100*(rentabilidad-factorIndice),
    volatilidad:volatilidad(tasas.slice(-36)),coste,
    concentracion:posiciones.slice(0,3).reduce((s,p)=>s+p.weight,0),mayor:posiciones[0],
    cobertura:objetivo.gastos?disponible/objetivo.gastos:null,
    pendiente:Math.max(0,objetivo.meses*objetivo.gastos-disponible),
    cumplimiento:plan?100*contribution/plan:null,
    desvio:allocationAt(t)?.map((p,i)=>{
      const meta=[objetivo.fija,objetivo.variable,objetivo.liquido][i]
      return {...p,meta,distancia:p.weight-meta,ajuste:p.amount-meta*wealth(t)/100}
    })
  }
}
function returnStrip(k){
  return metrics([
    ['TIR personal anualizada',signedRate(k.tir),'Desde '+periodName(0).toLowerCase()],
    ['Rentabilidad 12 meses',signedRate(k.doce),'Cartera · Dietz estimado',tone(k.doce)],
    ['Frente al índice · 12M',k.diferencia==null?'—':pointsLabel(k.diferencia),benchmarks[plan.indice][0],tone(k.diferencia)],
    ['Bruta acumulada',signedRate(k.acumulada),'Anualizada '+signedRate(k.anualizada),tone(k.acumulada)],
    ['Beneficio total',signed(values[end]-cap(end)),money(cap(end))+' aportados',tone(values[end]-cap(end))]
  ],'performance')
}
function deviationTable(k){
  if(!k.desvio) return '<section>Faltan clasificaciones para comparar con el objetivo.</section>'
  return '<div class="deviation">'+table('Reparto financiero frente al objetivo',
      ['Clase','Actual','Objetivo','Desviación','Diferencia en €'],
      k.desvio.map(p=>[classNameTag(p),pct(p.weight),pct(p.meta),pointsLabel(p.distancia),signed(p.ajuste)]),
      '<button class="link" onclick="go(6)">Ver evolución →</button>')+'</div>'
}
function goalPage(){
  const fields=[
    ['fija','Renta fija (%)'],['variable','Renta variable (%)'],['liquido','Ahorros líquidos (%)'],
    ['mensual','Aportación mensual (€)'],['gastos','Gastos esenciales al mes (€)'],['meses','Meses de cobertura'],
    ['reserva','Líquido comprometido (€)']
  ]
  return `<section><div class="row"><h2>Objetivos financieros</h2><small>Simulación</small></div>
    <p>El reparto objetivo se aplica a inversiones y cuentas. Las metas se usan como referencia para todos los meses.</p>
    <form id="goal-form" onsubmit="saveGoals(event)"><div class="edit-grid">
      ${fields.map(([id,label])=>`<label>${label}<input required type="number" step="${id==='meses'?1:0.01}" min="0" max="${['fija','variable','liquido'].includes(id)?100:id==='meses'?120:99999999}" name="${id}" value="${plan[id]}"></label>`).join('')}
      <label>Índice simulado<select name="indice">${benchmarks.map(([label],i)=>`<option value="${i}" ${plan.indice===i?'selected':''}>${label}</option>`).join('')}</select></label>
    </div><div class="row"><span role="alert"></span><button class="primary">Guardar objetivos</button></div></form></section>
    <div role="status" id="saved-goals"></div>`
}
async function saveGoals(event){
  event.preventDefault()
  const form=event.target
  const data=Object.fromEntries([...new FormData(form)].map(([key,v])=>[key,Number(v)]))
  if(Math.abs(data.fija+data.variable+data.liquido-100)>0.000001){
    form.querySelector('[role=alert]').textContent='El reparto debe sumar 100 %.'
    return
  }
  if(!await persistDemo('plan',data)) return
  plan=data
  comparisonState.benchmark=plan.indice
  render()
  $('#saved-goals').textContent='Objetivos guardados. '+storeLabel
}

function cards(items){
  return `<section class="summary-cards"><div class="kpi-cards">${items.map(([name,value,note])=>
    `<div><small>${name}</small><b>${value}</b><small>${note}</small></div>`).join('')}</div></section>`
}
function investmentPage(){
  const k=calcularIndicadores(end,plan)
  return `${filters()}${positions()}<div class="two-col">${distribution()}
    <section><h2>Coste anual estimado de la cartera</h2><div class="big">${money(k.coste)}</div>
      <p>${pct(k.coste*100/values[end])} del valor invertido · ${assets.length} posiciones.</p>
      <p>Estimación con tarifas ficticias. Los costes no se vuelven a descontar de la rentabilidad.</p>
      <button class="link" onclick="go(7)">Consultar concentración y riesgo →</button>
    </section></div>`
}
function performancePage(){
  const k=calcularIndicadores(end,plan)
  const count=(end-1)%12+1
  const yearly=values[end]-values[end-count]-contribution*count
  return `${returnStrip(k)}
    <div class="two-col">${evolution()}${monthly()}</div>
    ${cards([
      ['Beneficio del mes',signed(result(end)),signedRate(rentabilidadCartera(end))+' mensual'],
      ['Beneficio del año',signed(yearly),money(count*contribution)+' aportados'],
      ['Capital aportado',money(cap(end)),'Desde '+periodName(0)],
      ['Valor de cartera',money(values[end]),date(end)]
    ])}
    <details class="method"><summary>Cómo se calculan los rendimientos</summary>
      <p>La TIR personal utiliza las aportaciones del día 5, el valor inicial y el cierre, con base de 365 días. Solo se muestra con al menos un año completo.</p>
      <p>La rentabilidad de la cartera enlaza estimaciones Dietz mensuales sin contar las aportaciones como ganancias. No incluye las cuentas. El beneficio se expresa en euros y excluye las aportaciones.</p>
    </details>`
}
function riskDetails(){
  const k=calcularIndicadores(end,plan), c=k.caida
  return cards([
    ['Caída máxima',signedRate(c?.peor),c?periodName(c.inicio)+' – '+periodName(c.fondo):'Sin serie completa'],
    ['Caída actual',signedRate(c?.actual),'Desde el último máximo'],
    ['Recuperación',c?.meses==null?'Pendiente':c.meses+' meses','Desde el mínimo de la peor caída'],
    ['Volatilidad anualizada',signedRate(k.volatilidad),'Provisional · '+end+' de 36 meses'],
    ['Concentración · 3 mayores',pct(k.concentracion),'Por posición'],
    ['Mayor posición',pct(k.mayor.weight),k.mayor.name]
  ])+`<p class="footnote">Las caídas se calculan con cierres mensuales ajustados por aportaciones. La volatilidad usa la desviación típica muestral de los rendimientos mensuales multiplicada por la raíz de 12.</p>`+riskPage()
}
function planningPage(){
  const k=calcularIndicadores(end,plan)
  const n=(end-1)%12+1,available=Math.max(0,cash(end)-plan.reserva)
  return cards([
    ['Cobertura',k.cobertura==null?'—':numberES(k.cobertura)+' meses',k.cobertura==null?'Define tus gastos':k.pendiente?'Faltan '+money(k.pendiente):'Meta alcanzada · '+plan.meses+' meses'],
    ['Fondo disponible',money(available),'Objetivo · '+money(plan.gastos*plan.meses)],
    ['Cumplimiento mensual',k.cumplimiento==null?'Sin meta':pct(k.cumplimiento),money(contribution)+' de '+money(plan.mensual)],
    ['Plan del año',money(n*contribution),'Objetivo hasta hoy · '+money(n*plan.mensual)]
  ])+`<p class="footnote">Pendiente este mes · ${money(Math.max(0,plan.mensual-contribution))}. La cobertura descuenta el líquido comprometido antes de dividir entre los gastos esenciales.</p>`+
    deviationTable(k)+goalPage()
}
let eurosMode=false
function calendarPage(){
  const series=Array.from({length:end},(_,i)=>i+1)
  const limit=Math.max(...series.map(t=>Math.abs(eurosMode?result(t):rentabilidadCartera(t))))
  const value=n=>eurosMode?signed(n):signedRate(n)
  function cell(t){
    if(t>end) return '<td class="future">—</td>'
    const v=eurosMode?result(t):rentabilidadCartera(t)
    const color=v<0?'192,57,79':'14,143,102'
    const alpha=limit && v!==0 ? .08+.3*Math.abs(v)/limit : 0
    return `<td style="background:rgba(${color},${alpha})"><span>${date(t).split(' ')[0]}</span>${value(v)}</td>`
  }
  const years=Array.from({length:Math.ceil(end/12)},(_,y)=>{
    const start=y*12
    const included=series.slice(start,start+12)
    const acc=eurosMode?included.reduce((s,t)=>s+result(t),0):acumular(included.map(rentabilidadCartera)).at(-1)-1
    return `<tr><th scope="row">${2024+y}</th>${Array.from({length:12},(_,i)=>cell(start+i+1)).join('')}
      <td class="annual-total"><span>Acumulado</span>${value(acc)}</td></tr>`
  }).join('')
  return `<section class="calendar">
    <div class="row"><h2>${eurosMode?'Beneficio mensual':'Rentabilidad mensual'}</h2>
      <div class="ranges">${[false,true].map(mode=>`<button class="${eurosMode===mode?'on':''}" aria-pressed="${eurosMode===mode}" onclick="eurosMode=${mode};render()">${mode?'Euros':'Porcentaje'}</button>`).join('')}</div>
    </div>
    <table><thead><tr><th>Año</th>${months.map(m=>'<th>'+m.slice(0,3)+'</th>').join('')}<th>Acum.</th></tr></thead><tbody>${years}</tbody></table>
    <p class="footnote">El color se intensifica con la magnitud de la ganancia o pérdida. El acumulado llega hasta el cierre seleccionado. ${eurosMode?'Los importes excluyen aportaciones.':'Los rendimientos Dietz se enlazan geométricamente.'}</p>
  </section>`
}
