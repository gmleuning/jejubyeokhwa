@echo off
rem Turns every GPS cluster folder in By Mural into a numbered mural (M0183 ...) so it shows on the map.
rem Shows the list first and waits for Enter. Run after ingest-execute.bat, then run build-all.bat.
cd /d "%~dp0"
python tools\number_clusters.py
pause
