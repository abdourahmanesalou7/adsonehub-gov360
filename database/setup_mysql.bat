@echo off
REM ===========================================================================
REM ADS GOV360 v3.0 — Lanceur automatique MySQL pour Windows (XAMPP/WAMP/Laragon)
REM Concepteur et editeur : ADS ONEHUB
REM
REM Double-cliquez sur ce fichier ou lancez-le depuis le terminal VS Code.
REM Utilise en priorite Node.js (update_xampp_mysql.mjs) — aucun besoin d'ajouter
REM C:\xampp\mysql\bin au PATH Windows.
REM ===========================================================================

setlocal enabledelayedexpansion

set "SCRIPT_DIR=%~dp0"
set "MJS_FILE=%SCRIPT_DIR%update_xampp_mysql.mjs"

where node >nul 2>nul
if not errorlevel 1 (
  echo === ADS GOV360 v3.0 : Mise a jour XAMPP / MySQL via Node.js ===
  node "%MJS_FILE%"
  if errorlevel 1 (
    echo.
    echo [ERREUR] Echec de la mise a jour. Verifiez que MySQL est demarre dans XAMPP.
    pause
    exit /b 1
  )
  echo.
  pause
  exit /b 0
)

where mysql >nul 2>nul
if errorlevel 1 (
  echo [ERREUR] Ni Node.js ni mysql.exe n'ont ete trouves dans le PATH.
  echo Installez Node.js ou importez database\mysql_install.sql puis database\mysql_upgrade_v3.sql dans phpMyAdmin.
  pause
  exit /b 1
)

echo === Execution CLI MySQL (mysql_install.sql + mysql_upgrade_v3.sql) ===
mysql --host=127.0.0.1 --port=3306 --user=root --password --default-character-set=utf8mb4 < "%SCRIPT_DIR%mysql_install.sql"
mysql --host=127.0.0.1 --port=3306 --user=root --password --default-character-set=utf8mb4 < "%SCRIPT_DIR%mysql_upgrade_v3.sql"
echo [SUCCES] Base ads_gov360 (24 tables, 8 domaines, 49 demarches) mise a jour.
pause
