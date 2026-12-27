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

// TIR para desembolsos seguidos por una única valoración final positiva.
// La solución es única en ese caso. Otros patrones de signo quedan sin estimar.
function tirPersonal(compras, cierre, importe){
  if(!compras.length || !Number.isFinite(importe) || importe<=0 ||
    !Number.isFinite(cierre) || compras.some(([dia,coste])=>
      !Number.isFinite(dia) || dia>=cierre || !Number.isFinite(coste) || coste<=0)) return null
  const plazos=compras.map(([dia,coste])=>[(cierre-dia)/86400000/365,coste])
  if(Math.max(...plazos.map(p=>p[0]))<1) return null
  const diferencia=r=>plazos.reduce((s,[anios,coste])=>s+coste*(1+r)**anios,0)-importe
  let a=-1,b=1
  while(diferencia(b)<0 && b<1e6) b*=2
  if(diferencia(b)<0) return null
  for(let n=0;n<80;n++){
    const r=(a+b)/2
    if(diferencia(r)>0) b=r
    else a=r
  }
  return (a+b)/2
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
