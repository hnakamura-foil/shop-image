@echo off
cd /d "%~dp0"
echo Starting Ted Boss on http://65.109.30.73:3000
node "%~dp0node_modules\next\dist\bin\next" start -H 0.0.0.0 -p 3000
