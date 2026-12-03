@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Register slash commands
node src\register-commands.js
echo.
pause
