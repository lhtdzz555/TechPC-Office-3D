@echo off
chcp 65001 >nul
title TECHPC AUTONOMOUS ENTERPRISE - SMART CITY 3D OFFICE v4.1.0
cd /d "%~dp0"

echo ================================================================
echo   TECHPC AUTONOMOUS ENTERPRISE - SMART CITY 3D LAUNCHER v4.1.0
echo ================================================================

set "PORT="
set "HOST=127.0.0.1"
where node.exe >nul 2>&1 || goto failed
node -e "require('node:sqlite')" >nul 2>&1 || goto failed
if not exist "node_modules\express\package.json" (
  call npm.cmd ci --omit=dev --no-audit --no-fund
  if errorlevel 1 goto failed
)
if not exist "dist\index.html" goto build
if exist "dist-server\server\index.js" goto ready
:build
(
  call npm.cmd ci --no-audit --no-fund
  if errorlevel 1 goto failed
  call npm.cmd run build
  if errorlevel 1 goto failed
)
:ready
for /f "tokens=1,2" %%P in ('node scripts/office-port.mjs choose') do (
  set "PORT=%%P"
  set "ACTION=%%Q"
)
if not defined PORT goto failed
if "%ACTION%"=="START" start "TechPC Office 4.1.0 - %PORT%" /min node dist-server/server/index.js
node scripts/office-port.mjs ready %PORT%
if errorlevel 1 goto failed
set "COCCOC_1=%LOCALAPPDATA%\CocCoc\Browser\Application\browser.exe"
set "COCCOC_2=%ProgramFiles%\CocCoc\Browser\Application\browser.exe"
set "COCCOC_3=%ProgramFiles(x86)%\CocCoc\Browser\Application\browser.exe"
set "TARGET_URL=http://127.0.0.1:%PORT%/office-3d"

echo TechPC 4.1.0 - %TARGET_URL%
echo [3/3] Dang mo Van phong 3D Tu hanh uu tien trinh duyet Coc Coc...
if exist "%COCCOC_1%" (
  start "" "%COCCOC_1%" "%TARGET_URL%"
) else if exist "%COCCOC_2%" (
  start "" "%COCCOC_2%" "%TARGET_URL%"
) else if exist "%COCCOC_3%" (
  start "" "%COCCOC_3%" "%TARGET_URL%"
) else (
  echo Khong tim thay Coc Coc tai duong dan mac dinh, mo bang trinh duyet mac dinh...
  start "" "%TARGET_URL%"
)

echo Da khoi chay thanh cong! Tai khoan mac dinh: admin / Admin@123

exit /b 0
:failed
echo Khong the khoi dong TechPC. Kiem tra Node.js 24, thu muc da giai nen va cac cong 5371, 5373-5375.
pause
exit /b 1
