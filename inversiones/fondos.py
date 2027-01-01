"""Fondos en EUR. Funciones puras, sin acceso a SQLite ni a la red."""
import csv
import calendar
import hashlib
import json
import re
from collections import defaultdict
from datetime import date, datetime
from decimal import Decimal as D, ROUND_HALF_UP, localcontext

MOV = ('fecha_operacion;fecha_valor;cartera;referencia;tipo;isin;fondo;participaciones;'
       'precio;divisa;bruto;comisiones;gastos;impuestos;retenciones;neto;traspaso_id')
VL = 'fecha_vl;isin;precio;divisa;tipo;fuente'
FISCAL = 'Fecha fiscal;Inversión;Valor de mercado;Resultado fiscal'
HEADERS = {'mov': MOV, 'vl': VL, 'fiscal': FISCAL}
SIGNS = {'COMPRA': 1, 'VENTA': -1, 'TRASPASO_ENTRADA': 1,
         'TRASPASO_SALIDA': -1, 'COMISION': 0, 'DIVIDENDO': 0}
CENT = D('0.01')


def euros(n):
    return None if n is None else str(n.quantize(CENT, rounding=ROUND_HALF_UP))


def number(value, spanish=False, signed=False):
    if spanish:
        value = value.replace(',', '.')
    if not re.fullmatch(('-?' if signed else '') + r'[0-9]{1,14}(?:\.[0-9]{1,12})?', value):
        raise ValueError('Número ausente o inválido. Sin separador de miles.')
    return D(value)


def day(value, spanish):
    try:
        if spanish and '/' in value:
            result = datetime.strptime(value, '%d/%m/%Y').date()
        else:
            result = date.fromisoformat(value)
            if result.isoformat() != value:
                raise ValueError()
    except ValueError:
        raise ValueError('Fecha inválida. Usa AAAA-MM-DD o activa la conversión española.') from None
    if not 1900 <= result.year <= 2100:
        raise ValueError('Fecha fuera del intervalo admitido.')
    return result.isoformat()


def field(row, key):
    value = row[key]
    if not value or len(value) > 120 or any(ord(c)<32 for c in value):
        raise ValueError('Campo ausente o inválido: '+key)
    return value


def valid_isin(code):
    """Estructura ISO 6166 y dígito de control. No verifica la emisión."""
    if code.startswith('XX') or not re.fullmatch('[A-Z]{2}[A-Z0-9]{9}[0-9]',code):
        return False
    digits=''.join(str(int(c,36)) for c in code)
    total=0
    for i,c in enumerate(reversed(digits)):
        n=int(c)*(2 if i%2 else 1)
        total+=n-9 if n>9 else n
    return total%10==0


def check_id(code,private):
    if private:
        if not valid_isin(code):
            raise ValueError('ISIN inválido. Comprueba el identificador y su dígito de control.')
    elif not re.fullmatch('XX[A-Z0-9]{10}',code):
        raise ValueError('Solo se admiten identificadores ficticios XX de 12 caracteres.')


def parse_row(kind, row, es, attached, private):
    notes = []
    isin = attached if kind == 'fiscal' else field(row,'isin').upper()
    check_id(isin,private)
    row['isin'] = isin
    if kind == 'fiscal':
        row['Fecha fiscal'] = day(row['Fecha fiscal'], True)
        for key in FISCAL.split(';')[1:]:
            row[key] = format(number(row[key], True, key=='Resultado fiscal'),'f')
        if abs(D(row['Valor de mercado'])-D(row['Inversión'])-D(row['Resultado fiscal']))>CENT:
            notes.append('El resultado fiscal difiere del valor menos el coste.')
        return notes
    if row['divisa'] != 'EUR':
        raise ValueError('Solo se admite EUR en esta prueba.')
    if kind == 'vl':
        row['fecha_vl'] = day(row['fecha_vl'],es)
        field(row,'fuente')
        row['precio'] = format(number(row['precio'],es),'f')
        if D(row['precio'])<=0 or row['tipo']!='VL':
            raise ValueError('Se necesita un VL positivo.')
        return notes
    for key in ('fecha_operacion','fecha_valor'):
        row[key] = day(row[key],es)
    for key in ('cartera','referencia','fondo'):
        field(row,key)
    typ = row['tipo']
    if typ not in SIGNS:
        raise ValueError('Tipo de operación desconocido.')
    if typ.startswith('TRASPASO'):
        if field(row,'traspaso_id').startswith('EXT-'):
            notes.append('Entrada o salida del ámbito local. Coste heredado e historial completo sin verificar.')
    elif row['traspaso_id']:
        raise ValueError('Identificador de traspaso en otra operación.')
    costs = ['comisiones','gastos','impuestos','retenciones']
    for key in ['bruto','neto','participaciones','precio',*costs]:
        if row[key] or key in ('bruto','neto'):
            row[key] = format(number(row[key],es),'f')
    gross,net = D(row['bruto']), D(row['neto'])
    if SIGNS[typ]:
        if not row['participaciones'] or not row['precio'] or min(D(row['participaciones']),D(row['precio']))<=0:
            raise ValueError('Faltan unidades o precio positivos.')
        if abs(D(row['participaciones'])*D(row['precio'])-gross)>CENT:
            notes.append('Unidades × precio difiere del bruto. Se respetan las unidades originales.')
    if any(not row[key] for key in costs):
        notes.append('Hay costes sin informar. Se conserva el neto declarado.')
    charges = sum(D(row[k]) for k in costs if row[k])
    if typ!='COMISION' and abs(gross+(1 if SIGNS[typ]>0 else -1)*charges-net)>CENT:
        notes.append('El neto no coincide con el bruto y los costes declarados.')
    if typ=='COMISION' and net<=0:
        raise ValueError('Indica el coste en el neto de la comisión.')
    return notes


LISTED = {'ETF','ETC','ETP','ACCION'}
CLOSING_TYPES = LISTED | {'VL','METAL','INDICE','FX','SALDO'}
EXTENDED = MOV+';clase;ticker;mercado;cambio;neto_eur;aportado;rentabilidad'


def asset_row(row, es, private):
    """Normaliza el efectivo y los costes a EUR. El lote conserva la línea original."""
    asset=row.get('clase') or 'FONDO'
    if asset not in LISTED | {'METAL','FONDO'}:
        raise ValueError('Clase de activo desconocida.')
    extra={k:row.pop(k) for k in EXTENDED.split(';')[17:] if k in row}
    if row['tipo']!='METAL' and (extra.get('aportado') or extra.get('rentabilidad')):
        raise ValueError('Los indicadores publicados solo se admiten en cierres de Metal.')
    if row['tipo'] in CLOSING_TYPES:
        if any(extra.get(k) for k in ('clase','ticker','mercado','cambio','neto_eur')):
            raise ValueError('En cierres usa el tipo de la serie y deja vacíos los datos de ejecución.')
        kind,q=monthly_quote(row,es,private)
        for k in ('aportado','rentabilidad'):
            if extra.get(k):
                q[k]=format(number(extra[k],es,True),'f')
        return kind,q,[]
    if asset=='FONDO':
        if any(extra.get(k) for k in ('ticker','mercado','cambio','neto_eur')):
            raise ValueError('Indica la clase del activo cotizado.')
        return 'mov',row,parse_row('mov',row,es,'',private)
    row['clase']=asset
    if asset=='METAL':
        code=field(row,'isin').upper()
        if private:
            if not re.fullmatch('[A-Z0-9_-]{1,32}',code) or code.startswith('XX') or valid_isin(code):
                raise ValueError('Usa un alias estable para Metal.')
        else:
            check_id(code,False)
        row['isin']=code
        for key in ('cartera','referencia','fondo'):
            field(row,key)
        for key in ('fecha_operacion','fecha_valor'):
            row[key]=day(row[key],es)
        if (row['tipo'] not in ('COMPRA','VENTA') or row['divisa']!='EUR'
                or any(row[k] for k in ('traspaso_id','precio','bruto','comisiones','gastos','impuestos','retenciones'))
                or any(extra.get(k) for k in ('ticker','mercado','cambio','neto_eur'))
                or row['participaciones'] not in ('','1') or (row['participaciones'] and row['tipo']!='VENTA')):
            raise ValueError('Metal admite aportación o retirada en EUR. Usa solo el neto y marca 1 únicamente en la retirada total.')
        amount=number(row['neto'],es)
        if amount<=0:
            raise ValueError('Indica un neto positivo.')
        row.update(neto=format(amount,'f'),bruto=format(amount,'f'))
        return 'mov',row,[]
    for k in ('ticker','mercado'):
        row[k]=field(extra,k)
    currency=row['divisa']
    if not re.fullmatch('[A-Z]{3}',currency):
        raise ValueError('Divisa inválida.')
    row['divisa']='EUR'
    notes=parse_row('mov',row,es,'',private)
    if currency!='EUR':
        native=D(row['neto'])
        rate=number(extra['cambio'],es) if extra['cambio'] else None
        actual=number(extra['neto_eur'],es) if extra['neto_eur'] else None
        if not native or not (rate or actual) or rate==0 or actual==0:
            raise ValueError('Falta el cambio en EUR por unidad o el neto liquidado en EUR.')
        if rate and actual and abs(rate*native-actual)>CENT:
            raise ValueError('El cambio no cuadra con el neto liquidado en EUR.')
        rate=rate or actual/native
        row.update(moneda=currency,precio_original=row['precio'],neto_original=row['neto'],cambio=format(rate,'f'))
        for k in ('precio','bruto','comisiones','gastos','impuestos','retenciones'):
            if row[k]:
                row[k]=format(D(row[k])*rate,'f')
        row['neto']=euros(actual or native*rate)
    elif extra['cambio'] or extra['neto_eur']:
        raise ValueError('Para EUR deja vacíos cambio y neto_eur.')
    return 'mov',row,notes


def portfolio_rows(book):
    """Relaciona cierres de series con operaciones sin modificar los originales."""
    moves=[dict(x['row']) for x in book['mov']]
    prices=[x['row'] for x in book['vl']]
    extras=[x['row'] for x in book.get('extra',[])]
    types,metal,owners={},set(),{}
    for r in sorted(moves,key=lambda x:x['fecha_operacion']):
        code,kind=r['isin'],r.get('clase','FONDO')
        if types.setdefault(code,kind)!=kind:
            raise ValueError('Clases incompatibles para '+code)
        if kind=='METAL':
            if owners.setdefault(code,r['cartera'])!=r['cartera']:
                raise ValueError('Usa una sola cartera por alias Metal.')
            if r['tipo']=='COMPRA':
                r['participaciones']='0' if code in metal else '1'
                metal.add(code)
            elif code not in metal:
                raise ValueError('Retirada sin cartera abierta.')
            elif r['participaciones']=='1':
                metal.remove(code)
            else:
                r['participaciones']='0'
    if any(types.get(q['isin'],'FONDO')!='FONDO' for q in prices):
        raise ValueError('Para cotizados y Metal usa su tipo de cierre en lugar de VL.')
    fx={}
    for q in extras:
        if q['tipo']=='FX':
            key=q['fecha_operacion'],q['divisa']
            if fx.setdefault(key,D(q['precio']))!=D(q['precio']):
                raise ValueError('Cambios distintos para la misma fecha y divisa.')
    for q in extras:
        code,kind=q['isin'],q['tipo']
        if kind not in LISTED | {'METAL'} or code not in types:
            continue
        if types[code]!=kind:
            raise ValueError('El tipo de cierre no coincide con '+code)
        day_,currency=q['fecha_operacion'],q['divisa']
        rate=D(1) if currency=='EUR' else fx.get((day_,currency))
        if rate:
            prices.append(dict(isin=code,fecha_vl=day_,precio=format(D(q['precio'])*rate,'f'),
                               fuente=q['referencia']+(' · FX '+currency if currency!='EUR' else ''),
                               divisa='EUR',tipo=kind))
    return moves,prices



def monthly_quote(row, es, private):
    for key in ('cartera','referencia','fondo','isin'):
        field(row,key)
    if any(row[k] for k in ('fecha_valor','participaciones','bruto','comisiones','gastos','impuestos','retenciones','neto','traspaso_id')):
        raise ValueError('Un cierre no puede incluir datos de ejecución.')
    row['isin']=row['isin'].upper()
    typ, currency = row['tipo'],row['divisa']
    if private and typ in ('METAL','FX','INDICE','SALDO'):
        if not re.fullmatch('[A-Z0-9_-]{1,32}',row['isin']) or row['isin'].startswith('XX'):
            raise ValueError('Usa un alias estable de la serie sin prefijo XX.')
    else:
        check_id(row['isin'],private)
    if (not re.fullmatch('[A-Z]{3}',currency) or (typ in ('VL','METAL') and currency!='EUR')
            or (typ=='FX' and currency=='EUR')):
        raise ValueError('Divisa incompatible con el tipo de cierre.')
    price=number(row['precio'],es)
    if typ=='SALDO':
        if (currency!='EUR' or row['cartera'] not in ('Corriente','Ahorro') or len(row['fondo'])>32
                or re.search(r'\d{6}',row['fondo']) or price>D('99999999.99') or price!=D(euros(price))):
            raise ValueError('Revisa el alias, tipo de cuenta y saldo en EUR con hasta dos decimales.')
    elif price<=0:
        raise ValueError('El cierre debe ser positivo.')
    row['fecha_operacion']=day(row['fecha_operacion'],es)
    row['precio']=format(price,'f')
    if typ=='VL':
        return 'vl',dict(fecha_vl=row['fecha_operacion'],isin=row['isin'],precio=row['precio'],
                         divisa=currency,tipo=typ,fuente=row['referencia'])
    return 'extra',row


def parse(kind, text, es=False, attached='', *, private=False):
    """Devuelve las filas originales junto con sus valores normalizados."""
    source = text.lstrip('\ufeff').splitlines(keepends=True)
    reader = csv.reader(source,delimiter=';',strict=True)
    fields = HEADERS[kind].split(';')
    header=next(reader,None)
    if kind=='mov' and header==EXTENDED.split(';'):
        fields=header
    if header!=fields:
        raise ValueError('Cabecera incorrecta. Usa el CSV de ejemplo con separador punto y coma.')
    result = []
    while True:
        line = reader.line_num+1
        values = next(reader,None)
        if values is None:
            break
        if not values:
            continue
        if len(result)>=5000:
            raise ValueError('Máximo de 5.000 filas por CSV.')
        original = ''.join(source[line-1:reader.line_num]).rstrip('\r\n')
        item = {'line':line,'source':kind,'raw':original}
        try:
            if len(values)!=len(fields):
                raise ValueError('Número de columnas incorrecto.')
            row=dict(zip(fields,(v.strip() for v in values)))
            if kind=='mov':
                item['source'],row,item['notes']=asset_row(row,es,private)
            else:
                item['notes']=parse_row(kind,row,es,attached,private)
            item['row']=row
        except ValueError as exc:
            item['error']=str(exc)
        result.append(item)
    if not result:
        raise ValueError('Faltan filas después de la cabecera.')
    return result


def key_for(kind,row):
    if kind=='mov':
        branch = row['tipo'] if row['tipo'].startswith('TRASPASO') else 'ORDEN'
        return row['cartera'],row['referencia'],branch
    if kind=='extra':
        return row['tipo'],row['isin'],row['fecha_operacion'][:7]
    return row['isin'],row['fecha_vl']


def equivalent(a,b):
    numeric={'precio','participaciones','bruto','neto','comisiones','gastos','impuestos','retenciones'}
    return a.keys()==b.keys() and all(a[k]==b[k] or (k in numeric and a[k] and b[k] and D(a[k])==D(b[k])) for k in a)


def month_range(start, stop):
    y,m=map(int,start.split('-'))
    while f'{y:04}-{m:02}'<=stop:
        yield f'{y:04}-{m:02}'
        y,m=(y+1,1) if m==12 else (y,m+1)


def evaluate(moves, prices, *, decisions=None, transfers=None):
    with localcontext() as ctx:
        ctx.prec=60
        return _evaluate(moves,prices,decisions=decisions,transfers=transfers)


def _evaluate(moves,prices, *, as_of=None, current_quotes=None, decisions=None, transfers=None):
    """Cierres por ejecución. Un traspaso entre meses conserva el efectivo en tránsito."""
    if not moves:
        return [],[],[]
    errors, warnings = [],[]
    legs=defaultdict(list)
    by_month=defaultdict(list)
    quotes={}
    for r in moves:
        by_month[r['fecha_operacion'][:7]].append(r)
        if r['traspaso_id'] and not r['traspaso_id'].startswith('EXT-'):
            legs[r['cartera'],r['traspaso_id']].append(r)
    for p in prices:
        key=p['fecha_vl'][:7],p['isin']
        if key not in quotes or p['fecha_vl']>quotes[key]['fecha_vl']:
            quotes[key]=p
    first=min(by_month)
    last=max([*by_month,*(k[0] for k in quotes)])
    if current_quotes is not None:
        last=as_of.isoformat()[:7]
    months = list(month_range(first,last))
    if len(months)>600:
        return [],['El histórico supera 50 años. Revisa las fechas.'],[]
    if len(months)*len({(r['cartera'],r['isin']) for r in moves})>25000:
        return [],['Demasiadas posiciones y meses para esta demostración.'],[]
    # Solo en la vista, el importe de salida permanece en tránsito hasta la
    # entrada. La discrepancia no crea efectivo residual ni un flujo externo.
    paired={}
    unresolved={}
    differences={}
    for key,rows in legs.items():
        out=[r for r in rows if r['tipo']=='TRASPASO_SALIDA']
        inc=[r for r in rows if r['tipo']=='TRASPASO_ENTRADA']
        if len(out)>1 or len(inc)>1:
            errors.append('Rama repetida en el traspaso '+key[1])
        elif not out or not inc:
            unresolved[key]='Traspaso sin pareja: '+key[1]
        elif out[0]['fecha_operacion']>inc[0]['fecha_operacion']:
            errors.append('Entrada anterior a la salida en '+key[1])
        elif D(out[0]['neto'])!=D(inc[0]['neto']):
            sent,received=D(out[0]['neto']),D(inc[0]['neto'])
            delta=received-sent
            def money(value):
                return format(value,'f').replace('.',',')+' €'
            message=(f"Importes distintos en el traspaso {key[1]} · "
                             f"Salida {out[0]['fecha_operacion']} de {money(sent)} · "
                             f"Entrada {inc[0]['fecha_operacion']} de {money(received)} · "
                     f"Diferencia pendiente {money(delta)}")
            if decisions is not None:
                # Ambas ramas completas identifican la decisión, incluso tras una reimportación.
                identity=json.dumps([out[0],inc[0]],sort_keys=True).encode()
                code=hashlib.sha256(identity).hexdigest()
                stamp,revision=decisions.get(code,(0,0))
                paired[key]=sent
                if transfers is not None:
                    transfers.append(dict(id=code,message=message,portfolio=key[0],
                        source=out[0]['fondo'],target=inc[0]['fondo'],accepted=stamp,
                        revision=revision,month=inc[0]['fecha_operacion'][:7]))
                if not stamp:
                    differences[key]=message
                    warnings.append(message)
            elif as_of is not None:
                paired[key]=sent
                warnings.append(message)
            else:
                unresolved[key]=message
    warnings.extend(unresolved.values())
    units=defaultdict(D)
    names,last_move={},{}
    previous=D(0)
    net_capital=D(0)
    transit=D(0)
    issues=set()
    periods=[]
    latest={}
    current=as_of.isoformat()[:7] if as_of else None
    if current and current==last:
        for q in [*prices,*(current_quotes or [])]:
            if q['fecha_vl']<=as_of.isoformat() and q['fecha_vl']>latest.get(q['isin'],{}).get('fecha_vl',''):
                latest[q['isin']]=q
    for month in months:
        y,m=map(int,month.split('-'))
        month_end=date(y,m,calendar.monthrange(y,m)[1])
        local_issues=set()
        added=removed=D(0)
        for row in sorted(by_month[month],key=lambda r:(r['fecha_operacion'],-SIGNS[r['tipo']])):
            typ=row['tipo']
            sign=SIGNS[typ]
            isin=row['isin']
            ref=row['traspaso_id']
            key=row['cartera'],ref
            amount=D(row['neto'])
            if sign:
                position=row['cartera'],isin
                units[position]+=sign*D(row['participaciones'])
                names[position]=row['fondo']
                last_move[position]=row['fecha_operacion']
                if units[position]<0:
                    errors.append('Saldo negativo en '+isin+' · '+row['fecha_operacion'])
            if ref and not ref.startswith('EXT-'):
                if key in unresolved:
                    issues.add(unresolved[key])
                else:
                    transit-=sign*paired.get(key,amount)
                    if key in differences and sign>0:
                        local_issues.add(differences[key])
            elif typ in ('COMPRA','TRASPASO_ENTRADA','COMISION'):
                added+=amount
            else:
                removed+=amount
        net_capital+=added-removed
        positions=[]
        estimates=[]
        live=month==current==last and all(r['fecha_operacion']<=as_of.isoformat() for r in by_month[month])
        partial=transit
        missing=[]
        for pos,qty in sorted(units.items()):
            if qty<=0:
                continue
            portfolio,isin=pos
            price=quotes.get((month,isin))
            if price and price['fecha_vl']<last_move[pos]:
                price=None
            if live and current_quotes is not None:
                # Los precios consultados solo participan en el último punto.
                price=latest.get(isin)
            elif live and (not price or price['fecha_vl']>as_of.isoformat()):
                price=latest.get(isin)
                if price:
                    estimates.append(price['fecha_vl'])
            if price and price.get('tipo')=='METAL' and price['fecha_vl']<last_move[pos]:
                price=None
            valuation=None
            if price is None:
                missing.append(isin)
            else:
                valuation=qty*D(price['precio'])
                partial+=valuation
            positions.append(dict(name=names[pos],portfolio=portfolio,isin=isin,units=format(qty,'f'),
                                  price=price and price['precio'],date=price and price['fecha_vl'],
                                  source=price and price['fuente'],value=euros(valuation),
                                  age=(month_end-date.fromisoformat(price['fecha_vl'])).days if price else None))
        final=None if missing or issues else partial
        profit=rate=None
        if previous is not None and final is not None:
            profit=final-previous-added+removed
            if previous+added>0:
                rate=euros(100*profit/(previous+added))
        periods.append(dict(month=month,positions=positions,missing=sorted(set(missing)),
            issues=sorted(issues),opening=euros(previous),inflow=euros(added),outflow=euros(removed),
            transit=euros(transit),partial=euros(partial),closing=euros(final),profit=euros(profit),
            rate=rate,cumulative=euros(None if final is None else final-net_capital)))
        if local_issues:
            periods[-1]['issues']=sorted(issues|local_issues)
            periods[-1]['provisional']=True
        if estimates:
            periods[-1]['oldest']=min(estimates)
        previous=final
    return periods,errors,warnings


def audit_history(book):
    """Contrasta las valoraciones guardadas con las operaciones normalizadas."""
    moves,_=portfolio_rows(dict(book['records'],extra=book['extra']))
    groups=defaultdict(list)
    for row in moves:
        groups[row['fecha_operacion'][:7]].append(row)
    held=defaultdict(D)
    seen=set()
    capital=previous=D(0)
    for entry,panel in zip(book['periods'],book['panel']):
        p={**entry,**panel}
        month=p['month']
        errors,notes=[],[]
        added=removed=D(0)
        executions=set()
        for r in groups[month]:
            key=key_for('mov',r)
            if key in seen:
                errors.append('Referencia de operación repetida')
            seen.add(key)
            execution=tuple(r[k] for k in ('fecha_operacion','cartera','tipo','isin','participaciones','neto'))
            if execution in executions:
                notes.append('Posible repetición con otra referencia · '+r['fecha_operacion']+' · '+r['isin'])
            executions.add(execution)
            sign=SIGNS[r['tipo']]
            if sign:
                held[r['cartera'],r['isin']]+=sign*D(r['participaciones'])
            if r['traspaso_id'] and not r['traspaso_id'].startswith('EXT-'):
                continue
            if sign>0 or r['tipo']=='COMISION':
                added+=D(r['neto'])
            else:
                removed+=D(r['neto'])
        capital+=added-removed
        if (euros(added),euros(removed),euros(capital))!=(p['inflow'],p['outflow'],p['capital']):
            errors.append('Aportaciones o traspasos descuadrados')
        actual={(x['portfolio'],x['isin']):D(x['units']) for x in p['positions']}
        if actual!={k:v for k,v in held.items() if v} or len(actual)!=len(p['positions']):
            errors.append('Participaciones descuadradas')
        for msg in entry['issues']:
            (notes if msg.startswith('Importes distintos') else errors).append(msg)
        market=D(0)
        for x in p['positions']:
            if not x['price'] or not x['date'] or x['date'][:7]!=month:
                errors.append('Falta precio del mes para '+x['name'])
                continue
            if x['age']>7:
                notes.append(x['name']+' · precio de hace '+str(x['age'])+' días al cierre')
            value=D(x['units'])*D(x['price'])
            market+=value
            if euros(value)!=x['value']:
                errors.append('Valoración descuadrada de '+x['name'])
        close=p['closing']
        if close is None or p['missing']:
            errors.append('Valoración incompleta')
        else:
            if euros(market)!=p['market'] or euros(market+D(p['transit']))!=close:
                errors.append('Revisa el valor de mercado y el efectivo en tránsito')
            if previous is None or p['profit'] is None:
                errors.append('Falta el saldo inicial para comprobar el beneficio')
            elif p['opening']!=euros(previous) or abs(D(close)-previous-added+removed-D(p['profit']))>CENT:
                errors.append('Beneficio mensual descuadrado')
        previous=D(close) if close is not None else None
        yield month,errors,notes


def panel_history(periods, movements, prices, *, today=None):
    """Deriva el detalle por ISIN de los cierres guardados sin reescribirlos.

    Una transferencia es flujo del fondo, pero no de la cartera. El resultado
    por fondo incluye las ventas y distribuciones pasadas del ámbito local.
    """
    with localcontext() as ctx:
        ctx.prec = 60
        today=today or date.today()
        view=periods
        if any(p['issues'] or p['missing'] for p in periods):
            projected,errors,_=_evaluate(movements,prices,as_of=today)
            if not errors and [p['month'] for p in projected]==[p['month'] for p in periods]:
                view=projected
        panel = _panel_history(view, movements)
        for saved,shown,item in zip(periods,view,panel):
            if saved['closing'] is not None or shown['closing'] is None:
                continue
            item['provisional']=True
            for key in ('opening','closing','profit','rate','cumulative','transit'):
                item[key]=shown[key]
            if 'oldest' in shown:
                item['asOf']=today.isoformat()
                item['oldest']=shown['oldest']
        # La TWR estricta solo utiliza cierres y precios originales.
        _time_weighted(panel, periods, movements, prices)
        return panel


def _panel_history(periods, movements):
    months = defaultdict(list)
    for row in movements:
        months[row['fecha_operacion'][:7]].append(row)
    result = []
    names, previous, metadata = {}, {}, {}
    net = defaultdict(D)
    # Coste medio económico por cartera e ISIN. No hereda los lotes fiscales.
    held, costs = defaultdict(D), defaultdict(D)
    sales, transfers = defaultdict(D), defaultdict(D)
    capital = D(0)
    for p in periods:
        month = p['month']
        inflows, outflows = defaultdict(D), defaultdict(D)
        purchases = charges = D(0)
        incomplete = False
        for row in sorted(months[month],key=lambda r:(r['fecha_operacion'],-SIGNS[r['tipo']])):
            isin = row['isin']
            names[isin] = row['fondo']
            metadata[isin]=row
            typ, amount = row['tipo'], D(row['neto'])
            key = row['cartera'],isin
            if SIGNS[typ] > 0:
                held[key] += D(row['participaciones'])
                costs[key] += amount
            elif SIGNS[typ] < 0:
                units = D(row['participaciones'])
                released = costs[key] if units == held[key] else costs[key]*units/held[key]
                if row.get('clase')=='METAL' and not units:
                    released=min(amount,costs[key])
                held[key] -= units
                costs[key] -= released
                results = sales if typ == 'VENTA' else transfers
                results[isin] += amount-released
            positive = typ in ('COMPRA','TRASPASO_ENTRADA','COMISION')
            (inflows if positive else outflows)[isin] += amount
            net[isin] += amount if positive else -amount
            if not row['traspaso_id'] or row['traspaso_id'].startswith('EXT-'):
                capital += amount if positive else -amount
            if typ == 'COMPRA':
                purchases += amount
            if typ == 'COMISION':
                charges += amount
            else:
                for key in ('comisiones','gastos','impuestos','retenciones'):
                    if row[key]:
                        charges += D(row[key])
                    else:
                        incomplete = True
        holdings = defaultdict(list)
        for pos in p['positions']:
            holdings[pos['isin']].append(pos)
        funds = []
        invested = market = D(0)
        complete = True
        for isin in names:
            parts = holdings[isin]
            qty = sum((D(x['units']) for x in parts),D(0))
            priced = all(x['price'] is not None for x in parts)
            quote = parts[0] if parts and priced else {}
            value = qty*D(quote['price']) if quote else None if parts else D(0)
            cost = sum((costs[x['portfolio'],isin] for x in parts),D(0))
            invested += cost
            if value is None:
                complete = False
            else:
                market += value
            latent = value-cost if value is not None and qty else None
            opening = previous.get(isin,D(0))
            profit = rate = base = None
            if value is not None and opening is not None:
                profit = value-opening-inflows[isin]+outflows[isin]
                base = opening+inflows[isin]
                if base>0:
                    rate = euros(100*profit/base)
            meta=metadata[isin]
            funds.append(dict(isin=isin,asset=meta.get('clase','FONDO'),ticker=meta.get('ticker'),exchange=meta.get('mercado'),name=names[isin],units=format(qty,'f'),closed=not parts,
                              date=quote.get('date'),price=quote.get('price'),source=quote.get('source'),
                              value=euros(value),net=euros(net[isin]),base=euros(base),profit=euros(profit),rate=rate,
                              invested=euros(cost),average=euros(cost/qty if qty else None),
                              latent=euros(latent),latentRate=euros(100*latent/cost if cost and latent is not None else None),
                              sales=euros(sales[isin]),transfers=euros(transfers[isin]),
                              gain=euros(None if value is None else value-net[isin])))
            previous[isin] = value
        latent = market-invested if complete else None
        result.append(dict(month=month,capital=euros(capital),purchases=euros(purchases),
                           invested=euros(invested),market=euros(market if complete else None),
                           latent=euros(latent),latentRate=euros(100*latent/invested if complete and invested else None),
                           sales=euros(sum(sales.values())),transfers=euros(sum(transfers.values())),
                           charges=euros(charges),incompleteCosts=incomplete,funds=funds))
    return result


def _time_weighted(panel, periods, movements, prices):
    """TWR local. Flujos al final del día, con VL independientes de las ejecuciones."""
    quotes = {(r['fecha_vl'],r['isin']):D(r['precio']) for r in prices}
    calendar_rows = defaultdict(lambda: defaultdict(list))
    for row in movements:
        day = row['fecha_operacion']
        calendar_rows[day[:7]][day].append(row)
    # La entrada cancela exactamente el efectivo enviado, incluso entre meses.
    sent={(r['cartera'],r['traspaso_id']):D(r['neto']) for r in movements
          if r['tipo']=='TRASPASO_SALIDA'}
    units = defaultdict(D)
    transit = base = D(0)
    factor = D(1)
    problem = None
    for item, period in zip(panel,periods):
        if period['issues'] and not problem:
            problem = 'Traspaso pendiente de conciliación'
        for day, rows in sorted(calendar_rows[period['month']].items()):
            incoming = outgoing = D(0)
            for row in rows:
                typ, ref = row['tipo'], row['traspaso_id']
                amount = D(row['neto'])
                if SIGNS[typ]:
                    units[row['isin']] += SIGNS[typ]*D(row['participaciones'])
                if ref and not ref.startswith('EXT-'):
                    transit -= SIGNS[typ]*sent.get((row['cartera'],ref),amount)
                elif typ in ('COMPRA','TRASPASO_ENTRADA','COMISION'):
                    incoming += amount
                else:
                    outgoing += amount
            if problem or not (incoming or outgoing):
                continue
            after = transit
            for isin,qty in units.items():
                if not qty:
                    continue
                price = quotes.get((day,isin))
                if price is None:
                    problem = f'Falta VL de {isin} el {day}'
                    break
                after += qty*price
            if problem:
                break
            # En la primera inversión o tras liquidar, el desembolso es la base.
            before = after + outgoing - incoming if base else after + outgoing
            denominator = base or incoming
            if denominator<=0 or before<0:
                problem = 'No hay una base válida para el flujo del '+day
                break
            factor *= before/denominator
            base = after

        # El cierre es un punto de consulta. No rompe el encadenamiento de
        # otros meses si falta un precio fuera de los días con flujos.
        reason = problem
        dates = {x['date'] for x in period['positions']}
        if not reason and period['closing'] is None:
            reason = 'Cierre pendiente de valoración'
        if not reason and len(dates)>1:
            reason = 'Los VL de cierre tienen fechas distintas'
        if not reason and dates and next(iter(dates))<max(calendar_rows[period['month']],default=''):
            reason = 'Falta valoración tras la última operación'
        if not reason:
            final = D(period['transit'])+sum(D(x['units'])*D(x['price']) for x in period['positions'])
            if not base and final:
                reason = 'Falta valoración inicial'
            else:
                growth = factor*final/base if base else factor
                item['twr'] = str((growth-1)*100)
        if reason:
            item['twr'] = None
        item['twrNote'] = reason or 'Desde el inicio · Ámbito local'

def current_view(records, quotes, today, *, decisions=None):
    """Calcula Actual incluso antes de la primera importación del mes."""
    cutoff=today.isoformat()
    moves,prices=portfolio_rows(records)
    moves=[r for r in moves if r['fecha_operacion']<=cutoff]
    prices=[r for r in prices if r['fecha_vl']<=cutoff]
    with localcontext() as ctx:
        ctx.prec=60
        periods,errors,warnings=_evaluate(moves,prices,as_of=today,current_quotes=quotes,decisions=decisions)
        if errors or not periods:
            return None
        p=periods[-1]
        item=_panel_history(periods,moves)[-1]
        # Los avisos se conservan aunque el cálculo provisional empareje las ramas.
        return dict(p,**item,live=True,
                    asOf=cutoff,provisional=True,issues=warnings,
                    lastMove=max(r['fecha_operacion'] for r in moves),
                    twr=None,twrNote='Solo disponible para cierres')
