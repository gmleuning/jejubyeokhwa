"""
Repair after an out-of-date server made murals with old three-digit numbers (M001 …).

    python tools\\repair_ids.py

1. Renumbers every "M### name" folder (three digits) to the next free four-digit number
   (M0758 …) and sets the id inside its mural.json to match. Writes an undo script.
2. Rebuilds site\\data\\murals.json and the web copies (the same as build-all.bat).
"""
import json, re, subprocess, sys, time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import muralmap_lib as lib

HERE = Path(__file__).resolve().parent
ARCH = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(r"M:\Jeju\Mural Map\By Mural")
LOGS = ARCH.parent / "_sort_logs"

old = sorted(f for f in ARCH.iterdir() if f.is_dir() and re.match(r"M\d{3} ", f.name) and (f / "mural.json").exists())
nums = [int(m[1]) for f in ARCH.iterdir() if (m := re.match(r"M(\d{4}) ", f.name))]
nxt = max(nums) + 1 if nums else 1
q = lambda s: "'" + str(s).replace("'", "''") + "'"
undo = ["# Undo for repair_ids " + time.strftime("%Y-%m-%d %H:%M")]
for f in old:
    mid = f"M{nxt:04d}"; nxt += 1
    new = ARCH / (mid + f.name[4:])
    rec = json.loads((f / "mural.json").read_text(encoding="utf-8"))
    oldid = rec.get("id")
    rec["id"] = mid
    rec["notes"] = (rec.get("notes") or "") + f" Renumbered from {oldid} on {time.strftime('%Y-%m-%d')}.".lstrip()
    lib.save_record(f, rec)
    f.rename(new)
    undo.append(f"Move-Item -LiteralPath {q(new)} -Destination {q(f)}   # then set id back to {oldid} in mural.json")
    print(f"  {f.name}  ->  {new.name}")
if old:
    LOGS.mkdir(exist_ok=True)
    u = LOGS / f"undo_repair_ids_{time.strftime('%Y%m%d_%H%M%S')}.ps1"
    u.write_text("\n".join(undo) + "\n", encoding="utf-8-sig")
    print(f"Renumbered {len(old)} mural(s). Undo: {u}")
else:
    print("No three-digit mural folders found.")

print("\nRebuilding the site data …")
subprocess.run([sys.executable, str(HERE / "build_site.py"), "--archive", str(ARCH),
                "--include-reference", "--refresh-catalog"], check=False)
