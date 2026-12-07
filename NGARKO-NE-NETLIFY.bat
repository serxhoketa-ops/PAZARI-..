@echo off
setlocal EnableExtensions
chcp 65001 >nul
title Pazari Studio - Ngarkimi ne Netlify
cd /d "%~dp0"

rem Projekti Netlify ku ngarkohet (ID ose emri). Mund ta ndryshosh te skedari SITE.txt.
set "SITE=a016a6bf-3525-4ea0-ba60-2ef2820d0445"
if exist "SITE.txt" set /p SITE=<"SITE.txt"

echo.
echo ==========================================================
echo   PAZARI STUDIO - ngarkimi automatik ne Netlify
echo ==========================================================
echo.

if not exist "site\index.html" goto bad_folder
if not exist "netlify\functions\rpc.mjs" goto bad_folder

where node >nul 2>nul
if errorlevel 1 goto install_node
:node_ok

echo [1/3] Hyrja ne Netlify. Nese hapet shfletuesi, shtyp "Authorize".
call npx --yes netlify-cli@latest login
if errorlevel 1 goto fail

echo.
echo [2/3] Ngarkimi i faqes dhe i serverit (mund te zgjase 1-2 minuta)...
call npx --yes netlify-cli@latest deploy --prod --no-build --dir=site --functions=netlify/functions --site "%SITE%" --open
if errorlevel 1 goto fail

echo.
echo [3/3] U NGARKUA ME SUKSES!
echo.
echo   Adresa e faqes shfaqet me siper (rreshti "Website URL") dhe u hap vete.
echo.
echo   NJE HER (nese nuk e ke bere):
echo    1) Netlify - projekti - Project configuration - Visitor access:
echo       vendose "Project visibility" ne PUBLIC.
echo    2) Supabase - Authentication - URL Configuration:
echo       Site URL = adresa e mesiperme e Netlify (per email-et e regjistrimit).
echo.
pause
exit /b 0

:install_node
echo Node.js nuk eshte i instaluar. Po provoj ta instaloj vete (winget)...
where winget >nul 2>nul
if errorlevel 1 goto manual_node
winget install -e --id OpenJS.NodeJS.LTS --silent --accept-source-agreements --accept-package-agreements
set "PATH=%ProgramFiles%\nodejs;%PATH%"
where node >nul 2>nul
if errorlevel 1 goto manual_node
echo Node.js u instalua.
goto node_ok

:manual_node
echo.
echo Instalo Node.js (versioni LTS) nga https://nodejs.org  - shtyp Next, Next, Install.
echo Pastaj mbylle kete dritare dhe hape perseri kete skedar.
start "" "https://nodejs.org"
pause
exit /b 1

:bad_folder
echo GABIM: Ky skedar duhet te jete brenda dosjes se zhdukur (Extract) ku shihen
echo dosjet "site" dhe "netlify". Mos e hap direkt brenda zip-it.
pause
exit /b 1

:fail
echo.
echo ==========================================================
echo   DESHTOI. Beji foto kesaj dritareje dhe dergoja Copilot-it.
echo ==========================================================
pause
exit /b 1
