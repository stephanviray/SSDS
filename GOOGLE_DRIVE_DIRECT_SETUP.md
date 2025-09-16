# 🔔 Direct Google Drive to App Integration

## 🎯 **What This Does**

This creates a **direct connection** from Google Drive to your app, bypassing the backend server completely. Your app will:

1. **Monitor your Google Drive folder** (`1pckAIrFdKgamBEL8908PRNqTpUcOeM96`)
2. **Fetch new smoke detection files** automatically
3. **Send notifications directly** to your app
4. **Show alerts** when new files are detected

## 🔧 **Setup Required**

### **Step 1: Get Your Google API Key**

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select existing one
3. Enable the **Google Drive API**
4. Create credentials → **API Key**
5. Copy your API key

### **Step 2: Update the API Key**

Edit `components/GoogleDriveMonitor.js` and replace:

```javascript
const GOOGLE_API_KEY = 'YOUR_GOOGLE_API_KEY_HERE';
```

With your actual API key:

```javascript
const GOOGLE_API_KEY = 'AIzaSyBvOkBwJgJgJgJgJgJgJgJgJgJgJgJgJg';
```

### **Step 3: Test the Integration**

1. **Start your app**: `npm start`
2. **Login to your account**
3. **Look for the cloud icon** in the header (next to notifications)
4. **Green dot** means monitoring is active
5. **Tap the cloud icon** to manually check for new files

## 📱 **How It Works**

```
📁 Google Drive Folder → 🔍 App Monitor → 🔔 Notifications → 📱 Your App
```

### **Automatic Monitoring:**
- Checks every 30 seconds for new files
- Extracts confidence level from filename
- Creates notifications automatically
- Shows alerts when new smoke detected

### **Manual Check:**
- Tap the cloud icon in header
- Immediately checks for new files
- Useful for testing

## 🎉 **Expected Results**

When new smoke detection files are uploaded to your Google Drive folder:

1. **App detects new file** (within 30 seconds)
2. **Notification appears** in your app
3. **Alert shows** with file details
4. **Notification count** increases
5. **File details** include confidence level

## 🔍 **File Processing**

The app automatically extracts information from filenames:

- **Filename**: `smoke_detection_20250915_103331_conf79.jpg`
- **Confidence**: 79% (from `conf79`)
- **Timestamp**: 2025-09-15 10:33:31
- **Location**: Google Drive

## 🚨 **Notification Types**

Based on confidence level:
- **≥80%**: 🚨 Severe Smoke Alert!
- **≥70%**: ⚠️ Smoke Warning  
- **<70%**: 🔍 Smoke Detected

## 🔧 **Troubleshooting**

### **No notifications appearing:**
1. Check your Google API key is correct
2. Verify the folder ID is correct
3. Make sure Google Drive API is enabled
4. Check console for error messages

### **API key errors:**
- Make sure the API key has Google Drive API access
- Check if the API key is restricted (remove restrictions for testing)
- Verify the folder is accessible with your API key

### **No files detected:**
- Check if files are actually in the folder
- Verify file naming convention
- Try manual check (tap cloud icon)

## 📊 **Console Messages**

Look for these messages in your app console:

```
🔍 Starting Google Drive monitoring...
✅ Google Drive monitoring started
📁 Found X files in Google Drive folder
🆕 Found X new files!
🔥 Smoke detection data: {...}
🔔 Added notification: {...}
```

## 🎯 **Benefits**

- ✅ **No backend server needed**
- ✅ **Direct Google Drive integration**
- ✅ **Real-time monitoring**
- ✅ **Automatic notifications**
- ✅ **Works offline (when files are already detected)**
- ✅ **Simple setup**

Your app now directly monitors Google Drive and sends notifications without any backend server! 🚀
