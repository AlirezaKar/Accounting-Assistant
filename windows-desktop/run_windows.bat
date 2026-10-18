@echo off
chcp 65001 >nul
title Accounting Assistant - Windows Desktop Launcher

cd /d "%~dp0"

if not exist ".venv\Scripts\python.exe" (
    echo [1/2] Creating Python virtual environment...
    python -m venv .venv
)

".venv\Scripts\python.exe" -c "import PySide6, cryptography" >nul 2>&1
if errorlevel 1 (
    echo Installing required GUI and encryption packages...
    ".venv\Scripts\pip.exe" install -r requirements.txt
    if errorlevel 1 (
        echo Installation failed. The app was not started.
        pause
        exit /b 1
    )
)

echo Launching Accounting Assistant...
start "" ".venv\Scripts\pythonw.exe" main.py
