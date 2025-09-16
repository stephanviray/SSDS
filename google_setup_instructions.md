# Google Sheets & Drive Database Setup

Your app now uses **Google Sheets** as a database and **Google Drive** for file storage instead of traditional databases!

## 🚀 Quick Setup

### Step 1: Google Cloud Console Setup

1. **Go to Google Cloud Console**
   - Visit: https://console.cloud.google.com/
   - Sign in with your Google account

2. **Create or Select Project**
   - Create a new project or select existing one
   - Note the project name/ID

3. **Enable APIs**
   - Go to "APIs & Services" > "Library"
   - Search and enable: **Google Sheets API**
   - Search and enable: **Google Drive API**

4. **Create Service Account**
   - Go to "APIs & Services" > "Credentials"
   - Click "Create Credentials" > "Service Account"
   - Fill in service account details:
     - Name: `NVR App Service Account`
     - Description: `Service account for NVR app database`
   - Click "Create and Continue"
   - Skip role assignment (click "Continue")
   - Click "Done"

5. **Generate JSON Key**
   - Click on the created service account
   - Go to "Keys" tab
   - Click "Add Key" > "Create new key"
   - Choose "JSON" format
   - Download the JSON file
   - **Rename it to `google_credentials.json`**
   - **Move it to your project root directory**

### Step 2: Project Setup

1. **Install Dependencies** (already done)
   ```bash
   npm install
   ```

2. **Setup Google Database**
   ```bash
   npm run setup-google
   ```

3. **Test the Setup**
   ```bash
   npm run test-google
   ```

### Step 3: Start Your App

1. **Start the Backend Server**
   ```bash
   npm run backend
   ```

2. **Start the React Native App** (in a new terminal)
   ```bash
   npm start
   ```

## 📊 What Gets Created

### Google Sheets Database
A spreadsheet named **"NVR_App_Database"** with these worksheets:

1. **Users** - User accounts and profiles
2. **Cameras** - Camera configurations  
3. **Recordings** - Recording metadata
4. **Settings** - User preferences and app settings

### Google Drive Storage
A folder named **"NVR_App_Files"** with subfolders:
- `recordings/` - Video recordings
- `thumbnails/` - Video thumbnails
- `exports/` - Exported data

## 🔧 Configuration

### API Endpoints
Your backend provides these endpoints:

- `POST /api/users/register` - Register new user
- `POST /api/users/login` - User login
- `GET /api/cameras` - Get user cameras
- `POST /api/cameras` - Add new camera
- `DELETE /api/cameras/:id` - Delete camera
- `GET /api/recordings` - Get recordings
- `POST /api/recordings` - Save recording
- `GET /api/settings` - Get user settings
- `POST /api/settings` - Update settings
- `GET /api/stats` - Database statistics

### Environment Variables (Optional)
Create a `.env` file for additional configuration:

```env
PORT=3001
GOOGLE_SPREADSHEET_NAME=NVR_App_Database
GOOGLE_DRIVE_FOLDER=NVR_App_Files
```

## 🔒 Security & Sharing

### Automatic Sharing
The service account will automatically get access to created spreadsheets.

### Manual Sharing (if needed)
1. Open your Google Sheets database
2. Click "Share" 
3. Add the service account email (from the JSON file: `client_email`)
4. Give "Editor" permissions

## 📱 Mobile App Configuration

### For Android Emulator
```javascript
// api-config.js
BASE_URL: 'http://10.0.2.2:3001/api'
```

### For Physical Device
```javascript
// api-config.js  
BASE_URL: 'http://YOUR_COMPUTER_IP:3001/api'
```

Find your computer's IP:
- **Windows**: `ipconfig`
- **Mac/Linux**: `ifconfig`

## 🎯 Benefits

✅ **No Database Setup** - Use Google Sheets directly  
✅ **Free Storage** - Google Drive for files  
✅ **Easy Backup** - Built-in Google backup  
✅ **Collaborative** - Share access with team  
✅ **Visual Database** - See/edit data in spreadsheets  
✅ **Scalable** - Google's infrastructure  

## 🐛 Troubleshooting

### Common Issues

**1. Credentials Error**
- Make sure `google_credentials.json` is in project root
- Check the JSON file is valid
- Verify APIs are enabled

**2. Permission Denied**
- Share spreadsheet with service account email
- Check service account has proper roles

**3. Connection Failed**
- Check backend is running on port 3001
- Update API_CONFIG with correct IP address
- Ensure firewall allows port 3001

**4. Spreadsheet Not Found**
- Run `npm run setup-google` to create database
- Check spreadsheet name matches configuration

### Support
- Check console logs for detailed error messages
- Test with `npm run test-google`
- Verify Google Cloud Console settings

---

🎉 **You're all set!** Your app now uses Google Sheets and Drive as a powerful, cloud-based database system!
