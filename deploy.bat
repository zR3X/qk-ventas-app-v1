@echo off
REM ============================================================
REM  QK-VENTAS - Script de deployment al servidor 10.55.1.160
REM  Copia frontend/dist y backend al servidor
REM ============================================================

setlocal
set SERVER=10.55.1.160
set DEST=\\%SERVER%\C$\apps\QK-VENTAS

echo.
echo  Desplegando QK-VENTAS a %SERVER%
echo  Destino: %DEST%
echo.

REM Verificar conexion al servidor
net use \\%SERVER%\C$ >nul 2>&1
if errorlevel 1 (
    echo ERROR: No se puede acceder a \\%SERVER%\C$
    echo        Verifica que tengas permisos de administrador en el servidor.
    echo        Intenta: net use \\%SERVER%\C$ /user:DOMINIO\usuario
    pause
    exit /b 1
)

REM Crear estructura de carpetas
echo Creando carpetas...
if not exist "%DEST%\frontend\dist" mkdir "%DEST%\frontend\dist"
if not exist "%DEST%\backend\app" mkdir "%DEST%\backend\app"

REM Copiar frontend/dist
echo.
echo Copiando frontend/dist...
xcopy "frontend\dist\*" "%DEST%\frontend\dist\" /E /I /Y /Q
if errorlevel 1 (
    echo ERROR al copiar frontend
    pause
    exit /b 1
)

REM Copiar backend/app (recursivo)
echo Copiando backend/app...
xcopy "backend\app\*" "%DEST%\backend\app\" /E /I /Y /Q

REM Copiar archivos raiz del backend
echo Copiando archivos del backend...
for %%F in (main.py config.py database.py run.py requirements.txt .env cargar_datos.py migrate_to_mysql.py seed_demo.py) do (
    if exist "backend\%%F" copy "backend\%%F" "%DEST%\backend\%%F" /Y >nul
)

REM Copiar script de inicio
echo Copiando start_server.bat y DETENER-SERVIDOR.bat...
copy "start_server.bat" "%DEST%\start_server.bat" /Y >nul
copy "DETENER-SERVIDOR.bat" "%DEST%\DETENER-SERVIDOR.bat" /Y >nul

echo.
echo ============================================================
echo  DEPLOYMENT COMPLETADO
echo.
echo  Accede en: http://%SERVER%:4006
echo.
echo  En el servidor, ejecuta:  C:\apps\QK-VENTAS\start_server.bat
echo ============================================================
echo.
pause
endlocal