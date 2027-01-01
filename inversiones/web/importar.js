// Esta pantalla nunca modifica las series simuladas del panel.
function importPage(){
  if(tour) return '<section><h2>Ejemplo temporal de tres años</h2><p>El histórico guardado está separado de esta prueba.</p><button class="link" id="exit-import">Salir del ejemplo e importar un CSV →</button></section>'
  return connected ? '<div id="imports" aria-busy="true">Leyendo los lotes…</div>'
    : '<section>Para importar ejemplos abre la aplicación con el servidor Python y SQLite.</section>'
}

async function startImports(){
  if(tour){
    $('#exit-import').onclick=()=>exitDemo('importar')
    return
  }
  const root=$('#imports')
  if(!root) return
  const find=s=>root.querySelector(s)
  const labels={mov:'Movimientos',vl:'Precios',fiscal:'Fotografía fiscal'}
  const status={new:'Nueva',duplicate:'Duplicada',error:'Error',correction:'Corrección'}
  const eur=v=>v==null?'—':money(Number(v))
  const fmt=v=>v==null?'—':v.replace('.',',')
  const esc=escapeName
  const name=m=>months[Number(m.slice(5))-1]+' '+m.slice(0,4)
  const short=d=>d?d.split('-').reverse().join('/'):'—'
  const grid=(headers,rows)=>`<div class="scroll"><table><thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(row=>`<tr>${row.map(v=>`<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
  const note=text=>`<div class="csv-note">${esc(text)}</div>`
  const card=(label,value)=>`<div><small>${label}</small><b>${value}</b></div>`
  let book, draft, pending, busy=false
  async function request(data){
    const res=await fetch('api/fondos',data?{method:'POST',headers:{'Content-Type':'application/json','X-Demo':'1'},body:JSON.stringify(data)}:{cache:'no-store'})
    if(!res.ok) throw Error(res.status===409?'Hay cambios en otra pestaña. Recarga antes de continuar.':'No se pudo completar la operación. Revisa el formato, la conexión y los lotes guardados.')
    return res.json()
  }
  function editor(k,caption){
    return `<div class="csv-source"><div class="row"><label for="csv-${k}"><b>${labels[k]}</b></label>
      <button data-upload="${k}">Elegir CSV</button><input hidden type="file" accept=".csv" id="file-${k}"></div>
      <textarea id="csv-${k}" spellcheck="false" autocomplete="off" placeholder="${caption}"></textarea></div>`
  }
  const dotFile='MyInvestor-2024-03.csv'
  const operation={COMPRA:'Compra',VENTA:'Venta',TRASPASO_ENTRADA:'Entrada por traspaso',
    TRASPASO_SALIDA:'Salida por traspaso',DIVIDENDO:'Dividendo',COMISION:'Comisión'}
  function monthlyEditor(){
    return `<div id="monthly">
      <div id="drop-zone">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M12 16V3m-5 5 5-5 5 5M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4"/>
        </svg>
        <h2>${personal?'Arrastra aquí tu CSV':'Arrastra aquí el archivo mensual'}</h2>
        <small>${personal?'Movimientos, precios y saldos bancarios':'Un CSV de operaciones y cierres'} · Hasta 1 MB</small>
        <input hidden type="file" id="monthly-file" accept=".csv,text/csv">
        <div><button class="primary" id="choose">Elegir archivo</button>
        ${personal?'':'<button id="monthly-example">Probar con un ejemplo</button>'}</div>
      </div>
      <aside><h2>${personal?'Cómo importar':'Cómo importar el mes'}</h2>
        <ol><li>${personal?'Elige el histórico o el CSV mensual.':'Pide el CSV a Dot o a tu hilo de finanzas.'}</li><li>Revisa las operaciones y los avisos.</li><li>Confirma los datos nuevos.</li></ol>
        <a href="Instrucciones-Dot.txt" download>Instrucciones comunes ↓</a>
        ${personal?'':'<a href="'+dotFile+'" download>Ejemplo de CSV ↓</a>'}
        ${!personal&&!book.counts.mov&&!book.counts.vl&&!book.counts.fiscal?'<div><button class="link" id="long-example">Probar 3 años con precios y cuentas →</button></div>':'<div><button class="link" onclick="switchMode(true)">Explorar tres años sin guardar →</button></div>'}
      </aside>
    </div>
    <p class="dot-privacy">${personal?'<b>Cartera privada.</b> Usa ISIN válidos y alias sin datos bancarios.':'<b>Solo datos ficticios.</b> Usa el ejemplo con identificadores XX.'} Al confirmar, el panel mostrará el histórico importado con sus propios saldos.</p>`
  }
  function bindMonthly(){
    const zone=find('#drop-zone'), picker=find('#monthly-file')
    find('#choose').onclick=()=>picker.click()
    picker.onchange=()=>{
      if(picker.files.length) loadMonthly([...picker.files])
      picker.value=''
    }
    zone.ondragover=e=>{
      e.preventDefault()
      zone.classList.add('receiving')
    }
    zone.ondragleave=e=>{
      if(!zone.contains(e.relatedTarget)) zone.classList.remove('receiving')
    }
    zone.ondrop=e=>{
      e.preventDefault()
      zone.classList.remove('receiving')
      loadMonthly([...e.dataTransfer.files])
    }
    if(!personal) find('#monthly-example').onclick=()=>loadMonthly()
    if(find('#long-example')) find('#long-example').onclick=()=>run('example')
  }
  async function loadMonthly(files){
    if(busy) return
    if(Object.keys(labels).some(k=>find('#csv-'+k).value.trim())){
      alertUser('Hay datos en las opciones avanzadas. Revísalos o pulsa Limpiar antes de abrir otro archivo.')
      return
    }
    reset()
    busy=true
    root.inert=true
    let value, filename, historyFile=false
    try{
      if(files){
        if(files.length!==1||!files[0].name.toLowerCase().endsWith('.csv')){
          throw Error('Elige un único archivo CSV de movimientos. Usa «Ejemplo de CSV» para descargar una muestra.')
        }
        filename=files[0].name
        if(files[0].size>1000000) throw Error('El archivo supera 1 MB. Pide al asistente únicamente el mes que quieres importar.')
        try{
          value=new TextDecoder('utf-8',{fatal:true}).decode(await files[0].arrayBuffer())
        }catch{throw Error('El archivo debe ser un CSV de texto en UTF-8. Pide al asistente que lo vuelva a generar.')}
      }else{
        const res=await fetch(dotFile,{cache:'no-store'})
        if(!res.ok) throw Error('No se pudo abrir el ejemplo. Recarga la página.')
        value=await res.text()
        filename=dotFile
      }
      const [header,...lines]=value.split(/\r\n?|\n/)
      if(personal&&header.startsWith('fecha;cuenta;saldo_eur;')){
        historyFile=true
      }else{
        if(![book.examples.mov.split('\n')[0],book.examples.mov.split('\n')[0]+extendedHeader].includes(header)){
          throw Error(header===book.examples.vl.split('\n')[0]?
            'Este archivo contiene precios. Puedes cargarlos en Opciones avanzadas.':
            'No reconozco el formato de movimientos. Pide al asistente que use las instrucciones descargables.')
        }
        const data=lines.filter(s=>s.trim())
        if(!data.length) throw Error('El archivo no contiene movimientos.')
        const dates=data.map(s=>s.match(/^"?(\d{4}-\d{2})-\d{2}"?;/)?.[1])
        const month=dates[0]
        historyFile=personal&&dates.some(m=>m!==month)
        if(!month||(!personal&&dates.some(m=>m!==month))){
          throw Error('Elige un solo mes con fechas AAAA-MM-DD. Para un histórico de varios meses, usa Opciones avanzadas.')
        }
        const expected=filename.match(/^MyInvestor-(\d{4}-\d{2})\.csv$/i)?.[1]
        if(expected&&(expected!==month||historyFile)) throw Error('Las fechas de operación no coinciden con el mes del archivo. Pide al asistente que lo revise.')
        validateIds('mov',value)
      }
    }catch(err){
      alertUser(err.message)
      return
    }finally{
      busy=false
      root.inert=false
    }
    await run('import',value,historyFile)
  }
  function validateIds(k,value,attached=''){
    if(personal) return // El servidor valida el ISIN y los alias de las series privadas.
    const id=/^XX[A-Z0-9]{10}$/i
    const cell=String.raw`(?:"(?:[^"]|"")*"|[^";]*)`
    const line=new RegExp('^(?:'+cell+';){'+(k==='mov'?5:1)+'}"?(XX[A-Z0-9]{10})"?;','i')
    if(k==='fiscal'?!id.test(attached):value.split(/\r\n?|\n/).slice(1).some(s=>s.trim()&&!line.test(s))){
      throw Error('Esta demo solo acepta identificadores ficticios XX de 12 caracteres. Usa el archivo de ejemplo.')
    }
  }
  const sourceDate=r=>r?.fecha_operacion||r?.fecha_vl
  const extendedHeader=';clase;ticker;mercado;cambio;neto_eur;aportado;rentabilidad'
  const quoteLabel={ETC:'ETC',ETP:'ETP',SALDO:'Saldo bancario',VL:'Valor liquidativo',METAL:'Cartera gestionada',ETF:'ETF',ACCION:'Acción',INDICE:'Índice',FX:'Cambio a EUR'}
  const quoteAmount=r=>r.precio.replace('.',',')+(r.tipo==='FX'?' EUR por '+r.divisa:r.tipo==='INDICE'?' puntos': ' '+r.divisa)
  function reviewMessages(d){
    const groups=new Map()
    for(const x of d.changes){
      if(x.status!=='new'&&x.status!=='correction') continue
      for(const reason of [...(x.notes||[]),x.detail].filter(Boolean)){
        if(!groups.has(reason)) groups.set(reason,[])
        groups.get(reason).push((labels[x.source]||'Otros cierres')+' · '+x.line)
      }
    }
    const errors=d.errors.length?`<div class="review-errors" role="alert">
      <b>Errores · Corrige el archivo antes de guardar</b>
      ${d.errors.map(msg=>`<p>${esc(msg)}</p>`).join('')}</div>`:''
    const warnings=d.warnings.length||groups.size?`<div class="review-warnings">
      <b>Advertencias · Revisa antes de confirmar</b>
      ${d.warnings.map(msg=>`<p>${esc(msg)}</p>`).join('')}
      ${[...groups].map(([reason,lines])=>`<details><summary>${esc(reason)} (${lines.length})</summary>
        <small>${lines.join(', ')}</small></details>`).join('')}
      ${groups.size>1?'<small>Una línea puede tener varios avisos.</small>':''}</div>`:''
    const missing=d.periods.filter(p=>d.changed.includes(p.month)&&p.missing.length)
    const total=missing.reduce((sum,p)=>sum+p.missing.length,0)
    const prices=total&&!d.errors.length?`<details class="review-prices">
      <summary>Datos pendientes · ${total} ${total===1?'valor liquidativo':'valores liquidativos'} en ${missing.length} ${missing.length===1?'mes':'meses'}</summary>
      <p>Puedes guardar los movimientos y completar los precios de cierre después. El precio de compra corresponde al día de la operación.</p>
      ${missing.map(p=>`<p><b>${name(p.month)}</b> · ${esc(p.missing.join(', '))}</p>`).join('')}</details>`:''
    const accounts=rows=>rows.map(a=>esc(a.name)+' ('+esc(a.type)+') · '+eur(a.cents/100)).join('<br>')||'Sin cuentas'
    const choices=Object.entries(d.conflicts||{}).map(([m,c])=>`
      <section><h3>Saldos distintos · ${name(m)}</h3>
      <p>Selecciona el conjunto completo de cuentas para este mes. Revisa si falta alguna.</p>
      <p><b>Manual · ${eur(c.manual.reduce((n,a)=>n+a.cents,0)/100)}</b><br>${accounts(c.manual)}</p>
      <p><b>Importado · ${eur(c.csv.reduce((n,a)=>n+a.cents,0)/100)}</b><br>${accounts(c.csv)}</p>
      <label>Saldos de ${name(m)} <select data-balance="${m}"><option value="manual">Mantener manuales</option>
      <option value="csv">Usar importados</option></select></label></section>`).join('')
    return errors+warnings+prices+choices
  }
  function monthlyReview(){
    const d=draft, rows=d.changes
    const added=rows.filter(x=>x.status==='new'&&x.source==='mov')
    const duplicate=rows.filter(x=>x.status==='duplicate').length
    const date=sourceDate(rows.find(x=>x.row)?.row)?.slice(0,7)
    const prices=rows.filter(x=>x.source!=='mov'&&['new','correction'].includes(x.status)).length
    const p=d.periods.find(p=>p.month===date)
    const month=date?name(date):'Movimientos'
    const title=d.errors.length?'Revisa el archivo':!d.canSave?'Ya está importado':month
    const incoming=added.filter(x=>x.row.tipo==='COMPRA').reduce((sum,x)=>sum+Number(x.row.neto),0)
    const count=added.length
    const action=prices?'Confirmar importación':count===1?'Importar 1 movimiento':`Importar ${count} movimientos`
    const details=rows.map(x=>{
      const r=x.row
      const quote=x.source!=='mov'
      const info=x.status==='error'?x.detail:''
      return `<li><div><b>${r?esc(r.fondo||r.isin):'Línea '+x.line}</b>
        <small>${r?short(sourceDate(r))+' · '+(quoteLabel[r.tipo]||operation[r.tipo])+' · '+esc(r.referencia||r.fuente):'No se puede leer esta operación'}</small></div>
        <div><b>${quote&&r?quoteAmount(r):eur(r?.neto)}</b><small class="csv-${x.status}">${x.status==='duplicate'?'Ya guardado':x.status==='error'?'Revisar':x.status==='correction'?'Corrección':'Nuevo'}</small></div>
        ${info?`<div class="csv-error">Línea ${x.line} · ${esc(info)}</div>`:''}</li>`
    }).join('')
    find('#csv-editor').hidden=true
    find('#review').innerHTML=`<section id="month-review">
      <div class="row"><div><h2>${title}</h2><small>${date&&title!==month?month+' · ':''}Operaciones y cierres</small></div>
      <button id="cancel">Elegir otro archivo</button></div>
      <div class="csv-kpis">${card('Movimientos nuevos',count)}${card('Ya guardados',duplicate)}${card('Compras nuevas',eur(incoming))}</div>
      ${reviewMessages(d)}
      ${prices?'<p>Precios y valoraciones nuevos o corregidos · '+prices+(p?.closing!=null?' · Cierre de inversiones '+eur(p.closing):provisional(p)?' · Valor provisional '+eur(p.partial):'')+'</p>':''}
      ${rows.some(x=>x.source==='extra')?'<p class="dot-info">Se valoran activos con movimientos. Para cotizaciones en otra divisa incluye FX de la misma fecha.</p>':''}
      ${!d.errors.length&&!d.canSave?'<p>Todos los datos están en el histórico. No se volverán a sumar.</p>':''}
      <ul class="dot-lines">${details}</ul>
      <div class="row csv-actions">
        ${d.review&&d.canSave?'<label><input id="reviewed" type="checkbox"> He revisado los avisos</label>':'<small>Los movimientos repetidos se omiten.</small>'}
        <div><button id="back">Volver</button> ${d.canSave?`<button class="primary" id="confirm" ${d.review?'disabled':''}>${action}</button>`:''}</div>
      </div></section>`
    find('#cancel').onclick=()=>{reset();find('#choose').click()}
    find('#back').onclick=()=>{reset();find('#choose').focus()}
    bindConfirm()
  }
  function bindConfirm(){
    if(find('#confirm')) find('#confirm').onclick=()=>run('confirm')
    if(find('#reviewed')) find('#reviewed').onchange=e=>find('#confirm').disabled=!e.target.checked
  }

  function draw(saved=false, imported=null){
    root.innerHTML=`<section id="csv-editor">
      ${monthlyEditor()}
      <details id="advanced"><summary>Opciones avanzadas · Histórico, precios y datos fiscales</summary>
      <div class="row"><div><h2>Importar varios archivos</h2><small>Incluye aquí movimientos de varios meses, precios o registros fiscales.</small></div>
        ${personal?'':'<button id="sample">Cargar ejemplo</button>'}</div>
      <div class="csv-pair">${editor('mov','Pega aquí las 17 columnas con su cabecera…')}${editor('vl','fecha_vl;isin;precio;divisa;tipo;fuente')}</div>
      <details><summary>Fotografía fiscal opcional</summary>
        <p>Se conserva por separado. Una nueva fotografía del mismo fondo reemplaza la anterior sin crear compras ni modificar cierres.</p>
        <label>ISIN <input id="attached" placeholder="ISIN del fondo" maxlength="12"></label>
        ${editor('fiscal','Fecha fiscal;Inversión;Valor de mercado;Resultado fiscal')}</details>
      <div class="row csv-actions"><label><input id="spanish" type="checkbox"> Convertir fechas DD/MM/AAAA y coma decimal</label>
      <div><button class="link" id="clear">Limpiar</button> <button class="primary" id="preview">Revisar lote</button></div></div>
      <small>${personal?'Usa el formato de la guía y los ISIN originales.':'Solo datos ficticios con ISIN de prueba XX.'} CSV en UTF-8, separado por punto y coma. No pegues extractos personales.</small></details>
      </section>
      <div id="csv-alert" role="alert"></div><div id="review"></div>
      <div id="csv-saved">${saved?`<p class="positive" role="status">${imported?[imported.count?imported.count+(imported.count===1?' movimiento guardado':' movimientos guardados'):'',imported.prices?'Cierres guardados · '+imported.prices:'',name(imported.month)].filter(Boolean).join(' · '):'Lote '+book.revision+' guardado en SQLite.'}</p>`:''}
      <section><div class="row"><div><h2>Histórico de fondos</h2>
      <small>${book.counts.mov} movimientos · ${book.counts.vl} precios · ${book.counts.fiscal} fragmentos fiscales</small></div>
      ${book.active?`<button id="undo">Revertir lote ${book.active}</button>`:''}</div>
      <div id="csv-periods"></div>${historyTable()}</section></div>`
    for(const k of Object.keys(labels)){
      const input=find('#file-'+k)
      find(`[data-upload="${k}"]`).onclick=()=>input.click()
      input.onchange=async()=>{
        const file=input.files[0]
        if(!file) return
        reset()
        input.value=''
        try{
          if(!/\.csv$/i.test(file.name)||file.size>1000000) throw Error()
          const value=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())
          reset()
          find('#csv-'+k).value=value
        }catch{alertUser('Elige un CSV en UTF-8 de hasta 1 MB. Los ZIP no se admiten.')}
      }
    }
    bindMonthly()
    find('#advanced').oninput=reset
    if(!personal) find('#sample').onclick=()=>{
      clear()
      for(const [k,v] of Object.entries(book.examples)) find('#csv-'+k).value=v
      find('#preview').focus()
    }
    find('#clear').onclick=clear
    find('#preview').onclick=()=>run('import')
    if(find('#undo')) find('#undo').onclick=()=>run('undo')
    drawPeriods()
    if(saved&&ledger){
      const status=find('#csv-saved [role=status]')
      status.insertAdjacentHTML('beforeend',' <button class="link" onclick="go(0)">Ver resumen →</button>')
    }
  }
  function reset(){
    find('#csv-editor').hidden=false
    draft=pending=null
    find('#review').replaceChildren()
    find('#csv-alert').textContent=''
  }
  function clear(){
    reset()
    for(const k of Object.keys(labels)) find('#csv-'+k).value=''
    find('#attached').value=''
    find('#spanish').checked=false
  }
  function alertUser(text){
    const box=find('#csv-alert')
    box.textContent=text
    box.scrollIntoView({block:'nearest'})
  }
  function inputData(){
    const files={}, attached=find('#attached').value.trim().toUpperCase()
    for(const k of Object.keys(labels)){
      const value=find('#csv-'+k).value
      if(!value.trim()) continue
      // Antes de la petición, comprobar el identificador de cada línea física.
      const header=k==='fiscal'?'Fecha fiscal;Inversión;Valor de mercado;Resultado fiscal':book.examples[k].split('\n')[0]
      if(![header,k==='mov'?header+extendedHeader:header].includes(value.split(/\r\n?|\n/,1)[0].replace(/^\uFEFF/,''))){
        throw Error('La cabecera de '+labels[k]+' debe ser '+header)
      }
      validateIds(k,value,attached)
      files[k]=value
    }
    if(!Object.keys(files).length) throw Error('Carga el ejemplo o añade algún CSV.')
    return {files,es:find('#spanish').checked,attached:files.fiscal?attached:''}
  }
  async function run(action,monthly=null,historyFile=false){
    if(busy) return
    busy=true
    root.inert=true
    try{
      if(action==='confirm'){
        const reviewed=!!find('#reviewed')?.checked
        const useCSV=Array.from(root.querySelectorAll('select[data-balance]')).filter(el=>el.value==='csv').map(el=>el.dataset.balance)
        book=await request({...pending,confirm:draft.token,reviewed,useCSV})
        const imported=pending.monthly?{count:draft.changes.filter(x=>x.status==='new'&&x.source==='mov').length,prices:draft.changes.filter(x=>x.source!=='mov'&&x.status!=='duplicate').length,
          month:sourceDate(draft.changes[0].row).slice(0,7)}:null
        const target=imported?.month||(pending.files?.mov&&!pending.monthly?null:draft.changed.at(-1))
        setBook(book,personal&&book.live&&!imported&&!pending.files?.vl?book.live.month:target)
        draw(true,imported)
        if(imported&&book.periods.some(p=>p.month===imported.month)){
          find('#csv-month').value=imported.month
          find('#csv-month').onchange()
        }
        find('#csv-saved').scrollIntoView({block:'nearest'})
      }else{
        reset()
        pending={revision:book.revision,action,...(monthly?{monthly:!historyFile,files:{mov:monthly}}:action==='import'?inputData():{})}
        if(new Blob([JSON.stringify(pending)]).size>1048000) throw Error('El lote completo debe ocupar menos de 1 MB.')
        draft=await request(pending)
        if(monthly&&!historyFile) monthlyReview()
        else review()
        find('#review').scrollIntoView({block:'start'})
      }
    }catch(err){
      alertUser(err.message)
    }finally{
      root.inert=false
      busy=false
    }
  }
  function review(){
    const d=draft, n=k=>d.changes.filter(x=>x.status===k).length
    const flagged=d.changes.filter(x=>x.status==='new'&&x.notes.length).length
    const rows=d.changes.map(x=>{
      const r=x.row
      const month=r?.tipo==='SALDO'&&r.fecha_operacion.slice(0,7)
      const notice=month&&d.conflicts?.[month]?'Revisa la selección de saldos del mes.':''
      return [(month?'Saldo':labels[x.source]||'Otros cierres')+' · '+x.line,esc(r?.tipo==='SALDO'?r.fecha_operacion+' · '+r.fondo:r?.referencia||r?.fecha_vl||r?.['Fecha fiscal']||'—'),
        esc(r?.isin||'—'),x.source==='extra'&&r?quoteAmount(r):eur(r?.neto??r?.precio??r?.['Valor de mercado']),
        `<strong class="csv-${x.status}">${status[x.status]}</strong>`,
        `<div class="csv-reason">${esc([notice,x.detail,...(x.notes||[])].filter(Boolean).join(' '))}</div>`]
    })
    const balances=d.changed.map(m=>{
      const a=book.periods.find(p=>p.month===m), b=d.periods.find(p=>p.month===m)
      const delta=b?.closing!=null && (!a||a.closing!=null)?signed(Number(b.closing)-Number(a?.closing||0)):'—'
      return [name(m),eur(a?.closing),b?(provisional(b)?'Provisional · '+eur(b.partial):b.closing==null?'Borrador':eur(b.closing)):'Se retira',
        delta,eur(b?.inflow),eur(b?.outflow),eur(b?.profit),eur(b?.cumulative)]
    })
    find('#review').innerHTML=`<section>
      <div class="row"><h2>${d.undo?'Revertir lote '+d.undo:'Vista previa del lote'}</h2><small>Sin guardar</small></div>
      ${pending.action==='example'?'<p class="dot-info">Enero de 2023 a diciembre de 2025 · 108 compras, 216 precios y saldos mensuales de dos cuentas ficticias. Puedes revertir la prueba desde esta misma pestaña.</p>':''}
      ${d.undo?'<p>Se recuperará el estado anterior del histórico. Se conserva el registro de los lotes.</p>':
        `<div class="csv-kpis">${card('Nuevas',n('new'))}${card('Duplicadas',n('duplicate'))}${card('Correcciones',n('correction'))}${card('Nuevas con avisos',flagged)}${card('Líneas con error',n('error'))}</div>`}
      ${reviewMessages(d)}
      ${d.changes.some(x=>x.row?.tipo==='SALDO')?'<p>Si faltan otras cuentas, el patrimonio de ese mes será parcial.</p>':''}
      ${d.errors.length?'':balances.length?grid(['Mes','Anterior','Nuevo cierre','Variación','Entradas','Salidas','Resultado','Acumulado'],balances):
         `<p>${d.canSave?'Sin cambios de valoración.':'Sin novedades. Las filas duplicadas se omiten.'}</p>`}
      ${rows.length?`<details ${d.errors.length?'open':''}><summary>Revisar líneas (${rows.length})</summary>${grid(['Origen · línea','Referencia / fecha','ISIN','Importe / VL','Estado','Observaciones'],rows)}</details>`:''}
      <div class="row csv-actions"><div>${d.review&&d.canSave?'<label><input type="checkbox" id="reviewed"> He revisado los cambios y avisos</label>':''}</div>
      <div><button id="cancel">Cancelar</button> ${d.canSave?`<button class="primary" id="confirm" ${d.review?'disabled':''}>${d.undo?'Confirmar reversión':'Confirmar lote'}</button>`:''}</div></div>
      </section>`
    find('#cancel').onclick=()=>{if(pending.action==='import'&&!find('#advanced').open) clear();else reset()}
    bindConfirm()
  }
  function historyTable(){
    if(!book.history.length) return '<p>Cuando importes el primer archivo verás aquí los movimientos y las posiciones de cada mes.</p>'
    const rows=Object.entries(book.records).flatMap(([k,items])=>items.map(x=>[x.batch,labels[k],x.line,esc(x.raw)]))
    const events=book.history.map(x=>[x.id,x.created,x.undo?'Reversión de '+x.undo:'Importación',x.months.join(', ')||'—'])
    const extras=(book.extra||[]).map(({batch,row:r})=>[batch,short(sourceDate(r)),quoteLabel[r.tipo],esc(r.fondo),quoteAmount(r),esc(r.referencia)])
    return `${extras.length?`<details id="stored-quotes"><summary>Series y saldos importados (${extras.length})</summary>${grid(['Lote','Fecha','Tipo','Nombre','Valor','Fuente'],extras)}</details>`:''}
      <details><summary>Líneas originales activas (${rows.length})</summary>${grid(['Lote','Origen','Línea','Registro original'],rows)}</details>
      <details><summary>Registro de lotes (${events.length})</summary>${grid(['Lote','Fecha UTC','Tipo','Cierres afectados'],events)}</details>`
  }
  function drawPeriods(){
    if(!book.periods.length) return
    const list=book.periods.slice().reverse()
    find('#csv-periods').innerHTML=`<div class="row csv-actions"><label>Mes
      <select id="csv-month">${list.map(p=>`<option value="${p.month}">${name(p.month)}${p.closing==null?' · Borrador':''}</option>`).join('')}</select></label>
      <select aria-label="Versión del cierre" id="csv-version"></select></div><div id="csv-detail"></div>`
    function selectMonth(sync=true){
      if(sync) selectPeriod(find('#csv-month').value)
      const versions=book.versions[find('#csv-month').value].filter(v=>v.period)
      find('#csv-version').innerHTML=versions.map((v,i)=>`<option value="${i}">${i?'Anterior':'Vigente'} · Lote ${v.batch}</option>`).join('')
      const show=()=>detail(versions[find('#csv-version').value])
      find('#csv-version').onchange=show
      show()
    }
    if(ledger&&book.versions[current().month]) find('#csv-month').value=current().month
    find('#csv-month').onchange=selectMonth
    selectMonth(false)
  }
  function monthOperations(month){
    const ops=book.records.mov.map(x=>x.row).filter(x=>x.fecha_operacion.startsWith(month))
    if(!ops.length) return ''
    return `<details><summary>Movimientos de ${name(month).toLowerCase()} (${ops.length})</summary>
      ${grid(['Fondo','Fecha','Operación','Neto'],ops.map(r=>[esc(r.fondo),short(r.fecha_operacion),operation[r.tipo],eur(r.neto)]))}</details>`
  }
  function detail({period:p,batch}){
    const current=find('#csv-version').value==='0'
    const unvalued=p.positions.length>0&&p.positions.every(x=>x.value==null)&&!Number(p.transit)
    const viaCSV=new Set(book.records.mov.filter(x=>x.row.clase).map(x=>x.row.isin))
    const lines=p.positions.map((x,i)=>[esc(x.name)+'<br><small>'+esc(x.portfolio)+' · '+esc(x.isin)+'</small>',fmt(x.units),fmt(x.price),short(x.date)+(x.age>0?'<br><small>'+x.age+' d antes del cierre</small>':''),
      esc(x.source||'—'),eur(x.value),viaCSV.has(x.isin)?'CSV':current?`<button class="link" data-quote="${i}">${x.price?'Editar VL':'Añadir VL'}</button>`:''])
    find('#csv-detail').innerHTML=`<div class="csv-kpis">
      ${card(p.closing==null?'Valoración parcial':'Cierre',unvalued?'Pendiente':eur(p.closing??p.partial))}
      ${card('Entradas',eur(p.inflow))}${card('Salidas',eur(p.outflow))}
      ${card('Resultado mensual',eur(p.profit))}${card('Resultado acumulado',eur(p.cumulative))}</div>
      ${p.issues.map(note).join('')}${p.missing.length?'<p class="dot-info">Movimientos guardados · Faltan precios de cierre para valorar todos los fondos.</p>':''}
      ${grid(['Activo','Unidades','Precio (€)','Fecha','Fuente','Valor',''],lines)}
      <p>Apertura ${eur(p.opening)} · En tránsito ${eur(p.transit)} · Rentabilidad simple ${p.rate==null?'sin calcular por falta de valoración o de capital inicial':fmt(p.rate)+' %'}</p>
      ${current?monthOperations(p.month):''}
      <div id="csv-quote"></div><div class="row"><small>Ámbito local · Fecha de operación · Último VL disponible del mes · Sin TIR histórica</small>
      <button id="csv-report">Descargar cierre</button></div>`
    for(const btn of root.querySelectorAll('[data-quote]')){
      btn.onclick=()=>quote(p,p.positions[btn.dataset.quote])
    }
    find('#csv-report').onclick=()=>{
      const a=document.createElement('a')
      a.download=`Fondos-${p.month}-lote-${batch}.txt`
      const txt=[(personal?'Cartera privada':'Fondos ficticios')+' · EUR · Ámbito local · Lote '+batch,name(p.month),
        'Apertura '+eur(p.opening),'Entradas '+eur(p.inflow),'Salidas '+eur(p.outflow),'Tránsito '+eur(p.transit),
        unvalued?'Borrador · Valoración pendiente':p.closing==null?'Borrador · Parcial '+eur(p.partial):'Cierre '+eur(p.closing),
        'Resultado del mes '+eur(p.profit),'Resultado acumulado '+eur(p.cumulative),...p.issues,
        ...p.positions.map(x=>[x.name,x.isin,fmt(x.units),fmt(x.price),short(x.date),x.source||'Sin VL',eur(x.value)].join(' · '))]
      a.href=URL.createObjectURL(new Blob([txt.join('\n')],{type:'text/plain;charset=utf-8'}))
      a.click()
      setTimeout(()=>URL.revokeObjectURL(a.href),1000)
    }
  }
  function quote(p,x){
    const box=find('#csv-quote')
    box.innerHTML=`<form><b>${esc(x.name)}</b>
      <label>Fecha VL <input type="date" required name="day" min="${p.month}-01" max="${p.month}-${new Date(...p.month.split('-').map(Number),0).getDate()}" value="${x.date||''}"></label>
      <label>VL (€) <input name="price" inputmode="decimal" required pattern="[0-9]+([.,][0-9]+)?" value="${x.price||''}"></label>
      <label>Fuente <input name="source" required maxlength="120" value="Manual"></label>
      <button>Revisar precio</button></form>`
    box.querySelector('form').onsubmit=e=>{
      e.preventDefault()
      const fields=new FormData(e.target)
      if(['mov','vl','fiscal'].some(k=>find('#csv-'+k).value.trim())){
        alertUser('Limpia o confirma el lote en preparación antes de editar el VL.')
        return
      }
      find('#csv-vl').value=book.examples.vl.split('\n')[0]+'\n'+
        [fields.get('day'),x.isin,fields.get('price').replace(',','.'),'EUR','VL','"'+fields.get('source').replaceAll('"','""')+'"'].join(';')
      run('import')
    }
    box.querySelector('[name=price]').focus()
  }
  try{
    book=await request()
    setBook(book)
    draw()
    if(personal&&proposedPrices){
      find('#advanced').open=true
      find('#csv-vl').value=proposedPrices
      proposedPrices=''
      await run('import')
    }
    root.setAttribute('aria-busy','false')
  }catch{
    root.textContent='No se pudo leer el histórico. Revisa la conexión antes de continuar.'
  }
}
