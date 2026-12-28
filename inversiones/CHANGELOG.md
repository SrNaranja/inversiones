# 0.11.0-beta.4

- Actualiza con copia previa. Se conserva el usuario y cualquier cartera privada existente. Los lotes y saldos de prueba anteriores se respaldan antes de dejar vacía la cartera. Sin configuración adicional.
- **Importar CSV → Elegir archivo** admite históricos de varios meses y archivos mensuales. Revisa los avisos antes de confirmar.
- La demo permanece separada. Consulta Documentación para recuperar la versión anterior desde la copia de Home Assistant.

# 0.11.0-beta.3

- Versión visible en la cabecera y en la demo. Gráfica de resumen sin cambios.
- Importación privada opcional en HAOS con validación de ISIN y revisión previa. Las pruebas permanecen activas por defecto. Sin cambios de esquema ni borrado de datos.
- Mantén inicializar y datos_personales desactivados al actualizar desde beta 2. Comprueba tu copia en una instancia aislada antes de pasar a la cartera privada. Consulta Documentación.

# 0.11.0-beta.2

- Acceso a Importar CSV en la cabecera y demo temporal de tres años con salida confirmada.
- Actualización desde beta 1 sin cambios en SQLite ni en las opciones. Haz una copia antes de actualizar. Conserva inicializar desactivado y comprueba el cierre tras el reinicio.

# 0.11.0-beta.1

Primera beta local para HAOS con Ingress para un usuario y almacenamiento persistente en /data. Conserva el motor y el esquema 5 de la 0.10. Requiere configurar el usuario y autorizar la primera inicialización. Solo para datos ficticios.
