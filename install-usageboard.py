"""依本機 Python 路徑產生可安裝的 Usageboard 資料夾。"""
import argparse
import json
import sys
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("plugin_root", nargs="?", type=Path,
                    default=Path.home() / ".config" / "opencode" / "plugins")
args = parser.parse_args()
if sys.version_info < (3, 10):
    parser.error("需要 Python 3.10 或更新版本")
source = Path(__file__).resolve().parent / "usageboard"
destination = args.plugin_root.expanduser().resolve() / "usageboard"
files = {
    name: (source / name).read_text(encoding="utf-8")
    for name in ("init.ts", "plugin.toml", "metrics.py")
}
for key, value in {
    "__PYTHON__": Path(sys.executable).resolve(),
    "__CWD__": destination,
    "__SCRIPT__": destination / "metrics.py",
}.items():
    marker = json.dumps(key)
    if files["init.ts"].count(marker) != 1:
        raise ValueError(f"找不到唯一路徑欄位 {key}")
    files["init.ts"] = files["init.ts"].replace(
        marker, json.dumps(value.as_posix(), ensure_ascii=False)
    )
destination.mkdir(parents=True, exist_ok=False)
for name, text in files.items():
    (destination / name).write_text(text, encoding="utf-8")
print("Usageboard installed. Restart OpenCode Desktop.")
