# Sets a random photo from each folder as that folder's Explorer icon.
# Writes cover.ico + desktop.ini (both hidden+system) and gives the folder the System attribute.
# Never sets ReadOnly. Logs every change and writes an undo script to _sort_logs.
param(
  [string]  $Root    = "M:\Jeju\Mural Map\By Mural",
  [string[]]$Folders,          # optional: only these folders (full paths), for a trial run
  [switch]  $DryRun            # show what would be picked, change nothing
)
$ErrorActionPreference = 'Stop'
if (-not (Get-Command magick -ErrorAction SilentlyContinue)) { throw "ImageMagick (magick.exe) is not on PATH." }

$ImgExt  = '.jpg', '.jpeg', '.png', '.webp', '.bmp'
$IcoName = 'cover.ico'          # fixed name, so later folder renames don't leave stale names
$stamp   = Get-Date -Format 'yyyyMMdd_HHmmss'
$LogDir  = "M:\Jeju\Mural Map\_sort_logs"
$BakDir  = Join-Path $LogDir "desktop_ini_backup_$stamp"
$Log     = Join-Path $LogDir "covers_$stamp.tsv"
$Undo    = Join-Path $LogDir "undo_covers_$stamp.ps1"
$H = [IO.FileAttributes]::Hidden; $S = [IO.FileAttributes]::System

function Get-Photos([string]$Dir, [switch]$Deep) {
  Get-ChildItem -LiteralPath $Dir -File -Force -Recurse:$Deep |
    Where-Object { $ImgExt -contains $_.Extension.ToLower() -and
                   $_.Name -ne 'folder.jpg' -and -not ($_.Attributes -band $H) }
}

$targets = if ($Folders) { $Folders | ForEach-Object { Get-Item -LiteralPath $_ -Force } }
           else { Get-ChildItem -LiteralPath $Root -Directory -Recurse -Force | Sort-Object FullName }

if (-not $DryRun) {
  "folder`tphoto`tdesktop_ini_backup" | Set-Content -LiteralPath $Log -Encoding utf8
  "# Undo for set-folder-covers run $stamp" | Set-Content -LiteralPath $Undo -Encoding utf8
}

$done = 0; $skipped = @()
foreach ($d in $targets) {
  $photos = @(Get-Photos $d.FullName)
  if (-not $photos) { $photos = @(Get-Photos $d.FullName -Deep) }   # parent folders: pick from below
  if (-not $photos) { $skipped += $d.FullName; continue }
  $pick = $photos | Get-Random

  if ($DryRun) { "{0}  <-  {1}" -f $d.FullName, $pick.FullName.Substring($d.FullName.Length); continue }

  $ico = Join-Path $d.FullName $IcoName
  $ini = Join-Path $d.FullName 'desktop.ini'
  $q   = { param($p) "'" + ($p -replace "'", "''") + "'" }   # quote a path for the undo script

  # Existing hidden/system files can't be overwritten until their attributes are cleared
  foreach ($f in $ico, $ini) { if (Test-Path -LiteralPath $f) { (Get-Item -LiteralPath $f -Force).Attributes = 'Normal' } }

  & magick -define jpeg:size=512x512 "$($pick.FullName)[0]" -auto-orient -resize '256x256^' -gravity center -extent 256x256 `
           -define icon:auto-resize=256,64,48,32,16 $ico
  if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $ico)) { $skipped += "$($d.FullName) (magick failed)"; continue }

  # Keep any other sections an existing desktop.ini has; replace only [.ShellClassInfo]
  $keep = @(); $bak = ''
  if (Test-Path -LiteralPath $ini) {
    New-Item -ItemType Directory -Force -Path $BakDir | Out-Null
    $bak = Join-Path $BakDir ("{0:D4}_desktop.ini" -f $done)
    Copy-Item -LiteralPath $ini -Destination $bak -Force
    $in = $false
    foreach ($line in Get-Content -LiteralPath $ini) {
      if ($line -match '^\s*\[(.+)\]') { $in = ($Matches[1] -eq '.ShellClassInfo') }
      if (-not $in) { $keep += $line }
    }
  }
  @('[.ShellClassInfo]', "IconResource=$IcoName,0", '') + $keep | Set-Content -LiteralPath $ini -Encoding Unicode

  foreach ($f in $ico, $ini) { (Get-Item -LiteralPath $f -Force).Attributes = $H -bor $S }
  $hadSystem = [bool]($d.Attributes -band $S)
  $d.Attributes = $d.Attributes -bor $S          # System (not ReadOnly) makes Explorer read desktop.ini

  "$($d.FullName)`t$($pick.Name)`t$bak" | Add-Content -LiteralPath $Log -Encoding utf8
  @(
    "Remove-Item -LiteralPath $(& $q $ico) -Force -ErrorAction SilentlyContinue"
    if ($bak) { "Copy-Item -LiteralPath $(& $q $bak) -Destination $(& $q $ini) -Force; (Get-Item -LiteralPath $(& $q $ini) -Force).Attributes = 'Hidden, System, Archive'" }
    else      { "Remove-Item -LiteralPath $(& $q $ini) -Force -ErrorAction SilentlyContinue" }
    if (-not $hadSystem) { "`$x = Get-Item -LiteralPath $(& $q $d.FullName) -Force; `$x.Attributes = `$x.Attributes -band -bnot [IO.FileAttributes]::System" }
  ) | Add-Content -LiteralPath $Undo -Encoding utf8
  $done++
}

if (-not $DryRun) {   # tell Explorer to reload icons
  Add-Type -Namespace Win -Name Shell -MemberDefinition '[DllImport("shell32.dll")] public static extern void SHChangeNotify(int e, int f, System.IntPtr a, System.IntPtr b);'
  [Win.Shell]::SHChangeNotify(0x08000000, 0, [IntPtr]::Zero, [IntPtr]::Zero)
}

"Covers set: $done   Skipped (no photo): $($skipped.Count)"
$skipped | ForEach-Object { "  skipped: $_" }
if (-not $DryRun) { "Log:  $Log"; "Undo: $Undo" }

