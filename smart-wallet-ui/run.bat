@echo off
setlocal
title Smart Wallet - Frontend UI (Port 5173)
color 0E
cd /d "%~dp0"

echo ========================================================
echo       SMART WALLET - FRONTEND UI (PORT 5173)
echo ========================================================
echo.

where npm >nul 2>&1 || (
    echo [ERREUR] npm introuvable. Installez Node.js : https://nodejs.org
    goto :fail
)

netstat -ano | findstr /R /C:":5173  *[^ ]*  *LISTENING" >nul && (
    echo [ERREUR] Le port 5173 est deja utilise :
    netstat -ano | findstr /R /C:":5173  *[^ ]*  *LISTENING"
    echo          Fermez ce programme ^(ou lancez stop.bat ui^) puis reessayez.
    goto :fail
)

REM Installe les dependances si absentes ou incompletes
if not exist "node_modules\.package-lock.json" (
    echo Installation des dependances npm...
    call npm install
    if errorlevel 1 (
        echo [ERREUR] npm install a echoue.
        goto :fail
    )
)

echo Demarrage du serveur Vite sur http://localhost:5173 ...
call npm run dev -- --port 5173 --strictPort
if errorlevel 1 (
    echo.
    echo [ERREUR] Le frontend s'est arrete avec une erreur.
    goto :fail
)
exit /b 0

:fail
echo.
pause
exit /b 1
