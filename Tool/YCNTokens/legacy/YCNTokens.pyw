"""Start the local Windows desktop app without a console or browser."""
import ctypes
import os
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parent.parent
APP = ROOT / "App" / "YCNTokens.dll"
DOTNET = Path(os.environ["ProgramFiles"]) / "dotnet" / "dotnet.exe"

if __name__ == "__main__":
    try:
        if not DOTNET.is_file() or not APP.is_file():
            raise RuntimeError("未找到 .NET 桌面运行环境或 App\\YCNTokens.dll。")
        subprocess.Popen(
            [str(DOTNET), str(APP)], cwd=ROOT,
            creationflags=subprocess.CREATE_NO_WINDOW,
            stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
    except Exception as error:
        ctypes.windll.user32.MessageBoxW(None, str(error), "YCNTokens", 0x10)
