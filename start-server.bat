@echo off
echo Starting local web server...
echo.
echo Open your browser and go to: http://localhost:8000
echo.
echo Press Ctrl+C to stop the server
echo.

REM Ensure we're running from this folder
cd /d "%~dp0"

REM Try Python first
python -m http.server 8000 2>nul
if %errorlevel% neq 0 (
    REM If Python fails, try Node.js
    echo Python not found, trying Node.js...
    REM Use cmd-friendly invocation (PowerShell "call" is not needed)
    npx -y http-server -p 8000 -c-1
    if %errorlevel% neq 0 (
        echo.
        echo ERROR: Neither Python nor Node.js found!
        echo.
        echo Please install one of the following:
        echo - Python 3: https://www.python.org/downloads/
        echo - Node.js: https://nodejs.org/
        echo.
        echo Or simply open index.html directly in your browser.
        pause
    )
)
