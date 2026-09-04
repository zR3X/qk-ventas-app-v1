@echo off
echo Iniciando Backend...
start "Backend" cmd /k "cd /d C:\Users\itaux\Downloads\ventas-precios-app-1\backend && python -m uvicorn main:app --reload"

echo Iniciando Frontend...
start "Frontend" cmd /k "cd /d C:\Users\itaux\Downloads\ventas-precios-app-1\frontend && npm run dev"

echo Servidores iniciados.
