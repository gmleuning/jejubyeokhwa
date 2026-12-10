@echo off
rem Ingest, step 2 of 2: carries out the plan that ingest-check.bat wrote, then writes an undo script.
rem Close the Muralmap server window and any Explorer windows inside "By Mural" first.
cd /d "%~dp0"
python tools\ingest.py execute
pause
