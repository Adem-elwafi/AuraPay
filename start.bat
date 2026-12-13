@echo off
setlocal
title Smart Wallet - Launchpad
color 0A

set "ROOT_DIR=%~dp0"
set "API_DIR=%ROOT_DIR%smart-wallet-api"
set "UI_DIR=%ROOT_DIR%smart-wallet-ui"
set "API_TITLE=Smart Wallet - Backend API (Port 8081)"
set "UI_TITLE=Smart Wallet - Frontend UI (Port 5173)"

echo ===================================================
echo         SMART WALLET - DEMARRAGE DU PROJET
echo ===================================================
echo.

REM --- Pre-requis -------------------------------------------------
if not exist "%API_DIR%\run.bat" (
    echo [ERREUR] Introuvable : "%API_DIR%\run.bat"
    goto :fail
)
if not exist "%UI_DIR%\run.bat" (
    echo [ERREUR] Introuvable : "%UI_DIR%\run.bat"
    goto :fail
)
where npm >nul 2>&1 || (
    echo [ERREUR] npm introuvable. Installez Node.js : https://nodejs.org
    goto :fail
)
echo [OK] Node/npm detecte.

REM --- 1. Base MySQL (Port 3306) ---------------------------------
echo.
echo [1/3] Verification de la base MySQL (port 3306)...
call :ensure_mysql

REM --- 2. Backend ------------------------------------------------
echo.
echo [2/3] Lancement du Backend (Spring Boot API sur le port 8081)...
call :launch 8081 "%API_TITLE%" "%API_DIR%" "Backend"
set "API_OK=%errorlevel%"

REM --- 3. Frontend -----------------------------------------------
echo.
echo [3/3] Lancement du Frontend (React Vite sur le port 5173)...
call :launch 5173 "%UI_TITLE%" "%UI_DIR%" "Frontend"
set "UI_OK=%errorlevel%"

echo.
if "%UI_OK%"=="0" (
    echo Attente du frontend (port 5173, max 90 s^)...
    call :wait_port 5173 90 && (
        echo   -^> Frontend pret sur http://localhost:5173
        start "" http://localhost:5173
    ) || (
        echo   -^> Le frontend ne repond pas encore. Consultez sa fenetre.
    )
)
if "%API_OK%"=="0" (
    echo Attente du backend (port 8081, max 120 s^)...
    call :wait_port 8081 120 && (
        echo   -^> Backend pret sur http://localhost:8081
    ) || (
        echo   -^> Le backend ne repond pas encore. Consultez la fenetre Backend API.
    )
)
echo.
echo Appuyez sur une touche pour ouvrir le panneau de controle...
pause >nul

REM --- Panneau de controle ----------------------------------------
:dashboard_menu
cls
echo ========================================================
echo         SMART WALLET - PANNEAU DE CONTROLE LOCAL
echo ========================================================
echo.
echo  Statut des services :
call :port_open 3306 && (
    echo    - MySQL Database  (Port 3306^) : [EN LIGNE]
) || (
    echo    - MySQL Database  (Port 3306^) : [ARRETE]
)
call :port_open 8081 && (
    echo    - Backend API     (Port 8081^) : [EN LIGNE]  -^> http://localhost:8081
) || (
    echo    - Backend API     (Port 8081^) : [ARRETE]
)
call :port_open 5173 && (
    echo    - Frontend UI     (Port 5173^) : [EN LIGNE]  -^> http://localhost:5173
) || (
    echo    - Frontend UI     (Port 5173^) : [ARRETE]
)
echo.
echo ========================================================
echo  Actions disponibles :
echo    [1] Ouvrir l'application web dans le navigateur
echo    [2] (Re)lancer le Backend API (port 8081)
echo    [3] (Re)lancer le Frontend UI (port 5173)
echo    [4] (Re)demarrer MySQL (port 3306)
echo    [S] Arreter Backend + Frontend (sans quitter)
echo    [R] Rafraichir le statut
echo    [Q] Quitter et arreter Backend + Frontend
echo    [X] Quitter en laissant les services actifs
echo ========================================================
echo.
choice /C 1234SRQX /N /M "Votre choix (1/2/3/4/S/R/Q/X) : "
set "CHOICE=%errorlevel%"

if "%CHOICE%"=="1" start "" http://localhost:5173
if "%CHOICE%"=="2" (
    call "%ROOT_DIR%stop.bat" api /q
    call :launch 8081 "%API_TITLE%" "%API_DIR%" "Backend" || pause
)
if "%CHOICE%"=="3" (
    call "%ROOT_DIR%stop.bat" ui /q
    call :launch 5173 "%UI_TITLE%" "%UI_DIR%" "Frontend" || pause
)
if "%CHOICE%"=="4" (
    call :ensure_mysql
    ping -n 4 127.0.0.1 >nul
)
if "%CHOICE%"=="5" call "%ROOT_DIR%stop.bat" all /q
if "%CHOICE%"=="7" (
    call "%ROOT_DIR%stop.bat" all /q
    exit /b 0
)
if "%CHOICE%"=="8" exit /b 0
goto :dashboard_menu

:fail
echo.
pause
exit /b 1

REM =================================================================
REM  Helpers
REM =================================================================

REM :launch <port> <titre> <dossier> <libelle>
REM Lance le service sauf s'il tourne deja. Retourne 0 si le service
REM est (ou sera) actif, 1 si le port est pris par un autre programme.
:launch
call :port_owner %~1
set "OWNER=%errorlevel%"
if "%OWNER%"=="0" (
    echo   -^> %~4 Smart Wallet deja actif sur le port %~1.
    exit /b 0
)
if "%OWNER%"=="1" (
    echo   [ERREUR] Le port %~1 est occupe par un autre programme ^(voir ci-dessus^).
    echo            Fermez-le puis utilisez le panneau de controle pour relancer.
    exit /b 1
)
start "%~2" /D "%~3" cmd /k call run.bat
exit /b 0

REM :port_owner <port> -> 0 = Smart Wallet, 1 = autre programme, 2 = libre
:port_owner
powershell -NoProfile -ExecutionPolicy Bypass -File "%ROOT_DIR%scripts\port-owner.ps1" -Port %~1 -Root "%ROOT_DIR:~0,-1%"
exit /b %errorlevel%

REM Retourne 0 si un processus ecoute sur le port %1 (IPv4 ou IPv6).
:port_open
netstat -ano | findstr /R /C:":%~1  *[^ ]*  *LISTENING" >nul
exit /b %errorlevel%

REM Attend jusqu'a %2 secondes que le port %1 soit ouvert.
:wait_port
for /L %%i in (1,1,%~2) do (
    call :port_open %~1 && exit /b 0
    ping -n 2 127.0.0.1 >nul
)
exit /b 1

REM Demarre MySQL s'il n'ecoute pas deja sur 3306.
:ensure_mysql
call :port_open 3306 && (
    echo   -^> MySQL est deja actif sur le port 3306.
    exit /b 0
)
echo   -^> MySQL non detecte. Tentative de demarrage...

REM a) Services Windows (WAMP, MySQL Installer, XAMPP, MariaDB)
for /f "tokens=2" %%S in ('sc query state^= all ^| findstr /I /R /C:"SERVICE_NAME: *wampmysql" /C:"SERVICE_NAME: *mysql" /C:"SERVICE_NAME: *mariadb"') do (
    echo      Demarrage du service %%S...
    net start "%%S" >nul 2>&1
)
call :wait_port 3306 8 && (
    echo   -^> MySQL demarre (service Windows^).
    exit /b 0
)

REM b) Lancement direct de mysqld.exe (WAMP / XAMPP)
set "MYSQLD="
set "MYSQL_INI="
for /d %%D in ("C:\wamp64\bin\mysql\mysql*" "C:\wamp\bin\mysql\mysql*") do (
    if exist "%%~D\bin\mysqld.exe" (
        set "MYSQLD=%%~D\bin\mysqld.exe"
        set "MYSQL_INI=%%~D\my.ini"
    )
)
if not defined MYSQLD if exist "C:\xampp\mysql\bin\mysqld.exe" (
    set "MYSQLD=C:\xampp\mysql\bin\mysqld.exe"
    set "MYSQL_INI=C:\xampp\mysql\bin\my.ini"
)
if defined MYSQLD (
    echo      Lancement de "%MYSQLD%"...
    if exist "%MYSQL_INI%" (
        start "Smart Wallet - MySQL Server (Port 3306)" /MIN "%MYSQLD%" --defaults-file="%MYSQL_INI%"
    ) else (
        start "Smart Wallet - MySQL Server (Port 3306)" /MIN "%MYSQLD%"
    )
    call :wait_port 3306 15 && (
        echo   -^> MySQL demarre sur le port 3306.
        exit /b 0
    )
)

echo   [ATTENTION] Aucun serveur MySQL n'a pu etre demarre sur le port 3306.
echo               Lancez WampServer/XAMPP/MySQL manuellement (ou en admin),
echo               sinon le backend echouera au demarrage.
exit /b 1
