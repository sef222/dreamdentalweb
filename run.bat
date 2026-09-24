@echo off
setlocal
cd /d "%~dp0"

echo [INFO] Launching DreamDental Release Manager...

set "RELEASE_MGR_BAT=%~dp0tools\ReleaseManager\run.bat"

if exist "%RELEASE_MGR_BAT%" (
    call "%RELEASE_MGR_BAT%"
    exit /b %ERRORLEVEL%
)

echo [ERROR] Release Manager batch script not found at tools\ReleaseManager\run.bat
pause
exit /b 1
