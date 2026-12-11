# Undo for set-folder-covers run 20261208_202508
Remove-Item -LiteralPath 'M:\Jeju\Mural Map\By Mural\_duplicate copies\cover.ico' -Force -ErrorAction SilentlyContinue
Remove-Item -LiteralPath 'M:\Jeju\Mural Map\By Mural\_duplicate copies\desktop.ini' -Force -ErrorAction SilentlyContinue
$x = Get-Item -LiteralPath 'M:\Jeju\Mural Map\By Mural\_duplicate copies' -Force; $x.Attributes = $x.Attributes -band -bnot [IO.FileAttributes]::System
Remove-Item -LiteralPath 'M:\Jeju\Mural Map\By Mural\2016-07-21 0832 Screenshots (1 photo)\cover.ico' -Force -ErrorAction SilentlyContinue
Remove-Item -LiteralPath 'M:\Jeju\Mural Map\By Mural\2016-07-21 0832 Screenshots (1 photo)\desktop.ini' -Force -ErrorAction SilentlyContinue
$x = Get-Item -LiteralPath 'M:\Jeju\Mural Map\By Mural\2016-07-21 0832 Screenshots (1 photo)' -Force; $x.Attributes = $x.Attributes -band -bnot [IO.FileAttributes]::System
Remove-Item -LiteralPath 'M:\Jeju\Mural Map\By Mural\2016-07-23 0921 Screenshots (5 photos)\cover.ico' -Force -ErrorAction SilentlyContinue
Remove-Item -LiteralPath 'M:\Jeju\Mural Map\By Mural\2016-07-23 0921 Screenshots (5 photos)\desktop.ini' -Force -ErrorAction SilentlyContinue
$x = Get-Item -LiteralPath 'M:\Jeju\Mural Map\By Mural\2016-07-23 0921 Screenshots (5 photos)' -Force; $x.Attributes = $x.Attributes -band -bnot [IO.FileAttributes]::System
Remove-Item -LiteralPath 'M:\Jeju\Mural Map\By Mural\2016-07-23 1328 Screenshots (1 photo)\cover.ico' -Force -ErrorAction SilentlyContinue
Remove-Item -LiteralPath 'M:\Jeju\Mural Map\By Mural\2016-07-23 1328 Screenshots (1 photo)\desktop.ini' -Force -ErrorAction SilentlyContinue
$x = Get-Item -LiteralPath 'M:\Jeju\Mural Map\By Mural\2016-07-23 1328 Screenshots (1 photo)' -Force; $x.Attributes = $x.Attributes -band -bnot [IO.FileAttributes]::System
Remove-Item -LiteralPath 'M:\Jeju\Mural Map\By Mural\Undated - Maps Shots\cover.ico' -Force -ErrorAction SilentlyContinue
Copy-Item -LiteralPath 'M:\Jeju\Mural Map\_sort_logs\desktop_ini_backup_20261208_202508\0004_desktop.ini' -Destination 'M:\Jeju\Mural Map\By Mural\Undated - Maps Shots\desktop.ini' -Force; (Get-Item -LiteralPath 'M:\Jeju\Mural Map\By Mural\Undated - Maps Shots\desktop.ini' -Force).Attributes = 'Hidden, System, Archive'
$x = Get-Item -LiteralPath 'M:\Jeju\Mural Map\By Mural\Undated - Maps Shots' -Force; $x.Attributes = $x.Attributes -band -bnot [IO.FileAttributes]::System
