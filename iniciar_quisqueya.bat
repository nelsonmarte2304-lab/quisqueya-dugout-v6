@echo off
setlocal
pushd "%~dp0"
if errorlevel 1 (
  echo No se pudo abrir la carpeta de Quisqueya Dugout. Extrae el ZIP completo e intenta de nuevo.
  if "%~1"=="" pause
  exit /b 1
)

py -3 -c "from http.server import ThreadingHTTPServer" >nul 2>&1
if not errorlevel 1 goto ejecutar_py

python -c "from http.server import ThreadingHTTPServer" >nul 2>&1
if not errorlevel 1 goto ejecutar_python

echo Instala Python 3.7 o posterior y habilita el comando py o python.
echo Consulta LEEME.md para instrucciones.
popd
if "%~1"=="" pause
exit /b 1

:ejecutar_py
py -3 servidor_local.py %*
goto finalizar

:ejecutar_python
python servidor_local.py %*

:finalizar
set "resultado_servidor=%ERRORLEVEL%"
popd
if not "%resultado_servidor%"=="0" if "%~1"=="" pause
exit /b %resultado_servidor%
