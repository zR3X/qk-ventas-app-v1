@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo [STOP] QK-VENTAS

set PM2=%APPDATA%\npm\pm2.cmd
set PM2_HOME=C:\Users\aplicativos\.pm2

call "%PM2%" stop qk-ventas
call "%PM2%" save

echo [OK] Servidor detenido.
echo [INFO] Para iniciar: start_server.bat
echo.
pause