@echo off
chcp 65001 >nul
title Accounting Assistant - Windows Desktop Launcher

cd /d "%~dp0"

if not exist ".venv\Scripts\python.exe" (
    echo [1/2] Creating Python virtual environment...
    python -m venv .venv
    echo [2/2] Installing PySide6...
    ".venv\Scripts\pip.exe" install --upgrade pip
    ".venv\Scripts\pip.exe" install -r requirements.txt
)

echo Launching Accounting Assistant...
start "" ".venv\Scripts\pythonw.exe" main.py
