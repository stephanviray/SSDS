# PowerShell script to set up Firebase credentials
# Run this script after downloading your Firebase service account JSON

Write-Host "🔧 Setting up Firebase Credentials for FCM Notifications" -ForegroundColor Green
Write-Host "=====================================================" -ForegroundColor Green

# Check if Firebase service account file exists
$firebaseFile = "firebase-service-account.json"
if (Test-Path $firebaseFile) {
    Write-Host "✅ Found Firebase service account file: $firebaseFile" -ForegroundColor Green
    
    # Read the JSON file and set as environment variable
    $firebaseJson = Get-Content $firebaseFile -Raw
    $env:FIREBASE_SERVICE_ACCOUNT_JSON = $firebaseJson
    
    Write-Host "✅ Firebase credentials set as environment variable" -ForegroundColor Green
    Write-Host "🔄 Restarting backend server..." -ForegroundColor Yellow
    
    # Kill existing Node.js processes
    Get-Process -Name "node" -ErrorAction SilentlyContinue | Stop-Process -Force
    
    # Start backend server
    Start-Process -FilePath "node" -ArgumentList "backend/server.js" -WindowStyle Normal
    
    Write-Host "✅ Backend server restarted with Firebase credentials" -ForegroundColor Green
    Write-Host "🧪 Test notifications should now work!" -ForegroundColor Cyan
    
} else {
    Write-Host "❌ Firebase service account file not found: $firebaseFile" -ForegroundColor Red
    Write-Host "📋 Please download your Firebase service account JSON file and rename it to: $firebaseFile" -ForegroundColor Yellow
    Write-Host "🔗 Get it from: https://console.firebase.google.com/project/ssds-e58ee/settings/serviceaccounts/adminsdk" -ForegroundColor Blue
}
