# Google Apps Script Deployment Guide

## Problem: Your app can't write to Google Sheets

The issue is that your Google Apps Script isn't properly deployed or doesn't have the right permissions to write to your Google Sheet.

## Step-by-Step Fix

### 1. Open Google Apps Script Editor

1. Go to [Google Apps Script](https://script.google.com/)
2. Create a new project or open your existing one
3. Copy the entire code from `google-apps-script/SheetsAutoWriter.js` into the editor

### 2. Update the Spreadsheet ID

Make sure the SPREADSHEET_ID at the top of the script matches your Google Sheet:
```javascript
const SPREADSHEET_ID = '1hdKEDFpwFCTrv8S94eVkEHTk0mkTkWXTAXiW8KvnPko';
```

### 3. Deploy as Web App with Proper Permissions

1. Click on "Deploy" > "New deployment"
2. Select "Web app" as the deployment type
3. Set the following options:
   - Description: "Your Camera App Sheets Writer"
   - Execute as: "Me" (your Google account)
   - Who has access: "Anyone" (VERY IMPORTANT!)
4. Click "Deploy"
5. Authorize the app when prompted (click through all warnings)
6. Copy the Web App URL that appears after deployment

### 4. Update Your App with the New URL

1. Open `services/AutoWriteGoogleSheetsAuth.js`
2. Find this line (around line 13):
   ```javascript
   this.appsScriptUrl = 'https://script.google.com/macros/s/AKfycbwvzBwDd8C3o2EIrB4E-5OlOgncMU3AGWYwqR3crk72g4p2i1PBPYPPS1XbZwMgp_jk/exec';
   ```
3. Replace it with your new Web App URL from step 3

### 5. Test Your App

1. Restart your app
2. Register a new user
3. Check your Google Sheet - the user should appear automatically

## Common Issues and Solutions

### If you see "This app isn't verified" warning:
- Click "Advanced" and then "Go to [Your App Name] (unsafe)"
- This is normal for personal projects

### If you get CORS errors:
- Make sure you selected "Anyone" for access
- Try deploying again with a new version

### If the sheet doesn't update:
- Check the console logs for any error messages
- Make sure your Google account has edit access to the spreadsheet
- Try using a different Google account if necessary

## Need More Help?

If you're still having issues, try these steps:
1. Test the Google Apps Script directly by visiting its URL
2. Check your browser console for any error messages
3. Make sure your Google Sheet is not in "View Only" mode
