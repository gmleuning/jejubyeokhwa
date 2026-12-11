# Run AFTER the publishing window says FINISHED. Saves every photo's capture time and GPS from M: into the site data.
$env:PYTHONIOENCODING = 'utf-8'
Set-Location 'B:\0_ReSource\jejubyeokhwa'
git fetch origin
git reset --hard origin/main
python -u tools\carry_metadata.py
Write-Host '=== FINISHED'
Read-Host 'Press Enter to close'
