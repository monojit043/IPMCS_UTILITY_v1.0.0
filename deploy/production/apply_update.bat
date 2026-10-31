@echo off
REM ============================================================
REM  IPMCS production - install / update from THIS unzipped package (run it from the package folder)
REM  Uses the Node runtime of ePULSE (E:\ePULSE_v1.0.0); set EPULSE_NODE to use another.
REM  See deploy\production\README.md
REM ============================================================
setlocal
if not defined EPULSE_NODE set "EPULSE_NODE=E:\ePULSE_v1.0.0\backend\node-v22.19.0-win-x64\node.exe"
if not exist "%EPULSE_NODE%" set "EPULSE_NODE=node"
"%EPULSE_NODE%" "%~dp0apply_update.js" %*
set "RC=%ERRORLEVEL%"
pause
exit /b %RC%
