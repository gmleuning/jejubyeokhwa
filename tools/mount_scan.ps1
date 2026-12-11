# mount_scan.ps1 - why does B:\0_ReSource\jejubyeokhwa fail to mount into Claude's shell?
# Read-only: changes nothing. Writes its findings to mount_scan.md next to this script.
$ErrorActionPreference = 'Continue'
$Folder = 'B:\0_ReSource\jejubyeokhwa'
$Out = Join-Path $PSScriptRoot 'mount_scan.md'
$steps = @('Drive B:', 'Disk behind B:', 'Mapped and substituted drives', 'Folder path, links and permissions',
           'BitLocker', 'Virtualisation services', 'Windows Subsystem for Linux', 'Claude app logs')
$md = [System.Collections.Generic.List[string]]::new()
$md.Add("# Mount scan $(Get-Date -Format 'yyyy-MM-dd HH:mm')`n")
$md.Add("Running as: $([Security.Principal.WindowsIdentity]::GetCurrent().Name), elevated: $(([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator))`n")
$i = 0
function Section($name, [scriptblock]$body) {
    $script:i++
    Write-Progress -Activity 'Mount scan' -Status $name -PercentComplete (100 * ($script:i - 1) / $steps.Count)
    $text = try { & $body 2>&1 | Out-String -Width 220 } catch { "ERROR: $_" }
    $md.Add("## $name`n" + '```' + "`n$($text.Trim())`n" + '```' + "`n")
}

Section 'Drive B:' {
    Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='B:'" | Format-List DeviceID, DriveType, FileSystem, VolumeName, ProviderName, Size, FreeSpace
    '(DriveType: 2 removable, 3 local disk, 4 network)'
    Get-Volume -DriveLetter B | Format-List DriveLetter, FileSystemType, DriveType, HealthStatus, OperationalStatus, Path
}
Section 'Disk behind B:' {
    Get-Partition -DriveLetter B | Get-Disk | Format-List Number, FriendlyName, BusType, PartitionStyle, IsBoot, IsSystem, IsReadOnly
}
Section 'Mapped and substituted drives' {
    'subst:'; subst
    'net use:'; net use
    Get-SmbMapping | Format-Table -AutoSize
}
Section 'Folder path, links and permissions' {
    foreach ($p in 'B:\', 'B:\0_ReSource', $Folder) {
        $it = Get-Item -LiteralPath $p -Force
        "$p  attributes=$($it.Attributes)  link=$($it.LinkType)  target=$($it.Target)"
    }
    "`nAccess list of ${Folder}:"
    (Get-Acl -LiteralPath $Folder).Access | Format-Table IdentityReference, FileSystemRights, AccessControlType, IsInherited -AutoSize
    "Access list of B:\:"
    (Get-Acl -LiteralPath 'B:\').Access | Format-Table IdentityReference, FileSystemRights, AccessControlType, IsInherited -AutoSize
}
Section 'BitLocker' { manage-bde -status B: }
Section 'Virtualisation services' {
    Get-Service vmcompute, vmms, hns, LxssManager, WSLService -ErrorAction SilentlyContinue | Format-Table Name, Status, StartType -AutoSize
    Get-WindowsOptionalFeature -Online -FeatureName Microsoft-Hyper-V-All, VirtualMachinePlatform, HypervisorPlatform -ErrorAction SilentlyContinue | Format-Table FeatureName, State -AutoSize
}
Section 'Windows Subsystem for Linux' { wsl --status; wsl -l -v }
Section 'Claude app logs' {
    $roots = @("$env:APPDATA\Claude", "$env:LOCALAPPDATA\Claude", "$env:LOCALAPPDATA\AnthropicClaude", "$env:LOCALAPPDATA\Packages") | Where-Object { Test-Path $_ }
    $logs = Get-ChildItem $roots -Recurse -File -Include *.log, *.txt -ErrorAction SilentlyContinue |
        Where-Object { $_.FullName -match 'claude|anthropic' -and $_.LastWriteTime -gt (Get-Date).AddDays(-2) -and $_.Length -lt 200MB }
    'Log files written in the last two days:'
    $logs | Sort-Object LastWriteTime | ForEach-Object { "  $($_.LastWriteTime.ToString('MM-dd HH:mm'))  $([math]::Round($_.Length/1KB)) KB  $($_.FullName)" }
    "`nLines about mounting or this folder (last 200):"
    $logs | Select-String -Pattern 'mount|virtiofs|9p|plan9|share|jejubyeokhwa|0_ReSource|B:\\\\|B:/' |
        Select-Object -Last 200 | ForEach-Object { "$($_.Filename):$($_.LineNumber): $($_.Line.Trim())" }
}
Write-Progress -Activity 'Mount scan' -Completed
$md | Set-Content -LiteralPath $Out -Encoding utf8
"Done. Findings written to $Out"
