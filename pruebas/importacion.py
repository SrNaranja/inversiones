"""Pruebas del libro de fondos con datos exclusivamente ficticios."""
import contextlib
import tempfile
import unittest
from pathlib import Path
from entorno import servidor
import importador
from datetime import date
from fondos import FISCAL, panel_history


class Fondos(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.db=Path(tmp.name)/'demo.sqlite3'
        servidor.prepare(self.db,True)
        self.files=importador.examples()
        self.mov=self.files['mov'].splitlines()
        self.vl=self.files['vl'].splitlines()

    def preview(self,files=None,action='import',**options):
        request=dict(files=files or self.files,revision=servidor.funds(self.db)['revision'],action=action,**options)
        result=servidor.funds(self.db,request)
        return request,result

    def save(self,files=None,action='import',**options):
        request,result=self.preview(files,action,**options)
        self.assertTrue(result['canSave'],result)
        return servidor.funds(self.db,dict(request,confirm=result['token'],reviewed=True))

    def test_activos_y_metal(self):
        from fondos import EXTENDED, current_view
        def row(*fields):
            return ';'.join([*fields,*['']*(24-len(fields))])
        a,b,c='XX0000000044','XX0000000055','XX0000000066'
        start,day,stop='2024-01-02','2024-01-31','2024-02-29'
        rows=[EXTENDED,
              row(start,start,'Demo','A','COMPRA',a,'Prueba','2','50','USD','100','1','0','0','0','101','','ACCION','ABC','PRUEBA','','90.90'),
              row(start,start,'Demo','B','COMPRA',b,'Indie','','','EUR','','','','','','100','','METAL'),
              row(day,day,'Demo','C','COMPRA',b,'Metal','','','EUR','','','','','','15','','METAL'),
              row(day,'','Demo','Ejemplo','ACCION',a,'Prueba','','60','USD'),
              row(day,'','Demo','Informe','METAL',b,'Metal','','120','EUR','','','','','','','','','','','','','114','5'),
              row(day,'','Corriente','Manual','SALDO',c,'Cuenta','','250','EUR'),
              row(stop,stop,'Demo','V','VENTA',a,'Prueba','2','60','USD','120','1','0','0','0','119','','ACCION','ABC','PRUEBA','0.9'),
              row(stop,'','Demo','Informe','METAL',b,'Metal','','125','EUR')]
        file=lambda items:dict(mov='\n'.join(items))
        self.assertEqual(self.preview(file(rows))[1]['periods'][0]['missing'],[a])
        rows.append(row(day,'','Demo','Cambio','FX',c,'Cambio','','0.8','USD'))
        saved=self.save(file(rows))
        self.assertEqual([x['closing'] for x in saved['periods']],['216.00','125.00'])
        self.assertEqual(saved['panel'][0]['invested'],'205.90')
        self.assertEqual(saved['panel'][1]['sales'],'16.20')
        self.assertTrue(saved['panel'][1]['funds'][0]['closed'])
        self.assertEqual(saved['panel'][1]['funds'][1]['gain'],'10.00')
        self.assertFalse(self.preview(file(rows))[1]['canSave'])
        live=current_view(dict(saved['records'],extra=saved['extra']),[],date(2024,3,2))
        self.assertEqual(live['closing'],'125.00')
        self.assertFalse(self.preview(file([EXTENDED,rows[1].replace('90.90','')]))[1]['canSave'])
        for kind in ('ETF','ETP','ETC'):
            trial=[EXTENDED,rows[1].replace('ACCION',kind).replace(a,'XX0000000099').replace(';A;',';NEW;'),
                   rows[4].replace('ACCION',kind).replace(a,'XX0000000099')]
            self.assertEqual(self.preview(file(trial))[1]['periods'][0]['closing'],'312.00')
        self.assertFalse(self.save(action='undo')['periods'])

    def test_twr(self):
        # 10 participaciones a 100, aportación de 1100 tras subir un 10 %,
        # y un segundo tramo del 10 %. La TWR acumulada debe ser el 21 %.
        purchase='2024-02-15;2024-02-16;Demo;D05;COMPRA;XX0000000010;Fondo Azul;10;110;EUR;1100;0;0;0;0;1100;'
        moves='\n'.join(self.mov[:2]+[purchase])
        prices='\n'.join([self.vl[0],'2024-01-02;XX0000000010;100;EUR;VL;Demo',
                         '2024-01-31;XX0000000010;110;EUR;VL;Demo',
                         '2024-02-29;XX0000000010;121;EUR;VL;Demo'])
        panel=self.save({'mov':moves,'vl':prices})['panel']
        self.assertAlmostEqual(float(panel[0]['twr']),10)
        self.assertIsNone(panel[1]['twr'])
        self.assertIn('2024-02-15',panel[1]['twrNote'])
        quote=self.vl[0]+'\n2024-02-15;XX0000000010;110;EUR;VL;Demo'
        valued=self.save({'vl':quote})
        self.assertAlmostEqual(float(valued['panel'][1]['twr']),21)
        self.assertEqual(valued['counts']['mov'],2)
        sale='2024-03-01;2024-03-02;Demo;D06;VENTA;XX0000000010;Fondo Azul;20;121;EUR;2420;0;0;0;0;2420;'
        sold=self.save({'mov':self.mov[0]+'\n'+sale})
        self.assertAlmostEqual(float(sold['panel'][-1]['twr']),21)

    def test_twr_traspaso(self):
        prices=self.files['vl'].strip()+'\n'+'\n'.join([
            '2024-01-02;XX0000000010;100;EUR;VL;Demo',
            '2024-02-14;XX0000000028;55;EUR;VL;Demo'])
        result=self.save({'mov':self.files['mov'],'vl':prices})
        self.assertIn('XX0000000010',result['panel'][-1]['twrNote'])
        result=self.save({'vl':self.vl[0]+'\n2024-02-14;XX0000000010;110;EUR;VL;Demo'})
        self.assertAlmostEqual(float(result['panel'][-1]['twr']),100*(1.1*1238/1210-1))

    def test_historial(self):
        req,plan=self.preview()
        self.assertEqual(servidor.funds(self.db)['revision'],0)
        first=self.save()
        self.assertIsNone(servidor.funds(self.db,dict(req,confirm=plan['token'])))
        jan,feb=first['periods']
        self.assertEqual(jan['closing'],'1080.00')
        self.assertEqual([x['units'] for x in feb['positions']],['8','6'])
        self.assertEqual([feb[k] for k in ('closing','inflow','profit','cumulative')],['1238.00','110.00','48.00','128.00'])
        _,dup=self.preview()
        self.assertFalse(dup['canSave'])
        self.assertEqual([x['status'] for x in dup['changes']],['duplicate']*7)
        corrected={'vl':self.files['vl'].replace(';57;',';58;')}
        req,plan=self.preview(corrected)
        self.assertTrue(plan['review'])
        with self.assertRaises(ValueError):
            servidor.funds(self.db,dict(req,confirm=plan['token']))
        self.assertEqual(servidor.funds(self.db),first)
        second=self.save(corrected)
        self.assertEqual(second['records']['mov'],first['records']['mov'])
        self.assertEqual(second['periods'][1]['profit'],'54.00')
        self.assertEqual(second['periods'][1]['closing'],'1244.00')
        self.assertEqual(second['versions']['2024-02'][1]['period'],feb)
        # Ensayo de versión intermedia de desarrollo con los datos ya cargados.
        with contextlib.closing(servidor.open_existing(self.db)) as db:
            db.executescript('DROP TABLE fund_closings; PRAGMA user_version=3;')
        for _ in range(2):
            servidor.prepare(self.db)
            self.assertEqual(servidor.funds(self.db),second)
        self.assertTrue(self.db.with_suffix('.v3.sqlite3').exists())
        restored=self.db.parent/'traslado'/'demo.sqlite3'
        restored.parent.mkdir()
        with contextlib.closing(servidor.open_existing(self.db)) as db:
            servidor.backup(db,restored)
        self.assertEqual(restored.stat().st_mode & 0o777,0o600)
        for _ in range(2):
            servidor.prepare(restored)
            self.assertEqual(servidor.funds(restored),second)
        self.db=restored
        self.assertEqual(self.save(action='undo')['periods'],first['periods'])
        self.assertIsNone(self.save(action='undo')['active'])
        self.assertEqual(self.save()['counts']['mov'],4)
        self.assertIsNone(self.save(action='undo')['active'])

    def test_errores(self):
        for text in [self.files['mov'].replace('XX','ZZ'),self.files['mov'].replace('EUR','USD'),
                     self.files['mov'].replace('COMPRA','VENTA'),self.files['mov'].replace('D04','D01'),
                     self.files['mov'].replace('2024-01-02','2024-02-31'),'sin cabecera']:
            req,plan=self.preview({'mov':text})
            self.assertTrue(plan['errors'])
            with self.assertRaises(ValueError):
                servidor.funds(self.db,dict(req,confirm=plan['token'],reviewed=True))
        self.assertEqual(servidor.funds(self.db)['revision'],0)
        data=self.files['mov'].replace(';10;100;', ';10;101;')
        req,plan=self.preview({'mov':data})
        self.assertTrue(plan['review'])
        with self.assertRaises(ValueError):
            servidor.funds(self.db,dict(req,confirm=plan['token'],reviewed=True,files=self.files))
        self.assertEqual(servidor.funds(self.db)['revision'],0)
        req,plan=self.preview({'mov':self.files['mov']+'\n'+self.mov[1].replace('D01','D05')})
        self.assertEqual(plan['counts']['mov'],5)

    def test_borradores(self):
        a=self.save({'mov':'\n'.join(self.mov[:3])})
        self.assertIsNone(a['periods'][0]['closing'])
        self.assertTrue(a['periods'][1]['issues'])
        b=self.save()
        self.assertEqual(b['periods'][1]['closing'],'1238.00')
        _,c=self.preview({'vl':self.vl[0]+'\n01/03/2024;XX0000000010;112,5;EUR;VL;Demo'},es=True)
        self.assertEqual(c['periods'][-1]['partial'],'900.00')
        self.assertIsNone(c['periods'][-1]['profit'])
        self.assertEqual(c['periods'][-1]['missing'],['XX0000000028'])

    def test_fiscal(self):
        data={'fiscal':FISCAL+'\n'+'01/02/2024;10,10;11,20;1,10\n'*2}
        self.save()
        b=self.save(data,attached='XX0000000010')
        self.assertEqual(b['counts']['fiscal'],2)
        self.assertEqual(b['periods'][1]['closing'],'1238.00')
        self.assertFalse(self.preview(data,attached='XX0000000010')[1]['canSave'])

    def test_transito(self):
        mov=self.files['mov'].replace('2024-02-05','2024-01-30').replace('2024-02-06','2024-01-31')
        a=self.save({'mov':mov,'vl':self.files['vl']})
        self.assertEqual(a['periods'][0]['transit'],'220.00')
        self.assertEqual(a['periods'][0]['closing'],'1084.00')
        self.assertEqual(a['periods'][1]['transit'],'0.00')
        self.assertEqual(a['periods'][1]['cumulative'],'128.00')

    def test_panel_provisional(self):
        mov=self.files['mov'].replace('2024-02-05','2024-01-30').replace(';220;INT-DEMO',';219;INT-DEMO',1)
        book=self.save({'mov':mov,'vl':self.files['vl']})
        self.assertIsNone(book['periods'][1]['closing'])
        a,b=book['panel']
        self.assertEqual(a['transit'],'219.00')
        self.assertEqual(b['transit'],'0.00')
        self.assertEqual(b['closing'],'1238.00')
        self.assertEqual(b['profit'],'45.00')
        self.assertEqual(b['cumulative'],'128.00')
        self.assertIsNone(b['twr'])
        self.assertTrue(b['provisional'])
        self.assertEqual(servidor.funds(self.db)['panel'],book['panel'])

    def test_precios_anteriores(self):
        book=self.save({'mov':self.files['mov'],'vl':'\n'.join([*self.vl[:2],self.vl[3]])})
        def panel(day):
            return panel_history(book['periods'],*[ [x['row'] for x in book['records'][key]]
                                 for key in ('mov','vl')],today=day)[1]
        estimate=panel(date(2024,2,29))
        self.assertEqual(estimate['oldest'],'2024-01-31')
        self.assertEqual(estimate['closing'],'1206.00')
        self.assertEqual(estimate['profit'],'16.00')
        self.assertNotIn('closing',panel(date(2024,3,1)))
        self.assertNotIn('closing',panel(date(2024,2,21)))
        self.assertIsNone(book['periods'][1]['closing'])
        self.assertEqual(book['counts']['vl'],2)

    def test_ambitos(self):
        # Misma referencia en dos carteras sintéticas. La venta no puede cruzar saldos.
        extra=self.mov[1].replace(';Demo;',';Prueba;')
        original=self.files['mov']+'\n'+extra
        a=self.save({'mov':original,'vl':self.files['vl']})
        self.assertEqual(a['counts']['mov'],5)
        self.assertEqual(a['periods'][0]['closing'],'2160.00')
        sale=self.mov[1].replace('D01','D099').replace('COMPRA','VENTA').replace('2024-01','2024-03')
        _,bad=self.preview({'mov':self.mov[0]+'\n'+sale})
        self.assertTrue(bad['errors'])

    def test_conflictos_de_saldos(self):
        def call(**data):
            return servidor.funds(self.db,data,private=True)
        month='2024-01'
        def edit(rev,cents):
            servidor.state(self.db,dict(key='personal/'+month,revision=rev,
                data=[dict(id=1,name='Caja',type='Corriente',cents=cents)]),private=True)
        edit(0,10000)
        files={k:v.replace('XX0000000010','ZZTEST000012').replace('XX0000000028','ZZTEST000020')
               for k,v in self.files.items()}
        first=dict(action='import',revision=0,files=files)
        call(**first,confirm=call(**first)['token'],reviewed=True)
        req=dict(action='import',revision=1,files=dict(mov='fecha;cuenta;saldo_eur;estado\n2024-01-31;Caja;120;Cierre'))
        preview=call(**req)
        self.assertEqual(preview['conflicts'][month]['csv'][0]['cents'],12000)
        edit(1,12000)
        with self.assertRaises(ValueError):
            call(**req,confirm=preview['token'],useCSV=[month])
        self.assertFalse(call(**req)['conflicts'])
        call(**req,confirm=call(**req)['token'],reviewed=True)
        def audit(rev):
            return call(action='seal',history=True,revision=rev)['report'][0]
        self.assertNotIn('Prevalecen los saldos manuales del mes',audit(2)['notes'])
        edit(2,9900)
        req['revision']=2
        self.assertEqual(audit(2)['accounts'][0]['cents'],9900)
        result=call(**req,confirm=call(**req)['token'],useCSV=[month],reviewed=True)
        self.assertEqual(result['csvPriority'][month],3)
        self.assertEqual(audit(3)['accounts'][0]['cents'],12000)
        self.assertEqual(audit(3)['revision'],0)
        undo=dict(action='undo',revision=3)
        call(**undo,confirm=call(**undo)['token'],reviewed=True)
        self.assertEqual(audit(4)['accounts'][0]['cents'],9900)

    def test_cierre_conjunto(self):
        def call(**data):
            return servidor.funds(self.db,data,private=True)
        files={k:v.replace('XX0000000010','ZZTEST000012').replace('XX0000000028','ZZTEST000020')
               for k,v in self.files.items()}
        files['mov']=files['mov'].replace(';220;INT-DEMO',';219;INT-DEMO',1)
        request=dict(action='import',revision=0,files=files)
        preview=call(**request)
        call(**request,confirm=preview['token'],reviewed=True)
        servidor.state(self.db,dict(key='review/'+preview['warnings'][0],revision=0,data=1),private=True)
        balances='fecha;cuenta;saldo_eur;estado\n2024-01-31;Caja;120;Cierre\n2024-02-29;Caja;100;Cierre'
        request=dict(action='import',revision=1,files=dict(mov=balances))
        preview=call(**request)
        self.assertFalse(preview['warnings'])
        call(**request,confirm=preview['token'],reviewed=True)
        batch=dict(action='seal',history=True,revision=2)
        audit=call(**batch)
        self.assertFalse(any(r['errors'] for r in audit['report']),audit)
        self.assertTrue(audit['report'][1]['notes'])
        self.assertEqual(audit['report'][0]['worth'],120000)
        months=['2024-01','2024-02']
        with self.assertRaises(ValueError):
            call(**batch,token=audit['token'],months=months)
        with self.assertRaises(ValueError):
            call(**batch,token=audit['token'],months=months+['2099-12'],reviewed=True)
        servidor.state(self.db,dict(key='personal/2024-01',revision=0,data=[]),private=True)
        self.assertIsNone(call(**batch,token=audit['token'],months=months,reviewed=True))
        audit=call(**batch)
        self.assertEqual(len(audit['report']),2)
        self.assertEqual(audit['report'][0]['worth'],108000)
        result=call(**batch,token=audit['token'],months=months,reviewed=True)
        self.assertEqual(result['sealed'],dict.fromkeys(months,True))
        self.assertEqual(call(**batch)['report'],[])
        undo=dict(action='undo',revision=2)
        result=call(**undo,confirm=call(**undo)['token'],reviewed=True)
        self.assertFalse(result['sealed']['2024-02'])
        self.assertTrue(result['sealed']['2024-01'])

    def test_auditoria_hueco_y_descuadres(self):
        def call(**data):
            return servidor.funds(self.db,data,private=True)
        files={k:v.replace('XX0000000010','ZZTEST000012').replace('XX0000000028','ZZTEST000020')
               for k,v in self.files.items()}
        files['vl']=files['vl'].replace('2024-01-31','2024-01-15')
        request=dict(action='import',revision=0,files=files)
        result=call(**request,confirm=call(**request)['token'],reviewed=True)
        from fondos import audit_history
        result['periods'][0]['positions'][0]['units']='9'
        result['periods'][1]['profit']='0'
        checks=list(audit_history(result))
        self.assertIn('Participaciones descuadradas',checks[0][1])
        self.assertIn('Beneficio mensual descuadrado',checks[1][1])
        balances=('fecha;cuenta;saldo_eur;estado\n2024-01-31;Caja;120;Cierre\n'
                  '2024-02-29;Otra;100;Cierre\n2024-03-31;Caja;80;Cierre')
        request=dict(action='import',revision=1,files=dict(mov=balances))
        call(**request,confirm=call(**request)['token'],reviewed=True)
        batch=dict(action='seal',history=True,revision=2)
        audit=call(**batch)
        self.assertTrue(audit['report'][0]['notes'])
        self.assertIn('Hay saldos interpolados',audit['report'][1]['errors'])
        with self.assertRaises(ValueError):
            call(**batch,token=audit['token'],months=['2024-01','2024-02'],reviewed=True)
        self.assertFalse(servidor.funds(self.db,private=True)['sealed'])

    def test_conciliar_y_reabrir(self):
        def call(**data):
            return servidor.funds(self.db,data,private=True)
        files={k:v.replace('XX0000000010','ZZTEST000012').replace('XX0000000028','ZZTEST000020')
               for k,v in self.files.items()}
        files['mov']=files['mov'].replace(';220;INT-DEMO',';219;INT-DEMO',1)
        files['vl']+='\n'.join(['','2024-01-02;ZZTEST000012;100;EUR;VL;Demo',
            '2024-02-14;ZZTEST000020;55;EUR;VL;Demo','2024-02-14;ZZTEST000012;110;EUR;VL;Demo',
            '2024-03-31;ZZTEST000020;55;EUR;VL;Demo','2024-03-31;ZZTEST000012;110;EUR;VL;Demo'])
        request=dict(action='import',revision=0,files=files)
        result=call(**request,confirm=call(**request)['token'],reviewed=True)
        self.assertEqual([len(p['issues']) for p in result['periods']],[0,1,0])
        self.assertIsNone(result['panel'][2]['twr'])
        t=result['transfers'][0]
        decision=dict(action='reconcile',revision=1,id=t['id'],decisionRevision=0,accept=True)
        with self.assertRaises(ValueError):
            call(**decision)
        decision['reviewed']=True
        saved=call(**decision)
        self.assertIsNone(call(**decision))
        self.assertEqual(saved['records'],result['records'])
        self.assertFalse(saved['live']['issues'])
        self.assertTrue(all(not p['issues'] and p['transit']=='0.00' for p in saved['periods']))
        self.assertAlmostEqual(float(saved['panel'][1]['twr']),100*(1.1*1238/1210-1))
        self.assertAlmostEqual(float(saved['panel'][2]['twr']),10)
        self.assertEqual(servidor.funds(self.db,private=True),saved)
        preview=call(action='import',revision=1,files=files)
        self.assertFalse(preview['warnings'])
        reopened=call(**dict(decision,accept=False,decisionRevision=1))
        self.assertEqual(reopened['periods'],result['periods'])
        self.assertEqual(reopened['panel'],result['panel'])

    def test_revision_importes(self):
        data=self.files['mov'].replace(';220;INT-DEMO',';219;INT-DEMO',1)
        _,result=self.preview({'mov':data,'vl':self.files['vl']})
        self.assertTrue(result['review'])
        self.assertTrue(result['periods'][1]['issues'])
        self.assertIsNone(result['periods'][1]['closing'])
        self.assertIsNone(result['periods'][1]['profit'])
        self.assertEqual(result['periods'][1]['partial'],'1238.00')
        self.assertIn('Diferencia pendiente 1 €',result['warnings'][0])
        data=self.files['mov'].replace(';10;100;', ';10;100.001;')
        _,result=self.preview({'mov':data})
        self.assertFalse(result['review'])
        self.assertEqual(result['periods'][0]['positions'][0]['units'],'10')

    def test_actualizacion_desde_demo(self):
        with contextlib.closing(servidor.open_existing(self.db)) as db:
            db.executescript("""DROP TABLE fund_closings;
                DROP TABLE fund_batches;
                INSERT INTO settings VALUES('accounts/23','[]',2);
                INSERT INTO revisions SELECT * FROM settings;
                PRAGMA user_version=2;""")
        servidor.prepare(self.db)
        self.assertEqual(servidor.state(self.db)['accounts/23']['revision'],2)
        self.assertTrue(self.db.with_suffix('.v2.sqlite3').exists())
        self.assertEqual(servidor.funds(self.db)['revision'],0)
        self.assertEqual(self.save()['counts']['mov'],4)

    def test_venta(self):
        sale=self.mov[1].replace('D01','D08').replace('COMPRA','VENTA').replace('2024-01','2025-01')
        dividend='2024-01-03;2024-01-04;Demo;D09;DIVIDENDO;XX0000000010;Fondo Azul;;;EUR;20;0;0;0;3;17;'
        fee='2024-01-04;2024-01-05;Demo;D10;COMISION;XX0000000010;Fondo Azul;;;EUR;5;0;0;0;0;5;'
        data='\n'.join(self.mov[:2]+[sale,dividend,fee])
        a=self.save({'mov':data,'vl':self.files['vl']})
        self.assertEqual(len(a['periods']),13)
        self.assertEqual(a['periods'][0]['profit'],'92.00')
        self.assertEqual(a['periods'][-1]['closing'],'0.00')
        self.assertEqual(a['periods'][-1]['cumulative'],'12.00')
        self.assertIsNone(a['periods'][-1]['profit'])


if __name__=='__main__':
    unittest.main()
