@echo off
rem Makes web copies of every photo in every mural folder and refreshes the site data.
rem First full run can take 20-30 minutes; later runs only redo changed photos.
rem --include-reference also shows the street-view captures. Remove it before publishing (see README, Rights).
cd /d "%~dp0"
python tools\build_site.py --include-reference --refresh-catalog
pause
