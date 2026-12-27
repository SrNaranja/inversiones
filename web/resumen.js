const connected=document.documentElement.dataset.store==='sqlite'
const sessionKey='inversiones.ajustes.demo.v2'
let loadedDemo=false,store={},plan={...planDemo}
const storeLabel=connected?'Cambios guardados en SQLite.':'Cambios temporales en esta pestaña.'
async function loadDemo(){
  try{
    if(connected){
      const res=await fetch('api/demo',{cache:'no-store'})
      if(!res.ok) throw new Error()
      store=await res.json()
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
    if(connected){
      const res=await fetch('api/demo',{method:'POST',headers:{'Content-Type':'application/json','X-Demo':'1'},
        body:JSON.stringify({key,data,revision})})
      if(!res.ok) throw new Error(res.status)
    }
    const next={...store,[key]:{data,revision:revision+1}}
    if(!connected) sessionStorage.setItem(sessionKey,JSON.stringify(next))
    store=next
    return true
  }catch(err){
    const target=$('dialog[open] [role=alert]')||$('#content [role=alert]')||$('#storage-error')
    target.textContent=err.message==='409'?'Este cierre ha cambiado en otra pestaña. Recarga antes de editar.':'No se pudo guardar. Revisa los datos y la conexión.'
    return false
  }
}
function homePage(){
  const k=calcularIndicadores(end,plan)
  const {headline,groups,bank}=financialOverview()
  return `${headline}<div class="row section-title"><h2>Rentabilidad de las inversiones</h2>
    <button class="link" onclick="comparisonState.benchmark=plan.indice;go(5)">Comparar →</button></div>${returnStrip(k)}
    <div class="grid">${evolution()}${monthly()}${distribution()}</div>
    ${positions()}
    <div class="wealth-grid summary-tables">${groups}${bank}</div>
    ${kpiDetail(k)}${deviationTable(k)}
    <div class="row section-title"><h2>Riesgo financiero</h2><button class="link" onclick="go(7)">Ver escenario →</button></div>
    <div class="wealth-duo">${scoreCard(true)}${scoreCard(false)}</div>`
}
