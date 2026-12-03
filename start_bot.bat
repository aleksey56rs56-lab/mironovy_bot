@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Mironovy Famq Bot
node src\index.js
echo.
echo Bot stopped. Exit code: %ERRORLEVEL%
pause
