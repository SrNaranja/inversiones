const accountTypes = ['Corriente','Ahorro']
const escapeName = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const axisMoney = n => new Intl.NumberFormat('es-ES',{notation:'compact',maximumFractionDigits:1}).format(n)+' €'
function accountsAt(t){
  if(ledger) return balancesFor(t)??[]
  return store['accounts/'+t]?.data??demoAccounts(t)
}
function accountCoverage(t){
  const n=accountsAt(t).length
  return assets.length+' posiciones y '+n+(n===1?' cuenta':' cuentas')
}
function accountChange(a,t){
  const previous=accountsAt(t-1).find(item=>item.id===a.id)
  return previous?signed((a.cents-previous.cents)/100):'—'
}
const classes = [
  {label:'Renta fija',color:'#5276ab',shock:5},
  {label:'Renta variable',color:'#992950',shock:25},
  {label:'Ahorros líquidos',color:'#257d73',shock:0}
]
function allocationAt(t){
  const parts=[0,0,Math.round(cash(t)*100)]
  for(const p of snapshots[t]){
    const i=['fija','variable'].indexOf(p.assetClass)
    if(i===-1) return null
    parts[i]+=Math.round(p.value*100)
  }
  const total=parts.reduce((a,b)=>a+b,0)
  return classes.map((item,i)=>({...item,amount:parts[i]/100,weight:100*parts[i]/total}))
}
function classNameTag(item){
  return `<span class="name"><span class="dot" style="background:${item.color}"></span>${item.label}</span>`
}
function allocationPage(){
  const parts=allocationAt(end)
  if(!parts) return '<section>Falta clasificar alguna posición.</section>'
  const gradient=allocationGradient(parts)
  const months=Array.from({length:12},(_,i)=>end-11+i)
  const rows=snapshots[end].map(p=>[p.name, classNameTag(parts[p.assetClass==='fija'?0:1]),money(p.value),pct(p.value/wealth(end)*100)])
  for(const a of accountsAt(end)) rows.push([escapeName(a.name),classNameTag(parts[2]),money(a.cents/100),pct(a.cents/wealth(end))])
  return `<div class="wealth-duo">
    <section><div class="row"><h2>Reparto financiero</h2><button class="link" onclick="go(7)">Ver riesgo →</button></div>
      <div class="mix"><div class="mix-ring" style="background:conic-gradient(${gradient})">
        <div><small>Total</small><b>${money(wealth(end))}</b></div></div>
      <div class="mix-list">${parts.map(p=>`<div><div class="row">${classNameTag(p)}<b>${pct(p.weight)}</b></div>
        <small>${money(p.amount)}</small></div>`).join('')}</div></div>
    </section>
    <section><div class="row"><h2>Evolución del reparto</h2><small>12 meses</small></div>
      <div class="mix-history">${months.map(t=>`<button class="month-stack" data-month="${t}"
          onfocus="showAllocation(${t})" onpointerenter="showAllocation(${t})" onclick="showAllocation(${t})"
          aria-label="${date(t)} · ${allocationAt(t).map(p=>p.label+' '+pct(p.weight)).join(', ')}">
          <span>${allocationAt(t).map(p=>`<i style="background:${p.color};height:${p.weight}%"></i>`).join('')}</span>
          ${date(t).slice(0,3)}</button>`).join('')}</div>
      <div id="mix-readout" aria-live="polite">${allocationLabel(end)}</div>
    </section></div>
    <div class="breakdown">${table('Desglose por activo',['Posición o cuenta','Clase','Importe','Peso'],rows,
      '<button class="link" onclick="go(8)">Editar saldos →</button>')}</div>
    <p class="footnote">Clasificación ficticia. Brisa se considera renta fija. Las demás inversiones, incluida Metal, se consideran renta variable. Metal se cuenta una sola vez.</p>`
}
function allocationLabel(t){
  return '<b>'+date(t)+'</b>'+allocationAt(t).map(p=>`<span><i class="dot" style="background:${p.color}"></i>${pct(p.weight)}</span>`).join('')
}
function showAllocation(t){
  $('#mix-readout').innerHTML=allocationLabel(t)
  document.querySelectorAll('.month-stack').forEach(b=>b.classList.toggle('picked',+b.dataset.month===t))
}
const riskLevels=['Bajo','Moderado','Medio','Elevado','Alto']
function riskAt(t,includeCash){
  if(ledger) return bookRisk(t,includeCash)
  const parts=allocationAt(t)
  if(!parts) return null
  const base=includeCash?wealth(t):values[t]
  if(base<=0) return null
  const loss=parts.reduce((s,p)=>s+Math.round(p.amount*100)*p.shock,0)/10000
  const percent=100*loss/base
  const score=1+[5,10,15,20].filter(threshold=>percent>threshold+1e-10).length
  return {loss,base,percent,score}
}
function scoreCard(inc){
  const {score,percent,base,loss}=riskAt(end,inc)
  return `<section class="risk-card"><div class="row"><h2>${inc?'Inversiones y cuentas':'Solo inversiones'}</h2><small>${money(base)}</small></div>
    <div class="risk-grade"><strong>${score}<small> / 5</small></strong><b>${riskLevels[score-1]}</b></div>
    <div class="risk-scale">${riskLevels.map((level,k)=>`<div class="${score===k+1?'chosen':''}"><i></i>${level}</div>`).join('')}</div>
    <div class="row risk-loss"><span>Caída simulada</span><b>−${pct(percent)} · −${money(loss)}</b></div>
    <div class="row"><span>${inc?'Patrimonio':'Inversiones'} tras la caída</span><b>${money(base-Math.round(loss*100)/100)}</b></div>
  </section>`
}
function riskPage(){
  const parts=allocationAt(end)
  if(!parts) return '<section>Sin puntuación. Falta clasificar alguna posición.</section>'
  const total=riskAt(end,true),portfolio=riskAt(end,false)
  const rows=parts.map(p=>[classNameTag(p),money(p.amount),p.shock?'−'+p.shock+' %':'0 %',money(-p.amount*p.shock/100||0)])
  return `<div class="row risk-heading"><h2>Riesgo estimado</h2><span class="demo">Escala propia · Simulación</span></div>
    <div class="wealth-duo">${scoreCard(true)}${scoreCard(false)}</div>
    <section class="risk-summary">Con ${money(cash(end))} en cuentas, la caída sobre el patrimonio financiero sería del <b>${pct(total.percent)}</b>, frente al <b>${pct(portfolio.percent)}</b> sobre las inversiones. La pérdida en euros sería la misma.</section>
    <div class="stress">${table('Escenario de caída',['Clase','Importe','Variación','Impacto'],rows,
    '<button class="link" onclick="go(6)">Ver reparto →</button>')}</div>
    <section class="method-risk"><h2>Cómo se obtiene la nota</h2>
      <p>Simulamos una caída del 25 % en renta variable y del 5 % en renta fija. Mantenemos el saldo de las cuentas. Dividimos la pérdida conjunta entre el total de cada bloque.</p>
      <p>Los niveles 1, 2, 3 y 4 llegan hasta el 5 %, 10 %, 15 % y 20 % de caída respectivamente. El nivel 5 supera el 20 %.</p>
      <small>Indicador ilustrativo de exposición. No es una calificación oficial ni una predicción. No mide la probabilidad de pérdidas, la concentración, el riesgo de crédito o las divisas.</small>
    </section>`
}
function accountPage(){
  const records=accountsAt(end)
  const subtotals=accountTypes.map(type=>records.filter(a=>a.type===type).reduce((s,a)=>s+a.cents,0)/100)
  const summary=metrics([
    ['Ahorros líquidos',money(cash(end)),pct(100*cash(end)/wealth(end))+' del total financiero'],
    ['Cuentas corrientes',money(subtotals[0]),'Saldo disponible'],
    ['Cuentas de ahorro',money(subtotals[1]),'Saldo disponible']
  ],'wealth')
  return summary+accountEditor(records)
}
function accountEditor(records){
  return `<section class="account-editor">
    <div class="row"><h2>Saldos de ${date(end).toLowerCase()}</h2>
      <button class="primary" onclick="editAccount()">+ Añadir cuenta</button></div>
    <p>${personal?'Usa alias sin información bancaria.':'Usa solo datos ficticios.'} Cada saldo corresponde al mes seleccionado. ${storeLabel}</p>
    ${ledger&&!hasCash(end)?'<button id="zero-cash" onclick="zeroCash()">Confirmar saldo total de 0 €</button>':''}
    <div id="account-status" role="status"></div>
    ${records.map(a=>`<div class="account-item">
      <div><b>${escapeName(a.name)}</b><small>${a.type}${a.estimated?' · Estimado por interpolación':''}</small></div>
      <div><b>${money(a.cents/100)}</b><small>Cambio mensual · ${accountChange(a,end)}</small></div>
      <button onclick="editAccount(${a.id})" aria-label="Editar saldo de ${escapeName(a.name)}">Editar</button>
    </div>`).join('')||'<p>Sin cuentas en este cierre. Puedes añadir una cuenta.</p>'}
    <div class="row account-links"><button class="link" onclick="go(6)">Ver reparto →</button>
      <button class="link" onclick="go(7)">Ver riesgo →</button></div>
  </section>`
}
function parseBalance(text){
  // Admitir 1.234,56 o 1234.56 sin perder los céntimos al sumar.
  let s=text.trim()
  if(/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) s=s.replaceAll('.','')
  if(!/^\d{1,8}([.,]\d{1,2})?$/.test(s)) return null
  const [whole,fraction='']=s.split(/[.,]/)
  return Number(whole)*100+Number(fraction.padEnd(2,'0'))
}
async function saveAccounts(records,message){
  const dialog=$('dialog')
  const buttons=dialog.querySelectorAll('button')
  buttons.forEach(b=>b.disabled=true)
  dialog.oncancel=e=>e.preventDefault()
  records=records.filter(a=>!a.estimated)
  const ok=await persistDemo(ledger?liquidKey(end):'accounts/'+end,records)
  buttons.forEach(b=>b.disabled=false)
  dialog.oncancel=null
  if(!ok) return
  $('dialog').close()
  render()
  $('#account-status').textContent=message
}
function editAccount(id){
  const dialog=$('dialog')
  const records=accountsAt(end)
  const current=records.find(a=>a.id===id)
  const title=current?'Editar saldo':'Añadir cuenta'
  dialog.innerHTML=`<form id="account-form" autocomplete="off">
    <div class="row"><h2 id="detailTitle">${title}</h2><button type="button" aria-label="Cerrar" onclick="this.closest('dialog').close()">✕</button></div>
    <p>${date(end)} · ${personal?'Cartera privada':'Solo datos ficticios'}</p>
    <label>Alias de cuenta<input name="alias" maxlength="32" required placeholder="Cuenta de ejemplo"></label>
    <label>Tipo de cuenta<select name="kind">${accountTypes.map(type=>`<option>${type}</option>`).join('')}</select></label>
    <label>Saldo al cierre (€)<input name="amount" inputmode="decimal" placeholder="0,00" required maxlength="14"></label>
    <small>Este saldo solo afecta al cierre seleccionado. No introduzcas números de cuenta ni datos reales.</small>
    <div role="alert"></div>
    <div class="row">${current?'<button type="button" class="link" id="remove-account">Quitar del mes</button>':''}
    <button class="primary" type="submit">Guardar saldo</button></div>
  </form>`
  const form=$('#account-form')
  const {alias,kind,amount}=form.elements
  if(current){
    alias.value=current.name
    kind.value=current.type
    amount.value=(current.cents/100).toFixed(2).replace('.',',')
    $('#remove-account').onclick=()=>{
      dialog.innerHTML=`<h2 id="detailTitle">¿Quitar esta cuenta de ${date(end).toLowerCase()}?</h2>
        <p>Se descontarán ${money(current.cents/100)} del líquido de este mes.</p><div role="alert"></div>
        <div class="row"><button onclick="this.closest('dialog').close()">Cancelar</button>
        <button class="primary" id="confirm-remove">Quitar</button></div>`
      $('#confirm-remove').onclick=()=>saveAccounts(records.filter(a=>a.id!==id),'Cuenta retirada de este cierre.')
      $('#confirm-remove').focus()
    }
  }
  form.onsubmit=e=>{
    e.preventDefault()
    const name=alias.value.trim()
    const cents=parseBalance(amount.value)
    const error=form.querySelector('[role=alert]')
    error.textContent=''
    if(!name||/\d{6}/.test(name)){
      error.textContent='Usa un alias sin números largos.'
      return alias.focus()
    }
    if(records.some(a=>a.id!==id && a.name.toLowerCase()===name.toLowerCase())){
      error.textContent='Ya hay una cuenta con ese alias en este mes.'
      return alias.focus()
    }
    if(cents===null){
      error.textContent='Introduce un saldo entre 0 y 99.999.999,99 €, con dos decimales como máximo.'
      return amount.focus()
    }
    const next={id:current?.estimated?Date.now():id??Date.now(),name,type:kind.value,cents}
    saveAccounts(current?records.map(a=>a.id===id?next:a):[...records,next],'Saldo guardado para '+date(end).toLowerCase()+'.')
  }
  dialog.showModal()
  if(current) amount.select()
}

function allocationGradient(parts){
  let stop=0
  return parts.map(p=>{
    const from=stop
    stop+=p.weight
    return `${p.color} ${from}% ${stop}%`
  }).join(',')
}
