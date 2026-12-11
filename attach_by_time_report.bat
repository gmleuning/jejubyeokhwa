@echo off
set LOG="M:\Jeju\Mural Map\_sort_logs\attach_by_time_run_report.log"
cd /d B:\0_ReSource\jejubyeokhwa
(git pull --ff-only origin main && python tools\attach_by_time.py) > %LOG% 2>&1
echo FINISHED exit %ERRORLEVEL% >> %LOG%
