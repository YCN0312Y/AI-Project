@echo off
chcp 65001 >nul
cd /d "%~dp0.."
title YCNTokens - Legacy settings
echo 请在原浏览器的“单价设置”中点击“备份设置”，然后在桌面软件的“单价设置”中点击“导入设置”。完成后可关闭本窗口。
node --disable-warning=ExperimentalWarning src\server.cjs --desktop --open
if errorlevel 1 pause
