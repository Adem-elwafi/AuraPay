@echo off
setlocal
REM Usage : stop.bat [all^|api^|ui] [/q]
REM   all (defaut) : arrete Backend + Frontend
REM   /q           : mode silencieux (pas de pause, pas de changement de titre)

set "ROOT_DIR=%~dp0"
set "TARGET=%~1"
if "%TARGET%"=="" set "TARGET=all"
if /i "%TARGET%"=="/q" (
    set "TARGET=all"
    set "QUIET=1"
)
if /i "%~2"=="/q" set "QUIET=1"

if not defined QUIET (
    title Smart Wallet - Arret des services
    color 0C
    echo ========================================================
    echo        SMART WALLET - ARRET DES SERVICES
    echo ========================================================
)
echo.

if /i "%TARGET%"=="all" (
    call :stop_service 8081 "Smart Wallet - Backend API" "Backend API"
    call :stop_service 5173 "Smart Wallet - Frontend UI" "Frontend UI"
) else if /i "%TARGET%"=="api" (
    call :stop_service 8081 "Smart Wallet - Backend API" "Backend API"
) else if /i "%TARGET%"=="ui" (
    call :stop_service 5173 "Smart Wallet - Frontend UI" "Frontend UI"
) else (
    echo [ERREUR] Cible inconnue "%TARGET%". Utilisez : all, api ou ui.
    exit /b 1
)

echo   -^> MySQL (port 3306) est conserve actif.

if not defined QUIET (
    echo.
    echo ========================================================
    echo  Services Smart Wallet arretes.
    echo ========================================================
    ping -n 4 127.0.0.1 >nul
)
exit /b 0

REM -----------------------------------------------------------------
REM :stop_service <port> <prefixe titre fenetre> <libelle>
:stop_service
echo Arret du %~3 (port %~1)...
REM 1) Ferme la fenetre lancee par start.bat (et tous ses processus enfants)
taskkill /F /T /FI "WINDOWTITLE eq %~2*" >nul 2>&1
REM 2) Tue un eventuel processus Smart Wallet lance hors start.bat
REM    (les programmes d'autres projets sur ce port ne sont PAS touches)
powershell -NoProfile -ExecutionPolicy Bypass -File "%ROOT_DIR%scripts\port-owner.ps1" -Port %~1 -Action kill -Root "%ROOT_DIR:~0,-1%" >nul
REM 3) Verification
ping -n 2 127.0.0.1 >nul
powershell -NoProfile -ExecutionPolicy Bypass -File "%ROOT_DIR%scripts\port-owner.ps1" -Port %~1 -Root "%ROOT_DIR:~0,-1%"
if "%errorlevel%"=="0" (
    echo   -^> [ATTENTION] %~3 toujours actif sur le port %~1.
) else (
    echo   -^> %~3 arrete.
)
exit /b 0
