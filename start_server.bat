@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo [START] QK-VENTAS - Ventas y Precios
echo.

REM Verificar .env
if not exist "backend\.env" (
    echo [ERROR] No se encontro backend\.env
    echo Crea el archivo con DATABASE_URL, SECRET_KEY, PORT=4006, NODE_ENV=production
    pause
    exit /b 1
)

REM Verificar dist
if not exist "frontend\dist\index.html" (
    echo [ERROR] No se encontro frontend\dist\index.html
    echo Copia la carpeta dist compilada desde tu PC local.
    pause
    exit /b 1
)

REM Crear venv si no existe
if not exist "backend\venv" (
    echo [PY] Creando entorno virtual...
    python -m venv backend\venv
)

REM Activar venv e instalar dependencias backend
echo [PY] Verificando dependencias Python...
cd backend
call venv\Scripts\activate.bat
pip install -r requirements.txt --quiet
cd ..

REM Instalar PM2 si no existe
where pm2 >nul 2>&1
if errorlevel 1 (
    echo [MOD] Instalando PM2 globalmente...
    call npm install -g pm2
)

set PM2=%APPDATA%\npm\pm2.cmd

REM Iniciar o reiniciar con PM2
echo [PM2] Iniciando servidor en puerto 4006...
set NODE_ENV=production
set PM2_HOME=C:\Users\aplicativos\.pm2
call "%PM2%" describe qk-ventas >nul 2>&1
if errorlevel 1 (
    call "%PM2%" start venv\Scripts\pythonw.exe --name qk-ventas --cwd backend -- run.py
) else (
    call "%PM2%" restart qk-ventas
)
call "%PM2%" save

echo.
echo [OK] Servidor corriendo en: http://10.55.1.160:4006
echo [OK] Puedes cerrar esta ventana.
echo [INFO] Para detener: DETENER-SERVIDOR.bat
echo.
pause