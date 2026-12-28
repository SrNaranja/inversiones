const connected=document.documentElement.dataset.store==='sqlite'
const demoKey='inversiones.modoDemo'
function demoActive(){
  try{return sessionStorage.getItem(demoKey)==='3'}
  catch{return false}
}
const tour=connected&&(demoActive()||new URLSearchParams(location.search).get('ejemplo')==='3')

const personal=!tour&&document.documentElement.dataset.mode==='private'

function switchMode(showDemo,route='resumen'){
  const url=new URL(location.href)
  if(showDemo) url.searchParams.set('ejemplo','3')
  else url.searchParams.delete('ejemplo')
  url.hash=route
  document.body.hidden=true
  try{
    if(showDemo) sessionStorage.setItem(demoKey,'3')
    else sessionStorage.removeItem(demoKey)
  }catch{} // El parámetro mantiene la demo si se bloquea el almacenamiento.
  history.replaceState(null,'',url)
  location.reload()
}

function exitDemo(route){
  const dialog=$('dialog')
  dialog.innerHTML=`<h2 id="detailTitle">¿Mostrar mis datos guardados?</h2>
    <p>Al salir de la demo se mostrarán tus cifras y se descartarán los cambios de prueba.</p>
    <div class="row"><button autofocus>Cancelar</button><button class="primary">Mostrar mis datos</button></div>`
  dialog.querySelector('button').onclick=()=>dialog.close()
  dialog.querySelector('.primary').onclick=()=>switchMode(false,route)
  dialog.showModal()
}

function modeControls(){
  $('.demo').innerHTML=tour
    ? '<b>Demo · 3 años</b><button id="mode">Salir de demo</button>'
    : '<button id="mode">Ver demo</button><button id="import-now" class="primary" onclick="go(12)">Importar CSV</button>'
  $('#mode').onclick=()=>tour?exitDemo('resumen'):switchMode(true)
  if(tour){
    try{sessionStorage.setItem(demoKey,'3')}catch{}
  }
  // Evitar que Atrás restaure una cartera visible durante la demostración.
  window.addEventListener('pagehide',()=>{document.body.hidden=true})
  window.addEventListener('pageshow',event=>{
    if(event.persisted && !tour && demoActive()) location.reload()
    else document.body.hidden=false
  })
}
const sessionKey='inversiones.ajustes.demo.v2'
let loadedDemo=false,store={},plan={...planDemo}
const storeLabel=tour?'Prueba temporal. Los cambios se descartan al recargar.':connected?'Cambios guardados en SQLite.':'Cambios temporales en esta pestaña.'
async function loadDemo(){
  try{
    if(connected) modeControls()
    if(tour){
      const res=await fetch('api/ejemplo',{cache:'no-store'})
      if(!res.ok) throw new Error()
      setBook(await res.json())
    }else if(connected){
      const res=await fetch('api/demo',{cache:'no-store'})
      if(!res.ok) throw new Error()
      store=await res.json()
      const funds=await fetch('api/fondos',{cache:'no-store'})
      if(!funds.ok) throw new Error()
      setBook(await funds.json())
    }else{
      store=JSON.parse(sessionStorage.getItem(sessionKey)||'{}')
    }
    plan=store.plan?.data??{...planDemo}
    comparisonState.benchmark=plan.indice
    loadedDemo=true
    render()
  }catch{
    loadedDemo=false
    $('#content').textContent='No se pudieron leer los datos. Revisa la conexión y la copia antes de continuar.'
    $('.date select').disabled=true
    $('nav').replaceChildren()
  }
}
async function persistDemo(key,data){
  const revision=store[key]?.revision||0
  try{
    if(connected&&!tour){
      const res=await fetch('api/demo',{method:'POST',headers:{'Content-Type':'application/json','X-Demo':'1'},
        body:JSON.stringify({key,data,revision})})
      if(!res.ok) throw new Error(res.status)
    }
    const next={...store,[key]:{data,revision:revision+1}}
    if(!connected) sessionStorage.setItem(sessionKey,JSON.stringify(next))
    store=next
    if(personal&&ledger&&key===liquidKey(end)&&current().sealed){
      current().sealed=false
      $('.date select').selectedOptions[0].textContent=date(end)+' · Revisar cierre'
    }
    return true
  }catch(err){
    const target=$('dialog[open] [role=alert]')||$('#content [role=alert]')||$('#storage-error')
    target.textContent=err.message==='409'?'Este cierre ha cambiado en otra pestaña. Recarga antes de editar.':'No se pudo guardar. Revisa los datos y la conexión.'
    return false
  }
}
function summaryButton(label,value,note,handler,css=''){
  return `<button class="quick-link" onclick="${handler}"><small>${label}</small>
    <b class="${css}">${value}</b><small>${note}</small></button>`
}
function compareYear(){
  Object.assign(comparisonState,{months:12,benchmark:plan.indice,base:0})
  visibleLines.fill(true)
  go(5)
}
function alerts(k){
  const items=[]
  const drift=k.desvio?.find(p=>Math.abs(p.distancia)>=5)
  if(!k.desvio || snapshots[end].some(p=>!Number.isFinite(p.value))) items.push([1,'Revisa las valoraciones de este cierre'])
  if(drift) items.push([9,drift.label+' · '+pointsLabel(drift.distancia)+' del objetivo'])
  if(k.pendiente>0) items.push([9,'Faltan '+money(k.pendiente)+' para la cobertura objetivo'])
  if(plan.mensual>contribution) items.push([9,'Pendiente de aportar · '+money(plan.mensual-contribution)])
  return items.length?`<aside class="alerts" aria-label="Avisos">${items.map(([i,msg])=>`<button onclick="go(${i})">${msg} →</button>`).join('')}</aside>`:''
}
function mixSummary(){
  const parts=allocationAt(end)
  if(!parts) return '<section>Falta clasificar alguna posición.</section>'
  return `<section class="summary-mix"><div class="row"><h2>Distribución</h2><button class="link" onclick="go(6)">Ver detalle →</button></div>
    <div class="summary-donut" style="background:conic-gradient(${allocationGradient(parts)})">
      <button onclick="go(6)" aria-label="Ver distribución del patrimonio"><strong>${pct(parts[1].weight)}</strong><small>Renta variable</small></button>
    </div><div>${[1,0,2].map(i=>`<button class="allocation row" onclick="go(${i===2?8:6})">${classNameTag(parts[i])}<b>${pct(parts[i].weight)}</b></button>`).join('')}</div>
    </section>`
}
function homePage(){
  const k=calcularIndicadores(end,plan), risk=riskAt(end,true)
  const total=wealth(end),gain=values[end]-cap(end),diff=total-wealth(end-1)
  const compare=k.diferencia===null?'—':pointsLabel(k.diferencia)
  return `<div class="dashboard">
    <section class="quick wealth">
      ${summaryButton('Patrimonio total',money(total),signed(diff)+' este mes','go(4)')}
      ${summaryButton(dot(0)+' Inversiones',money(values[end]),pct(values[end]*100/total)+' del total','go(1)')}
      ${summaryButton(dot(2)+' Líquido en cuentas',money(cash(end)),pct(cash(end)*100/total)+' del total','go(8)')}
    </section>
    <section class="quick performance">
      ${summaryButton('Beneficio acumulado',signed(gain),'Desde el inicio','go(10)',tone(gain))}
      ${summaryButton('Rentabilidad · 12 meses',signedRate(k.doce),'Bruta estimada','go(10)',tone(k.doce))}
      ${summaryButton('TIR personal',signedRate(k.tir),'Anualizada desde el inicio','go(10)',tone(k.tir))}
      ${summaryButton('Frente al índice · 12M',compare,benchmarks[plan.indice][0],'compareYear()',tone(k.diferencia))}
    </section>
    <div class="quick-charts">${evolution()}${mixSummary()}</div>
    <section class="quick health">
      ${summaryButton('Riesgo patrimonial',risk?risk.score+' / 5 · '+riskLevels[risk.score-1]:'—','Escala simulada','go(7)')}
      ${summaryButton('Cobertura',k.cobertura==null?'—':numberES(k.cobertura)+' meses','Objetivo · '+plan.meses+' meses','go(9)')}
      ${summaryButton('Plan mensual',money(contribution)+' / '+money(plan.mensual),k.cumplimiento==null?'Sin objetivo':pct(k.cumplimiento)+' aportado','go(9)')}
    </section>${alerts(k)}</div>`
}
