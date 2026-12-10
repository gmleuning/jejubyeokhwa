@echo off
rem Files everything in M:\Jeju\Mural Map\_inbox into the mural folders, then rebuilds those murals.
rem Shows the plan first and waits for Enter. Naming rules: _inbox\how to name files.txt
cd /d "%~dp0"
python tools\accession.py
pause
