FROM python:3.13-alpine
WORKDIR /app
COPY servidor.py fondos.py importador.py escenario.py Instrucciones-Dot.txt ./
COPY web/ web/
COPY ejemplos/ ejemplos/
CMD ["python", "-B", "servidor.py", "--ha"]
