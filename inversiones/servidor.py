"""Servidor de demostración con ajustes y cierres ficticios. Sin dependencias externas."""
import argparse
import hashlib
import contextlib
import json
import math
import mimetypes
import os
import sqlite3
import shutil
import importador
from importador import imported_accounts, same_accounts
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timezone
from urllib.request import build_opener, HTTPRedirectHandler, Request
from urllib.error import HTTPError
from http.client import HTTPException
from fondos import current_view, number, audit_history
from decimal import Decimal, localcontext
from fondos import valid_isin, LISTED
import re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
PROJECT = ROOT.parent if (ROOT.parent/'repository.yaml').is_file() else ROOT
WEB = ROOT / 'web'
VERSION = 5
APP_VERSION = json.loads(next(line.split(':',1)[1] for line in
    (ROOT/'config.yaml').read_text().splitlines() if line.startswith('version:')))
DOT_FILES = {
    '/Instrucciones-Dot.txt': ROOT/'Instrucciones-Dot.txt',
    '/MyInvestor-2024-03.csv': ROOT/'ejemplos'/'MyInvestor-2024-03.csv',
}


def check_db(conn):
    if conn.execute("PRAGMA integrity_check").fetchall() != [('ok',)] or conn.execute("PRAGMA foreign_key_check").fetchall():
        raise ValueError("Base dañada. Restaura la copia compatible en otro directorio.")


def backup(conn, target):
    target.touch(mode=0o600, exist_ok=False)
    with contextlib.closing(sqlite3.connect(target)) as dst:
        conn.backup(dst)
        check_db(dst)


def open_existing(path):
    conn = sqlite3.connect(path.resolve().as_uri()+'?mode=rw', uri=True)
    conn.execute("PRAGMA foreign_keys=ON")
    return conn


def prepare(path, create=False):
    if path.resolve().is_relative_to(PROJECT):
        raise ValueError("El directorio de datos debe estar fuera del proyecto.")
    if create:
        path.parent.mkdir(parents=True, mode=0o700, exist_ok=True)
        path.touch(mode=0o600, exist_ok=False)
    with contextlib.closing(open_existing(path)) as conn:
        check_db(conn)
        if create:
            conn.executescript('''BEGIN;
                CREATE TABLE settings(key TEXT PRIMARY KEY, body TEXT NOT NULL, revision INTEGER NOT NULL);
                PRAGMA user_version=1;
                COMMIT;''')
        version = conn.execute('PRAGMA user_version').fetchone()[0]
        if not 1 <= version <= VERSION:
            raise ValueError("Versión no compatible. Revisa la ruta y la copia de seguridad.")
        if version < VERSION:
            conn.execute('BEGIN IMMEDIATE')
            with conn, contextlib.closing(open_existing(path)) as reader:
                if conn.execute('PRAGMA user_version').fetchone()[0]!=version:
                    raise ValueError('La versión ha cambiado. Reinicia la aplicación.')
                if not create:
                    if shutil.disk_usage(path.parent).free < 3*path.stat().st_size + 1024**2:
                        raise ValueError('Espacio insuficiente para migrar con copia.')
                    target=path.with_suffix(f'.v{version}.sqlite3')
                    index=1
                    while target.exists():
                        target=path.with_suffix(f'.v{version}.{index}.sqlite3')
                        index+=1
                    backup(reader, target)
                if version == 1:
                    conn.execute('CREATE TABLE revisions(key TEXT, body TEXT NOT NULL, revision INTEGER, PRIMARY KEY(key,revision))')
                    conn.execute('INSERT INTO revisions SELECT key,body,revision FROM settings')
                importador.migrate(conn,version)
                conn.execute(f'PRAGMA user_version={VERSION}')
                validate_schema(conn)
                check_db(conn)
        validate_schema(conn)


def validate_schema(conn):
    conn.execute('SELECT id,parent,undone,created,body,changed FROM fund_batches LIMIT 0')
    conn.execute('SELECT month,batch,body FROM fund_closings LIMIT 0')
    conn.execute('SELECT key,body,revision FROM settings LIMIT 0')
    conn.execute('SELECT key,body,revision FROM revisions LIMIT 0')


def integer(n, top):
    return type(n) is int and 0 <= n <= top


def valid_layout(data):
    if not isinstance(data,dict) or set(data)!={'groups','categories','owners'}:
        return False
    for field,base in [('groups',{'funds','metal','listed'}),('categories',{'fija','variable','oro','cripto','cash'})]:
        labels=data[field]
        if not isinstance(labels,dict) or not base<=labels.keys() or len(labels)>50:
            return False
        if not all((k in base or re.fullmatch('custom[0-9]{1,14}',k))
                   and isinstance(v,str) and 0<len(v.strip())<=40 for k,v in labels.items()):
            return False
        if len({v.strip().casefold() for v in labels.values()})!=len(labels):
            return False
    return isinstance(data['owners'],dict) and all(re.fullmatch('[A-Z0-9_-]{1,32}',k)
        and v in data['groups'] for k,v in data['owners'].items())


def valid(key, data, private=False):
    if key==('layout' if private else 'trial-layout'):
        return valid_layout(data)
    if key == 'plan':
        limits = dict(fija=100, variable=100, liquido=100, mensual=99999999, gastos=99999999,
                      meses=120, reserva=99999999, indice=6)
        return (isinstance(data, dict) and data.keys() == limits.keys()
                and all(type(data[k]) in (int,float) and 0 <= data[k] <= v for k,v in limits.items())
                and integer(data['indice'],6) and integer(data['meses'],120)
                and math.isclose(sum(data[k] for k in ('fija','variable','liquido')),100))
    if isinstance(key,str) and key.startswith(('review/' if private else 'trial-review/')+'Importes distintos en el traspaso '):
        return len(key)<=1024 and integer(data,2**53-1)
    if isinstance(key,str) and ((key.startswith('class/') and
            (valid_isin(key[6:]) if private else re.fullmatch('XX[A-Z0-9]{10}',key[6:])))
            or (key.startswith('metal/') and re.fullmatch('[A-Z0-9_-]{1,32}',key[6:])
                and key[6:].startswith('XX') != private)):
        if isinstance(data,dict):
            return (sum(v for v in data.values() if type(v) is int)==10000
                    and all(re.fullmatch('fija|variable|oro|cripto|custom[0-9]{1,14}',k)
                            and integer(v,10000) and v for k,v in data.items()))
        return data in ('fija','variable','pendiente','oro','cripto')
    if not isinstance(key,str) or not isinstance(data,list) or len(data)>100:
        return False
    group, _, month = key.partition('/')
    if group==('personal' if private else 'liquid') or (not private and re.fullmatch(r'sample-[1-9][0-9]{0,15}',group)):
        if not re.fullmatch(r'(?:19[0-9]{2}|20[0-9]{2}|2100)-(?:0[1-9]|1[0-2])',month):
            return False
    elif private or group != 'accounts' or month not in map(str,range(12,25)):
        return False
    types = ['Corriente','Ahorro']
    ids=set()
    for item in data:
        if not isinstance(item,dict) or set(item) != {'id','name','type','cents'}:
            return False
        if not (integer(item['id'],2**53-1) and item['id'] not in ids and item['type'] in types
                and isinstance(item['name'],str) and 0<len(item['name'].strip())<=32
                and integer(item['cents'],9999999999)):
            return False
        ids.add(item['id'])
    return True


def state(path, update=None, *, private=False):
    with contextlib.closing(open_existing(path)) as conn, conn:
        conn.execute('BEGIN IMMEDIATE' if update else 'BEGIN')
        if conn.execute('PRAGMA user_version').fetchone()[0] != VERSION:
            raise ValueError()
        if update is None:
            result = {}
            for key, body, rev in conn.execute('SELECT key,body,revision FROM settings'):
                if key.startswith(('snapshot/','quote/','reconcile/')) or key=='private_start' or (private and key.startswith(('accounts/','sample-','class/XX','metal/XX','liquid/','trial-review/','trial-layout'))):
                    continue
                data=json.loads(body)
                if not valid(key,data,private):
                    raise ValueError()
                result[key]={'data':data,'revision':rev}
            return result
        key, data, revision = update['key'], update['data'], update['revision']
        if not valid(key,data,private) or not integer(revision,2**53-1):
            raise ValueError()
        old = conn.execute('SELECT revision FROM settings WHERE key=?',(key,)).fetchone()
        if revision != (old[0] if old else 0):
            return None
        row=(key,json.dumps(data,ensure_ascii=False,allow_nan=False),revision+1)
        conn.execute('INSERT INTO revisions VALUES(?,?,?)',row)
        conn.execute('INSERT OR REPLACE INTO settings VALUES(?,?,?)',row)
        return {'revision':revision+1}


class FinectRedirect(HTTPRedirectHandler):
    """Solo de la URL corta a la ficha HTTPS del mismo ISIN, una vez."""
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        prefix='https://www.finect.com/fondos-inversion/'
        isin=req.full_url.removeprefix(prefix)
        if (req.full_url!=prefix+isin or not valid_isin(isin)
                or not re.fullmatch(re.escape(req.full_url)+r'-[A-Za-z0-9_-]+',newurl)):
            return None
        return super().redirect_request(req,fp,code,msg,headers,newurl)


def finect_quote(isin):
    if not valid_isin(isin):
        raise ValueError()
    request=Request('https://www.finect.com/fondos-inversion/'+isin,
                    headers={'Accept':'text/html','User-Agent':'Inversiones-HA/0.11'})
    with build_opener(FinectRedirect).open(request,timeout=6) as response:
        page=response.read(2500000).decode('utf8')
    # Comprobar la ficha, el importe y la divisa por separado de la fecha.
    return parse_finect(page,isin)


def parse_finect(page,isin):
    if not re.search(r'<title[^>]*>\s*'+isin+r'\b',page):
        raise ValueError()
    body=page.replace(r'\"','"')
    offer=re.search(r'"offers":\{"@type":"Offer","price":"([\d.]+)","priceCurrency":"EUR"',body)
    quote=re.search(r'"lastQuote":\{"datetime":"(\d{4}-\d\d-\d\d)T[^"]+","price":([\d.]+),',body)
    if not offer or not quote or number(offer[1])!=number(quote[2]) or number(quote[2])<=0:
        raise ValueError()
    if date.fromisoformat(quote[1])>date.today():
        raise ValueError()
    return dict(isin=isin,fecha_vl=quote[1],precio=quote[2],divisa='EUR',tipo='VL',fuente='Finect')


# El mercado procede del CSV. Nunca buscar por nombre ni elegir otra bolsa.
MARKETS={
    **dict.fromkeys(('XETRA','XETR','GER','DE','XETRA EUR'),('DE','GER','Xetra')),
    **dict.fromkeys(('MADRID','XMAD','BME','MCE','MC','BOLSA DE MADRID'),('MC','MCE','Madrid')),
}
def listing(f):
    market=MARKETS.get((f.get('exchange') or '').strip().upper())
    if not market:
        raise ValueError('Mercado no compatible. Usa CSV.')
    suffix,venue,label=market
    ticker=(f.get('ticker') or '').strip().upper().removesuffix('.'+suffix).removesuffix(':'+venue+':EUR').removesuffix(':'+venue)
    if not re.fullmatch('[A-Z0-9][A-Z0-9-]{0,14}',ticker):
        raise ValueError('Símbolo no válido para esta bolsa. Revisa el CSV.')
    return ticker+'.'+suffix,ticker+':'+venue,label

def market_page(url):
    req=Request(url,headers={'User-Agent':'Inversiones-HA/0.11'})
    with build_opener(FinectRedirect).open(req,timeout=18 if url.startswith('https://markets.ft.com/') else 8) as response:
        return response.read(500000).decode('utf8')

def market_quote(f,day,price,source):
    if day>date.today() or day.year<1970 or number(price)<=0:
        raise ValueError()
    return dict(isin=f['isin'],fecha_vl=day.isoformat(),precio=price,divisa='EUR',
                tipo='VL' if f['asset']=='FONDO' else f['asset'],fuente=source)

def yahoo_quote(f):
    symbol,venue,label=listing(f)
    raw=market_page('https://query1.finance.yahoo.com/v8/finance/chart/'+symbol+'?interval=1d&range=5d')
    chart=json.loads(raw,parse_float=str)['chart']
    meta=chart['result'][0]['meta']
    if (chart.get('error') or meta['symbol']!=symbol or meta['currency']!='EUR'
            or meta['exchangeName']!=venue.split(':')[1]):
        raise ValueError()
    day=datetime.fromtimestamp(meta['regularMarketTime'],timezone.utc).date()
    return market_quote(f,day,str(meta['regularMarketPrice']),'Yahoo Finance '+label)

def ft_quote(f):
    if f['asset']=='FONDO':
        section,symbol,label='funds',f['isin']+':EUR',''
    else:
        _,symbol,label=listing(f)
        section='equities' if f['asset']=='ACCION' else 'etfs'
        if section=='etfs':
            symbol+=':EUR'
    html=market_page('https://markets.ft.com/data/'+section+'/tearsheet/summary?s='+symbol)
    if not re.search(r'<title>[^<]*, '+re.escape(symbol)+r' summary - FT.com</title>',html):
        raise ValueError()
    price=re.search(r'Price \(EUR\)</span><span class="mod-ui-data-list__value">([0-9,.]+)</span>',html)
    if not price or not re.fullmatch(r'(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?',price[1]):
        raise ValueError()
    stamp=re.search(r'<div class="mod-disclaimer">[^<]*as of (\w{3} \d{1,2} \d{4})\b',html[price.end():price.end()+5000])
    if not stamp:
        raise ValueError()
    day=datetime.strptime(stamp[1],'%b %d %Y').date()
    return market_quote(f,day,price[1].replace(',','.'),('Financial Times '+label).strip())

def fetch_quote(f):
    if not valid_isin(f['isin']):
        return None,'Identificador inválido'
    if f['asset']=='FONDO':
        providers=[('Finect',lambda x:finect_quote(x['isin']))]
    else:
        try:
            listing(f)
        except ValueError as exc:
            return None,str(exc)
        providers=[('Yahoo Finance',yahoo_quote)]
    if not f.get('historical'):
        providers.append(('Financial Times',ft_quote))
    errors=[]
    for name,get in providers:
        try:
            quote=get(f)
            if f.get('date') and quote['fecha_vl']<f['date']:
                reason='Precio anterior al conocido'
            else:
                return quote,None
        except HTTPError as exc:
            exc.close()
            reason='Redirección rechazada' if 300<=exc.code<400 else 'HTTP '+str(exc.code)
        except (OSError,HTTPException) as exc:
            reason='Tiempo de espera agotado' if isinstance(getattr(exc,'reason',exc),TimeoutError) else 'Sin conexión'
        except (ValueError,TypeError,KeyError,IndexError,AttributeError,OverflowError):
            reason='Ficha, fecha, mercado o divisa no válidos'
        errors.append(name+' · '+reason)
    return None,' / '.join(errors)


def remember(conn,key,data):
    revision=conn.execute('SELECT coalesce(max(revision),0)+1 FROM revisions WHERE key=?',(key,)).fetchone()[0]
    row=(key,json.dumps(data),revision)
    conn.execute('INSERT INTO revisions VALUES(?,?,?)',row)
    conn.execute('INSERT OR REPLACE INTO settings VALUES(?,?,?)',row)


def seal_history(conn,book,data):
    # La revisión de la cartera y la de cada cuenta se verifican bajo el mismo bloqueo.
    manual={key[9:]:(json.loads(body),rev) for key,body,rev in
            conn.execute("SELECT key,body,revision FROM settings WHERE key LIKE 'personal/%'")
            if book['csvPriority'].get(key[9:])!=rev}
    imported=imported_accounts(book)
    # Una cuenta con observaciones a ambos lados del hueco tendría un saldo interpolado.
    known={**imported,**{m:rows for m,(rows,_) in manual.items()}}
    gaps=set()
    last={}
    timeline=sorted(set(known)|{p['month'] for p in book['periods']})
    for i,month in enumerate(timeline):
        if known.get(month)==[]:
            last.clear()
        for a in known.get(month,[]):
            key=a['type'],a['name'].strip().casefold()
            if key in last:
                gaps.update(range(last[key]+1,i))
            last[key]=i
    gaps={timeline[i] for i in gaps}
    report=[]
    with localcontext() as ctx:
        ctx.prec=60
        for i,(month,errors,notes) in enumerate(audit_history(book)):
            if month>=date.today().isoformat()[:7] or book['sealed'].get(month):
                continue
            accounts,rev=manual.get(month,(imported.get(month),0))
            if month in gaps and accounts:
                errors.append('Hay saldos interpolados')
            if not valid('personal/'+month,accounts,True):
                errors.append('Falta confirmar un saldo real o cero')
            accounts=accounts or []
            names={(a['type'],a['name'].strip().casefold()) for a in accounts}
            if len(names)!=len(accounts):
                errors.append('Cuenta repetida')
            if rev and imported.get(month) and not same_accounts(accounts,imported[month]):
                notes.append('Prevalecen los saldos manuales del mes')
            cash=sum(a['cents'] for a in accounts)
            entry=book['periods'][i]
            close=book['panel'][i].get('closing',entry['closing'])
            worth=None if close is None else int(Decimal(close)*100)+cash
            report.append(dict(month=month,errors=errors,notes=notes,revision=rev,
                               accounts=accounts,worth=worth))
    token=hashlib.sha256(json.dumps(report,sort_keys=True).encode()).hexdigest()
    if 'months' not in data:
        return dict(report=report,token=token)
    selected=data['months']
    eligible={r['month']:r for r in report if not r['errors']}
    if (data.get('reviewed') is not True or not isinstance(selected,list) or not selected
            or any(not isinstance(m,str) or m not in eligible for m in selected)
            or len(set(selected))!=len(selected)):
        raise ValueError()
    if data.get('token')!=token:
        return None
    for month in selected:
        row=eligible[month]
        if not seal_month(conn,book,dict(month=month,accountRevision=row['revision'],reviewed=True),
                          imported=row['accounts']):
            raise ValueError()
    return book


def dashboard(conn,book):
    quotes=[json.loads(r[0]) for r in conn.execute("SELECT body FROM settings WHERE key LIKE 'quote/%'")]
    book['live']=current_view(dict(book['records'],extra=book['extra']),quotes,date.today(),
                              decisions=importador.transfer_decisions(conn))
    book['sealed']={}
    imported=imported_accounts(book)
    for key,body in conn.execute("SELECT key,body FROM settings WHERE key LIKE 'snapshot/%'"):
        month=key.split('/')[1]
        seal=json.loads(body)
        versions=book['versions'].get(month,[])
        account=conn.execute('SELECT revision FROM settings WHERE key=?',('personal/'+month,)).fetchone()
        if account and book['csvPriority'].get(month)==account[0]:
            account=None
        book['sealed'][month]=bool(versions and versions[0]['batch']==seal['batch'] and
                                   (account[0]==seal['accountRevision'] if account else
                                    seal['accountRevision']==0 and imported.get(month)==seal['accounts']))
    return book


def seal_month(conn,book,data,*,imported=None):
    month=data['month']
    entry=next((x for x in book['periods'] if x['month']==month),None)
    account=conn.execute('SELECT body,revision FROM settings WHERE key=?',('personal/'+month,)).fetchone()
    if account and book['csvPriority'].get(month)==account[1]:
        account=None
    if not account and imported is not None:
        account=(json.dumps(imported),0)
    if (not entry or month>=date.today().isoformat()[:7] or not account or entry['missing']
            or data.get('reviewed') is not True or book['sealed'].get(month)):
        raise ValueError()
    if data['accountRevision']!=account[1]:
        return None
    panel=book['panel'][book['periods'].index(entry)]
    if panel.get('closing',entry['closing']) is None:
        raise ValueError()
    remember(conn,'snapshot/'+month,dict(batch=book['versions'][month][0]['batch'],
        accountRevision=account[1],accounts=json.loads(account[0]),period=entry,panel=panel,
        version=APP_VERSION,confirmed=date.today().isoformat()))
    book['sealed'][month]=True
    return book


def funds(path, data=None, *, private=False):
    action=data.get('action') if isinstance(data,dict) else None
    if private and action=='quotes':
        # No mantener una transacción abierta mientras responde el proveedor.
        prior=funds(path,private=True)
        if data['revision']!=prior['revision']:
            return None
        selected=prior['live'] if not data.get('month') else next(
            (p for p in prior['periods'] if p['month']==data['month']),None)
        if not selected or (data.get('month') and data['month']>=date.today().isoformat()[:7]):
            raise ValueError()
        if data.get('month'):
            csv_only={x['row']['isin'] for x in prior['records']['mov'] if x['row'].get('clase')}
            targets=[dict(isin=code,asset='FONDO',historical=True)
                     for code in sorted({x['isin'] for x in selected['positions']}-csv_only)]
        else:
            targets=[f for f in selected['funds'] if not f['closed'] and f['asset'] in LISTED | {'FONDO'}]
        codes=[f['isin'] for f in targets]
        with ThreadPoolExecutor(max_workers=4) as pool:
            received=list(pool.map(fetch_quote,targets))
    with contextlib.closing(open_existing(path)) as conn, conn:
        write=isinstance(data,dict) and ('confirm' in data or action in ('quotes','seal','reconcile'))
        conn.execute('BEGIN IMMEDIATE' if write else 'BEGIN')
        if conn.execute('PRAGMA user_version').fetchone()[0]!=VERSION:
            raise ValueError()
        if private and action in ('quotes','seal','reconcile'):
            book=importador.process(conn,private=True)
            if data['revision']!=book['revision']:
                return None
            if action=='reconcile':
                transfer=next((x for x in book['transfers'] if x['id']==data.get('id')),None)
                if not transfer or transfer['revision']!=data.get('decisionRevision'):
                    return None
                accept=data.get('accept')
                if (type(accept) is not bool or accept==bool(transfer['accepted'])
                        or data.get('reviewed') is not True or transfer['month']>date.today().isoformat()[:7]):
                    raise ValueError()
                remember(conn,'reconcile/'+transfer['id'],date.today().isoformat() if accept else 0)
                return dashboard(conn,importador.process(conn,private=True))
            if action=='seal':
                dashboard(conn,book)
                if data.get('history') is True:
                    return seal_history(conn,book,data)
                return seal_month(conn,book,data,imported=imported_accounts(book).get(data['month']))
            saved=0
            failures={}
            for isin,(q,reason) in zip(codes,received):
                if not q:
                    failures[isin]=reason
                    continue
                key='quote/'+q['isin']+'/'+q['fecha_vl'][:7]
                old=conn.execute('SELECT body FROM settings WHERE key=?',(key,)).fetchone()
                if old and json.loads(old[0])['fecha_vl']>q['fecha_vl']:
                    failures[isin]='Precio anterior al guardado'
                    continue
                if not old or json.loads(old[0])!=q:
                    remember(conn,key,q)
                saved+=1
            book['refreshed']=dict(received=saved,total=len(codes),failures=failures)
            if data.get('month'):
                cached=conn.execute("SELECT body FROM settings WHERE key LIKE ?",('quote/%/'+data['month'],))
                book['candidates']=[q for q in (json.loads(r[0]) for r in cached)
                                    if q['isin'] in codes and q['fecha_vl'][:7]==data['month']]
            return dashboard(conn,book)
        result=importador.process(conn,data,private=private)
        return dashboard(conn,result) if private and result and 'records' in result else result


def example_view():
    """Ensayo efímero. Nunca abre la base de datos configurada."""
    with contextlib.closing(sqlite3.connect(':memory:')) as conn:
        importador.migrate(conn,2)
        request = dict(action='example',revision=0)
        preview = importador.process(conn,request)
        return importador.process(conn,dict(request,confirm=preview['token']))


def ha_storage(directory):
    options=json.loads((directory/'options.json').read_text())
    user=options.get('usuario_id')
    if not isinstance(user,str) or not re.fullmatch('[0-9a-f]{32}',user):
        raise ValueError('Configura usuario_id con el identificador de Home Assistant.')
    db=directory/'inversiones.sqlite3'
    marker=directory/'.inversiones-inicializada'
    if not db.exists():
        if marker.exists() or any(directory.glob('inversiones*.sqlite3*')):
            raise ValueError('Falta la base de una instalación existente. Restaura una copia compatible.')
        prepare(db,create=True)
    else:
        prepare(db)
    if not marker.exists():
        marker.touch(mode=0o600,exist_ok=False)
    prepare_personal(db)
    return db,user,True


def prepare_personal(db):
    """Transición única desde las betas con datos XX. No toca carteras privadas."""
    with contextlib.closing(open_existing(db)) as conn, conn:
        conn.execute('BEGIN IMMEDIATE')
        if conn.execute("SELECT 1 FROM settings WHERE key='private_start'").fetchone():
            return
        for key, in conn.execute("SELECT key FROM settings UNION SELECT key FROM revisions"):
            if not (key=='plan' or key.startswith(('accounts/','sample-','class/XX','metal/XX','liquid/','trial-review/','trial-layout'))):
                raise ValueError('Ajustes desconocidos. Se conserva la base sin cambios.')
        for body, in conn.execute('SELECT body FROM fund_batches'):
            book=json.loads(body)
            for kind in ('mov','vl','fiscal','extra'):
                if any(not re.fullmatch('XX[A-Z0-9]{10}',x['row']['isin']) for x in book.get(kind,[])):
                    raise ValueError('Histórico sin identificar. Se conserva la base sin cambios.')
        populated=conn.execute("""SELECT EXISTS(SELECT 1 FROM fund_batches)
            OR EXISTS(SELECT 1 FROM settings WHERE key!='plan')
            OR EXISTS(SELECT 1 FROM revisions WHERE key!='plan')""").fetchone()[0]
        if populated:
            if shutil.disk_usage(db.parent).free < 3*db.stat().st_size+1024**2:
                raise ValueError('Espacio insuficiente para respaldar las pruebas.')
            target=db.with_suffix('.pruebas.sqlite3')
            index=1
            while target.exists():
                target=db.with_suffix(f'.pruebas.{index}.sqlite3')
                index+=1
            with contextlib.closing(open_existing(db)) as reader:
                backup(reader,target)
            conn.execute('DELETE FROM fund_closings')
            conn.execute('DELETE FROM fund_batches')
            conn.execute("DELETE FROM revisions WHERE key!='plan'")
            conn.execute("DELETE FROM settings WHERE key!='plan'")
        conn.execute("INSERT INTO settings VALUES('private_start','0',1)")
        check_db(conn)


def check_mode(path,private):
    with contextlib.closing(open_existing(path)) as conn:
        started=conn.execute("SELECT 1 FROM settings WHERE key='private_start'").fetchone()
        if started and not private:
            raise ValueError('La cartera privada requiere Ingress.')
        if private and not started:
            raise ValueError('Falta preparar la cartera privada.')


class Handler(BaseHTTPRequestHandler):
    supervisor='172.30.32.2'

    def parse_request(self):
        if not super().parse_request():
            return False
        user=self.server.ingress_user
        if user is not None and (self.client_address[0]!=self.supervisor
                or self.headers.get_all('X-Remote-User-Id')!=[user]):
            self.send(403,b'{}')
            return False
        return True


    def log_message(self, *args):
        pass

    def send(self, code, body, mime='application/json'):
        self.send_response(code)
        self.send_header('Content-Type',mime+'; charset=utf-8')
        self.send_header('Content-Length',str(len(body)))
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path=urlsplit(self.path).path
        if path=='/api/ejemplo':
            return self.send(200,json.dumps(example_view()).encode())
        if path in DOT_FILES:
            return self.send(200,DOT_FILES[path].read_bytes(),'text/csv' if path.endswith('.csv') else 'text/plain')
        if path in ('/api/demo','/api/fondos'):
            try:
                payload=(funds if path=='/api/fondos' else state)(self.server.db_path,private=self.server.private)
            except (sqlite3.Error,ValueError):
                return self.send(503,b'{}')
            return self.send(200,json.dumps(payload).encode())
        name='index.html' if path=='/' else path[1:]
        if name not in self.server.files:
            return self.send(404,b'{}')
        body=(WEB/name).read_bytes()
        if name=='index.html':
            mode='private' if self.server.private else 'test'
            body=body.replace(b'<html lang="es">',f'<html lang="es" data-store="sqlite" data-mode="{mode}">'.encode())
            body=body.replace(b'<!--version-->',f'v{APP_VERSION}'.encode())
        self.send(200,body,mimetypes.guess_type(name)[0])

    def do_POST(self):
        path=urlsplit(self.path).path
        if (path not in ('/api/demo','/api/fondos') or self.headers.get('X-Demo')!='1'
                or self.headers.get_content_type()!='application/json'
                or self.headers.get('Sec-Fetch-Site','same-origin')!='same-origin'):
            return self.send(403,b'{}')
        try:
            size=int(self.headers.get('Content-Length','0'))
            if not 0<size<=(1048576 if path=='/api/fondos' else 65536):
                raise ValueError()
            payload=json.loads(self.rfile.read(size))
            if not isinstance(payload,dict):
                raise ValueError()
            response=(funds if path=='/api/fondos' else state)(self.server.db_path,payload,private=self.server.private)
        except (ValueError,TypeError,KeyError,RecursionError):
            return self.send(400,b'{}')
        except sqlite3.Error:
            return self.send(503,b'{}')
        if response is None:
            return self.send(409,b'{}')
        self.send(200,json.dumps(response).encode())


def make_server(path,port=3000,cloud=False,*,ingress_user=None,private=False):
    if private and not ingress_user:
        raise ValueError('La cartera privada requiere Ingress.')
    check_mode(path,private)
    server=ThreadingHTTPServer(('0.0.0.0' if cloud else '127.0.0.1',port),Handler)
    server.ingress_user=ingress_user
    server.private=private
    server.db_path=path
    server.files={p.name for p in WEB.iterdir() if p.suffix in ('.js','.css','.html') and not p.is_symlink()}
    return server


if __name__ == '__main__':
    os.umask(0o077)
    parser=argparse.ArgumentParser()
    mode=parser.add_mutually_exclusive_group(required=True)
    mode.add_argument('--datos',type=Path)
    mode.add_argument('--ha',action='store_true')
    parser.add_argument('--crear',action='store_true')
    parser.add_argument('--copia',type=Path)
    parser.add_argument('--cloud-demo',action='store_true')
    parser.add_argument('--puerto',type=int,default=3000)
    args=parser.parse_args()
    try:
        if args.ha:
            if args.crear or args.copia or args.cloud_demo or args.puerto!=3000:
                parser.error('El modo HA requiere configuración propia.')
            db,user,private=ha_storage(Path('/data'))
            with make_server(db,8099,True,ingress_user=user,private=private) as server:
                server.serve_forever()
            parser.exit()
        db=args.datos.resolve()/'demo.sqlite3'
        prepare(db,args.crear)
        if args.copia:
            if args.copia.resolve().is_relative_to(PROJECT):
                raise ValueError("La copia debe quedar fuera del proyecto.")
            with contextlib.closing(open_existing(db)) as source:
                backup(source,args.copia)
        elif not args.crear:
            with make_server(db,args.puerto,args.cloud_demo) as server:
                server.serve_forever()
    except (sqlite3.Error,OSError,ValueError) as exc:
        parser.exit(1,f'No se pudo iniciar. Revisa la ruta o restaura una copia compatible. {exc}\n')
