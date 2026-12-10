@echo off
rem Runs the Muralmap site + admin + GPS tool on this computer. Close this window to stop.
rem First run asks you to set the admin password (typed here, in this window).
cd /d "%~dp0"
start "" cmd /c "timeout /t 3 >nul & start http://localhost:8000/"
python tools\serve.py
pause
