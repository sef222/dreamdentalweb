@echo off
setlocal
cd /d "%~dp0"

echo [INFO] Launching DreamDental Release Manager...

set "EXE_PATH=%~dp0bin\DreamDentalReleaseManager.exe"

if exist "%EXE_PATH%" (
    start "" "%EXE_PATH%"
    exit /b 0
)

echo [INFO] Compiled binary not found. Building and running with dotnet...
dotnet run --project "%~dp0DreamDental.ReleaseManager\DreamDental.ReleaseManager.csproj"
exit /b %ERRORLEVEL%
