// Escenario sintético de diseño. El índice 0 es el cierre de diciembre de 2023.
// Cada instrumento es una posición independiente. Metal se valora en conjunto.
const categories = ['Fondos', 'Carteras', 'ETF', 'Acciones']
const types = ['Fondo', 'Cartera', 'ETF', 'Acción']
const palette = ['#992950', '#db846b', '#427e80', '#e5bd69']
const assets = [
  {name:'Horizonte Global', type:0, assetClass:'variable', share:30, exposure:39, quantity:120},
  {name:'MyInvestor Metal', type:1, assetClass:'variable', share:25, exposure:18},
  {name:'Mundo 500', type:2, assetClass:'variable', share:20, exposure:24, quantity:80},
  {name:'Nébula Solar', type:3, assetClass:'variable', share:6, exposure:4, quantity:40},
  {name:'Brisa Renta Fija', type:0, assetClass:'fija', share:15, exposure:9, quantity:60},
  {name:'Litoral Tech', type:3, assetClass:'variable', share:4, exposure:6, quantity:32}
]
// Saldos ficticios por cierre. Los importes editables se expresan en céntimos.
const demoAccounts = t => [
  {id:1, name:'Cuenta diaria', type:'Corriente', cents:(1650+t*25)*100},
  {id:2, name:'Cuenta de ahorro', type:'Ahorro', cents:(6000+t*125)*100}
]
const values = [30000,31200,30940,31800,32500,32000,33800,34600,34100,35500,36700,37000,38200,
                39500,38900,40800,39700,41400,42800,42400,44300,45800,45100,47000,48640]
const contribution = 500
const cap = t => values[0] + t*contribution
const result = t => values[t] - values[t-1] - contribution
const cash = t => accountsAt(t).reduce((sum, account) => sum + account.cents, 0)/100
const wealth = t => values[t] + cash(t)
const positionsAt = t => assets.map((asset,i) => {
  // Se reparten por separado el capital y el resultado del escenario.
  const invested = cap(t)*asset.share/100
  const gain = (values[t]-cap(t))*asset.exposure/100
  const value = invested + gain
  return {...asset, i, invested, gain, value, weight:100*value/values[t],
          rate:100*gain/invested, flow:contribution*asset.share/100}
})
const snapshots = values.map((_,t) => positionsAt(t))
const groupValue = (type,t) => snapshots[t].reduce((sum,p) => sum+(p.type===type?p.value:0), 0)

// Cambios mensuales inventados, expresados en puntos básicos. No son cotizaciones.
const benchmarks = [
  ['MSCI World', [160,-115,230,91,-182,310,47,-136,205,172,80,224,
    102,-144,302,-231,188,299,-76,304,193,-180,237,101]],
  ['S&P 500', [254,86,-162,203,-319,417,-112,63,316,-152,274,171,
    359,-296,174,-383,396,405,-169,284,243,-206,317,226]],
  ['MSCI ACWI', [144,-166,206,62,-134,258,23,-75,196,156,15,201,
    74,-123,215,-159,127,231,-94,231,247,-103,263,58]],
  ['IBEX 35', [-103,223,160,-252,276,-142,317,121,-56,237,88,-180,
    235,209,-141,210,-85,319,-136,110,81,285,-302,214]],
  ['Nasdaq 100', [330,-341,402,122,-419,480,134,-351,353,308,265,-330,
    431,-351,292,-415,504,299,-336,128,518,-389,284,391]],
  ['Euro Stoxx 50', [185,-231,228,159,-311,155,48,-189,172,212,-178,217,
    202,-123,58,-79,276,141,-201,307,104,72,-218,-161]],
  ['Bloomberg Global Aggregate', [49,-110,72,48,-29,51,55,33,-60,24,46,87,
    33,41,-88,68,31,20,47,-61,81,35,-17,30]]
]
const flowDay = 5

// Costes anuales ilustrativos en puntos básicos. No se descuentan otra vez.
const costesDemo = [22,49,12,0,18,0]
const planDemo = {fija:20, variable:65, liquido:15, mensual:500, gastos:1500, meses:6, reserva:0, indice:0}
