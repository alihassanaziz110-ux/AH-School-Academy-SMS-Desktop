@echo off
title AH School & Academy - Central Sync Server (Port 4000)
echo Starting A.H. School & Academy Central Sync Server...
echo Mobile App Server URL: http://192.168.100.150:4000
echo Desktop App Server URL: http://localhost:4000
echo.
cd /d "%~dp0backend-api"
npm start
pause
