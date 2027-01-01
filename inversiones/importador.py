"""Libro de demostración. Cada lote confirmado conserva una instantánea inmutable."""
from decimal import Decimal
import csv
import io
from datetime import date, timedelta
import hashlib
import json
from pathlib import Path

from escenario import three_years, sample_balances
from fondos import portfolio_rows, panel_history, parse, key_for, equivalent, evaluate, HEADERS

EXAMPLES = Path(__file__).resolve().parent / 'ejemplos'


def examples():
    return {k: (EXAMPLES / (file+'.csv')).read_text(encoding='utf-8')
            for k, file in [('mov', 'movimientos'), ('vl', 'precios')]}


def load(conn, batch):
    if not batch:
        return {'mov': [], 'vl': [], 'fiscal': [], 'periods': []}
    return json.loads(conn.execute('SELECT body FROM fund_batches WHERE id=?', (batch,)).fetchone()[0])


def summary(book):
    return {'counts': {k: len(book[k]) for k in HEADERS}, 'periods': book['periods']}


def active_batch(conn,revision):
    if not revision:
        return None
    parent, undone = conn.execute('SELECT parent,undone FROM fund_batches WHERE id=?',(revision,)).fetchone()
    return parent if undone else revision


def transfer_decisions(conn):
    return {key.split('/',1)[1]:(json.loads(body),rev) for key,body,rev in
            conn.execute("SELECT key,body,revision FROM settings WHERE key LIKE 'reconcile/%'")}


def read(conn, revision, cutoff=0, *, private=False):
    book = load(conn, revision)
    history = [dict(id=i, created=t, undo=u, months=json.loads(m)) for i,t,u,m in
               conn.execute('SELECT id, created, undone, changed FROM fund_batches WHERE id>? ORDER BY id DESC',(cutoff,))]
    versions = {}
    for month, batch, data in conn.execute('SELECT month,batch,body FROM fund_closings WHERE batch>? ORDER BY batch DESC',(cutoff,)):
        versions.setdefault(month, []).append({'batch': batch, 'period': json.loads(data)})
    moves,prices=portfolio_rows(book)
    transfers=[]
    if private and any(p['issues'] for p in book['periods']):
        # Derivar la vista vigente sin alterar los lotes ni sus versiones históricas.
        book['periods'],errors,_=evaluate(moves,prices,decisions=transfer_decisions(conn),transfers=transfers)
        if errors:
            raise ValueError()
        for period in book['periods']:
            versions[period['month']][0]['period']=period
    return dict(revision=revision, csvPriority=book.get('csvPriority',{}), transfers=transfers, examples=examples(), active=active_batch(conn,revision), history=history, versions=versions,
                sample=book.get('sample'), panel=panel_history(book['periods'],moves,prices),
                extra=book.get('extra',[]),records={k:book[k] for k in HEADERS}, **summary(book))


def balance_csv(text, book):
    """Adapt compact account statements to reversible SALDO entries."""
    source=csv.reader(io.StringIO(text),delimiter=';',strict=True)
    header=next(source)
    if header not in (['fecha','cuenta','saldo_eur','estado'],['fecha','cuenta','saldo_eur','estado','tipo']):
        raise ValueError('Cabecera de saldos incorrecta.')
    out=io.StringIO()
    out.write(HEADERS['mov']+'\n')
    writer=csv.writer(out,delimiter=';')
    aliases={(r['cartera'],r['fondo'].lower()):r['isin'] for x in book.get('extra',[])
             if (r:=x['row'])['tipo']=='SALDO'}
    seen=set()
    skipped=[]
    for cells in source:
        if not cells:
            continue
        if len(cells)!=len(header):
            raise ValueError(f'Fila de saldos incompleta en línea {source.line_num}.')
        day,name,value,state,*kind=[c.strip() for c in cells]
        try:
            when=date.fromisoformat(day)
        except ValueError:
            raise ValueError(f'Fecha inválida en línea {source.line_num}. Usa AAAA-MM-DD.') from None
        if state.lower().startswith(('provisional','estimad','interpolad')):
            skipped.append(day)
            continue
        if (state.lower() not in ('cierre','registrado','reconstruido al cierre','real')
                or when.year>2100 or when>=date.today() or (when+timedelta(days=1)).month==when.month):
            raise ValueError(f'Comprueba el estado y la fecha de fin de mes en línea {source.line_num}.')
        account=(kind[0] if kind else 'Corriente',name.lower())
        key=(account,day[:7])
        if key in seen:
            raise ValueError(f'Saldo repetido para la misma cuenta en {day[:7]}.')
        seen.add(key)
        alias=aliases.get(account) or 'CTA-'+hashlib.sha256('|'.join(account).encode()).hexdigest()[:20].upper()
        writer.writerow([day,'',account[0],'Extracto','SALDO',alias,name,'',value.replace(',','.'),'EUR']+['']*7)
    if not seen:
        raise ValueError('No hay cierres para importar. Se omiten estimaciones y saldos provisionales.')
    return out.getvalue(),skipped


def apply_rows(book, data, batch, private=False):
    files = data['files']
    es = data.get('es', False)
    attached = data.get('attached', '')
    if (not isinstance(files,dict) or not files or files.keys()-HEADERS.keys()
            or not all(isinstance(s,str) for s in files.values())
            or not isinstance(es,bool) or not isinstance(attached,str)):
        raise ValueError()
    changes = []
    grouped = {}
    for kind, text in files.items():
        try:
            skipped=[]
            compact=private and kind=='mov' and text.lstrip('\ufeff').startswith('fecha;cuenta;saldo_eur;')
            if compact:
                text,skipped=balance_csv(text.lstrip('\ufeff'),book)
            rows = parse(kind,text,False if compact else es,attached.strip().upper(),private=private)
            if skipped and 'notes' in rows[0]:
                rows[0]['notes'].append('Saldos provisionales o estimados omitidos · '+', '.join(skipped))
        except (ValueError,csv.Error) as exc:
            changes.append(dict(source=kind,line=1,status='error',detail=str(exc)))
            continue
        for item in rows:
            grouped.setdefault(item['source'],[]).append(item)
    if data.get('monthly'):
        dates={item['row'].get('fecha_operacion',item['row'].get('fecha_vl',''))[:7]
               for group in grouped.values() for item in group if 'row' in item}
        if len(dates)>1 or set(files)!={'mov'}:
            raise ValueError()
    for kind,rows in grouped.items():
        book.setdefault(kind,[])
        index = {} if kind=='fiscal' else {key_for(kind,x['row']): x for x in book[kind]}
        seen = set()
        if kind=='fiscal' and all('row' in x for x in rows):
            # Se sustituye la fotografía completa del ISIN, nunca un fragmento suelto.
            isin = rows[0]['row']['isin']
            prior = [x['row'] for x in book[kind] if x['row']['isin']==isin]
            same = prior == [x['row'] for x in rows]
            if not same:
                book[kind] = [x for x in book[kind] if x['row']['isin']!=isin]
        elif kind=='fiscal':
            prior, same = [], False
        for item in rows:
            change = dict(source=kind,line=item['line'],status='error',detail=item.get('error',''))
            changes.append(change)
            if 'error' in item:
                continue
            row = item['row']
            change.update(row=row, notes=item['notes'])
            status = 'new'
            if kind=='fiscal':
                if same:
                    status = 'duplicate'
                elif prior:
                    status = 'correction'
                    change['detail'] = 'Sustituye la fotografía fiscal completa del fondo.'
            else:
                key = key_for(kind,row)
                old = index.get(key)
                if old:
                    if equivalent(old['row'], row):
                        status = 'duplicate'
                    elif kind=='mov' or key in seen:
                        change['detail'] = 'Clave repetida con datos distintos. Revisa la línea o revierte el lote original.'
                        continue
                    else:
                        status = 'correction'
                        change['detail'] = 'Sustituye el dato anterior de '+old['row']['precio']+' '+old['row']['divisa']+'.'
                        book[kind].remove(old)
                seen.add(key)
            change['status'] = status
            if status!='duplicate':
                item['batch'] = batch
                book[kind].append(item)
                if kind!='fiscal':
                    index[key] = item
    return changes


def imported_accounts(book):
    balances={}
    for item in book.get('extra',[]):
        r=item['row']
        if r['tipo']=='SALDO':
            rows=balances.setdefault(r['fecha_operacion'][:7],[])
            rows.append(dict(id=8000000000000+len(rows),name=r['fondo'],type=r['cartera'],
                             cents=int(Decimal(r['precio'])*100)))
    return balances


def same_accounts(left,right):
    def signature(rows):
        return sorted((a['type'],a['name'].strip().casefold(),a['cents']) for a in rows)
    return signature(left)==signature(right)


def balance_conflicts(conn,book,changes):
    months={x['row']['fecha_operacion'][:7] for x in changes
            if x['status']!='error' and (x.get('row') or {}).get('tipo')=='SALDO'}
    if not months:
        return {}
    imported=imported_accounts(book)
    conflicts={}
    for month in sorted(months):
        record=conn.execute('SELECT body,revision FROM settings WHERE key=?',('personal/'+month,)).fetchone()
        if not record or book.get('csvPriority',{}).get(month)==record[1]:
            continue
        manual=json.loads(record[0])
        if not same_accounts(manual,imported[month]):
            conflicts[month]=dict(manual=manual,csv=imported[month],revision=record[1])
    return conflicts


def process(conn, data=None, *, private=False):
    revision = conn.execute('SELECT coalesce(max(id),0) FROM fund_batches').fetchone()[0]
    cutoff=0
    if private:
        start=conn.execute("SELECT body FROM settings WHERE key='private_start'").fetchone()
        cutoff=int(start[0]) if start else revision
    if data is None:
        return read(conn, revision, cutoff,private=private)
    if not isinstance(data,dict) or type(data.get('revision')) is not int:
        raise ValueError()
    if data['revision']!=revision:
        return None
    batch = revision+1
    book = load(conn,revision)
    before = {p['month']:p for p in book['periods']}
    parent, undone = active_batch(conn,revision), None
    if data.get('action')=='undo' and parent:
        undone = parent
        parent = conn.execute('SELECT parent FROM fund_batches WHERE id=?',(undone,)).fetchone()[0]
        book = load(conn,parent)
        changes = []
    elif not private and data.get('action')=='example' and not any(book[k] for k in HEADERS):
        changes = apply_rows(book,{'files':three_years()},batch)
        book['sample'] = dict(batch=batch,balances=sample_balances())
    elif data.get('action')=='import':
        changes = apply_rows(book,data,batch,private)
    else:
        raise ValueError()
    if sum(len(book[k]) for k in HEADERS)+len(book.get('extra',[]))>15000:
        raise ValueError('Demasiadas filas activas para esta demostración.')
    try:
        moves,prices=portfolio_rows(book)
        periods,errors,warnings=evaluate(moves,prices)
    except ValueError as exc:
        periods,errors,warnings=[],[str(exc)],[]
    if any(x['status']=='error' for x in changes):
        errors.append('Corrige las filas con error antes de guardar el lote.')
    book['periods'] = periods
    after = {p['month']:p for p in periods}
    changed = sorted(k for k in before.keys() | after.keys() if before.get(k)!=after.get(k))
    conflicts=balance_conflicts(conn,book,changes) if private and not errors else {}
    selected=data.get('useCSV',[])
    if not isinstance(selected,list) or any(not isinstance(m,str) or m not in conflicts for m in selected):
        raise ValueError()
    can_save = not errors and bool(conflicts or undone or any(x['status']!='duplicate' for x in changes))
    shown=periods
    if private and warnings and not errors:
        shown,_,warnings=evaluate(moves,prices,decisions=transfer_decisions(conn))
        reviewed={key[7:] for key,body in conn.execute("SELECT key,body FROM settings WHERE key LIKE 'review/%'") if json.loads(body)}
        warnings=[msg for msg in warnings if msg not in reviewed]
    review = bool(undone or warnings or any(x['status']=='correction' or
                  (x['status']=='new' and x['notes']) for x in changes))
    token = hashlib.sha256(json.dumps([revision,undone,book,changes,conflicts],sort_keys=True).encode()).hexdigest()
    result = dict(revision=revision,token=token,conflicts=conflicts,changes=changes,errors=errors,warnings=warnings,
                  changed=changed,canSave=can_save,review=review,undo=undone,**summary(book))
    if 'confirm' not in data:
        result['periods']=shown
        return result
    if not can_save or data['confirm']!=token or (review and data.get('reviewed') is not True):
        raise ValueError()
    for month in selected:
        book.setdefault('csvPriority',{})[month]=conflicts[month]['revision']
    if conflicts and not selected and all(x['status']=='duplicate' for x in changes):
        return read(conn,revision,cutoff,private=private)
    conn.execute('INSERT INTO fund_batches(id,parent,undone,body,changed) VALUES(?,?,?,?,?)',
                 (batch,parent or None,undone,json.dumps(book),json.dumps(changed)))
    save_closings(conn,batch,changed,after)
    if private:
        conn.execute("INSERT OR IGNORE INTO settings VALUES('private_start',?,1)",(str(cutoff),))
    return read(conn,batch,cutoff,private=private)


def save_closings(conn,batch,changed,after):
    conn.executemany('INSERT INTO fund_closings(month,batch,body) VALUES(?,?,?)',
                     [(m,batch,json.dumps(after.get(m))) for m in changed])


def migrate(conn, version):
    if version<3:
        conn.execute("""CREATE TABLE fund_batches(
            id INTEGER PRIMARY KEY, parent INTEGER REFERENCES fund_batches(id),
            undone INTEGER REFERENCES fund_batches(id), created TEXT DEFAULT CURRENT_TIMESTAMP,
            body TEXT NOT NULL, changed TEXT NOT NULL)""")
    if version<4:
        conn.execute("""CREATE TABLE fund_closings(
            month TEXT, batch INTEGER REFERENCES fund_batches(id),
            body TEXT NOT NULL, PRIMARY KEY(month,batch))""")
        for batch,body,months in conn.execute('SELECT id,body,changed FROM fund_batches'):
            save_closings(conn,batch,json.loads(months),{p['month']:p for p in json.loads(body)['periods']})
