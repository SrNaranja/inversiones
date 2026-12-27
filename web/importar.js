// Esta pantalla nunca modifica las series simuladas del panel.
function importPage(){
  return connected ? '<div id="imports" aria-busy="true">Leyendo los lotes…</div>'
    : '<section>Para importar ejemplos abre la aplicación con el servidor Python y SQLite.</section>'
}

async function startImports(){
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
  function draw(saved=false){
    root.innerHTML=`<section id="csv-editor">
      <div class="row"><div><h2>Importar fondos</h2><small>Prueba independiente en euros. El resumen mantiene sus cifras de demostración.</small></div>
        <button id="sample">Cargar ejemplo</button></div>
      <div class="csv-pair">${editor('mov','Pega aquí las 17 columnas con su cabecera…')}${editor('vl','fecha_vl;isin;precio;divisa;tipo;fuente')}</div>
      <details><summary>Fotografía fiscal opcional</summary>
        <p>Se conserva por separado. Una nueva fotografía del mismo fondo reemplaza la anterior sin crear compras ni modificar cierres.</p>
        <label>ISIN ficticio <input id="attached" placeholder="XX0000000010" maxlength="12"></label>
        ${editor('fiscal','Fecha fiscal;Inversión;Valor de mercado;Resultado fiscal')}</details>
      <div class="row csv-actions"><label><input id="spanish" type="checkbox"> Convertir fechas DD/MM/AAAA y coma decimal</label>
      <div><button class="link" id="clear">Limpiar</button> <button class="primary" id="preview">Revisar lote</button></div></div>
      <small>Solo datos ficticios con ISIN de prueba XX. CSV en UTF-8, separado por punto y coma. No pegues extractos personales.</small>
      </section>
      <div id="csv-alert" role="alert"></div><div id="review"></div>
      <div id="csv-saved">${saved?`<p class="positive" role="status">Lote ${book.revision} guardado en SQLite.</p>`:''}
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
        }catch{alertUser('Elige un CSV ficticio en UTF-8 de hasta 1 MB. Los ZIP no se admiten.')}
      }
    }
    find('#csv-editor').oninput=reset
    find('#sample').onclick=()=>{
      clear()
      for(const [k,v] of Object.entries(book.examples)) find('#csv-'+k).value=v
      find('#preview').focus()
    }
    find('#clear').onclick=clear
    find('#preview').onclick=()=>run('import')
    if(find('#undo')) find('#undo').onclick=()=>run('undo')
    drawPeriods()
  }
  function reset(){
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
      if(value.split(/\r\n?|\n/,1)[0].replace(/^\uFEFF/,'')!==header){
        throw Error('La cabecera de '+labels[k]+' debe ser '+header)
      }
      const id=/^XX[A-Z0-9]{10}$/i
      const cell=String.raw`(?:"(?:[^"]|"")*"|[^";]*)`
      const line=new RegExp('^(?:'+cell+';){'+(k==='mov'?5:1)+'}"?(XX[A-Z0-9]{10})"?;','i')
      if(k==='fiscal'?!id.test(attached):value.split(/\r\n?|\n/).slice(1).some(s=>s.trim()&&!line.test(s))){
        throw Error('Usa solo identificadores ficticios XX de 12 caracteres. Revisa también las columnas y el separador del CSV.')
      }
      files[k]=value
    }
    if(!Object.keys(files).length) throw Error('Carga el ejemplo o añade algún CSV ficticio.')
    return {files,es:find('#spanish').checked,attached:files.fiscal?attached:''}
  }
  async function run(action){
    if(busy) return
    busy=true
    root.inert=true
    try{
      if(action==='confirm'){
        const reviewed=!!find('#reviewed')?.checked
        book=await request({...pending,confirm:draft.token,reviewed})
        draw(true)
        find('#csv-saved').scrollIntoView({block:'nearest'})
      }else{
        reset()
        pending={revision:book.revision,action,...(action==='import'?inputData():{})}
        if(new Blob([JSON.stringify(pending)]).size>1048000) throw Error('El lote completo debe ocupar menos de 1 MB.')
        draft=await request(pending)
        review()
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
    const uncertain=d.changes.filter(x=>x.status==='new'&&x.notes.length).length
    const rows=d.changes.map(x=>{
      const r=x.row
      return [labels[x.source]+' · '+x.line,esc(r?.referencia||r?.fecha_vl||r?.['Fecha fiscal']||'—'),
        esc(r?.isin||'—'),eur(r?.neto??r?.precio??r?.['Valor de mercado']),
        `<strong class="csv-${x.status}">${status[x.status]}</strong>`,
        `<div class="csv-reason">${esc([x.detail,...(x.notes||[])].filter(Boolean).join(' '))}</div>`]
    })
    const balances=d.changed.map(m=>{
      const a=book.periods.find(p=>p.month===m), b=d.periods.find(p=>p.month===m)
      const delta=b?.closing!=null && (!a||a.closing!=null)?signed(Number(b.closing)-Number(a?.closing||0)):'—'
      return [name(m),eur(a?.closing),b?(b.closing==null?'Borrador':eur(b.closing)):'Se retira',
        delta,eur(b?.inflow),eur(b?.outflow),eur(b?.profit),eur(b?.cumulative)]
    })
    find('#review').innerHTML=`<section>
      <div class="row"><h2>${d.undo?'Revertir lote '+d.undo:'Vista previa del lote'}</h2><small>Sin guardar</small></div>
      ${d.undo?'<p>Se recuperará el estado anterior del histórico. Se conserva el registro de los lotes.</p>':
        `<div class="csv-kpis">${card('Nuevas',n('new'))}${card('Duplicadas',n('duplicate'))}${card('Correcciones',n('correction'))}${card('Dudosas',uncertain)}${card('Errores',n('error'))}</div>`}
      ${d.errors.map(note).join('')}${d.warnings.map(note).join('')}
      ${d.errors.length?'':balances.length?grid(['Mes','Anterior','Nuevo cierre','Variación','Entradas','Salidas','Resultado','Acumulado'],balances):
         `<p>${d.canSave?'Sin cambios de valoración.':'Sin novedades. Las filas duplicadas se omiten.'}</p>`}
      ${!d.errors.length?d.periods.filter(p=>d.changed.includes(p.month)&&p.missing.length).map(p=>note(name(p.month)+' · Falta VL de '+p.missing.join(', ')+'. Puedes completarlo después de guardar.')).join(''):''}
      ${rows.length?`<details ${d.review||d.errors.length?'open':''}><summary>Revisar líneas (${rows.length})</summary>${grid(['Origen · línea','Referencia / fecha','ISIN','Importe / VL','Estado','Observaciones'],rows)}</details>`:''}
      <div class="row csv-actions"><div>${d.review&&d.canSave?'<label><input type="checkbox" id="reviewed"> He revisado los cambios y avisos</label>':''}</div>
      <div><button id="cancel">Cancelar</button> ${d.canSave?`<button class="primary" id="confirm" ${d.review?'disabled':''}>${d.undo?'Confirmar reversión':'Confirmar lote'}</button>`:''}</div></div>
      </section>`
    find('#cancel').onclick=reset
    if(find('#confirm')) find('#confirm').onclick=()=>run('confirm')
    if(find('#reviewed')) find('#reviewed').onchange=e=>find('#confirm').disabled=!e.target.checked
  }
  function historyTable(){
    if(!book.history.length) return '<p>Al confirmar un lote verás aquí los cierres y las posiciones de cada mes.</p>'
    const rows=Object.entries(book.records).flatMap(([k,items])=>items.map(x=>[x.batch,labels[k],x.line,esc(x.raw)]))
    const events=book.history.map(x=>[x.id,x.created,x.undo?'Reversión de '+x.undo:'Importación',x.months.join(', ')||'—'])
    return `<details><summary>Líneas originales activas (${rows.length})</summary>${grid(['Lote','Origen','Línea','Registro original'],rows)}</details>
      <details><summary>Registro de lotes (${events.length})</summary>${grid(['Lote','Fecha UTC','Tipo','Cierres afectados'],events)}</details>`
  }
  function drawPeriods(){
    if(!book.periods.length) return
    const list=book.periods.slice().reverse()
    find('#csv-periods').innerHTML=`<div class="row csv-actions"><label>Mes
      <select id="csv-month">${list.map(p=>`<option value="${p.month}">${name(p.month)}${p.closing==null?' · Borrador':''}</option>`).join('')}</select></label>
      <select aria-label="Versión del cierre" id="csv-version"></select></div><div id="csv-detail"></div>`
    function selectMonth(){
      const versions=book.versions[find('#csv-month').value].filter(v=>v.period)
      find('#csv-version').innerHTML=versions.map((v,i)=>`<option value="${i}">${i?'Anterior':'Vigente'} · Lote ${v.batch}</option>`).join('')
      const show=()=>detail(versions[find('#csv-version').value])
      find('#csv-version').onchange=show
      show()
    }
    find('#csv-month').onchange=selectMonth
    selectMonth()
  }
  function detail({period:p,batch}){
    const current=find('#csv-version').value==='0'
    const lines=p.positions.map((x,i)=>[esc(x.name)+'<br><small>'+esc(x.portfolio)+' · '+esc(x.isin)+'</small>',fmt(x.units),fmt(x.price),short(x.date)+(x.age>0?'<br><small>'+x.age+' d antes del cierre</small>':''),
      esc(x.source||'—'),eur(x.value),current?`<button class="link" data-quote="${i}">${x.price?'Editar VL':'Añadir VL'}</button>`:''])
    find('#csv-detail').innerHTML=`<div class="csv-kpis">
      ${card(p.closing==null?'Parcial · Borrador':'Cierre',eur(p.closing??p.partial))}
      ${card('Entradas',eur(p.inflow))}${card('Salidas',eur(p.outflow))}
      ${card('Resultado mensual',eur(p.profit))}${card('Resultado acumulado',eur(p.cumulative))}</div>
      ${p.issues.map(note).join('')}${p.missing.length?note('Faltan precios del mes. El parcial excluye los fondos sin valorar.'):''}
      ${grid(['Fondo','Participaciones','VL (€)','Fecha VL','Fuente','Valor',''],lines)}
      <p>Apertura ${eur(p.opening)} · En tránsito ${eur(p.transit)} · Rentabilidad simple ${p.rate==null?'sin calcular por falta de valoración o de capital inicial':fmt(p.rate)+' %'}</p>
      <div id="csv-quote"></div><div class="row"><small>Ámbito local · Fecha de operación · Último VL disponible del mes · Sin TIR histórica</small>
      <button id="csv-report">Descargar cierre</button></div>`
    for(const btn of root.querySelectorAll('[data-quote]')){
      btn.onclick=()=>quote(p,p.positions[btn.dataset.quote])
    }
    find('#csv-report').onclick=()=>{
      const a=document.createElement('a')
      a.download=`Fondos-${p.month}-lote-${batch}.txt`
      const txt=['Fondos ficticios · EUR · Ámbito local · Lote '+batch,name(p.month),
        'Apertura '+eur(p.opening),'Entradas '+eur(p.inflow),'Salidas '+eur(p.outflow),'Tránsito '+eur(p.transit),
        p.closing==null?'Borrador · Parcial '+eur(p.partial):'Cierre '+eur(p.closing),
        'Resultado del mes '+eur(p.profit),'Resultado acumulado '+eur(p.cumulative),...p.issues,
        ...p.positions.map(x=>[x.name,x.isin,fmt(x.units),fmt(x.price),short(x.date)+(x.age>0?'<br><small>'+x.age+' d antes del cierre</small>':''),x.source||'Sin VL',eur(x.value)].join(' · '))]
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
    draw()
    root.setAttribute('aria-busy','false')
  }catch{
    root.textContent='No se pudo leer el histórico. Revisa la conexión antes de continuar.'
  }
}
