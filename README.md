# Inversiones · Demostración 0.5

Aplicación de prueba en español para una única cartera y sus cuentas. Utiliza exclusivamente datos ficticios. El prototipo aún no tiene autenticación para datos privados ni paquete instalable en Home Assistant OS.

## Abrir en local

Desde la carpeta del proyecto, con Python 3.10 o posterior, crea una base nueva fuera del código una sola vez.

```sh
python servidor.py --datos ../demo-inversiones --crear
```

Para iniciar o volver a abrir la aplicación ejecuta el siguiente comando. Después abre [la demo local](http://127.0.0.1:3000/).

```sh
python servidor.py --datos ../demo-inversiones
```

El servidor escucha en el bucle local. La opción de demostración Cloud se reserva para la vista privada de desarrollo con información sintética. Usa la versión con servidor para conservar los cambios en SQLite. Si se sirve solo la carpeta web mediante un servidor estático, los cambios de esa modalidad son temporales y están separados de SQLite.

## Qué probar

- **Resumen** incluye patrimonio total, inversiones, efectivo, rentabilidad y el resto de indicadores. El botón ⇄ del gráfico alterna entre patrimonio financiero e inversiones frente a capital aportado.
- **Patrimonio** mantiene las vistas General, Reparto, Riesgo y Cuentas. Los valores coinciden con los del Resumen. Propiedades y otros bienes quedan para una ampliación posterior.
- **Objetivos** permite configurar el reparto deseado, gastos esenciales, reserva comprometida, cobertura, aportación y referencia simulada. Son metas globales para evaluar todos los meses. No crean operaciones.
- **Cuentas** permite editar saldos ficticios en el mes elegido. Los cambios se reflejan en ambas vistas. Una cuenta añadida solo pertenece al cierre en el que se registra.
- **Comparar** permite consultar por fecha una inversión, la cartera y un índice simulado. Las gráficas usan cierres mensuales y estimaciones Dietz. La TIR personal se presenta aparte.

La cartera y los índices de esta versión son escenarios fijos de prueba. Solo los objetivos y saldos editados se conservan en SQLite. No hay integración bancaria ni consulta de precios. No introduzcas datos reales.

## Copia y restauración de la demostración

Ejecuta `python servidor.py --datos ../demo-inversiones --copia ../respaldo-demo.sqlite3` con un archivo de destino nuevo fuera del proyecto. Se usa la API de respaldo SQLite y se valida la copia. Para ensayar el traslado, detén la escritura, conserva el origen, coloca una copia en una carpeta nueva con el nombre `demo.sqlite3` y arranca con `--datos` apuntando a esa carpeta, sin `--crear`. Comprueba saldos y ajustes antes de abandonar el origen. Para retroceder, detén el destino y vuelve a abrir el origen con su versión compatible.

## Verificación

Las pruebas de navegador crean servidores locales y bases efímeras separadas de la demo. En Cloud usan Playwright y Chromium en `/usr/bin/chromium`.

```sh
python pruebas/portabilidad.py
python pruebas/datos.py
python pruebas/concepto.py
python pruebas/comparar.py
python pruebas/patrimonio.py
python pruebas/indicadores.py
```

El ensayo de portabilidad usa los CSV sintéticos en un esquema de referencia. El flujo completo de movimientos, importación, conciliación y recuperación de posiciones de la aplicación sigue pendiente. Consulta [Estado](ESTADO.md), [Indicadores y plan de Home Assistant](KPI_Y_HOME_ASSISTANT.md) y [Requisitos](REQUISITOS.md).
