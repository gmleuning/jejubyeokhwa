# --- 20261210_233501: split 3 file(s) off M0766 첫사랑
Copy-Item -LiteralPath 'M:\Jeju\Mural Map\_sort_logs\mural_json_backups\M0766_20261210_233501.json' -Destination 'M:\Jeju\Mural Map\By Mural\M0766 첫사랑\mural.json' -Force
Move-Item -LiteralPath 'M:\Jeju\Mural Map\By Mural\M0767 Loverboy\2019-06-18_143016_IMG_0047.JPG' -Destination 'M:\Jeju\Mural Map\By Mural\M0766 첫사랑\2019-06-18_143016_IMG_0047.JPG'
Move-Item -LiteralPath 'M:\Jeju\Mural Map\By Mural\M0767 Loverboy\2019-06-18_143020_IMG_0048.JPG' -Destination 'M:\Jeju\Mural Map\By Mural\M0766 첫사랑\2019-06-18_143020_IMG_0048.JPG'
Move-Item -LiteralPath 'M:\Jeju\Mural Map\By Mural\M0767 Loverboy\2019-06-18_143025_IMG_0049.JPG' -Destination 'M:\Jeju\Mural Map\By Mural\M0766 첫사랑\2019-06-18_143025_IMG_0049.JPG'
Move-Item -LiteralPath 'B:\0_ReSource\jejubyeokhwa\site\img\M0767\2019-06-18_143016_IMG_0047-t.webp' -Destination 'B:\0_ReSource\jejubyeokhwa\site\img\M0766\2019-06-18_143016_IMG_0047-t.webp' -Force
Move-Item -LiteralPath 'B:\0_ReSource\jejubyeokhwa\site\img\M0767\2019-06-18_143016_IMG_0047-d.webp' -Destination 'B:\0_ReSource\jejubyeokhwa\site\img\M0766\2019-06-18_143016_IMG_0047-d.webp' -Force
Move-Item -LiteralPath 'B:\0_ReSource\jejubyeokhwa\site\img\M0767\2019-06-18_143020_IMG_0048-t.webp' -Destination 'B:\0_ReSource\jejubyeokhwa\site\img\M0766\2019-06-18_143020_IMG_0048-t.webp' -Force
Move-Item -LiteralPath 'B:\0_ReSource\jejubyeokhwa\site\img\M0767\2019-06-18_143020_IMG_0048-d.webp' -Destination 'B:\0_ReSource\jejubyeokhwa\site\img\M0766\2019-06-18_143020_IMG_0048-d.webp' -Force
Move-Item -LiteralPath 'B:\0_ReSource\jejubyeokhwa\site\img\M0767\2019-06-18_143025_IMG_0049-t.webp' -Destination 'B:\0_ReSource\jejubyeokhwa\site\img\M0766\2019-06-18_143025_IMG_0049-t.webp' -Force
Move-Item -LiteralPath 'B:\0_ReSource\jejubyeokhwa\site\img\M0767\2019-06-18_143025_IMG_0049-d.webp' -Destination 'B:\0_ReSource\jejubyeokhwa\site\img\M0766\2019-06-18_143025_IMG_0049-d.webp' -Force
Remove-Item -LiteralPath 'M:\Jeju\Mural Map\By Mural\M0767 Loverboy\mural.json'
Remove-Item -LiteralPath 'M:\Jeju\Mural Map\By Mural\M0767 Loverboy'   # only succeeds once the folder is empty
