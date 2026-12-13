@echo off
setlocal
title Smart Wallet - Backend API (Port 8081)
color 0B
cd /d "%~dp0"

echo ========================================================
echo       SMART WALLET - BACKEND API (PORT 8081)
echo ========================================================
echo.

REM --- 1. Detection d'un JDK 21+ (requis par Spring Boot 4 / pom.xml) ---
set "JDK="
for %%D in (
    "%USERPROFILE%\.jdks\ms-21.0.10"
    "C:\Program Files\Java\jdk-21"
    "C:\Program Files\Microsoft\jdk-21"
    "%USERPROFILE%\.jdks\temurin-24.0.2"
    "%USERPROFILE%\.jdks\openjdk-25.0.2"
    "%USERPROFILE%\.jdks\openjdk-26"
    "C:\java\jdk-26.0.1"
) do (
    if not defined JDK if exist "%%~D\bin\java.exe" set "JDK=%%~D"
)
if not defined JDK if defined JAVA_HOME if exist "%JAVA_HOME%\bin\java.exe" set "JDK=%JAVA_HOME%"

if not defined JDK (
    echo [ERREUR] Aucun JDK 21+ trouve.
    echo          Installez un JDK 21 ^(ex. dans %%USERPROFILE%%\.jdks\ms-21.0.10^)
    echo          ou definissez JAVA_HOME.
    goto :fail
)
set "JAVA_HOME=%JDK%"
set "PATH=%JAVA_HOME%\bin;%PATH%"
echo [OK] Java : %JAVA_HOME%

if not exist "mvnw.cmd" (
    echo [ERREUR] mvnw.cmd introuvable dans "%CD%".
    goto :fail
)

REM --- 2. Verifications de ports ---
netstat -ano | findstr /R /C:":8081  *[^ ]*  *LISTENING" >nul && (
    echo [ERREUR] Le port 8081 est deja utilise :
    netstat -ano | findstr /R /C:":8081  *[^ ]*  *LISTENING"
    echo          Fermez ce programme ^(ou lancez stop.bat api^) puis reessayez.
    goto :fail
)
netstat -ano | findstr /R /C:":3306  *[^ ]*  *LISTENING" >nul || (
    echo [ATTENTION] MySQL n'ecoute pas sur le port 3306 : le demarrage risque d'echouer.
)

echo.
echo Demarrage de Spring Boot via Maven Wrapper...
echo.
call mvnw.cmd spring-boot:run
if errorlevel 1 (
    echo.
    echo [ERREUR] Le backend s'est arrete avec une erreur. Verifiez les messages ci-dessus.
    goto :fail
)
exit /b 0

:fail
echo.
pause
exit /b 1
