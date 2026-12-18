@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"

echo ==================================================
echo   WeatherX - One-Click GitHub Push (origin/main)
echo ==================================================
echo.

git status -s
echo.

for /f "tokens=*" %%i in ('git status --porcelain') do set HAS_CHANGES=1
if not defined HAS_CHANGES (
    echo [INFO] Working tree is clean. Nothing new to commit.
    echo Checking if local main has unpushed commits...
    git push origin main
    echo.
    pause
    exit /b 0
)

set "COMMIT_MSG="
set /p "COMMIT_MSG=Enter commit message (press Enter for auto-timestamp): "

if "%COMMIT_MSG%"=="" (
    for /f "tokens=*" %%t in ('powershell -NoProfile -Command "Get-Date -Format 'yyyy-MM-dd HH:mm:ss'"') do set "NOW_TS=%%t"
    set "COMMIT_MSG=Update WeatherX (!NOW_TS!)"
)

echo.
echo [1/3] Staging all changes (git add -A)...
git add -A
if errorlevel 1 (
    echo [ERROR] git add failed.
    pause
    exit /b 1
)

echo [2/3] Committing: "!COMMIT_MSG!"
git commit -m "!COMMIT_MSG!"
if errorlevel 1 (
    echo [ERROR] git commit failed.
    pause
    exit /b 1
)

echo [3/3] Pushing to GitHub (origin main)...
git push origin main
if errorlevel 1 (
    echo [ERROR] git push failed. Check your network or GitHub credentials.
    pause
    exit /b 1
)

echo.
echo [SUCCESS] Successfully pushed to GitHub (origin/main)!
echo.
pause
