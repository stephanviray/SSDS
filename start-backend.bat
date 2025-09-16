@echo off
echo 🚀 Starting NVR Backend Server with Google Database...
echo.
echo Make sure you have:
echo 1. google_credentials.json file in the project root
echo 2. Run "npm run setup-google" at least once
echo.
echo Starting backend on port 3001...
echo.

node backend/server.js

pause
