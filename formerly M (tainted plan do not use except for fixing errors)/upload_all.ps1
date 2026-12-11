# Upload every photo on M: to Cloudflare at a fixed address, with its metadata. Progress shows here.
$env:PYTHONIOENCODING = 'utf-8'
Start-Transcript -Path 'M:\Jeju\Mural Map\_sort_logs\upload_all.log' | Out-Null
Set-Location 'B:\0_ReSource\jejubyeokhwa'
git rebase --abort 2>$null
git fetch origin
git reset --hard origin/main
Get-Content "$env:USERPROFILE\.muralmap-r2.cmd" | ForEach-Object { if ($_ -match '^set (\w+)=(.*)$') { Set-Item "env:$($matches[1])" $matches[2].Trim() } }
$env:RCLONE_CONFIG_R2_TYPE = 's3'; $env:RCLONE_CONFIG_R2_PROVIDER = 'Cloudflare'
$env:RCLONE_CONFIG_R2_ACL = 'private'; $env:RCLONE_CONFIG_R2_NO_CHECK_BUCKET = 'true'
python -u tools\upload_all.py
Stop-Transcript | Out-Null
Read-Host 'Press Enter to close'
