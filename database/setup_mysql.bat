@echo off
REM ===========================================================================
REM ADS GOV360 — Lanceur automatique MySQL pour Windows (XAMPP/WAMP/Laragon)
REM Concepteur et editeur : ADS ONEHUB
REM
REM Double-cliquez sur ce fichier ou lancez-le depuis Invite de commandes.
REM ===========================================================================

setlocal enabledelayedexpansion

set "MYSQL_HOST=127.0.0.1"
set "MYSQL_PORT=3306"
set "MYSQL_USER=root"
set "SQL_FILE=%~dp0mysql_install.sql"

if not exist "%SQL_FILE%" (
  echo [ERREUR] Fichier introuvable : "%SQL_FILE%"
  pause
  exit /b 1
)

where mysql >nul 2>nul
if errorlevel 1 (
  echo [ERREUR] Client mysql introuvable dans le PATH.
  echo Sous XAMPP, ajoutez C:\xampp\mysql\bin au PATH ou importez mysql_install.sql via phpMyAdmin.
  pause
  exit /b 1
)

echo === ADS GOV360 : Creation automatique de la base MySQL ads_gov360 ===
echo Hote : %MYSQL_HOST%:%MYSQL_PORT%  ^|  Utilisateur : %MYSQL_USER%
echo.
set /p MYSQL_USER_IN="Utilisateur MySQL [%MYSQL_USER%] : "
if not "%MYSQL_USER_IN%"=="" set "MYSQL_USER=%MYSQL_USER_IN%"

echo Execution de mysql_install.sql (saisissez votre mot de passe MySQL ou Entree si vide)...
mysql --host=%MYSQL_HOST% --port=%MYSQL_PORT% --user=%MYSQL_USER% --password --default-character-set=utf8mb4 < "%SQL_FILE%"

if errorlevel 1 (
  echo.
  echo [ERREUR] L'installation a echoue. Verifiez que le serveur MySQL est demarre et les identifiants.
  pause
  exit /b 1
)

echo.
echo [SUCCES] La base MySQL ads_gov360 et ses 18 tables sont pretes.
pause
