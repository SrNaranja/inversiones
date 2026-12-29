// Cada entrada describe un cierre mensual. Los flujos se registran al final del día.
function rendimientoMensual(apertura, cierre, aportacion, dia, dias) {
  if (![apertura, cierre, aportacion, dia, dias].every(Number.isFinite) ||
      dias < 1 || dia < 0 || dia > dias) return null
  const base = apertura + aportacion * (dias - dia) / dias
  if (base <= 0) return null
  return (cierre - apertura - aportacion) / base
}

// Factores de crecimiento desde una fecha común. Los huecos no se interpolan.
function acumular(tasas) {
  const factores = [1]
  for (const tasa of tasas) {
    if (!Number.isFinite(tasa) || tasa < -1) return null
    factores.push(factores.at(-1) * (1 + tasa))
  }
  return factores
}

function anualizar(factor, meses) {
  if (meses < 12 || !Number.isFinite(factor) || factor < 0) return null
  return factor ** (12 / meses) - 1
}

// x = -log(1 + TIR). Descontamos los flujos por días reales con base 365.
// Dividir por una exponencial positiva conserva las raíces. Al escoger el
// primer cambio de signo como origen, la derivada tiene un cambio menos.
// Sus ceros separan intervalos monótonos donde basta la bisección.
function raicesTir(terms,limit,depth=0){
  const first=terms[0][1]
  const split=terms.findIndex(([,v])=>Math.sign(v)!==Math.sign(first))
  if(split<0) return []
  if(depth>=24) return null
  const pivot=terms[split][0]
  const derivative=terms.filter(([t])=>t!==pivot).map(([t,v])=>[t,v*(t-pivot)])
  const critical=raicesTir(derivative,limit,depth+1)
  if(!critical) return null
  function sign(x){
    // Escalar por el mayor exponente evita desbordamientos.
    const origin=x>0?terms.at(-1)[0]:terms[0][0]
    let sum=0,magnitude=0
    for(const [t,v] of terms){
      const term=v*Math.exp((t-origin)*x)
      sum+=term
      magnitude+=Math.abs(term)
    }
    return Math.abs(sum)<=1e-13*magnitude?0:Math.sign(sum)
  }
  const cuts=[-limit,...critical,limit], roots=[]
  let left=sign(cuts[0])
  for(let i=1;i<cuts.length;i++){
    let a=cuts[i-1],b=cuts[i]
    const right=sign(b)
    if(right===0) roots.push(b)
    if(left*right<0){
      for(let j=0;j<80;j++){
        const mid=(a+b)/2, side=sign(mid)
        if(!side){a=b=mid;break}
        if(side===left) a=mid
        else b=mid
      }
      roots.push((a+b)/2)
    }
    left=right
  }
  return roots
}

// Convención de entrada mantenida para la maqueta. Desembolsos positivos y cobros negativos.
function resultadoTir(flows,close,value,periodo=false){
  const unavailable=reason=>({rate:null,reason})
  if(!Number.isFinite(close)||!Number.isFinite(value)||value<0) return unavailable('Falta valoración')
  const dates=new Map()
  for(const [day,cost] of [...flows,[close,-value]]){
    if(!Number.isFinite(day)||day>close||!Number.isFinite(cost)) return unavailable('Flujo inválido')
    dates.set(day,(dates.get(day)||0)-Math.round(cost*100))
  }
  const cash=[...dates].filter(([,v])=>v!==0).sort((a,b)=>a[0]-b[0])
  if(!cash.length||cash[0][1]>=0) return unavailable('Sin desembolso inicial')
  const year=365*86400000
  const span=cash.at(-1)[0]-cash[0][0]
  if(periodo&&span<=0) return unavailable('Sin intervalo de inversión')
  const effective=periodo&&span<year
  if(!periodo&&span<year) return unavailable('Menos de 365 días')
  const terms=cash.map(([day,v])=>[(day-cash[0][0])/(effective?span:year),v])
  // A esta distancia el término extremo domina incluso con flujos separados por un solo día.
  const roots=raicesTir(terms,year/86400000*100)
  if(!roots) return unavailable('Demasiados cambios de signo')
  if(!roots.length) return unavailable('Sin solución')
  if(roots.length>1) return unavailable('Varias TIR posibles')
  const rate=Math.expm1(-roots[0])
  if(!Number.isFinite(rate)||rate<=-1) return unavailable('Fuera de rango')
  return {rate,effective,reason:effective?'Efectiva del periodo':periodo?'Anualizada':'Anualizada desde el inicio'}
}
function tirPersonal(compras,cierre,importe){
  return resultadoTir(compras,cierre,importe).rate
}

function analizarCaidas(factores){
  if(!factores?.length || factores[0]<=0) return null
  let pico=0, inicio=0, fondo=0, peor=0
  factores.forEach((v,i)=>{
    if(v>=factores[pico]) pico=i
    const caida=v/factores[pico]-1
    if(caida<peor){peor=caida;inicio=pico;fondo=i}
  })
  const recuperacion=factores.findIndex((v,i)=>i>fondo && v>=factores[inicio])
  return {peor,actual:factores.at(-1)/factores[pico]-1,inicio,fondo,
    meses:peor===0?0:recuperacion<0?null:recuperacion-fondo}
}

function volatilidad(tasas){
  if(tasas.length<12 || !tasas.every(Number.isFinite)) return null
  const media=tasas.reduce((s,v)=>s+v,0)/tasas.length
  return Math.sqrt(12*tasas.reduce((s,v)=>s+(v-media)**2,0)/(tasas.length-1))
}

// Mismo intervalo que la TIR del fondo. Sin interpolar VL ni inventar repartos.
function retornoProducto(ops,precios,final,fin,periodo=false){
  const falta=note=>({annual:null,note})
  const inicio=ops[0]?.fecha_operacion
  if(!inicio||!fin||!(final>0)) return falta('Falta el valor liquidativo final')
  const dias=(Date.parse(fin)-Date.parse(inicio))/86400000
  if(!(dias>0)) return falta('Sin intervalo de inversión')
  if(!periodo&&dias<365) return falta('Menos de 365 días')
  const entradas=ops.filter(r=>r.fecha_operacion===inicio&&['COMPRA','TRASPASO_ENTRADA'].includes(r.tipo))
  const inicial=precios.get(inicio)??Number(entradas[0]?.precio)
  if(!(inicial>0)||(!precios.has(inicio)&&entradas.some(r=>Number(r.precio)!==inicial)))
    return falta('Falta un precio inicial inequívoco')
  let factor=final/inicial, unidades=0, repartos=false
  for(const r of ops){
    const fecha=r.fecha_operacion
    if(r.tipo==='DIVIDENDO'){
      const vl=precios.get(fecha)
      if(!vl||!(r.bruto>0)||unidades<=0||ops.some(x=>x.fecha_operacion===fecha&&Number(x.participaciones)>0))
        return falta('Faltan datos para reinvertir el dividendo del '+fecha)
      factor*=1+Number(r.bruto)/(unidades*vl)
      repartos=true
    }else if(['COMPRA','TRASPASO_ENTRADA'].includes(r.tipo)) unidades+=Number(r.participaciones)
    else if(['VENTA','TRASPASO_SALIDA'].includes(r.tipo)) unidades-=Number(r.participaciones)
  }
  const annual=dias<365?factor-1:anualizar(factor,12*dias/365)
  if(!Number.isFinite(annual)) return falta('Rendimiento fuera de rango')
  return {annual,note:(precios.has(inicio)?'VL inicial':'Precio de entrada')+(repartos?' · Dividendos brutos reinvertidos':' · Sin dividendos registrados')}
}
