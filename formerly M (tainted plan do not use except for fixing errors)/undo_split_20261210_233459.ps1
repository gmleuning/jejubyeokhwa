# --- 20261210_233459: split 2 file(s) off M0289 Dubaengi Alley (2019-06-28)
Copy-Item -LiteralPath 'M:\Jeju\Mural Map\_sort_logs\mural_json_backups\M0289_20261210_233459.json' -Destination 'M:\Jeju\Mural Map\By Mural\M0289 Dubaengi Alley (2019-06-28)\mural.json' -Force
Move-Item -LiteralPath 'M:\Jeju\Mural Map\By Mural\M0765 Leafs\2019-06-28_171454_IMG_0842.JPG' -Destination 'M:\Jeju\Mural Map\By Mural\M0289 Dubaengi Alley (2019-06-28)\2019-06-28_171454_IMG_0842.JPG'
Move-Item -LiteralPath 'M:\Jeju\Mural Map\By Mural\M0765 Leafs\2019-06-28_171511_IMG_0843.JPG' -Destination 'M:\Jeju\Mural Map\By Mural\M0289 Dubaengi Alley (2019-06-28)\2019-06-28_171511_IMG_0843.JPG'
Move-Item -LiteralPath 'B:\0_ReSource\jejubyeokhwa\site\img\M0765\2019-06-28_171454_IMG_0842-t.webp' -Destination 'B:\0_ReSource\jejubyeokhwa\site\img\M0289\2019-06-28_171454_IMG_0842-t.webp' -Force
Move-Item -LiteralPath 'B:\0_ReSource\jejubyeokhwa\site\img\M0765\2019-06-28_171454_IMG_0842-d.webp' -Destination 'B:\0_ReSource\jejubyeokhwa\site\img\M0289\2019-06-28_171454_IMG_0842-d.webp' -Force
Move-Item -LiteralPath 'B:\0_ReSource\jejubyeokhwa\site\img\M0765\2019-06-28_171511_IMG_0843-t.webp' -Destination 'B:\0_ReSource\jejubyeokhwa\site\img\M0289\2019-06-28_171511_IMG_0843-t.webp' -Force
Move-Item -LiteralPath 'B:\0_ReSource\jejubyeokhwa\site\img\M0765\2019-06-28_171511_IMG_0843-d.webp' -Destination 'B:\0_ReSource\jejubyeokhwa\site\img\M0289\2019-06-28_171511_IMG_0843-d.webp' -Force
Remove-Item -LiteralPath 'M:\Jeju\Mural Map\By Mural\M0765 Leafs\mural.json'
Remove-Item -LiteralPath 'M:\Jeju\Mural Map\By Mural\M0765 Leafs'   # only succeeds once the folder is empty
