@echo off
chcp 65001 >nul
title Build Standalone Windows .EXE - Accounting Assistant

cd /d "%~dp0"

if not exist ".venv\Scripts\python.exe" (
    echo [1/3] Creating virtual environment...
    python -m venv .venv
)

echo [2/3] Installing PySide6 and PyInstaller...
".venv\Scripts\pip.exe" install --upgrade pip
".venv\Scripts\pip.exe" install -r requirements.txt

echo [3/3] Compiling standalone Windows executable (AccountingAssistant.exe)...
".venv\Scripts\pyinstaller.exe" --noconfirm --clean AccountingAssistant.spec

echo.
echo ====================================================================
echo Build Complete!
echo Your standalone Windows .exe is ready at:
echo     dist\AccountingAssistant.exe
echo ====================================================================
pause
