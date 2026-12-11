# Publish the archive from M: to the live site, with progress in this window.
#   publish_from_M.ps1            carry out live-site changes on M:, make web copies, upload, publish
#   publish_from_M.ps1 -Attach    first attach unassigned Canon photos by time (attach_by_time.py --apply)
# Everything is also written to _sort_logs\publish_from_M.log
param([switch]$Attach)
$log = 'M:\Jeju\Mural Map\_sort_logs\publish_from_M.log'
$env:PYTHONIOENCODING = 'utf-8'
Start-Transcript -Path $log | Out-Null
Set-Location 'B:\0_ReSource\jejubyeokhwa'
Write-Host '=== Getting the latest code and site data from GitHub'
git rebase --abort 2>$null
git fetch origin
git reset --hard origin/main
if ($Attach) {
  Write-Host '=== Attaching Canon photos by time, and making no-location murals by visit'
  python -u tools\attach_by_time.py --apply
}
Get-Content "$env:USERPROFILE\.muralmap-r2.cmd" | ForEach-Object { if ($_ -match '^set (\w+)=(.*)$') { Set-Item "env:$($matches[1])" $matches[2].Trim() } }
$env:RCLONE_CONFIG_R2_TYPE = 's3'; $env:RCLONE_CONFIG_R2_PROVIDER = 'Cloudflare'
$env:RCLONE_CONFIG_R2_ACL = 'private'; $env:RCLONE_CONFIG_R2_NO_CHECK_BUCKET = 'true'
for ($try = 1; $try -le 4; $try++) {
  $start = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.fffZ')
  Write-Host "=== Building (live-site changes carried out on M:, web copies made)$(if ($try -gt 1) { ' - again, with edits made meanwhile' })"
  python -u tools\build_site.py --include-reference --refresh-catalog
  Write-Host '=== Uploading new photos'
  rclone copy site\img r2:jejubyeokhwa/img --transfers 16 --checkers 32 --size-only --progress --stats-one-line
  Write-Host '=== Publishing'
  git add -A site/data
  git commit -q -m 'Rebuild from M:'
  git push origin main
  if ($LASTEXITCODE -eq 0) { Write-Host '=== FINISHED: published'; break }
  Write-Host '... the live site was edited while this ran; bringing those edits in'
  $failed = @(Get-ChildItem site\data\edits\*.json -ErrorAction SilentlyContinue | ForEach-Object { (Get-Content $_ -Raw | ConvertFrom-Json) } | ForEach-Object { $_.edited_on_live_site })
  git fetch origin
  git reset -q --soft origin/main
  git checkout origin/main -- site/data/edits site/data/removed.json 2>$null
  # queue entries older than this build were carried out already, unless they failed (those stay)
  $keep = ($failed -join ',')
  python -c "import json,glob,os,sys; s=sys.argv[1]; keep=set(filter(None,sys.argv[2].split(',')))
for f in glob.glob('site/data/edits/*.json'):
    q=[e for e in json.load(open(f,encoding='utf-8')) if (e.get('edited_on_live_site') or '')>s or e.get('edited_on_live_site') in keep]
    (open(f,'w',encoding='utf-8').write(json.dumps(q,ensure_ascii=False,indent=2)+'\n') if q else os.remove(f))" $start $keep
}
Stop-Transcript | Out-Null
Read-Host 'Press Enter to close'
