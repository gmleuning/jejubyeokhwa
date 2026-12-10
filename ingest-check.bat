@echo off
rem Ingest, step 1 of 2 (dry run): reads every photo in "ingest" and in By Mural and writes the plan.
rem Moves nothing. The report opens in Notepad when it is done.
cd /d "%~dp0"
python tools\ingest.py check
if exist "M:\Jeju\Mural Map\_sort_logs\ingest_plan\report.md" start "" notepad "M:\Jeju\Mural Map\_sort_logs\ingest_plan\report.md"
pause
