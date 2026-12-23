@echo off
setlocal
cd /d "%~dp0"
set "PORT=5373"
where node.exe >nul 2>&1 || goto failed
if not exist "dist-server\server\localOnly.js" goto failed
call :check
if errorlevel 1 (
  start "TechPC 4.1.0 - Noi bo - 5373" /min node dist-server/server/localOnly.js
  node scripts/office-port.mjs ready 5373
  if errorlevel 1 goto failed
  call :check
  if errorlevel 1 goto failed
)
set "COCCOC_1=%LOCALAPPDATA%\CocCoc\Browser\Application\browser.exe"
set "COCCOC_2=%ProgramFiles%\CocCoc\Browser\Application\browser.exe"
set "COCCOC_3=%ProgramFiles(x86)%\CocCoc\Browser\Application\browser.exe"
set "TARGET_URL=http://127.0.0.1:%PORT%/bang-luong"

echo TechPC 4.1.0 - %TARGET_URL%
echo [3/3] Dang mo Bang luong noi bo uu tien trinh duyet Coc Coc...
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

exit /b 0

:check
node -e "fetch('http://127.0.0.1:5373/api/health',{redirect:'error',signal:AbortSignal.timeout(1500)}).then(r=>r.json()).then(h=>process.exit(h.localOnly&&h.version==='4.1.0'&&h.service==='TechPC Autonomous Enterprise API'?0:1)).catch(()=>process.exit(1))"
exit /b %errorlevel%

:failed
echo Khong mo duoc phien noi bo. Kiem tra Node.js 24, thu muc da giai nen va cong 5373.
pause
exit /b 1
