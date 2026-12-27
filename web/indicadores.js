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
function kpiDetail(k){
  const c=k.caida,prev=(end-1)%12+1
  const items=[
    ['Caída máxima',signedRate(c?.peor),c?`${periodName(c.inicio)} a ${periodName(c.fondo)} · ${c.meses===null?'Sin recuperar':c.meses+' meses hasta recuperar'}`:'Sin serie completa'],
    ['Volatilidad anualizada',signedRate(k.volatilidad),'Provisional · '+end+' de 36 meses'],
    ['Concentración · 3 mayores',pct(k.concentracion),k.mayor.name+' · '+pct(k.mayor.weight)],
    ['Coste anual estimado',money(k.coste),pct(100*k.coste/values[end])+' del valor invertido'],
    ['Cobertura',k.cobertura==null?'—':numberES(k.cobertura)+' meses',k.cobertura==null?'Define tus gastos':k.pendiente?'Faltan '+money(k.pendiente):'Meta alcanzada · '+plan.meses+' meses'],
    ['Plan mensual',k.cumplimiento==null?'Sin meta':pct(k.cumplimiento),money(contribution)+' de '+money(plan.mensual)],
    ['Beneficio del año',signed(values[end]-values[end-prev]-prev*contribution),'Aportado este año · '+money(prev*contribution)],
    ['Caída actual',signedRate(c?.actual),'Desde el máximo de la serie']
  ]
  return `<section class="kpi-detail"><div class="row"><h2>Indicadores y objetivos</h2><button class="link" onclick="go(9)">Editar objetivos →</button></div>
    <div class="kpi-cards">${items.map(([name,value,note])=>`<div><small>${name}</small><b>${value}</b><small>${note}</small></div>`).join('')}</div>
    <p class="plan-line">Aportaciones del año · ${money(prev*contribution)} de ${money(prev*plan.mensual)} previstos · ${money(Math.max(0,plan.mensual-contribution))} pendientes este mes</p>
    <details class="method"><summary>Cómo interpretar los indicadores</summary>
      <p>La TIR personal usa el saldo inicial, las aportaciones del día 5 y el valor final con fechas reales del calendario y base de 365 días. Solo se muestra con un año completo de flujos simulados.</p>
      <p>El rendimiento de la cartera enlaza estimaciones mensuales Dietz. La caída se mide desde máximos de esa serie y la recuperación desde el mínimo. La volatilidad usa la desviación típica muestral mensual multiplicada por la raíz de 12. Es provisional hasta disponer de 36 meses.</p>
      <p>La concentración se mide por posición y no por empresa subyacente. El coste es una estimación con tarifas ficticias del escenario, sin volver a restarlo de la rentabilidad. Se excluyen los saldos de cuentas de los indicadores de inversión.</p>
      <p>La cobertura usa el líquido menos la reserva comprometida, dividido por los gastos esenciales. La desviación se expresa en puntos porcentuales respecto al objetivo de cada clase financiera.</p>
    </details></section>`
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
    ${deviationTable(calcularIndicadores(end,plan))}`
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
  go(financialParent)
}
