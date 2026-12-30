@echo off
chcp 65001 >nul
title YGO Master Duel (ygopro-core.wasm) Local Server
cd /d "%~dp0"

if exist "%LOCALAPPDATA%\Python\bin\python.exe" (
    "%LOCALAPPDATA%\Python\bin\python.exe" "%~dp0server.py" 8765
    goto :eof
)

where py >nul 2>&1
if %errorlevel%==0 (
    py -3 "%~dp0server.py" 8765
    goto :eof
)

where python >nul 2>&1
if %errorlevel%==0 (
    python "%~dp0server.py" 8765
    goto :eof
)

echo [錯誤] 找不到 Python 執行環境，無法啟動本地 HTTP 伺服器。
echo 請安裝 Python 3，或將此資料夾部署至 GitHub Pages 後透過 https:// 開啟。
pause
