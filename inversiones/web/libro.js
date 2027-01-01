// Fuente única del panel después de importar. Meses contados desde el primer cierre.
let ledger=null
const current=()=>ledger.periods[end]
const num=v=>v==null?null:Number(v)
const amount=v=>v==null?'—':money(Number(v))
const change=v=>v==null?'—':signed(Number(v))
const rateText=v=>v==null?'—':pctSigned(Number(v))
const localDay=d=>d?d.split('-').reverse().join('/'):'—'
const monthLabel=s=>months[Number(s.slice(5))-1]+' '+s.slice(0,4)
const liquidKey=t=>(ledger.sample?'sample-'+ledger.sample.batch:personal?'personal':'liquid')+'/'+ledger.periods[t]?.month
// Los saldos estimados se derivan en memoria y nunca son extremos de otra interpolación.
function manualBalance(t){
  const item=store[liquidKey(t)]
  return personal&&item&&ledger.csvPriority?.[ledger.periods[t].month]===item.revision?null:item
}
function realBalances(t){
  if(!ledger.periods[t]) return null
  return manualBalance(t)?.data??ledger.balances?.get(ledger.periods[t].month)
}
function balancesFor(t){
  if(!ledger.periods[t]) return null
  if(ledger.sample) return store[liquidKey(t)]?.data??sampleAccounts(t)
  const real=realBalances(t)
  if(ledger.periods[t].sealed) return real
  if(real?.length===0) return real
  const rows=[...(real||[])]
  const key=a=>a.type+'|'+a.name.trim().toLowerCase()
  const used=new Set(rows.map(key))
  const prior=new Map()
  for(let i=t-1;i>=0;i--){
    const values=realBalances(i)
    if(values?.length===0) break
    for(const a of values||[]){
      if(!used.has(key(a))&&!prior.has(key(a))) prior.set(key(a),{a,i})
    }
  }
  for(let j=t+1;prior.size&&j<ledger.periods.length;j++){
    const values=realBalances(j)
    if(values?.length===0) break
    for(const b of values||[]){
      const pair=prior.get(key(b))
      if(!pair) continue
      const {a,i}=pair
      const cents=Math.round(a.cents+(b.cents-a.cents)*(t-i)/(j-i))
      rows.push({...a,cents,estimated:true,id:-rows.length-1})
      prior.delete(key(b))
    }
  }
  return rows.length?rows:sampleAccounts(t)
}
function latestBalance(t){
  const period=ledger.periods[t]
  if(!period?.live||realBalances(t)) return null
  for(let i=t-1;i>=0;i--){
    const rows=realBalances(i)
    if(rows) return {month:ledger.periods[i].month,rows}
  }
  return null
}
const sampleAccounts=t=>ledger.sample?.balances[ledger.periods[t]?.month]??latestBalance(t)?.rows
const hasCash=t=>!!balancesFor(t)
const liquid=t=>hasCash(t)?cash(t):null
const netWorth=t=>{
  const close=ledger.periods[t]?.closing
  return close!=null&&hasCash(t)?(Math.round(+close*100)+Math.round(cash(t)*100))/100:null
}
const classDefaults={XX0000000010:'variable',XX0000000028:'fija',XX0000000119:'variable',XX0000000127:'fija',XX0000000135:'variable'}
function inferredClass(name){
  const n=name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  if(/\b(mixt[oa]|multi[ -]?asset|balanced|convertibles?|allocation|mixed|flexible|inverse|short equity|alternative|hedge fund)\b/.test(n)) return 'pendiente'
  const fixed=/\b(renta fija|fixed income|bonds?|credit (ultra|short|fund|index)|money market|tresor court terme|tresorerie|monetario|floating rate notes)\b/.test(n)
  const equity=/\b(renta variable|equity|equities|stock|acciones|msci (?:world|acwi|all country world)|s&p ?500|small[ -]cap)\b/.test(n)
  return fixed===equity?'pendiente':fixed?'fija':'variable'
}
const baseGroups={funds:'Fondos',metal:'Carteras gestionadas',listed:'Acciones y ETF'}
const assetGroups={...baseGroups}
const groupOf=f=>portfolioLayout().owners[f.isin]??baseGroup(f)
const baseGroup=f=>f.asset==='METAL'?'metal':!f.asset||f.asset==='FONDO'?'funds':'listed'
const allocationOptions={...assetGroups,cash:'Ahorros líquidos'}
const allocationGroups=new Set(Object.keys(allocationOptions))
const foldedGroups=new Set()
function fundClass(f){
  const saved=store[classKey(f)]?.data??classDefaults[f.isin]
  if(saved) return saved
  if(['ACCION','METAL'].includes(f.asset)) return 'variable'
  if(baseGroup(f)==='listed'){
    if(/\b(bitcoin|btc|ethereum|crypto|criptoactivos?)\b/i.test(f.name)) return 'cripto'
    if(/\b(gold|oro)\b/i.test(f.name)) return 'oro'
  }
  return inferredClass(f.name)
}
function toggleAllocation(key){
  if(!allocationGroups.delete(key)) allocationGroups.add(key)
  render()
}
const operationLabel=r=>r.clase==='METAL'?(r.tipo==='COMPRA'?'Aportación':'Retirada'):kindLabel[r.tipo]
const kindLabel={COMPRA:'Compra',VENTA:'Venta',TRASPASO_ENTRADA:'Entrada por traspaso',TRASPASO_SALIDA:'Salida por traspaso',COMISION:'Comisión',DIVIDENDO:'Dividendo'}
function setBook(book,preferred){
  if(!ledger) restoreWindow()
  const before=ledger?.periods[end]?.month
  const picker=$('.date select')
  if(!book.periods.length){
    if(ledger){
      ledger=null
      picker.replaceChildren()
      for(let i=24;i>=12;i--) picker.add(new Option(date(i),i))
      end=24
      Object.assign(comparisonState,{asset:0,other:-1})
    }
    document.body.dataset.book='demo'
    return
  }
  if(ledger?.revision===book.revision&&!preferred) return
  const ops=book.records.mov.map(x=>x.row).sort((a,b)=>a.fecha_operacion.localeCompare(b.fecha_operacion))
  const periods=book.periods.map((p,i)=>({...p,...book.panel[i],batch:book.versions[p.month][0].batch,
    moves:ops.filter(x=>x.fecha_operacion.startsWith(p.month))}))
  if(personal&&book.live){
    const live=book.live
    while(periods.length&&periods.at(-1).month>=live.month) periods.pop()
    for(const period of periods){
      period.history=true
      period.sealed=book.sealed[period.month]
    }
    periods.push({...live,batch:book.revision,moves:ops.filter(x=>x.fecha_operacion.startsWith(live.month)&&x.fecha_operacion<=live.asOf)})
  }
  const quotes=new Map()
  for(const {row} of book.records.vl){
    if(!quotes.has(row.isin)) quotes.set(row.isin,new Map())
    quotes.get(row.isin).set(row.fecha_vl,Number(row.precio))
  }
  const balances=new Map(),reports=new Map()
  for(const {row:r} of book.extra||[]){
    const month=r.fecha_operacion.slice(0,7)
    if(r.tipo==='METAL') reports.set(month+'/'+r.isin,r)
    if(r.tipo!=='SALDO') continue
    if(!balances.has(month)) balances.set(month,[])
    const list=balances.get(month)
    list.push({id:8000000000000+list.length,name:r.fondo,type:r.cartera,cents:Math.round(100*Number(r.precio))})
  }
  assetFilter=groupFilter=''
  selectedAssets.clear()
  foldedGroups.clear()
  setupGroups()
  ledger={csvPriority:book.csvPriority,periods,ops,quotes,balances,reports,transfers:book.transfers||[],revision:book.revision,sample:book.sample}
  document.body.dataset.book='csv'
  const idx=periods.findIndex(p=>p.month===(preferred||before))
  const valued=periods.findLastIndex(p=>p.closing!=null&&!p.oldest)
  end=idx>=0?idx:book.live?periods.length-1:valued>=0?valued:periods.length-1
  picker.replaceChildren()
  for(let i=periods.length-1;i>=0;i--){
    const p=periods[i]
    const state=p.history||p.provisional||p.closing==null?' · '+periodState(p):''
    picker.add(new Option(p.live?'Actual':date(i)+state,i))
  }
  picker.value=end
  Object.assign(comparisonState,{asset:0,other:-1})
  visibleLines.fill(true)
}
function selectPeriod(month){
  if(!ledger) return
  const i=ledger.periods.findIndex(p=>p.month===month)
  if(i>=0){
    end=i
    $('.date select').value=end
    if(comparisonState.asset>=current().funds.length) comparisonState.asset=0
    if(comparisonState.other>=current().funds.length) comparisonState.other=-1
  }
}
function periodState(p){
  if(p.live) return 'Actual · Estimación'
  if(p.history){
    if(p.sealed) return p.provisional?'Cerrado con avisos':'Cerrado'
    if(p.sealed===false) return 'Revisar cierre'
    return p.closing==null?'Borrador':'Sin cerrar'
  }
  if(p.oldest) return 'Estimación'
  return p.provisional?'Provisional':p.closing==null?'Borrador':'Cierre'
}
// La vista previa del importador conserva los cierres originales.
function provisional(p){
  return p?.closing==null && p?.partial!=null && !p.missing.length && p.positions.length>0 &&
    p.issues.length>0 && p.issues.every(msg=>msg.startsWith('Importes distintos en el traspaso '))
}
function quoteDates(p){
  const dates=p.funds.filter(f=>!f.closed&&f.date).map(f=>f.date).sort()
  if(!dates.length) return 'Sin precios'
  return 'VL '+localDay(dates[0])+(dates[0]===dates.at(-1)?'':' – '+localDay(dates.at(-1)))
}
function investmentLabel(p){
  if(p.live){
    const oldest=p.funds.filter(f=>!f.closed&&f.date).map(f=>f.date).sort()[0]
    return oldest?'VL más antiguo · '+Math.round((Date.parse(p.asOf)-Date.parse(oldest))/86400000)+' días':'Sin precios'
  }
  if(p.oldest) return 'VL más antiguo · '+localDay(p.oldest)
  return p.provisional?(pendingTransfers(p)?'Provisional · Revisar traspasos':'Provisional · Diferencias revisadas'):coverageLabel(p)
}
function coverageLabel(p){
  const active=p.funds.filter(f=>!f.closed)
  if(p.oldest) return 'VL más antiguo del '+localDay(p.oldest)+' · '+Math.round((Date.parse(p.asOf)-Date.parse(p.oldest))/86400000)+' días'
  return active.filter(f=>f.value!=null).length+' de '+active.length+(active.some(f=>f.asset&&f.asset!=='FONDO')?' activos valorados':' fondos valorados')
}
function bookStatus(){
  const p=current()
  return (tour?'Ejemplo temporal · ':ledger.sample?'Prueba de 3 años · ':personal?'Cartera privada · ':'CSV · ')+periodState(p)+' · '+coverageLabel(p)+(hasCash(end)?' · '+accountsAt(end).length+' cuentas'+(accountsAt(end).some(a=>a.estimated)?' · Saldo interpolado':''):' · Saldo pendiente')
}
function bookAlerts(){
  const p=current(), list=[]
  if(p.missing.length) list.push([12,p.live?'Faltan precios':'Completar precios de cierre'])
  if(pendingTransfers(p)) list.push([2,'Traspasos pendientes de conciliar'])
  if(!hasCash(end)) list.push([8,'Indicar saldo de cuentas'])
  if(p.funds.some(x=>!x.closed&&fundClass(x)==='pendiente')) list.push([6,'Clasificar activos'])
  const note=p.provisional?'<p class="footnote">'+(p.oldest?'Estimación con los últimos precios disponibles. ':'')+
    (p.issues.length?'Resultados provisionales. Las diferencias entre traspasos pueden afectar al beneficio y la rentabilidad.':'')+'</p>':''
  return list.length?note+`<aside class="alerts">${list.map(([i,text])=>`<button onclick="go(${i})">${text} →</button>`).join('')}</aside>`:note
}
function distributionFor(t,groups=null){
  const p=ledger.periods[t],filtered=groups&&(!groups.has('cash')||p.funds.some(f=>!f.closed&&!groups.has(groupOf(f))))
  const includeCash=!groups||groups.has('cash')
  const parts=classes.map(c=>({...c,amount:0}))
  const cashPart=parts[2]
  const buckets={fija:parts[0],variable:parts[1],
    oro:{label:'Oro',shock:15,color:'#bc8523',amount:0},
    cripto:{label:'Criptoactivos',shock:50,color:'#7453ab',amount:0},
    pendiente:{label:'Sin clasificar',color:'#9c948e',amount:0}}
  const {categories}=portfolioLayout()
  cashPart.label=escapeName(categories.cash)
  for(const [key,label] of Object.entries(categories)){
    if(key==='cash') continue
    buckets[key]??={color:'hsl('+Object.keys(buckets).length*137%360+' 45% 45%)',amount:0}
    buckets[key].label=escapeName(label)
  }
  let missing=false
  for(const f of p.funds){
    if(f.closed||(filtered&&!groups.has(groupOf(f)))) continue
    if(f.value==null) missing=true
    else{
      const c=fundClass(f)
      const entries=Object.entries(typeof c==='object'?c:{[c]:10000})
      const cents=Math.round(Number(f.value)*100)
      let allocated=0,weight=0
      for(const [key,bp] of entries){
        weight+=bp
        const next=Math.round(cents*weight/10000)
        const part=buckets[key]??buckets.pendiente
        part.amount+=(next-allocated)/100
        allocated=next
      }
    }
  }
  if(!includeCash) parts.pop()
  else cashPart.amount=liquid(t)
  for(const part of Object.values(buckets).slice(2)) if(part.amount) parts.push(part)
  if(!filtered&&+p.transit) parts.push({label:'En tránsito',color:'#db9051',amount:+p.transit})
  const total=parts.reduce((s,x)=>s+(x.amount||0),0)
  for(const part of parts) part.weight=total&&part.amount!=null?100*part.amount/total:0
  const unknown=missing||buckets.pendiente.amount>0
  return {parts,total,unknown,complete:!unknown&&(!includeCash||cashPart.amount!=null)&&(filtered||netWorth(t)!=null),cashPart}
}
function bookMix(mix=distributionFor(end)){
  const {parts,total,complete,cashPart}=mix
  return `<section class="summary-mix"><div class="row"><h2>Distribución${complete?'':' parcial'}</h2><button class="link" onclick="go(6)">Ver detalle →</button></div>
    <div class="summary-donut" style="background:${total?'conic-gradient('+allocationGradient(parts)+')':'#ebe9e8'}">
      <button onclick="go(6)"><strong>${total?pct(parts[1].weight):'—'}</strong><small>${parts[1].label}</small></button>
    </div><div>${parts.map(p=>`<button class="allocation row" onclick="go(${p===cashPart?8:6})">${classNameTag(p)}<b>${p.amount==null||!total?'—':pct(p.weight)}</b></button>`).join('')}</div>
    </section>`
}
function bookRisk(t,withCash){
  const p=ledger.periods[t], {parts,unknown}=distributionFor(t)
  const base=withCash?netWorth(t):num(p.closing)
  if(!(base>0)||unknown||parts.some(part=>part.shock==null)) return null
  const loss=parts.reduce((sum,part)=>sum+Math.round(part.amount*100)*part.shock,0)/10000
  const percent=100*loss/base
  return {loss,base,percent,score:1+[5,10,15,20].filter(x=>percent>x+1e-10).length}
}
function bookTir(){
  const p=current()
  const rows=ledger.ops.filter(r=>p.live?r.fecha_operacion<=p.asOf:r.fecha_operacion.slice(0,7)<=p.month)
  const flows=rows.filter(r=>!r.traspaso_id||r.traspaso_id.startsWith('EXT-')).map(r=>[Date.parse(r.fecha_operacion),
    ['VENTA','DIVIDENDO','TRASPASO_SALIDA'].includes(r.tipo)?-Number(r.neto):Number(r.neto)])
  const [y,m]=p.month.split('-').map(Number)
  const result=resultadoTir(flows,p.asOf?Date.parse(p.asOf):Date.UTC(y,m,0),num(p.closing))
  if(result.rate!=null) result.reason=(p.provisional?'Provisional · ':'')+'Anualizada desde la entrada'
  return result
}
const monthIndex=p=>Number(p.month.slice(0,4))*12+Number(p.month.slice(5))
function bookGrowth(list){
  if(!list.length||list.some((p,i)=>p.rate==null||i&&monthIndex(p)!==monthIndex(list[i-1])+1)) return null
  const factors=acumular(list.map(p=>+p.rate/100))
  return factors?factors.at(-1)-1:null
}
function wealthStrip(){
  const p=current(), total=netWorth(end), previous=end>0?netWorth(end-1):null
  const partial=total==null&&p.closing!=null
  const label=partial?'Solo inversiones · Falta saldo':total==null?'Datos pendientes':
    p.provisional?'Provisional · Inversiones y cuentas':previous==null?'Inversiones y cuentas':signed(total-previous)+' este mes'
  return `<section class="quick wealth">
    ${summaryButton(partial?'Patrimonio provisional':'Patrimonio total',amount(partial?p.closing:total),label,'go(4)')}
    ${summaryButton(dot(0)+' Inversiones',amount(p.closing),investmentLabel(p),'go(1)')}
    ${summaryButton(dot(2)+' Líquido en cuentas',amount(liquid(end)),latestBalance(end)?'Último saldo · '+monthLabel(latestBalance(end).month):hasCash(end)?'Ver saldos':'Introducir saldo →','go(8)')}
  </section>`
}
function kpiGuide(){
  return `<details class="method kpi-guide"><summary>Guía de indicadores · Cómo interpretar mis cifras</summary>
    <details open><summary>Periodo de análisis</summary>
    <p>12M incluye el mes seleccionado y los once anteriores. YTD empieza en enero del año de valoración. El año natural y el intervalo personalizado usan los meses disponibles. Inicio parte del primer movimiento local. El saldo superior y la distribución corresponden a la fecha de valoración.</p>
    <p>La <b>rentabilidad simple</b> del Resumen divide la plusvalía latente entre el coste de las posiciones abiertas al final del periodo. Si solo cambias la fecha inicial, este porcentaje se mantiene. Para compararlo con tu entidad, comprueba que coinciden las posiciones, los costes y las fechas de los precios.</p>
    <p>La <b>rentabilidad acumulada enlazada</b> de Rentabilidad combina los rendimientos mensuales del intervalo. Por ejemplo, subir un 10 % y bajar después un 10 % deja una pérdida del 1 %. Es una aproximación porque cada mes se cuentan las entradas como si se hubieran hecho al principio.</p>
    <p>El beneficio resta al valor final el saldo de apertura y las aportaciones netas. La TIR personal usa el saldo previo como inversión inicial y los movimientos posteriores con sus fechas. Para menos de 365 días se muestra la tasa efectiva del intervalo. El desglose de cada ficha indica las fechas reales de los precios. Los traspasos internos se incluyen por fondo y se excluyen de la cartera.</p></details>
    <details><summary>¿Qué tengo hoy y cuánto he ganado?</summary>
    <p><b>Patrimonio total</b> suma inversiones y saldos de cuentas. Si falta el saldo, solo se muestra la parte conocida. <b>Actual</b> combina las participaciones importadas con el último precio disponible de cada fondo. Comprueba las fechas antes de comparar con tu banco.</p>
    <p><b>Capital neto</b> suma compras, comisiones independientes y entradas externas, y resta ventas, dividendos y salidas externas. Un traspaso entre tus fondos no cambia este capital. El dinero en tránsito cuenta una sola vez en inversiones.</p>
    <p><b>Beneficio acumulado</b> es el valor de las inversiones menos el capital neto desde el primer movimiento disponible. Incluye fondos cerrados. Si importaste fondos desde otra entidad, el cálculo empieza con su valor de entrada.</p>
    <p><b>Ejemplo.</b> Compras 100 participaciones a 10 € y vendes 50 a 15 €. A 20 € por participación, conservas 1.000 € con un coste de 500 €. Tienes 500 € de plusvalía latente y ganaste 250 € en la venta. El beneficio histórico es 750 €.</p></details>
    <details><summary>Inversiones · Coste medio, plusvalía y traspasos</summary>
    <p><b>Valor de mercado</b> multiplica participaciones por valor liquidativo (VL). El peso indica qué porcentaje de las inversiones representa el fondo. El valor de las posiciones abiertas excluye el efectivo en tránsito.</p>
    <p><b>Capital invertido</b> es el coste de las participaciones que conservas. Cada compra o traspaso recibido añade su importe neto. El coste medio divide ese coste entre las unidades. Cada salida retira las unidades a su coste medio en esa cartera. Si coinciden en fecha, se procesan primero las entradas.</p>
    <p><b>Plusvalía latente</b> resta ese coste al valor de mercado. Su porcentaje divide la diferencia entre el coste. Para comparar con tu entidad, utiliza el mismo VL y la misma fecha. Los totales se redondean al final.</p>
    <p><b>Ventas y traspasos</b> muestran el importe neto que salió del fondo menos el coste retirado. El traspaso puede generar un resultado en el fondo de origen sin generar un cobro ni una ganancia fiscal inmediata. El coste fiscal puede proceder de compras anteriores.</p>
    <p>El histórico también recoge dividendos y comisiones independientes. Los costes incluidos en el neto ya están descontados. Diferencias pendientes entre ramas de traspasos pueden impedir que el desglose cuadre con el total.</p></details>
    <details><summary>Rentabilidad · Mes, año, TIR, TWR y comparativas</summary>
    <p>Resultado mensual = cierre − apertura − entradas + salidas. Se divide entre apertura más entradas para el porcentaje simple. Los totales de varios meses enlazan estos porcentajes y son aproximados.</p>
    <p>La TWR mide el rendimiento de las inversiones al margen de las aportaciones y retiradas. Enlaza los periodos entre flujos netos al final del día. Exige valores liquidativos de todas las posiciones abiertas en esas fechas y un cierre común. Los traspasos internos mantienen el efectivo en tránsito.</p>
    <p>La TIR usa fechas de ejecución y base 365. Cuenta compras y comisiones como desembolsos, ventas y dividendos netos como cobros y el valor final una sola vez. Los traspasos externos cuentan por su valor al entrar o salir de la cartera local. No incluye la rentabilidad anterior en otra entidad. Excluye traspasos internos. Requiere una solución única y 365 días para anualizar. Los huecos en precios dejan el resultado mensual sin calcular.</p>
    <p><b>Resultado del año</b> suma los resultados mensuales disponibles desde enero o desde el inicio del histórico. <b>12 meses</b> enlaza las últimas doce tasas mensuales, incluido el mes seleccionado. En Actual puede estar incompleto.</p>
    <p><b>Por fondo.</b> Acumulada divide la plusvalía latente entre el coste de las participaciones actuales. Anualizada del fondo compara el VL final con el de la primera entrada en el histórico local. Si falta el VL inicial se usa el precio de ejecución de la compra o del traspaso. Para una posición cerrada se usa el último VL de la fecha de salida o su precio de ejecución. La tasa se calcula elevando el factor de crecimiento a 365 dividido entre los días transcurridos y restando uno. Se requieren 365 días.</p>
    <p>Los dividendos registrados se reinvierten en bruto al VL de su fecha de operación si se conocen las participaciones y el precio. Si no constan repartos, se usa solo la evolución del precio. Un dividendo omitido puede infravalorar la rentabilidad.</p>
    <p><b>Diferencia en puntos porcentuales (pp).</b> TIR personal menos anualizada del fondo hasta la fecha del último VL o de salida. Puede reflejar el momento de tus aportaciones, los costes y las retenciones. La gráfica mensual enlazada es una aproximación independiente.</p>
    <p>La TIR personal de cada fondo tiene en cuenta fechas e importes, incluidos los traspasos recibidos como inversión y los enviados como cobro. Para fondos cerrados se usa la última operación. En Actual, el último mes puede ser parcial y los precios provisionales. Pulsa el fondo para ver por qué falta una tasa.</p>
    <p><b>Comparativa.</b> La rentabilidad acumulada muestra el cambio de todo el periodo común. La anualizada lo expresa como una tasa anual equivalente con capitalización. Los índices simulados son ejemplos. Un guion indica que falta información o que el cálculo no procede.</p></details>
    <details><summary>Patrimonio y planificación · Riesgo, cobertura y objetivos</summary>
    <p><b>Distribución</b> reparte el total conocido entre renta fija, renta variable, oro, criptoactivos, liquidez y activos sin clasificar. <b>Riesgo</b> simula una caída del 5 % en renta fija, del 25 % en renta variable, del 15 % en oro y del 50 % en criptoactivos con las cuentas sin cambios. La nota sube de 1 a 5 al superar pérdidas del 5, 10, 15 y 20 % del total considerado. Es un escenario hipotético.</p>
    <p><b>Cobertura</b> divide el líquido disponible tras reservar el mínimo por los gastos mensuales. <b>Compras del mes</b> excluye traspasos. El cumplimiento divide esas compras por el objetivo mensual. La desviación compara el peso actual con el objetivo de cada categoría.</p></details>
  </details>`
}
// El corte de valoración limita los meses disponibles, sin mover el saldo actual.
let analysisMode='12',customStart='',customEnd=''
const windowKey=()=> 'inversiones.periodo.'+(personal?'privado':'demo')
function restoreWindow(){
  try{
    const w=JSON.parse(localStorage.getItem(windowKey()))
    if(w&&typeof w.mode==='string'&&/^(0|3|6|12|36|ytd|[0-9]{4}|custom)$/.test(w.mode)&&
       [w.from,w.to].every(m=>typeof m==='string'&&/^[0-9]{4}-[0-9]{2}$/.test(m))){
      analysisMode=w.mode
      customStart=w.from
      customEnd=w.to
    }
  }catch{}
}
function windowFor(mode=analysisMode,from=customStart,to=customEnd){
  const list=ledger.periods.slice(0,end+1)
  let a=0,b=end
  if(mode==='custom'){
    a=Math.max(0,list.findIndex(p=>p.month===from))
    const last=list.findIndex(p=>p.month===to)
    if(last>=a) b=last
  }else if(mode==='ytd'||mode.length===4){
    const year=mode==='ytd'?current().month.slice(0,4):mode
    a=list.findIndex(p=>p.month.startsWith(year))
    b=list.findLastIndex(p=>p.month.startsWith(year))
    if(a<0) return windowFor('0')
  }else if(+mode){
    if(+mode>list.length) return windowFor('0')
    a=b+1-Number(mode)
  }
  return {a,b,mode,list:list.slice(a,b+1)}
}
function periodControls(w,index=-1){
  const dates=ledger.periods.slice(0,end+1).map(p=>p.month)
  const years=[...new Set(dates.map(m=>m.slice(0,4)))].reverse()
  const call=index<0?'setWindow(this)':`setWindow(this,${index})`
  const options=[['0','Inicio'],['3','3M'],['6','6M'],['12',index<0?'12M':'1A'],['36','3A'],['ytd','YTD']]
  const select=(name,values,selected)=>`<select aria-label="${name}" onchange="${call}">${values.map(([k,label])=>`<option value="${k}" ${k===selected?'selected':''}>${label}</option>`).join('')}</select>`
  const months=dates.map(m=>[m,monthLabel(m)])
  return `<div class="analysis-window" role="group" aria-label="Periodo de análisis">
    <strong>Periodo de análisis</strong><div class="ranges">${options.map(([k,label])=>
    `<button value="${k}" aria-pressed="${w.mode===k}" class="${w.mode===k?'on':''}" ${+k>dates.length?'disabled':''} onclick="${call}">${label}</button>`).join('')}</div>
    ${select('Año o periodo personalizado',[['','Elegir año'],...years.map(y=>[y,y]),['custom','Personalizado']],w.mode)}
    ${w.mode==='custom'?select('Desde',months,dates[w.a])+select('Hasta',months,dates[w.b]):''}
    <small>${monthLabel(dates[w.a])} – ${monthLabel(dates[w.b])}${w.list.at(-1).live?' · Estimación':''}</small></div>`
}
function setWindow(el,i=-1){
  const selects=el.closest('.analysis-window').querySelectorAll('select')
  const mode=selects[0].value==='custom'&&el.matches('select')?'custom':el.value||'0'
  let from=selects[1]?.value,to=selects[2]?.value
  if(from>to){
    if(el===selects[1]) to=from
    else from=to
  }
  const w=windowFor(mode,from,to)
  if(i>=0) return bookDetail(i,w)
  analysisMode=w.mode
  customStart=w.list[0].month
  customEnd=w.list.at(-1).month
  try{localStorage.setItem(windowKey(),JSON.stringify({mode:w.mode,from:customStart,to:customEnd}))}catch{}
  render()
}
function periodClose(p){
  const [y,m]=p.month.split('-').map(Number)
  return p.live?Date.parse(p.asOf):Date.UTC(y,m,0)
}
function periodStats(w){
  const p=w.list.at(-1),prev=ledger.periods[w.a-1]
  const opening=prev?num(prev.closing):0
  const net=+p.capital-(prev?+prev.capital:0)
  const profit=opening==null||p.closing==null?null:Math.round((p.closing-opening-net)*100)/100
  const stop=periodClose(p)
  const flows=ledger.ops.filter(r=>r.fecha_operacion.slice(0,7)>=w.list[0].month&&Date.parse(r.fecha_operacion)<=stop&&
    (!r.traspaso_id||r.traspaso_id.startsWith('EXT-'))).map(r=>[Date.parse(r.fecha_operacion),
      ['VENTA','DIVIDENDO','TRASPASO_SALIDA'].includes(r.tipo)?-Number(r.neto):Number(r.neto)])
  if(opening>0) flows.unshift([periodClose(prev),opening])
  const tir=opening==null?{rate:null,reason:'Falta valoración inicial'}:resultadoTir(flows,stop,num(p.closing),true)
  return {net,profit,tir,growth:bookGrowth(w.list)}
}
function periodCards(w,linked=false){
  const last=w.list.at(-1)
  const {net,profit,tir,growth}=periodStats(w)
  return `<section class="quick performance">
    ${summaryButton('Beneficio del periodo',change(profit),'Tras descontar aportaciones','go(10)',tone(profit))}
    ${summaryButton('Aportaciones netas',amount(net),'Entradas menos salidas','go(10)')}
    ${linked
      ?summaryButton('Rentabilidad acumulada enlazada',signedRate(growth),'Tasas mensuales · Aproximada','go(10)',tone(growth))
      :summaryButton('Rentabilidad simple',rateText(last.latentRate),'Posiciones abiertas · '+monthLabel(last.month),
        w.b===end?'go(1)':"document.querySelector('.kpi-guide').open=true; document.querySelector('.kpi-guide').scrollIntoView()",tone(last.latentRate))}
    ${summaryButton('TIR personal',signedRate(tir.rate),tir.reason,'go(10)',tone(tir.rate))}
    </section>`
}
function monthlyComparison(){
  const p=current(),prev=ledger.periods[end-1]
  if(!prev||monthIndex(p)!==monthIndex(prev)+1) return ''
  const delta=(label,a,b)=>{
    const d=a==null||b==null?null:Math.round((a-b)*100)/100
    return [label,colored(d),d==null?'Sin datos comparables':b>0?rateText(100*d/b):'Sin base positiva']
  }
  return `<details class="month-change" open><summary>Variación de ${monthLabel(p.month)} frente a ${monthLabel(prev.month)}${p.provisional||prev.provisional||p.live||[end,end-1].some(t=>accountsAt(t).some(a=>a.estimated))?' · Provisional':''}</summary>`+
    cards([delta('Patrimonio total',netWorth(end),netWorth(end-1)),delta('Inversiones',p.closing,prev.closing),
      delta('Liquidez',liquid(end),liquid(end-1)),delta('Beneficio mensual',p.profit,prev.profit)])+
    `<p class="footnote">Variación de inversiones · Aportaciones netas ${change(p.capital-prev.capital)} · Resultado del mes ${change(p.profit)}</p></details>`
}
function bookHome(){
  const p=current(), risk=bookRisk(end,true),w=windowFor()
  const cover=hasCash(end)&&plan.gastos?numberES(Math.max(0,cash(end)-plan.reserva)/plan.gastos)+' meses':'—'
  return `<div class="dashboard">${wealthStrip()}${monthlyComparison()}
    ${periodControls(w)}${periodCards(w)}<div class="quick-charts">${evolution()}${bookMix()}</div>
    <section class="quick health">
    ${summaryButton('Riesgo patrimonial',risk?risk.score+' / 5 · '+riskLevels[risk.score-1]:'—','Escala simulada','go(7)')}
    ${summaryButton('Cobertura',cover,'Objetivo · '+plan.meses+' meses','go(9)')}
    ${summaryButton('Compras del mes',amount(p.purchases),'Objetivo · '+money(plan.mensual),'go(9)')}
    </section>${bookAlerts()}</div>`+kpiGuide()
}
function bookAccounts(){
  const records=accountsAt(end)
  const summary=metrics([['Ahorros líquidos',amount(liquid(end)),records.some(a=>a.estimated)?'Incluye estimaciones':hasCash(end)?'Saldo declarado':'Pendiente de indicar'],
    ...accountTypes.map(k=>[k,hasCash(end)?money(records.filter(x=>x.type===k).reduce((s,x)=>s+x.cents,0)/100):'—','Saldo al cierre'])],'wealth')
  const previous=latestBalance(end)
  return summary+(previous?'<p class="footnote">Se muestran los saldos de '+monthLabel(previous.month)+'. Al editar se guardará una copia para este mes.</p>':'')+accountEditor(records)
}
async function zeroCash(){
  if(!accountsAt(end).length&&await persistDemo(liquidKey(end),[])) render()
}
function bookWealth(){
  const p=current(), total=netWorth(end)
  const funds=p.funds.filter(f=>!f.closed).map(f=>[escapeName(f.name),num(f.value)])
  if(+p.transit) funds.push(['En tránsito',+p.transit])
  const accounts=accountsAt(end).map(a=>[escapeName(a.name)+' · '+a.type+(a.estimated?' · Estimado':''),a.cents/100])
  const rows=list=>list.sort((a,b)=>(b[1]??-1)-(a[1]??-1)).map(([name,value])=>
    [name,amount(value),total>0&&value!=null?pct(100*value/total):'—'])
  const heads=['Posición','Valor','Peso en patrimonio']
  return `<div class="dashboard">${wealthStrip()}${periodControls(windowFor())}<div class="quick-charts">${evolution()}${bookMix()}</div>${bookAlerts()}</div>`+
    table('Inversiones',heads,rows(funds))+
    table('Cuentas bancarias',['Cuenta',...heads.slice(1)],rows(accounts),'<button class="link" onclick="go(8)">Editar saldos →</button>')
}
async function classify(i,el){
  const f=current().funds[i]
  el.disabled=true
  if(await persistDemo(classKey(f),el.value.startsWith('custom')?{[el.value]:10000}:el.value)) render()
  else{el.selectedIndex=Array.from(el.options).findIndex(o=>o.defaultSelected);el.disabled=false}
}
function bookAllocation(){
  const visible=Object.keys(allocationOptions).filter(k=>k==='cash'||current().funds.some(f=>!f.closed&&groupOf(f)===k))
  if(!visible.some(k=>allocationGroups.has(k))) visible.forEach(k=>allocationGroups.add(k))
  const mix=distributionFor(end,allocationGroups)
  const {parts,total,complete}=mix
  const {categories}=portfolioLayout()
  const options=[['pendiente','Sin clasificar'],...Object.entries(categories).filter(([k])=>k!=='cash')]
  const rows=current().funds.flatMap((f,i)=>{
    if(!allocationGroups.has(groupOf(f))||f.closed) return []
    const c=fundClass(f),split=typeof c==='object'
    const selected=split?Object.keys(c)[0]:c
    const suggested=!store[classKey(f)]&&c!=='pendiente'
    const mixed=split&&Object.keys(c).length>1
    const detail=mixed?Object.entries(c).map(([k,v])=>escapeName(categories[k]||'Sin clasificar')+' '+pct(v/100)).join(' · '):''
    const selector=`<select aria-label="Clase de ${escapeName(f.name)}" onchange="classify(${i},this)">
      ${mixed?'<option selected disabled>Mixto</option>':''}
      ${options.map(([key,title])=>`<option value="${key}" ${!mixed&&selected===key?'selected':''}>${escapeName(title)}</option>`).join('')}</select>
      <button class="link" onclick="splitAsset(${i})">Repartir %</button><small>${detail}</small>`
    return [[escapeName(f.name),f.isin+(suggested?' · Sugerida':''),selector,amount(f.value)]]
  })
  const buttons=Object.entries(allocationOptions).filter(([k])=>visible.includes(k)).map(([key,title])=>{
    const active=allocationGroups.has(key)
    return `<button aria-pressed="${active}" ${active&&visible.filter(k=>allocationGroups.has(k)).length===1?'disabled':''} onclick="toggleAllocation('${key}')">${active?'✓ ':''}${title}</button>`
  }).join('')
  return `<div class="row"><span></span><button onclick="editLabels('categories')">Editar categorías</button></div><div class="asset-switch" role="group" aria-label="Incluir en distribución">${buttons}</div>
    <p class="footnote">${visible.every(k=>allocationGroups.has(k))?'Patrimonio completo, incluidas las cuentas y el efectivo en tránsito.':'Solo los grupos seleccionados, sin efectivo en tránsito.'}</p>
    <div class="quick-charts"><section><div class="row"><h2>${complete?'Reparto financiero':'Importes conocidos'}</h2><b>${amount(total)}</b></div>
    ${parts.map(p=>`<div class="row allocation">${classNameTag(p)}<b>${amount(p.amount)}</b></div>`).join('')}
    <small>Los porcentajes se calculan sobre los importes conocidos. Revisa las clases sugeridas. Tu selección se guarda por ISIN para todos los meses.</small>
    </section>${bookMix(mix)}</div>`+(rows.length?table('Clasificar activos',['Activo','ISIN o alias','Clase','Valor'],rows):allocationGroups.size===1&&allocationGroups.has('cash')?'':'<p>Sin posiciones abiertas en la selección.</p>')
}
function bookRiskPage(){
  const p=current(), top=p.funds.filter(x=>!x.closed).sort((a,b)=>b.value-a.value)
  const pctTop=n=>+p.closing?pct(top.slice(0,n).reduce((s,f)=>s+Number(f.value),0)*100/p.closing):'—'
  const rates=ledger.periods.slice(0,end+1).map(x=>x.rate==null?null:+x.rate/100)
  const fall=analizarCaidas(acumular(rates))
  return cards([['Caída máxima',signedRate(fall?.peor),'Serie mensual enlazada'],
    ['Volatilidad anualizada',signedRate(volatilidad(rates.slice(-36))),'Desde 12 meses completos'],
    ['Tres mayores',pctTop(3),'Sobre inversiones'],['Mayor posición',pctTop(1),+p.closing&&top.length?escapeName(top[0].name):'—']])+
    `<div class="wealth-duo">${[true,false].map(flag=>bookRisk(end,flag)?scoreCard(flag):
      `<section><h2>${flag?'Inversiones y cuentas':'Solo inversiones'}</h2><p>Sin puntuación. Revisa las valoraciones, la clasificación y los traspasos en tránsito${flag?' y comprueba el saldo de las cuentas':''}.</p></section>`).join('')}</div>
      <details class="method-risk"><summary>¿Cómo se calcula el riesgo?</summary>
        <p>Simulamos una caída simultánea del 5 % en renta fija, del 25 % en renta variable (incluidas por defecto las carteras gestionadas), del 15 % en oro y del 50 % en criptoactivos. El saldo de las cuentas se mantiene.</p>
        <p>Multiplicamos cada importe por su caída y sumamos las pérdidas. Para obtener el porcentaje, dividimos esa pérdida entre el valor de las inversiones o entre el patrimonio completo. Con saldo positivo en cuentas, la misma pérdida en euros representa un porcentaje menor del patrimonio.</p>
        <p>El nivel 1 llega hasta el 5 % de pérdida, el 2 hasta el 10 %, el 3 hasta el 15 % y el 4 hasta el 20 %. Por encima del 20 % corresponde el nivel 5.</p>
        <p>Es un escenario hipotético para el periodo elegido. No predice la probabilidad de una caída ni la pérdida máxima. Los filtros de Distribución no cambian esta simulación.</p>
      </details>`+bookAlerts()
}

let fundOrder='value',fundDirection=-1,showClosed=false
function sortFund(k){
  fundDirection=k===fundOrder?-fundDirection:1
  fundOrder=k
  render()
}
function compactUnits(units){
  const n=Number(units)
  return n>0&&n<0.0005?units.replace('.',','):n.toLocaleString('es-ES',{maximumFractionDigits:3})
}
const colored=(v,format=change)=>v==null||!Number(v)?format(v):`<span class="${tone(v)}">${format(v)}</span>`
// En cada fondo las dos ramas de un traspaso son flujos del ISIN correspondiente.
function fundReturns(f,w=null){
  const p=w?w.list.at(-1):current()
  const cutoff=periodClose(p)
  const before=w?ledger.periods[w.a-1]?.funds.find(x=>x.isin===f.isin):null
  const opening=before&&!before.closed?before:null
  const ops=ledger.ops.filter(r=>r.isin===f.isin&&Date.parse(r.fecha_operacion)<=cutoff&&
    (!w||r.fecha_operacion.slice(0,7)>=w.list[0].month))
  const inactive=f.closed&&!ops.length
  const missing=opening&&(!opening.date||!opening.price||opening.value==null)
  const unchanged=opening&&!ops.length&&!f.closed
  if(opening&&!missing) ops.unshift({tipo:'COMPRA',fecha_operacion:opening.date,precio:opening.price,
    participaciones:opening.units,neto:opening.value})
  const flows=ops.map(r=>[Date.parse(r.fecha_operacion),
    ['VENTA','DIVIDENDO','TRASPASO_SALIDA'].includes(r.tipo)?-Number(r.neto):Number(r.neto)])
  const last=ops.at(-1)?.fecha_operacion
  const finish=f.closed?last:f.date
  const stale=missing||inactive||!finish||finish<last||Date.parse(finish)>cutoff
  const tir=stale?{rate:null,reason:missing?'Falta el VL de apertura':inactive?'Sin posición en el periodo':'Falta un VL posterior o igual al último movimiento'}:
    resultadoTir(flows,Date.parse(finish),num(f.value),!!w)
  const prices=new Map(ledger.quotes?.get(f.isin))
  if(opening&&!missing) prices.set(opening.date,+opening.price)
  const exits=ops.filter(r=>r.fecha_operacion===finish&&['VENTA','TRASPASO_SALIDA'].includes(r.tipo))
  const exitPrice=exits.length&&exits.every(r=>+r.precio===+exits[0].precio)?Number(exits[0].precio):null
  const final=f.closed?(prices.get(finish)??exitPrice):num(f.price)
  if(final>0&&finish) prices.set(finish,final)
  const {annual,note}=f.asset==='METAL'?{annual:null,note:'Cartera agregada · La TIR usa las aportaciones y retiradas.'}:stale?{annual:null,note:tir.reason}:retornoProducto(ops,prices,final,finish,!!w)
  // Sin flujos intermedios las unidades se cancelan. Evita redondear saldos a céntimos.
  if(unchanged&&annual!=null&&+opening.units===+f.units) tir.rate=annual
  const profit=stale||f.value==null?null:Math.round((f.value-flows.reduce((sum,[,n])=>sum+n,0))*100)/100
  const effective=!!w&&!stale&&(Date.parse(finish)-flows[0]?.[0])<365*86400000
  const gap=annual!=null&&tir.rate!=null?100*(tir.rate-annual):null
  const interval=stale?'':localDay(ops[0]?.fecha_operacion)+' – '+localDay(finish)
  const points=[]
  for(const period of w?w.list:ledger.periods.slice(0,end+1)){
    if(period.month<ops[0]?.fecha_operacion.slice(0,7)||
       (f.closed&&period.month>ops.at(-1)?.fecha_operacion.slice(0,7))) continue
    const item=period.funds.find(x=>x.isin===f.isin)
    points.push({month:period.month,rate:num(item?.rate)})
  }
  return {points,annual,profit,effective,tir:tir.rate,tirNote:tir.reason,note,gap,interval}
}
function gapText(value){
  return value==null?'—':(value>0?'+':'')+numberES(value,2)+' pp'
}
function rateComparison(perf){
  if(perf.gap==null) return '<small>La comparación requiere ambas tasas para las mismas fechas.</small>'
  const min=Math.min(0,perf.tir,perf.annual),max=Math.max(0,perf.tir,perf.annual)
  const scale=100/(max-min||1)
  return [[perf.effective?'Personal del periodo':'TIR personal',perf.tir],[perf.effective?'Fondo del periodo':'Anualizada del fondo',perf.annual]].map(([label,v])=>
    `<div class="row"><b>${label}</b><strong>${colored(v,signedRate)}</strong></div>
     <div class="rate-track"><span style="left:${(Math.min(0,v)-min)*scale}%;width:${Math.abs(v)*scale}%"></span><i style="left:${-min*scale}%"></i></div>`).join('')+
    `<div class="row"><b>Diferencia</b><strong>${colored(perf.gap,gapText)}</strong></div>`
}
function fundLine(points){
  if(!points.length||points.some((x,i)=>x.rate==null||i&&monthIndex(x)!==monthIndex(points[i-1])+1)) return null
  return acumular(points.map(x=>x.rate/100))
}
function fundPlot(perf){
  const selected=perf.points
  const line=fundLine(selected)
  const panel=$('#fund-plot')
  if(!line){
    panel.innerHTML+='<p>Faltan rendimientos mensuales consecutivos. Prueba un periodo más corto.</p>'
    return
  }
  const low=Math.min(...line), high=Math.max(...line)
  const y=v=>high===low?50:90-80*(v-low)/(high-low)
  const path=line.map((v,j)=>[5+310*j/(line.length-1),y(v)].join(',')).join(' ')
  const result=signedRate(line.at(-1)-1)
  panel.innerHTML+=`<div class="row"><small>Acumulada del periodo</small><b class="${tone(line.at(-1)-1)}">${result}</b></div>
    <svg viewBox="0 0 320 100" role="img" aria-label="Rentabilidad enlazada del periodo ${result}">
      <path d="M5 ${y(1)} H315" stroke="#aaa" stroke-dasharray="4 3"/>
      <polyline points="${path}" fill="none" stroke="var(--wine)" stroke-width="2.5" stroke-linejoin="round"/>
      <circle cx="315" cy="${y(line.at(-1))}" r="3" fill="var(--wine)"/>
    </svg><div class="row"><small>${monthLabel(selected[0].month)}</small><small>${monthLabel(selected.at(-1).month)}</small></div>`
}
const assetNames={FONDO:'Fondo',ACCION:'Acción',ETF:'ETF',ETC:'ETC',ETP:'ETP',METAL:'Cartera gestionada'}
let assetFilter='',groupFilter=''
const selectedAssets=new Set()
function chooseAsset(code,on){
  if(on) selectedAssets.add(code)
  else selectedAssets.delete(code)
  render()
}
function groupStats(items){
  const sum=k=>items.every(f=>f[k]!=null)?Math.round(100*items.reduce((s,f)=>s+Number(f[k]),0))/100:null
  const market=sum('value'),invested=sum('invested'),latent=market==null?null:market-invested
  return {market,invested,latent,latentRate:latent!=null&&invested?100*latent/invested:null,net:sum('net'),gain:sum('gain')}
}
function selectionStats(items){
  const stats=groupStats(items)
  const {market}=stats
  const codes=new Set(items.map(f=>f.isin))
  const stop=periodClose(current())
  const ops=ledger.ops.filter(r=>codes.has(r.isin)&&Date.parse(r.fecha_operacion)<=stop)
  const flows=ops.map(r=>[Date.parse(r.fecha_operacion),(['VENTA','DIVIDENDO','TRASPASO_SALIDA'].includes(r.tipo)?-1:1)*Number(r.neto)])
  const tir=market==null||!items.length?{rate:null,reason:'Falta valoración'}:resultadoTir(flows,stop,market,true)
  return {...stats,tir}
}
function investmentSeries(w){
  const codes=new Set(current().funds.filter(f=>(showClosed||!f.closed)&&matchesFilters(f)&&selectedAssets.has(f.isin)).map(f=>f.isin))
  const subset=codes.size||assetFilter||groupFilter
  let factor=1,started=false,missing=false
  return w.list.map((p,i)=>{
    const funds=p.funds.filter(f=>codes.size?codes.has(f.isin):matchesFilters(f))
    const stats=subset?groupStats(funds):p
    const base=funds.reduce((n,f)=>n+Number(f.base),0)
    const profit=funds.reduce((n,f)=>n+Number(f.profit),0)
    const active=funds.some(f=>!f.closed||+f.base>0||+f.profit)
    const rate=subset?(base>0?Math.round(10000*profit/base)/100:null):num(p.rate)
    if(i&&monthIndex(p)!==monthIndex(w.list[i-1])+1) missing=true
    if(active||!subset&&rate!=null){
      started=true
      if(rate==null||rate< -100||funds.some(f=>f.profit==null)) missing=true
      else factor*=1+rate/100
    }
    return {market:num(stats.market),invested:num(stats.invested),growth:started&&!missing?100*(factor-1):null}
  })
}
function matchesFilters(f){
  return (!groupFilter||groupOf(f)===groupFilter)&&(!assetFilter||f.asset===assetFilter)
}
function bookInvestments(){
  const p=current()
  const groups=Object.entries(assetGroups).filter(([key])=>p.funds.some(f=>groupOf(f)===key&&(showClosed||!f.closed)))
  if(!groups.some(([key])=>key===groupFilter)) groupFilter=''
  const types=Object.entries(assetNames).filter(([k])=>p.funds.some(f=>f.asset===k&&(!groupFilter||groupOf(f)===groupFilter)&&(showClosed||!f.closed)))
  if(!types.some(([k])=>k===assetFilter)) assetFilter=''
  const labels=[['name','Activo'],['units','Unidades'],['price','Precio (€)'],['date','Fecha'],['value','Valor'],['weight','Peso'],['latent','Plusvalía latente'],['latentRate','Acumulada'],['tir','TIR personal'],['annual','Anualizada activo'],['gap','Diferencia'],['invested','Capital invertido'],['average','Coste medio'],['profit','Mes'],['gain','Histórico']]
  const positions=p.funds.map((f,i)=>({...f,i,...fundReturns(f),weight:+p.closing?f.value*100/p.closing:null})).filter(f=>(!f.closed||showClosed)&&matchesFilters(f))
  const checked=positions.filter(f=>selectedAssets.has(f.isin))
  const group=checked.length?checked:positions
  const subset=checked.length>0||!!assetFilter||!!groupFilter
  const stats=subset?selectionStats(group):p
  const controls=`<div class="row investment-filters"><label>Grupo <select id="group-filter" onchange="groupFilter=this.value;assetFilter='';selectedAssets.clear();render()"><option value="">Todos</option>${groups.map(([k,v])=>`<option value="${k}" ${k===groupFilter?'selected':''}>${v}</option>`).join('')}</select></label>
    <label>Tipo de activo <select onchange="assetFilter=this.value;selectedAssets.clear();render()"><option value="">Todos</option>${types.map(([k,v])=>`<option value="${k}" ${k===assetFilter?'selected':''}>${v}</option>`).join('')}</select></label>
    ${subset?`<small>Selección · ${group.length} · Desde la entrada de cada activo</small><button onclick="selectedAssets.clear();assetFilter=groupFilter='';render()">Ver todos</button>`:'<small>Marca activos para ver sus indicadores conjuntos.</small>'}</div>`
  positions.sort((a,b)=>{
    const x=a[fundOrder],y=b[fundOrder]
    if(x==null||y==null) return (x==null)-(y==null)
    return fundDirection*(['name','date'].includes(fundOrder)?x.localeCompare(y):x-y)
  })
  const headers=labels.map(([k,label])=>`<button onclick="sortFund('${k}')">${label}${fundOrder===k?fundDirection===1?' ↑':' ↓':''}</button>`)
  const rowFor=f=>[`<input type="checkbox" aria-label="Seleccionar ${escapeName(f.name)}" ${selectedAssets.has(f.isin)?'checked':''} onchange="chooseAsset('${f.isin}',this.checked)"> <button class="name" onclick="bookDetail(${f.i})">${escapeName(f.name)}${f.closed?' · Cerrado':''}</button><small>${assetNames[f.asset]||'Fondo'} · ${f.isin} ${escapeName(f.ticker||'')}</small>`,
    f.asset==='METAL'?'—':compactUnits(f.units),f.asset==='METAL'?'—':f.price?.replace('.',',')??'—',localDay(f.date),amount(f.value),f.weight==null?'—':pct(f.weight),colored(f.latent),colored(f.latentRate,rateText),`<strong class="fund-tir">${colored(f.tir,signedRate)}</strong>`,colored(f.annual,signedRate),colored(f.gap,gapText),amount(f.invested),f.asset==='METAL'?'—':amount(f.average),colored(f.profit),colored(f.gain)]
  const totals=stats=>cards([['Valor de mercado',amount(stats.market),'Posiciones abiertas'],['Capital invertido',amount(stats.invested),'Coste de las posiciones abiertas'],
    ['Plusvalía latente',colored(stats.latent),'Valor menos coste'],['Rentabilidad',colored(stats.latentRate,rateText),'Sobre el capital invertido']])
  const blocks=Object.entries(assetGroups).map(([key,title])=>{
    const items=positions.filter(f=>groupOf(f)===key)
    if(!items.length) return ''
    return `<details class="asset-block" ${foldedGroups.has(key)?'':'open'} ontoggle="if(this.isConnected) this.open?foldedGroups.delete('${key}'):foldedGroups.add('${key}')">
      <summary><strong>${title} · ${items.length}</strong>${totals(groupStats(items))}</summary>
      ${table(title,headers,items.map(rowFor))}</details>`
  }).join('')
  return controls+`${personal?'':groupButton}<h2>${subset?'Total de la selección':'Total inversiones'}</h2>`+totals(stats)+
    (subset?cards([['Beneficio histórico',change(stats.gain),'Incluye ventas y traspasos'],['Aportaciones netas',amount(stats.net),'Incluye flujos por activo'],['TIR personal',signedRate(stats.tir.rate),stats.tir.reason]]):'')+
    periodControls(windowFor())+
    `<div class="two-col">${evolution()}<section><div class="row"><h2>Rentabilidad acumulada</h2><strong id="growth-total"></strong></div>
      <div class="plot" id="growth-plot" tabindex="0" aria-label="Rentabilidad mensual enlazada. Usa las flechas para consultar valores"></div>
      <p class="footnote">Tasas mensuales enlazadas · Aproximación. La selección se aplica a todo el periodo, incluidas las posiciones vendidas salvo que marques activos concretos.</p></section></div>
      <p class="footnote">Las gráficas siguen el periodo de análisis. Los saldos y la tabla corresponden a ${monthLabel(p.month)}.</p>`+
    kpiGuide()+
    `<label><input type="checkbox" ${showClosed?'checked':''} onchange="showClosed=this.checked;selectedAssets.clear();render()"> Incluir cerrados</label>`+(blocks||'<p>Sin posiciones para este filtro.</p>')+
    `<p class="footnote">Participaciones redondeadas. Pulsa un activo para ver la cifra exacta. En tránsito · ${amount(p.transit)} · Costes e impuestos del mes · ${amount(p.charges)}${p.incompleteCosts?' (parcial)':''}</p>`+bookAlerts()
}
function bookDetail(i,w=windowFor()){
  const original=current().funds[i], dialog=$('dialog')
  const f=w.list.at(-1).funds.find(x=>x.isin===original.isin)
  const close='<button aria-label="Cerrar" onclick="this.closest(\'dialog\').close()">✕</button>'
  if(!f){
    dialog.innerHTML=`<div class="row"><h2 id="detailTitle">${escapeName(original.name)}</h2>${close}</div>${periodControls(w,i)}<p>Sin posición en el periodo seleccionado.</p>`
    if(!dialog.open) dialog.showModal()
    return
  }
  const perf=fundReturns(f,w)
  const rows=[['Participaciones',f.units.replace('.',',')],['Valor liquidativo',f.price?f.price.replace('.',',')+' €':'—'],
    ['Fecha y fuente',localDay(f.date)+' · '+escapeName(f.source||'—')],['Coste medio',amount(f.average)],
    ['Capital invertido',amount(f.invested)],['Plusvalía latente',colored(f.latent)],['Rentabilidad latente',colored(f.latentRate,rateText)],
    ['Resultado de ventas',colored(f.sales)],['Resultado de traspasos de salida',colored(f.transfers)],['Capital neto del fondo',amount(f.net)],
    ['Resultado mensual',colored(f.profit)],['Rentabilidad simple del mes',rateText(f.rate)],['Beneficio acumulado',colored(f.gain)]]
  if(f.asset==='METAL'){
    rows.splice(0,2)
    rows.splice(1,1)
    const report=ledger.reports.get(w.list.at(-1).month+'/'+f.isin)
    if(report?.aportado) rows.push(['Invertido publicado',amount(report.aportado)],['Diferencia con aportaciones netas',change(+f.net-report.aportado)])
    if(report?.rentabilidad) rows.push(['Rentabilidad publicada desde inicio',rateText(report.rentabilidad)])
  }else if(f.ticker){
    rows.unshift(['Ticker y mercado',escapeName(f.ticker+' · '+f.exchange)])
    rows[2][0]='Cotización en EUR'
  }
  dialog.innerHTML=`<div class="row"><h2 id="detailTitle">${escapeName(f.name)}</h2><button aria-label="Cerrar" onclick="this.closest('dialog').close()">✕</button></div>
    ${periodControls(w,i)}<small>${f.isin} · ${date(w.b)}</small><div class="big">${amount(f.value)}</div>
    <div class="fund-rates">
      <small>${perf.interval} · ${perf.effective?'Tasas efectivas':'Tasas anuales'}</small>
      <div class="row"><b>Beneficio del periodo</b><strong>${colored(perf.profit)}</strong></div>
      ${perf.gap==null?`<div class="row"><b>${perf.effective?'Personal del periodo':'TIR personal'}</b><strong>${colored(perf.tir,signedRate)}</strong></div>
      <small>${perf.tirNote}</small><div class="row"><b>${perf.effective?'Fondo del periodo':'Anualizada del fondo'}</b><strong>${colored(perf.annual,signedRate)}</strong></div>`:''}
      ${rateComparison(perf)}
      <small>${perf.note}</small>
      <div id="fund-plot"></div>
      <small>La gráfica enlaza los resultados mensuales. La línea discontinua marca el 0 %.</small>
    </div>
    <h3>Posición e histórico hasta ${monthLabel(w.list.at(-1).month)}</h3><dl class="detail-list">${rows.map(([k,v])=>`<div class="row"><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
    <button class="primary compare-now" onclick="compareAsset(${i})">Comparar con la cartera →</button>`
  fundPlot(perf)
  if(!dialog.open) dialog.showModal()
  dialog.scrollTop=0
}
let allMovements=true,moveOrder='fecha_operacion',moveDirection=-1
const reviewKey=msg=>(personal?'review/':'trial-review/')+msg
const reviewDate=msg=>store[reviewKey(msg)]?.data
const pendingTransfers=p=>p.issues.some(msg=>!reviewDate(msg))
async function markTransfer(i,button,paired=false){
  const msg=paired?ledger.transfers[i].message:current().issues[i]
  button.disabled=true
  if(await persistDemo(reviewKey(msg),reviewDate(msg)?0:Date.now())) render()
  else button.disabled=false
}
async function reconcileTransfer(i,button){
  const transfer=ledger.transfers[i],accept=!transfer.accepted
  const prompt=accept?'Se conservarán los dos importes. La diferencia se reflejará en el resultado, sin crear una aportación ni retirar efectivo. ¿Aceptar y conciliar?':'¿Reabrir la diferencia y volver a revisar el cierre afectado?'
  if(!confirm(transfer.message.replace('pendiente ','')+'\n\n'+prompt)) return
  const month=current().month
  button.disabled=true
  try{
    const payload={action:'reconcile',revision:ledger.revision,id:transfer.id,decisionRevision:transfer.revision,accept,reviewed:true}
    const res=await fetch('api/fondos',{method:'POST',headers:{'Content-Type':'application/json','X-Demo':'1'},body:JSON.stringify(payload)})
    if(!res.ok) throw Error()
    const book=await res.json()
    if(!button.isConnected||current().month!==month) return
    setBook(book,month)
    render()
  }catch{
    button.disabled=false
    button.closest('section').querySelector('[role=alert]').textContent='Recarga para comprobar el estado del traspaso.'
  }
}
function transferReview(p){
  if(personal&&ledger.transfers.length){
    const pending=[],accepted=[]
    ledger.transfers.forEach((t,i)=>{
      if(p.live?t.month>p.month:t.month!==p.month) return
      const title=escapeName(t.portfolio+' · '+t.source+' → '+t.target)
      const msg=t.accepted?t.message.replace('Diferencia pendiente','Diferencia aceptada'):t.message
      const action=t.accepted?'Reabrir conciliación':'Aceptar diferencia y conciliar'
      const stamp=t.accepted?'Conciliado el '+localDay(t.accepted):reviewDate(t.message)?'Revisada · Pendiente de conciliación':''
      const review=t.accepted?'':`<button onclick="markTransfer(${i},this,true)">${reviewDate(t.message)?'Reabrir revisión':'Marcar como revisada'}</button>`
      const line=`<div class="footnote"><b>${title}</b><p>${escapeName(msg)}</p>${stamp}
        ${review}<button onclick="reconcileTransfer(${i},this)">${action}</button></div>`
      if(t.accepted) accepted.push(line)
      else pending.push(line)
    })
    for(const msg of p.issues) if(!msg.startsWith('Importes distintos')) pending.push('<p>'+escapeName(msg)+'</p>')
    if(!pending.length&&!accepted.length) return ''
    return `<section><h2>Revisión de traspasos</h2>${pending.join('')}
      ${accepted.length?`<details><summary>Traspasos conciliados (${accepted.length})</summary>${accepted.join('')}</details>`:''}
      <p role="alert"></p></section>`
  }
  if(!p.issues.length) return ''
  return '<section><h2>Revisión de traspasos</h2><p class="footnote">La revisión conserva ambos importes. La diferencia sigue sin justificar y puede afectar al resultado.</p>'+
    p.issues.map((msg,i)=>{
      const stamp=reviewDate(msg)
      const action=msg.startsWith('Importes distintos en el traspaso ')?`<button onclick="markTransfer(${i},this)">${stamp?'Reabrir':'Marcar como revisada'}</button>`:''
      return `<div class="${stamp?'footnote':'csv-note'}">${escapeName(msg)}<div>${stamp?'Revisada el '+new Date(stamp).toLocaleDateString('es-ES')+' · ':''}${action}</div></div>`
    }).join('')+'<p role="alert"></p></section>'
}
function movementDetail(index){
  const r=ledger.ops[index],dialog=$('dialog')
  const rows=[['ISIN',r.isin],['Operación',kindLabel[r.tipo]],['Fecha',localDay(r.fecha_operacion)],['Fecha valor',localDay(r.fecha_valor)],
    ['Participaciones',r.participaciones.replace('.',',')],['Precio',unitPrice(r)],['Precio original',r.precio_original&&r.precio_original+' '+r.moneda],['Cambio a EUR',r.cambio],['Neto original',r.neto_original&&r.neto_original+' '+r.moneda],['Neto',amount(r.neto)],['Referencia',r.referencia],['Traspaso',r.traspaso_id]]
  dialog.innerHTML=`<div class="row"><h2 id="detailTitle">${escapeName(r.fondo)}</h2><button aria-label="Cerrar" onclick="this.closest('dialog').close()">✕</button></div>
    <dl class="detail-list">${rows.filter(([,v])=>v).map(([k,v])=>`<div class="row"><dt>${k}</dt><dd>${escapeName(v)}</dd></div>`).join('')}</dl>`
  dialog.showModal()
}
const unitPrice=r=>r.precio?Number(r.precio).toLocaleString('es-ES',{maximumFractionDigits:12})+' €':'—'
function sortMoves(key){
  moveDirection=key===moveOrder?-moveDirection:1
  moveOrder=key
  filterMoves()
}
function filterMoves(){
  const form=$('#moveFilters')
  const {searchText,fund,kind,from,to}=Object.fromEntries(new FormData(form))
  const query=searchText.trim().toLowerCase(),p=current()
  const labels=[['fondo','Fondo'],['tipo','Operación'],['fecha_operacion','Fecha'],['fecha_valor','Fecha valor'],['participaciones','Participaciones'],['precio','Precio unitario'],['neto','Neto']]
  const ops=ledger.ops.map((r,i)=>({...r,i})).filter(r=>{
    const d=r.fecha_operacion
    return d.slice(0,7)<=p.month&&(!p.live||d<=p.asOf)&&(allMovements||d.startsWith(p.month))&&
      (!from||d>=from)&&(!to||d<=to)&&(!fund||fund===r.isin)&&(!kind||kind===r.tipo)&&
      (r.fondo+' '+r.isin).toLowerCase().includes(query)
  })
  ops.sort((a,b)=>{
    const read=r=>moveOrder==='tipo'?kindLabel[r.tipo]:r[moveOrder]
    return moveDirection*((['participaciones','precio','neto'].includes(moveOrder)?Number(read(a))-Number(read(b)):read(a).localeCompare(read(b),'es'))||a.i-b.i)
  })
  const headers=labels.map(([k,label])=>`<button onclick="sortMoves('${k}')">${label}${moveOrder===k?moveDirection===1?' ↑':' ↓':''}</button>`)
  const rows=ops.map(r=>[`<button class="name" onclick="movementDetail(${r.i})">${escapeName(r.fondo)}</button>`,operationLabel(r),localDay(r.fecha_operacion),localDay(r.fecha_valor),r.participaciones.replace('.',',')||'—',unitPrice(r),amount(r.neto)])
  $('#movementResults').innerHTML=table('Movimientos · '+ops.length,headers,rows,
    `<div class="ranges">${[true,false].map(flag=>`<button class="${allMovements===flag?'on':''}" onclick="allMovements=${flag};filterMoves()">${flag?'Hasta este mes':'Solo este mes'}</button>`).join('')}</div>`)+
    (ops.length?'':'<p role="status">No hay movimientos con estos filtros.</p>')
}
function bookMovements(){
  const p=current()
  return cards([['Entradas del mes',amount(p.inflow),'Ámbito local'],['Salidas del mes',amount(p.outflow),'Incluye distribuciones'],
    ['Compras del mes',amount(p.purchases),'Sin traspasos'],['Operaciones',p.moves.length,date(end)]])+
    transferReview(p)+`<form id="moveFilters" onsubmit="return false" oninput="filterMoves()">
      <label>Buscar<input type="search" name="searchText" placeholder="Fondo o ISIN"></label>
      <label>Activo<select name="fund"><option value="">Todos los activos</option>${p.funds.map(f=>`<option value="${f.isin}">${escapeName(f.name)}</option>`).join('')}</select></label>
      <label>Operación<select name="kind"><option value="">Todas</option>${Object.entries(kindLabel).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select></label>
      <label>Desde<input type="date" name="from"></label><label>Hasta<input type="date" name="to"></label>
      <button type="button" onclick="this.form.reset();allMovements=true;filterMoves()">Limpiar filtros</button></form>
      <small>Los filtros solo afectan a la tabla. Pulsa el fondo para ver la referencia y el detalle.</small><div id="movementResults"></div>`
}
function bookPlan(){
  const p=current(), available=hasCash(end)?Math.max(0,cash(end)-plan.reserva):null
  const {parts}=distributionFor(end)
  const total=netWorth(end)
  const desvio=total&&!p.provisional&&parts.length===3?parts.map((x,i)=>{
    const meta=[plan.fija,plan.variable,plan.liquido][i]
    return {...x,meta,distancia:x.weight-meta,ajuste:x.amount-total*meta/100}
  }):null
  return cards([['Cobertura',available!=null&&plan.gastos?numberES(available/plan.gastos)+' meses':'—','Meta · '+plan.meses+' meses'],
    ['Disponible',amount(available),'Tras descontar la reserva'],['Compras del mes',amount(p.purchases),'Objetivo · '+amount(plan.mensual)],
    ['Cumplimiento',plan.mensual?pct(100*p.purchases/plan.mensual):'—','Excluye traspasos']])+
    (desvio?deviationTable({desvio}):'<p>La desviación requiere un patrimonio positivo y valorado, sin traspasos pendientes y repartido entre renta fija, variable y liquidez.</p>')+bookAlerts()+goalPage()
}
function bookPerformance(){
  const w=windowFor(),p=w.list.at(-1),list=w.list
  const year=ledger.periods.slice(0,w.b+1).filter(x=>x.month.startsWith(p.month.slice(0,4)))
  const gain=year.every(x=>x.profit!=null)?year.reduce((s,x)=>s+Number(x.profit),0):null
  return periodControls(w)+periodCards(w,true)+
    `<div class="two-col">${evolution()}${bookBars(list.slice(-12),w.b)}</div>`+
    `<h2>Detalle de ${monthLabel(p.month)}</h2>`+
    cards([['Resultado mensual',change(p.profit),rateText(p.rate)+' · Simple'],
      ['Resultado del año',change(gain),'Desde '+monthLabel(year[0].month)],
      ['Beneficio desde el inicio',change(p.cumulative),'Capital neto · '+amount(p.capital)],
      ['TWR acumulada',rateText(p.twr),escapeName(p.twrNote)]])+
    cards([['Apertura',amount(p.opening),date(w.b)],['Entradas',amount(p.inflow),'Sin traspasos internos'],
      ['Salidas',amount(p.outflow),'Incluye dividendos'],[periodState(p),amount(p.closing),coverageLabel(p)]])+
    cards([['Plusvalía latente',change(p.latent),'Posiciones abiertas'],['Resultado de ventas',change(p.sales),'Neto desde el inicio'],
      ['Resultado de traspasos',change(p.transfers),'Salidas de fondos desde el inicio'],['Capital neto',amount(p.capital),'Entradas menos salidas']])+
    kpiGuide()+bookAlerts()
}
function bookBars(list,last=end){
  const max=Math.max(1,...list.map(p=>Math.abs(p.profit||0)))
  return `<section><h2>Beneficio mensual</h2><div class="bars">${list.map((p,i)=>{
    const h=Math.abs(+p.profit)/max*36
    return `<button data-t="${last-list.length+1+i}" aria-label="${monthLabel(p.month)} ${change(p.profit)}" onfocus="bookInspect(this)" onpointerenter="bookInspect(this)" onclick="bookInspect(this)">
      ${p.profit==null?'<span>—</span>':`<i class="${p.profit<0?'loss':''}" style="top:${p.profit<0?50:50-h}%;height:${h}%"></i>`}${monthLabel(p.month)[0]}</button>`
  }).join('')}</div><div class="readout" aria-live="polite"></div></section>`
}
function bookInspect(btn){
  const p=ledger.periods[+btn.dataset.t]
  $('.readout').textContent=monthLabel(p.month)+' · '+change(p.profit)+' · '+rateText(p.rate)
  document.querySelectorAll('.bars button').forEach(b=>b.classList.toggle('active',b===btn))
}
function bookCalendar(){
  const list=ledger.periods.slice(0,end+1), years=new Set(list.map(p=>p.month.slice(0,4)))
  const field=eurosMode?'profit':'rate', format=eurosMode?change:rateText
  const max=Math.max(1,...list.map(p=>Math.abs(p[field]||0)))
  const rows=[...years].map(y=>{
    const year=list.filter(p=>p.month.startsWith(y))
    const total=eurosMode?(year.every(p=>p.profit!=null)?year.reduce((s,p)=>s+Number(p.profit),0):null):bookGrowth(year)
    return `<tr><th>${y}</th>${months.map((label,i)=>{
      const p=year.find(x=>Number(x.month.slice(5))===i+1), v=p?.[field]
      const color=v==null?'transparent':`rgba(${v<0?'192,57,79':'14,143,102'},${.06+.3*Math.abs(v)/max})`
      return `<td style="background:${color}"><span>${label}</span>${format(v)}</td>`
    }).join('')}<td class="annual-total"><span>Acum.</span>${eurosMode?change(total):signedRate(total)}</td></tr>`
  }).join('')
  return `<section class="calendar"><div class="row"><h2>Resultados mensuales</h2><div class="ranges">
    ${[false,true].map(x=>`<button class="${eurosMode===x?'on':''}" onclick="eurosMode=${x};render()">${x?'Euros':'Porcentaje'}</button>`).join('')}</div></div>
    <table><thead><tr><th>Año</th>${months.map(m=>'<th>'+m.slice(0,3)+'</th>').join('')}<th>Acum.</th></tr></thead><tbody>${rows}</tbody></table>
    <p class="footnote">Desde el primer mes importado hasta el seleccionado. Rentabilidades simples enlazadas. Las rayas indican meses fuera de la serie o sin datos suficientes.</p></section>`
}
function bookCompare(){
  const {asset,other,benchmark,months}=comparisonState
  const selected=[asset,...(other>=0?[other]:[])].map(i=>current().funds[i])
  const list=ledger.periods.slice(0,end+1)
  const start=months===24?0:Math.max(0,end-months)
  const rates=[[],[],[],[]]
  let first=end
  // Usar solo el tramo común consecutivo que termina en el mes seleccionado.
  for(let t=end;t>start;t--){
    const p=list[t], [y,m]=p.month.split('-').map(Number)
    const b=benchmarks[benchmark][1][(y-2024)*12+m-1]
    const positions=selected.map(f=>p.funds.find(x=>x.isin===f.isin))
    const prev=selected.map(f=>list[t-1].funds.find(x=>x.isin===f.isin))
    if(b==null||p.rate==null||positions.some((x,i)=>x?.rate==null||x.closed||!prev[i]?.price)) break
    rates[0].unshift(positions[0].rate/100)
    rates[1].unshift(p.rate/100)
    rates[2].unshift(b/10000)
    if(other>=0) rates[3].unshift(positions[1].rate/100)
    first=t-1
  }
  if(first===end) return null
  const names=[escapeName(selected[0].name),'Mi cartera',benchmarks[benchmark][0]]
  if(other>=0) names.push(escapeName(selected[1].name))
  const series=names.map((name,i)=>{
    const line=acumular(rates[i])
    if(!line) return null
    const annual=anualizar(line.at(-1),end-first)
    return {name,line,start:first,gross:100*(line.at(-1)-1),annual:annual==null?null:annual*100}
  })
  return series.every(Boolean)?series:null
}

function bookChart(){
  const total=page===0||page===4
  const span=windowFor()
  if(page===1){
    const points=investmentSeries(span)
    drawSeries($('.plot'),span.list,[points.map(x=>x.market),points.map(x=>x.invested)],['Valor de mercado','Capital invertido'])
    $('#growth-total').textContent=rateText(points.at(-1).growth)
    drawSeries($('#growth-plot'),span.list,[points.map(x=>x.growth)],['Acumulada'],true)
    return
  }
  const start=Math.max(0,span.a-1)
  const list=ledger.periods.slice(start,span.b+1)
  const series=[list.map((p,i)=>total?netWorth(start+i):num(p.closing)),list.map(p=>total?num(p.closing):+p.capital)]
  const plot=$('.plot')
  if(total&&list.length>1&&series[0].filter(Number.isFinite).length===1&&list.some((_,i)=>!hasCash(start+i))&&!plot.parentNode.querySelector('.cash-note')){
    plot.parentNode.insertAdjacentHTML('beforeend','<p class="footnote cash-note">Solo hay un punto de patrimonio total en este periodo. Para completar la línea, añade los saldos de cada mes en Cuentas. También se necesita la valoración de las inversiones.</p>')
  }
  drawSeries(plot,list,series,total?['Patrimonio','Inversiones']:['Inversiones','Capital neto'])
}
function drawSeries(plot,list,series,labels,percent=false){
  const w=Math.max(100,plot.clientWidth-77), h=plot.clientHeight-42
  const data=series.flat().filter(Number.isFinite)
  if(!data.length){
    plot.innerHTML='<div class="blank-chart">'+(percent?'Sin rentabilidades consecutivas para este periodo':'Sin valoraciones disponibles para este periodo')+'</div>'
    return
  }
  if(percent) data.push(0)
  const low=Math.min(...data), high=Math.max(...data)
  const spread=high-low||Math.max(Math.abs(high)*.1,10)
  const min=low-.08*spread, max=high+.08*spread
  const x=i=>65+w*(list.length===1?.5:i/(list.length-1))
  const y=v=>12+h*(max-v)/(max-min)
  const grid=Array.from({length:5},(_,i)=>{
    const v=min+(max-min)*i/4
    return `<text y="${y(v)+4}">${percent?pct(v):axisMoney(v)}</text><path d="M65 ${y(v)}h${w}" stroke="#eee"/>`
  }).join('')
  const step=Math.max(1,Math.ceil(list.length/(w<390?3:6)))
  const ticks=list.map((p,i)=>(list.length-1-i)%step?'':`<text x="${x(i)}" y="${h+37}" text-anchor="${list.length>1&&i===list.length-1?'end':'middle'}">${p.live?'Actual':monthLabel(p.month).slice(0,3)+' '+p.month.slice(2,4)}</text>`).join('')
  const lines=series.map((values,k)=>{
    const color=k?'#848493':'#992950'
    const n=values.length-1
    const live=list[n].live&&values[n]!=null
    const tail=live&&values[n-1]!=null?`<path d="M${x(n-1)} ${y(values[n-1])}L${x(n)} ${y(values[n])}" stroke="${color}" stroke-width="2" stroke-dasharray="4 4"/>`:''
    const path=values.map((v,i)=>v==null||live&&i===n?'':(values[i-1]==null?'M':'L')+x(i)+' '+y(v)).join(' ')
    const dots=values.map((v,i)=>v==null||values[i-1]!=null&&values[i+1]!=null?'':`<circle cx="${x(i)}" cy="${y(v)}" r="3" fill="${color}"/>`).join('')
    return `<path d="${path}" fill="none" stroke="${color}" stroke-width="${k?2:3}" stroke-dasharray="${k?'6 5':'none'}"/>${tail}${dots}`
  }).reverse().join('')
  plot.innerHTML=`<svg font-size="11" fill="#71717a" aria-hidden="true">${grid}${ticks}${lines}</svg><div class="tip" hidden></div>`
  const tip=plot.querySelector('.tip')
  let idx=list.length-1
  function show(i){
    idx=Math.max(0,Math.min(list.length-1,i))
    tip.hidden=false
    tip.innerHTML=monthLabel(list[idx].month)+(list[idx].provisional?' · Provisional':'')+
      labels.map((label,k)=>'<br>'+label+' · '+(percent?rateText:amount)(series[k][idx])).join('')
    tip.style.left=Math.max(0,Math.min(x(idx),plot.clientWidth-tip.offsetWidth))+'px'
  }
  plot.onpointermove=plot.onpointerdown=e=>show(Math.round((e.clientX-plot.getBoundingClientRect().left-65)*(list.length-1)/w))
  plot.onblur=plot.onpointerleave=()=>tip.hidden=true
  plot.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)) show(idx+(e.key==='ArrowLeft'?-1:1))}
}
function closingNotices(month){
  const count=ledger.transfers.filter(t=>t.month===month&&t.accepted).length
  return count?`<p>Traspasos conciliados · ${count}. Sin acción pendiente.</p>`:''
}
async function reviewHistory(button){
  const revision=ledger.revision, dialog=$('dialog')
  const request=async fields=>{
    const response=await fetch('api/fondos',{method:'POST',headers:{'Content-Type':'application/json','X-Demo':'1'},
      body:JSON.stringify({action:'seal',history:true,revision,...fields})})
    if(!response.ok) throw Error()
    return response.json()
  }
  button.disabled=true
  try{
    const {report,token}=await request({})
    if(!button.isConnected||dialog.open) return
    const eligible=[]
    let warnings=0
    const rows=report.map(r=>{
      const i=ledger.periods.findIndex(p=>p.month===r.month)
      const problems=r.errors
      if(!problems.length&&balancesFor(i)?.some(a=>a.estimated)) problems.push('Hay saldos interpolados')
      if(!problems.length&&Math.round(netWorth(i)*100)!==r.worth) problems.push('El patrimonio no coincide. Recarga los datos.')
      const blocked=problems.length>0
      if(!blocked){
        eligible.push(r.month)
        if(r.notes.length) warnings++
      }
      const label=blocked?'Bloqueado':r.notes.length?'Con avisos':'Verificado'
      const balances=r.accounts.map(a=>escapeName(a.name)+' '+money(a.cents/100)).join(' · ')
      return `<details ${report.length===1?'open':''}><summary>${date(i)} · ${label}</summary>
        <p>${r.revision?'Manual':'Importado'} · ${balances||(!r.revision?'Sin saldo':'Saldo cero')}</p>
        <p>Resultado mensual ${change(ledger.periods[i].profit)} · Inversiones ${amount(ledger.periods[i].closing)} · Patrimonio ${r.worth==null||blocked?'—':money(r.worth/100)}</p>
        ${closingNotices(r.month)}
        ${[...problems,...r.notes].map(msg=>'<p>'+escapeName(msg)+'</p>').join('')}</details>`
    }).join('')
    dialog.innerHTML=`<h2 id="detailTitle">${report.length===1?'Cerrar mes':'Cerrar histórico'}</h2>
      <p>Se revisan todos los meses anteriores sin cierre vigente. El mes en curso queda fuera.</p>
      <p>Se contrastan referencias, participaciones, precios, traspasos, patrimonio y beneficio. Comprueba que estén todas las cuentas y operaciones.</p>
      <p><b>${eligible.length-warnings} verificados · ${warnings} con avisos · ${report.length-eligible.length} bloqueados</b></p>
      ${rows||'<p>No hay meses pendientes.</p>'}
      ${eligible.length?`<label><input id="verify-history" type="checkbox"> Confirmo los movimientos, precios, saldos y avisos de todos los meses disponibles.</label>`:''}
      <p role="status"></p><div class="row"><button id="cancel-history">Volver</button>
      ${eligible.length?`<button class="primary" disabled id="seal-history">Cerrar ${eligible.length} ${eligible.length===1?"mes":"meses"}</button>`:''}</div>`
    const cancel=$('#cancel-history'),apply=$('#seal-history'),check=$('#verify-history')
    cancel.onclick=()=>dialog.close()
    dialog.showModal()
    if(!apply) return
    check.onchange=()=>apply.disabled=!check.checked
    apply.onclick=async()=>{
      apply.disabled=check.disabled=cancel.disabled=true
      dialog.oncancel=e=>e.preventDefault()
      try{
        const book=await request({reviewed:true,months:eligible,token})
        setBook(book,current().month)
        render()
        dialog.innerHTML=`<h2 id="detailTitle">Cierre completado</h2><p>Meses cerrados · ${eligible.length}. Con avisos · ${warnings}. Bloqueados · ${report.length-eligible.length}.</p><button onclick="this.closest('dialog').close()">Aceptar</button>`
      }catch{
        dialog.querySelector('[role=status]').textContent='No se pudo verificar el cierre. Recarga y revisa el histórico.'
      }finally{
        cancel.disabled=false
        dialog.oncancel=null
      }
    }
  }catch{
    if(button.isConnected) button.textContent='Recarga para revisar los cierres'
  }finally{button.disabled=false}
}

// Diagnóstico de solo lectura. Comparte las valoraciones y saldos del panel.
function dataOverview(){
  const p=current(), list=ledger.periods.slice(0,end+1)
  const link=(i,target,label)=>`<button class="link" onclick="selectPeriod('${list[i].month}');go(${target})">${label} →</button>`
  const issues=[], bank=[], transfers=new Set()
  let valued=0,withCash=0,monthsDue=0
  const badge=state=>`<span class="quality" data-state="${state}">${state}</span>`
  const coverage=list.map((period,i)=>{
    const active=period.funds.filter(f=>!f.closed)
    const balances=balancesFor(i)
    const estimated=balances?.filter(a=>a.estimated)||[]
    const carried=period.live&&!!latestBalance(i)
    const cashLabel=!balances?'Sin saldo registrado':carried?'Saldo anterior':estimated.length?'Con interpolación':balances.length?'Registrado':'Sin cuentas'
    const issue=(text,target,label,level='Pendiente')=>(target===8?bank:issues).push([date(i),badge(level),text,link(i,target,label)])
    if(!balances||carried) issue(cashLabel,8,'Indicar saldo',carried?'Estimación':'Pendiente')
    else if(estimated.length) issue('Saldo interpolado · '+estimated.map(a=>escapeName(a.name)).join(', '),8,'Revisar saldos','Estimación')

    const groups=Object.keys(baseGroups).map(key=>{
      const funds=active.filter(f=>baseGroup(f)===key)
      if(!funds.length) return '—'
      const missing=funds.filter(f=>f.value==null)
      if(missing.length) issue('Sin valoración · '+missing.map(f=>escapeName(f.name)).join(', '),12,'Importar')
      const previous=funds.filter(f=>f.value!=null&&f.date&&f.date.slice(0,7)<period.month)
      if(previous.length) issue('Valoración de otro mes · '+previous.map(f=>escapeName(f.name)).join(', '),period.live&&key!=='metal'?0:12,period.live&&key!=='metal'?'Actualizar precios':'Importar',period.live?'Estimación':'Pendiente')
      return (funds.length-missing.length)+' de '+funds.length+(previous.length?' · Anterior':'')
    })
    for(const msg of period.issues){
      if(reviewDate(msg)||transfers.has(msg)) continue
      transfers.add(msg)
      issue(escapeName(msg),2,'Revisar traspaso','Revisar')
    }
    const priced=period.closing!=null&&!period.missing.length&&active.every(f=>f.value!=null)
    const assets=!priced?'Pendiente':period.live||period.oldest?'Estimación':period.provisional?'Provisional':'Completo'
    const wealth=!priced||!balances?'Pendiente':estimated.length||carried?'Estimación':assets
    if(!period.live){
      monthsDue++
      if(priced) valued++
      if(priced&&balances&&!estimated.length&&!carried) withCash++
    }
    return [link(i,0,date(i)),...groups,link(i,8,cashLabel),badge(assets),badge(wealth),periodState(period)]
  })
  const unclassified=new Map()
  list.forEach((period,i)=>period.funds.forEach(f=>{
    if(!f.closed&&fundClass(f)==='pendiente') unclassified.set(f.isin,[i,f.name])
  }))
  for(const [i,name] of unclassified.values()) issues.push([date(i),badge('Pendiente'),'Sin clasificar · '+escapeName(name),link(i,6,'Clasificar')])
  const active=p.funds.filter(f=>!f.closed)
  const prices=active.map(f=>{
    const days=f.date?Math.round((periodClose(p)-Date.parse(f.date))/86400000):null
    return [escapeName(f.name),localDay(f.date),days==null?'Pendiente':days+' días',escapeName(f.source||'—')]
  })
  const {growth,tir}=periodStats(windowFor('0'))
  const reasons=[]
  if(p.live) reasons.push('Mes en curso')
  if(p.oldest||active.some(f=>f.date&&f.date.slice(0,7)<p.month)) reasons.push('Precios de otro mes')
  if(p.issues.length) reasons.push(pendingTransfers(p)?'Traspasos pendientes de revisión':'Diferencias revisadas en traspasos')
  if(p.sealed===false) reasons.push('Cierre pendiente de revisión')
  if(p.provisional&&!reasons.length) reasons.push('Valoración provisional')
  const cashReason=latestBalance(end)?'Saldo anterior':accountsAt(end).some(a=>a.estimated)?'Saldo interpolado':''
  const kpi=(title,value,reason,note='Disponible',extra='')=>{
    if(value==null) return [title,badge('Pendiente'),reason]
    const why=[...reasons,extra].filter(Boolean).join(' · ')
    return [title,badge(why?(p.live?'Estimación':'Provisional'):note),why]
  }
  const risk=bookRisk(end,true)
  const indicators=[
    kpi('Valor de inversiones',p.closing,'Revisa precios y traspasos'),
    kpi('Patrimonio total',netWorth(end),hasCash(end)?'Falta la valoración de inversiones':'Falta el saldo de cuentas',
      'Disponible',cashReason),
    kpi('Beneficio desde el inicio',p.cumulative,'Falta una valoración'),
    kpi('Rentabilidad simple',p.latentRate,'Requiere posiciones valoradas con coste de adquisición'),
    kpi('Rentabilidad enlazada',growth,'Faltan tasas mensuales consecutivas','Aproximada',list.slice(0,-1).some(x=>x.provisional||x.oldest)?'Incluye meses provisionales':''),
    kpi('TIR personal',tir.rate,escapeName(tir.reason)),
    p.live?['TWR acumulada','Solo cierres','Consulta un mes anterior']:kpi('TWR acumulada',p.twr,escapeName(p.twrNote||'Revisa los cierres')),
    risk?['Riesgo patrimonial','Simulación','Escenario hipotético']:['Riesgo patrimonial',badge('Pendiente'),'Comprueba saldos, valoraciones, clasificación y efectivo en tránsito']
  ]
  const heads=['Mes','Estado','Detalle','Acción']
  return cards([['Inversiones',valued+' de '+monthsDue,'Meses con valoración'],['Patrimonio',withCash+' de '+monthsDue,'Meses valorados con saldo registrado'],
    ['Saldos por revisar',bank.length,'Incluye estimaciones'],['Activos valorados',active.filter(f=>f.value!=null).length+' de '+active.length,date(end)]])+
    `<p class="footnote">Cobertura hasta ${date(end)}. El mes en curso se excluye de los dos recuentos mensuales. Las valoraciones provisionales cuentan si tienen precio. Un guion indica que no había posiciones abiertas.</p>`+
    table('Cobertura histórica',['Mes',...Object.values(baseGroups),'Cuentas','Inversiones','Patrimonio','Cierre'],coverage.reverse(),personal?`<button class="primary" id="history-close" onclick="reviewHistory(this)">${ledger.periods.filter(x=>x.history&&!x.sealed).length===1?'Cerrar mes':'Cerrar histórico'}</button>`:'')+
    table('Antigüedad de precios · '+date(end),['Activo','Fecha','Antigüedad al corte','Fuente'],prices,link(end,1,'Ver inversiones'))+
    (bank.length?`<details class="kpi-guide"><summary>Saldos bancarios por revisar · ${bank.length}</summary>${table('Cuentas',heads,bank)}</details>`:'')+
    (issues.length?table('Incidencias de inversiones · '+issues.length,heads,issues):
      '<section><h2>Inversiones</h2><p>Sin incidencias detectadas en los datos registrados.</p></section>')+
    table('Indicadores desde el inicio · '+date(end),['Indicador','Estado','Motivo'],indicators)
}
function bookReport(){
  const p=current()
  const lines=[(personal?'Cartera privada':'Datos ficticios')+' · EUR · Ámbito local · Lote '+p.batch,
    periodState(p)+' · '+coverageLabel(p),
    'Apertura · '+amount(p.opening),'Entradas · '+amount(p.inflow),'Salidas · '+amount(p.outflow),
    'En tránsito · '+amount(p.transit),'Valor de inversiones · '+amount(p.closing),
    'Beneficio mensual · '+change(p.profit)+' · '+rateText(p.rate),'Beneficio acumulado · '+change(p.cumulative),
    'TIR anualizada local · '+signedRate(bookTir().rate),
    'TWR acumulada · '+rateText(p.twr)+' · '+p.twrNote,
    'Compras / objetivo · '+amount(p.purchases)+' / '+amount(plan.mensual),
    'Saldo en cuentas · '+amount(liquid(end)),'Patrimonio total · '+amount(netWorth(end)),
    ...p.issues.map(()=> 'Traspaso pendiente de conciliación'),
    ...(!hasCash(end)?['Saldo de cuentas sin declarar']:[]),'',
    ...p.funds.map(f=>f.name+' · '+(f.asset==='METAL'?'':f.units.replace('.',',')+' participaciones · ')+(f.closed?'Cerrado':f.value==null?'Precio pendiente':amount(f.value)+' · '+localDay(f.date)))]
  return `<section><h2>${date(end)}</h2><pre>${escapeName(lines.join('\n'))}</pre>
    <button class="primary" onclick="copyReport(this)">Copiar resumen para ChatGPT</button>
    <button onclick="exportBook('md')">Descargar Markdown</button>
    <button onclick="exportBook('csv')">Descargar CSV</button></section>`+bookAlerts()
}
function exportBook(format){
  const p=current()
  const quote=s=>'"'+(/^[\s]*[=@+\-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"'
  const csv=['mes;fondo;participaciones;fecha_vl;precio;valor_eur;beneficio_mes;beneficio_acumulado',
    ...p.funds.map(f=>[p.month,quote(f.name),f.asset==='METAL'?'':f.units,f.date,f.asset==='METAL'?'':f.price,f.value,f.profit,f.gain].join(';'))]
  const text=format==='csv'?csv.join('\r\n'):'# '+date(end)+'\n\n'+$('pre').textContent.replace(/[\\\x60*_[\]<>]/g,'\\$&').replaceAll('\n','  \n')
  const link=document.createElement('a')
  link.download=periodState(p)+'-'+p.month+'-lote-'+p.batch+'.'+format
  link.href=URL.createObjectURL(new Blob([text],{type:format==='csv'?'text/csv':'text/markdown'}))
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
const bookViews=[bookHome,bookInvestments,bookMovements,bookReport,bookWealth,comparison,bookAllocation,bookRiskPage,bookAccounts,bookPlan,bookPerformance,bookCalendar,importPage]

const groupButton=`<button onclick="editLabels('groups')">Editar grupos</button>`
function valuationControls(){
  const p=current()
  if(!p.live&&!p.history) return ''
  const note=p.live?'Último movimiento · '+localDay(p.lastMove)+' · '+quoteDates(p):
    p.sealed?'Fotografía guardada · '+quoteDates(p):'Histórico · '+quoteDates(p)
  const action=p.live?(p.funds.some(f=>!f.closed&&f.asset!=='METAL')?'<button onclick="reviewValuation(true)">Actualizar precios</button>':'<small>Actualiza la cartera gestionada por CSV</small>'):
    p.sealed?'':'<button onclick="reviewValuation(false)">Cerrar mes</button>'
  return `<div class="valuation"><span>${note}</span><div class="row">${page===1?groupButton:''}${action}</div></div>`
}

let proposedPrices=''
function reviewValuation(refresh){
  const p=current(), dialog=$('dialog')
  const active=p.funds.filter(f=>!f.closed&&(!refresh||f.asset!=='METAL'))
  const listPrices=items=>items.map(f=>`<li>${escapeName(f.name)} · ${localDay(f.date)} · ${f.price?f.price.replace('.',',')+' €':'Pendiente'} · ${escapeName(f.source||'')}</li>`).join('')
  const saldos=accountsAt(end).some(a=>a.estimated)?null:manualBalance(end)??(ledger.balances.has(p.month)?{revision:0}:null)
  const title=refresh?'Actualizar precios':'Cerrar '+date(end).toLowerCase()
  const ready=!refresh&&saldos&&p.closing!=null&&!p.missing.length
  const info=refresh?'Importa antes los movimientos. Se consultarán los fondos por ISIN en Finect y los cotizados por símbolo y mercado en Yahoo Finance, con Financial Times como alternativa. Solo se actualiza la vista Actual. Las carteras gestionadas requieren el informe de tu entidad por CSV.':
    'Revisa las operaciones, el cierre de cada activo y los saldos reales. Para cotizados y carteras gestionadas usa CSV. Si corriges estos datos, tendrás que revisar el cierre.'
  dialog.innerHTML=`<h2 id="detailTitle">${title}</h2><p>${info}</p>
    <p>${refresh?'Último movimiento · '+localDay(p.lastMove):p.moves.length+' movimientos · Saldos '+amount(liquid(end))}</p>
    ${refresh?'':`<p>Resultado mensual ${change(p.profit)} · Patrimonio ${amount(netWorth(end))}</p>${closingNotices(p.month)}`}
    <ul class="quote-list">${listPrices(active)}</ul>
    ${!refresh&&p.issues.length?'<p>Hay traspasos pendientes. Los indicadores afectados seguirán siendo provisionales.</p>':''}
    ${!refresh&&!saldos?'<button class="link" id="balance-link">Indicar saldo de cuentas →</button>':''}
    ${!refresh&&p.missing.length?'<p>Faltan precios de este mes. Puedes consultarlos o importar el CSV de cierre.</p><button id="fetch-month">Buscar precios del mes</button>':''}
    ${ready?'<label><input id="verify-month" type="checkbox"> Confirmo que los movimientos, los precios y los saldos corresponden al cierre del mes.</label>':''}
    <p role="status"></p><div class="row"><button id="dismiss">Cancelar</button>
    ${refresh||ready?'<button class="primary" id="apply-valuation">'+(refresh?'Consultar precios':'Confirmar cierre')+'</button>':''}</div>`
  dialog.querySelector('#dismiss').onclick=()=>dialog.close()
  if(!refresh&&!saldos) dialog.querySelector('#balance-link').onclick=()=>{dialog.close();go(8)}
  if(ready){
    $('#apply-valuation').disabled=true
    $('#verify-month').onchange=e=>$('#apply-valuation').disabled=!e.target.checked
  }
  const action=$('#apply-valuation')||$('#fetch-month')
  if(action) action.onclick=async()=>{
    const notice=dialog.querySelector('[role=status]')
    const query=!ready
    action.disabled=true
    notice.className=''
    notice.textContent=query?'Consultando precios…':'Guardando cierre…'
    try{
      const payload={revision:ledger.revision,action:query?'quotes':'seal'}
      if(!refresh) payload.month=p.month
      if(ready) Object.assign(payload,{accountRevision:saldos.revision,reviewed:true})
      const res=await fetch('api/fondos',{method:'POST',headers:{'Content-Type':'application/json','X-Demo':'1'},body:JSON.stringify(payload)})
      if(!res.ok) throw Error()
      const book=await res.json()
      if(!dialog.open||!dialog.contains(action)||current()!==p) return
      const {received,total,failures={}}=book.refreshed||{}
      const problems=Object.entries(failures).map(([isin,reason])=>[active.find(f=>f.isin===isin)?.name||isin,reason])
      const details=problems.length===total&&new Set(Object.values(failures)).size===1?problems[0][1]:problems.map(([name,reason])=>name+' · '+reason).join('\n')
      if(query&&received<total) notice.className=received?'csv-note':'negative'
      if(query&&!refresh){
        const rows=book.candidates.filter(q=>p.missing.includes(q.isin)&&p.moves.every(r=>r.isin!==q.isin||r.fecha_operacion<=q.fecha_vl))
        if(!rows.length){
          notice.textContent='Sin precios válidos para este mes. Importa los VL de cierre en Importar CSV → Opciones avanzadas → Precios.'+(details?'\n'+details:'')
          return
        }
        proposedPrices=['fecha_vl;isin;precio;divisa;tipo;fuente',...rows.map(q=>[q.fecha_vl,q.isin,q.precio,'EUR','VL','Finect'].join(';'))].join('\n')
        dialog.close()
        go(12)
        return
      }
      setBook(book,p.month)
      render()
      if(!refresh){dialog.close();$('#statusLine').textContent+=' · Cierre completado · '+date(end);return}
      notice.textContent=received+' de '+total+' respuestas válidas. Se conserva el último precio conocido de cada activo.'+(details?'\n'+details:'')
      dialog.querySelector('ul').innerHTML=listPrices(current().funds.filter(f=>!f.closed&&f.asset!=='METAL'))
      action.hidden=true
      $('#dismiss').textContent='Volver'
    }catch{
      notice.className='negative'
      notice.textContent='No se ha podido confirmar la operación. Recarga para comprobar los datos.'
    }finally{action.disabled=false}
  }
  dialog.showModal()
}

// La organización visual es independiente del tipo financiero y de los movimientos.
const layoutKey=()=>personal?'layout':'trial-layout'
const classKey=f=>(f.asset==='METAL'?'metal/':'class/')+f.isin
function portfolioLayout(){
  return store[layoutKey()]?.data??{
    groups:{...baseGroups},owners:{},
    categories:{fija:'Renta fija',variable:'Renta variable',oro:'Oro',cripto:'Criptoactivos',cash:'Ahorros líquidos'}
  }
}
function setupGroups(){
  const {groups,categories}=portfolioLayout()
  for(const [key,name] of Object.entries(groups)) assetGroups[key]=escapeName(name)
  Object.assign(allocationOptions,assetGroups,{cash:escapeName(categories.cash)})
  allocationGroups.clear()
  Object.keys(allocationOptions).forEach(key=>allocationGroups.add(key))
}
function editLabels(field){
  const layout=structuredClone(portfolioLayout())
  const labels=layout[field], groups=field==='groups'
  const dialog=$('dialog')
  dialog.innerHTML=`<form>
    <div class="row"><h2 id="detailTitle">${groups?'Grupos de inversión':'Categorías de distribución'}</h2>
    <button type="button" onclick="this.closest('dialog').close()">Cerrar</button></div>
    <p>${groups?'Asigna cada activo a un grupo. Se aplica a todos los meses.':'Las categorías nuevas no tienen una caída simulada. Si las usas, la puntuación de riesgo quedará pendiente.'}</p>
    ${Object.entries(labels).map(([k,v])=>`<label class="row">${escapeName(v)}<input name="${k}" maxlength="40" required value="${escapeName(v)}"></label>`).join('')}
    <label class="row">${groups?'Nuevo grupo':'Nueva categoría'}<input name="addition" maxlength="40"></label>
    ${groups?current().funds.map((f,i)=>`<label class="row">${escapeName(f.name)}
      <select name="owner${i}">${Object.entries(labels).map(([k,v])=>`<option value="${k}" ${groupOf(f)===k?'selected':''}>${escapeName(v)}</option>`).join('')}
      <option value="new">Nuevo grupo</option></select></label>`).join(''):''}
    <p role="alert"></p><button class="primary">Guardar</button></form>`
  const form=dialog.querySelector('form')
  form.onsubmit=async e=>{
    e.preventDefault()
    const values=new FormData(form),error=form.querySelector('[role=alert]')
    const next=Object.fromEntries(Object.keys(labels).map(k=>[k,values.get(k).trim()]))
    const addition=values.get('addition').trim(),id='custom'+Date.now()
    if(addition) next[id]=addition
    const names=Object.values(next).map(n=>n.toLowerCase())
    if(names.includes('')||names.length!==new Set(names).size||names.length>50){
      error.textContent='Usa hasta 50 nombres distintos, sin dejar campos vacíos.'
      return
    }
    const owners={...layout.owners}
    if(groups) for(const [i,f] of current().funds.entries()){
      const choice=values.get('owner'+i)
      if(choice==='new'&&!addition){error.textContent='Indica el nombre del grupo nuevo.';return}
      owners[f.isin]=choice==='new'?id:choice
    }
    if(await persistDemo(layoutKey(),{...layout,owners,[field]:next})){
      setupGroups()
      dialog.close()
      render()
    }
  }
  dialog.showModal()
}
function splitAsset(i){
  const f=current().funds[i],saved=fundClass(f),dialog=$('dialog')
  const weights=typeof saved==='object'?saved:{[saved]:10000}
  dialog.innerHTML=`<form><h2 id="detailTitle">Reparto de ${escapeName(f.name)}</h2>
    <p>Indica porcentajes que sumen el 100 %. Se aplicarán a todos los meses.</p>
    ${Object.entries(portfolioLayout().categories).filter(([k])=>k!=='cash').map(([k,v])=>
      `<label class="row">${escapeName(v)} (%)<input type="number" name="${k}" min="0" max="100" step="0.01" value="${(weights[k]||0)/100}"></label>`).join('')}
    <p role="alert"></p><button type="button" onclick="this.closest('dialog').close()">Cancelar</button>
    <button class="primary">Guardar reparto</button></form>`
  const form=dialog.querySelector('form')
  form.onsubmit=async e=>{
    e.preventDefault()
    const parts=Object.fromEntries([...new FormData(form)].filter(([,v])=>+v>0).map(([k,v])=>[k,Math.round(v*100)]))
    if(Object.values(parts).reduce((s,n)=>s+n,0)!==10000){
      form.querySelector('[role=alert]').textContent='El reparto debe sumar el 100 %.'
      return
    }
    if(await persistDemo(classKey(f),parts)){dialog.close();render()}
  }
  dialog.showModal()
}
