@echo off
rem One-off repair: renumbers murals made with old three-digit numbers (M001 ...) and rebuilds the site data.
rem Close any open start-muralmap window first.
cd /d "%~dp0"
python tools\repair_ids.py
pause
