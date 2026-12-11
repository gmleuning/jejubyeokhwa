# Put the Canon photos that are on M: but not on the site onto the site. M: itself is not changed.
$log = 'M:\Jeju\Mural Map\_sort_logs\attach_to_site.log'
$env:PYTHONIOENCODING = 'utf-8'
Start-Transcript -Path $log | Out-Null
Set-Location 'B:\0_ReSource\jejubyeokhwa'
Write-Host '=== 1/4 Getting the latest code and site data'
git rebase --abort 2>$null
git fetch origin
git reset --hard origin/main
Write-Host '=== 1b Saving every photo''s capture time and GPS into the site data (fast)'
python -u tools\carry_metadata.py
Write-Host '=== 2/4 Matching Canon photos by time and making web copies (the long step)'
python -u tools\attach_by_time.py --to-site
$adds = Get-ChildItem 'M:\Jeju\Mural Map\_sort_logs\site_additions_*.json' | Sort-Object LastWriteTime | Select-Object -Last 1
Write-Host '=== 3/4 Uploading the web copies'
Get-Content "$env:USERPROFILE\.muralmap-r2.cmd" | ForEach-Object { if ($_ -match '^set (\w+)=(.*)$') { Set-Item "env:$($matches[1])" $matches[2].Trim() } }
$env:RCLONE_CONFIG_R2_TYPE = 's3'; $env:RCLONE_CONFIG_R2_PROVIDER = 'Cloudflare'
$env:RCLONE_CONFIG_R2_ACL = 'private'; $env:RCLONE_CONFIG_R2_NO_CHECK_BUCKET = 'true'
rclone copy site\img r2:jejubyeokhwa/img --transfers 16 --checkers 32 --size-only --progress --stats-one-line
Write-Host '=== 4/4 Adding them to the live site'
python -u tools\publish_additions.py $adds.FullName
Write-Host '=== FINISHED'
Stop-Transcript | Out-Null
Read-Host 'Press Enter to close'
