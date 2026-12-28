"""Escenario de prueba opcional. Se importa con el mismo flujo de revisión que cualquier CSV."""
import calendar
from decimal import Decimal
from fondos import MOV, VL


def three_years():
    moves, quotes = [MOV], [VL]
    assets = [('XX0000000119','Aurora Global',3), ('XX0000000127','Duna Bonos',2),
              ('XX0000000135','Selva Europa',1)]
    for i in range(36):
        y,m = 2023+i//12,1+i%12
        month = f'{y}-{m:02}'
        day = calendar.monthrange(y,m)[1]
        for j,(isin,name,quantity) in enumerate(assets):
            cycle = (0,3,-2,4,5,1,3,-3,1,2,-1,4)
            base = (9200,6500,7900)[j] + i*(60,11,34)[j]
            delta = cycle[(i+j*3)%12]*(100,21,85)[j]
            price = Decimal(base+delta)/100
            close = Decimal(base+delta+cycle[(i*3+j)%12]*25+40)/100
            units = quantity*(10 if i==0 else 1)
            amount = units*price
            moves.append(f'{month}-05;{month}-06;Demo;L{i:02}-{j};COMPRA;{isin};{name};'
                         f'{units};{price};EUR;{amount};0;0;0;0;{amount};')
            quotes.append(f'{month}-05;{isin};{price};EUR;VL;Demo')
            quotes.append(f'{month}-{day};{isin};{close};EUR;VL;Demo')
    return {'mov':'\n'.join(moves),'vl':'\n'.join(quotes)}


def sample_balances():
    return {f'{2023+i//12}-{1+i%12:02}':[
        dict(id=1,name='Diaria',type='Corriente',cents=125000+2500*(i%6)),
        dict(id=2,name='Reserva',type='Ahorro',cents=420000+10500*i)]
        for i in range(36)}
