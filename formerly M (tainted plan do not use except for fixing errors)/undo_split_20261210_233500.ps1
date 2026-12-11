# --- 20261210_233500: split 4 file(s) off M0090 Be Like Anne with an E (33.498327, 126.529200)
Copy-Item -LiteralPath 'M:\Jeju\Mural Map\_sort_logs\mural_json_backups\M0090_20261210_233500.json' -Destination 'M:\Jeju\Mural Map\By Mural\M0090 Be Like Anne with an E (33.498327, 126.529200)\mural.json' -Force
Move-Item -LiteralPath 'M:\Jeju\Mural Map\By Mural\M0766 첫사랑\2019-06-18_142955_IMG_0045.JPG' -Destination 'M:\Jeju\Mural Map\By Mural\M0090 Be Like Anne with an E (33.498327, 126.529200)\2019-06-18_142955_IMG_0045.JPG'
Move-Item -LiteralPath 'M:\Jeju\Mural Map\By Mural\M0766 첫사랑\2019-06-18_143016_IMG_0047.JPG' -Destination 'M:\Jeju\Mural Map\By Mural\M0090 Be Like Anne with an E (33.498327, 126.529200)\2019-06-18_143016_IMG_0047.JPG'
Move-Item -LiteralPath 'M:\Jeju\Mural Map\By Mural\M0766 첫사랑\2019-06-18_143020_IMG_0048.JPG' -Destination 'M:\Jeju\Mural Map\By Mural\M0090 Be Like Anne with an E (33.498327, 126.529200)\2019-06-18_143020_IMG_0048.JPG'
Move-Item -LiteralPath 'M:\Jeju\Mural Map\By Mural\M0766 첫사랑\2019-06-18_143025_IMG_0049.JPG' -Destination 'M:\Jeju\Mural Map\By Mural\M0090 Be Like Anne with an E (33.498327, 126.529200)\2019-06-18_143025_IMG_0049.JPG'
Move-Item -LiteralPath 'B:\0_ReSource\jejubyeokhwa\site\img\M0766\2019-06-18_142955_IMG_0045-t.webp' -Destination 'B:\0_ReSource\jejubyeokhwa\site\img\M0090\2019-06-18_142955_IMG_0045-t.webp' -Force
Move-Item -LiteralPath 'B:\0_ReSource\jejubyeokhwa\site\img\M0766\2019-06-18_142955_IMG_0045-d.webp' -Destination 'B:\0_ReSource\jejubyeokhwa\site\img\M0090\2019-06-18_142955_IMG_0045-d.webp' -Force
Move-Item -LiteralPath 'B:\0_ReSource\jejubyeokhwa\site\img\M0766\2019-06-18_143016_IMG_0047-t.webp' -Destination 'B:\0_ReSource\jejubyeokhwa\site\img\M0090\2019-06-18_143016_IMG_0047-t.webp' -Force
Move-Item -LiteralPath 'B:\0_ReSource\jejubyeokhwa\site\img\M0766\2019-06-18_143016_IMG_0047-d.webp' -Destination 'B:\0_ReSource\jejubyeokhwa\site\img\M0090\2019-06-18_143016_IMG_0047-d.webp' -Force
Move-Item -LiteralPath 'B:\0_ReSource\jejubyeokhwa\site\img\M0766\2019-06-18_143020_IMG_0048-t.webp' -Destination 'B:\0_ReSource\jejubyeokhwa\site\img\M0090\2019-06-18_143020_IMG_0048-t.webp' -Force
Move-Item -LiteralPath 'B:\0_ReSource\jejubyeokhwa\site\img\M0766\2019-06-18_143020_IMG_0048-d.webp' -Destination 'B:\0_ReSource\jejubyeokhwa\site\img\M0090\2019-06-18_143020_IMG_0048-d.webp' -Force
Move-Item -LiteralPath 'B:\0_ReSource\jejubyeokhwa\site\img\M0766\2019-06-18_143025_IMG_0049-t.webp' -Destination 'B:\0_ReSource\jejubyeokhwa\site\img\M0090\2019-06-18_143025_IMG_0049-t.webp' -Force
Move-Item -LiteralPath 'B:\0_ReSource\jejubyeokhwa\site\img\M0766\2019-06-18_143025_IMG_0049-d.webp' -Destination 'B:\0_ReSource\jejubyeokhwa\site\img\M0090\2019-06-18_143025_IMG_0049-d.webp' -Force
Remove-Item -LiteralPath 'M:\Jeju\Mural Map\By Mural\M0766 첫사랑\mural.json'
Remove-Item -LiteralPath 'M:\Jeju\Mural Map\By Mural\M0766 첫사랑'   # only succeeds once the folder is empty
