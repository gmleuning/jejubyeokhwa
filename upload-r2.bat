@echo off
setlocal
cd /d "%~dp0"
echo Uploading site\img to the R2 bucket jejubyeokhwa (only new or changed files are sent).
where rclone >nul 2>nul || (
  echo rclone is not installed. Installing it with winget...
  winget install --id Rclone.Rclone -e --accept-source-agreements --accept-package-agreements
  echo.
  echo rclone installed. Close this window and double-click upload-r2.bat again.
  pause & exit /b
)
if not exist "%USERPROFILE%\.muralmap-r2.cmd" (
  echo.
  echo First run: paste the three values from the R2 API token page.
  echo They are saved only on this computer, in %USERPROFILE%\.muralmap-r2.cmd
  set /p KID=Access Key ID: 
  set /p SEC=Secret Access Key: 
  set /p EP=S3 endpoint ^(https://....r2.cloudflarestorage.com^): 
  call :save
)
call "%USERPROFILE%\.muralmap-r2.cmd"
set RCLONE_CONFIG_R2_TYPE=s3
set RCLONE_CONFIG_R2_PROVIDER=Cloudflare
set RCLONE_CONFIG_R2_ACL=private
set RCLONE_CONFIG_R2_NO_CHECK_BUCKET=true
rclone copy "site\img" "r2:jejubyeokhwa/img" --transfers 16 --checkers 32 --size-only --progress --stats-one-line
echo.
echo Done. Remote file count:
rclone size "r2:jejubyeokhwa/img"
pause
exit /b

:save
> "%USERPROFILE%\.muralmap-r2.cmd" (
  echo set RCLONE_CONFIG_R2_ACCESS_KEY_ID=%KID%
  echo set RCLONE_CONFIG_R2_SECRET_ACCESS_KEY=%SEC%
  echo set RCLONE_CONFIG_R2_ENDPOINT=%EP%
)
exit /b
