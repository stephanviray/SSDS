@echo off
echo ========================================
echo Socket Connection Test Script
echo ========================================
echo.

echo Step 1: Finding your IP address...
echo.
ipconfig | findstr /i "IPv4"
echo.

echo Step 2: Testing if port 3001 is listening...
netstat -an | findstr :3001
if %errorlevel% equ 0 (
    echo ✅ Port 3001 is OPEN and listening
) else (
    echo ❌ Port 3001 is NOT listening
    echo    You need to start the backend server first!
    echo    Run: node backend/server.js
)
echo.

echo Step 3: Testing backend server...
curl -s http://localhost:3001/health
if %errorlevel% equ 0 (
    echo ✅ Backend server is responding
) else (
    echo ❌ Backend server is NOT responding
)
echo.

echo Step 4: Checking firewall status...
netsh advfirewall firewall show rule name="Allow Port 3001" >nul 2>&1
if %errorlevel% equ 0 (
    echo ✅ Firewall rule exists for port 3001
) else (
    echo ❌ No firewall rule for port 3001
    echo    You may need to add a firewall rule
)
echo.

echo ========================================
echo Next Steps:
echo ========================================
echo 1. Start backend: node backend/server.js
echo 2. Start test camera: node test-socket-server.js
echo 3. Find your IP from the list above
echo 4. Add camera in app with that IP
echo ========================================
echo.
pause

