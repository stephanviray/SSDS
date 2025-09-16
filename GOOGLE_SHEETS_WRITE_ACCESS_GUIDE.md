# Google Sheets Write Access Guide

## The Problem: Your App Can't Write to Google Sheets

Looking at your Google Sheet at [https://docs.google.com/spreadsheets/d/1hdKEDFpwFCTrv8S94eVkEHTk0mkTkWXTAXiW8KvnPko/edit](https://docs.google.com/spreadsheets/d/1hdKEDFpwFCTrv8S94eVkEHTk0mkTkWXTAXiW8KvnPko/edit), I can see that your app isn't writing data to it. This is because:

1. You're using an API key (`AIzaSyDqKxyNJuk0j-8W-4hrS9l1QE7LdAgFHlk`) which only provides **read access**
2. To write to Google Sheets, you need either:
   - OAuth2 authentication (requires user login)
   - A service account (best for automated systems)

## Solution 1: Use Google Apps Script (Recommended)

The easiest solution is to use Google Apps Script as a bridge:

### Step 1: Deploy Google Apps Script

1. Go to [script.google.com](https://script.google.com)
2. Create a new project
3. Copy the code from `google-apps-script/SheetsAutoWriter.js` into the editor
4. Update the `SPREADSHEET_ID` at the top of the script to match yours
5. Click **Deploy** > **New deployment**
6. Choose **Web app** as the deployment type
7. Set these critical settings:
   - **Execute as:** "Me" (your Google account)
   - **Who has access:** "Anyone" (this is crucial!)
8. Click **Deploy** and copy the Web App URL

### Step 2: Update Your App Configuration

1. Open `services/AutoWriteGoogleSheetsAuth.js`
2. Find the constructor method and update the appsScriptUrl:

```javascript
constructor(apiKey, spreadsheetId) {
  this.apiKey = apiKey;
  this.spreadsheetId = spreadsheetId;
  this.baseUrl = 'https://sheets.googleapis.com/v4/spreadsheets';
  
  // Update this URL with your new Apps Script URL
  this.appsScriptUrl = 'YOUR_NEW_APPS_SCRIPT_URL_HERE';
}
```

## Solution 2: Create a Service Account

If you prefer direct API access, you can create a service account:

### Step 1: Create a Service Account

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select your existing one
3. Enable the Google Sheets API
4. Go to "Credentials" and click "Create Credentials" > "Service Account"
5. Fill in the details and create the service account
6. Create a new key for this service account (JSON format)
7. Download the JSON key file

### Step 2: Share Your Google Sheet with the Service Account

1. Open your Google Sheet
2. Click "Share" in the top right
3. Add the service account email (looks like `something@project-id.iam.gserviceaccount.com`)
4. Give it "Editor" access
5. Click "Share"

### Step 3: Update Your App Configuration

1. Create a secure way to store your service account credentials
2. Update your app to use the service account for authentication

## Solution 3: Use OAuth2 Authentication

For a complete solution with user authentication:

### Step 1: Set Up OAuth2

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create OAuth2 credentials for your app
3. Configure the consent screen
4. Get your client ID and client secret

### Step 2: Update Your App

1. Open `config/googleSheetsConfig.js`
2. Update the OAuth2 section:

```javascript
// Your OAuth2 Access Token (for full read/write access)
OAUTH2_ACCESS_TOKEN: 'YOUR_OAUTH2_TOKEN_HERE',
```

## Testing Your Connection

After implementing one of these solutions, test your app:

1. Register a new user
2. Add a camera
3. Check your Google Sheet to see if the data appears

If you still have issues, check the console logs for detailed error messages.

## Need More Help?

If you continue to have issues, please provide:
1. The exact error messages from your console
2. Which solution you tried to implement
3. Your Google Cloud Console settings (API enabled, credentials, etc.)
