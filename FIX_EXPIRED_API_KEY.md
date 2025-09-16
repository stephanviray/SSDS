# 🔑 URGENT: Google Sheets API Key EXPIRED

## 🚨 **Problem Found:**

Your Google Sheets API key has **EXPIRED**! The server is returning:
```
❌ API key expired. Please renew the API key.
```

This is why you're getting the 400 error. **Your API key needs to be renewed.**

## 🔧 **How to Fix (5 Minutes):**

### **Step 1: Go to Google Cloud Console**
👉 **[Open Google Cloud Console](https://console.cloud.google.com/apis/credentials)**

### **Step 2: Find Your Project**
- Look for your existing project (or create a new one)
- Make sure **Google Sheets API** is enabled

### **Step 3: Create New API Key**
1. **Click "Create Credentials"**
2. **Select "API Key"**
3. **Copy the new API key** (starts with `AIza...`)

### **Step 4: Enable Google Sheets API**
1. **Go to:** [Google Sheets API](https://console.cloud.google.com/apis/library/sheets.googleapis.com)
2. **Click "Enable"** if not already enabled

### **Step 5: Update Your App**
Open `config/googleSheetsConfig.js` and replace the old API key:

```javascript
const GOOGLE_SHEETS_CONFIG = {
  // Replace this expired key:
  API_KEY: 'AIzaSyDtU4m8N4WqmX3oxnPKkd2aq8MEpVOo0-s', // ❌ EXPIRED
  
  // With your new key:
  API_KEY: 'YOUR_NEW_API_KEY_HERE', // ✅ NEW KEY
  
  // Keep everything else the same
  SPREADSHEET_ID: '1hdKEDFpwFCTrv8S94eVkEHTk0mkTkWXTAXiW8KvnPko',
  // ... rest of config
};
```

### **Step 6: Restart Your App**
```bash
# Stop your React Native app (Ctrl+C)
# Then restart it
npx expo start
```

## 🎯 **Expected Results After Fix:**

### **✅ Success Messages:**
```
🔗 Testing Google Sheets connection...
✅ Google Sheets connection successful
📊 Available sheets: Sheet1
📋 Using sheet: "Sheet1"
```

### **❌ If Still Problems:**
```
🔑 Google Sheets API key has EXPIRED!
🔧 To fix: Go to https://console.cloud.google.com/apis/credentials
```

## 🔧 **Alternative: Quick Test**

To verify your new API key works, update `test-google-connection.js`:

```javascript
const API_KEY = 'YOUR_NEW_API_KEY_HERE'; // Put your new key here
```

Then run:
```bash
node test-google-connection.js
```

You should see:
```
✅ Success! Spreadsheet info:
   Title: Smoke Database
   Sheets: Sheet1
```

## 📋 **Checklist:**

- [ ] **Go to Google Cloud Console**
- [ ] **Create new API key**
- [ ] **Enable Google Sheets API**
- [ ] **Update `config/googleSheetsConfig.js`**
- [ ] **Restart React Native app**
- [ ] **Test connection**

## 🚨 **Important Notes:**

### **🔑 API Key Security:**
- **Restrict your API key** to Google Sheets API only
- **Add application restrictions** for better security
- **Don't share** your API key publicly

### **💡 Why This Happened:**
- Google API keys can expire after a certain period
- Keys may be automatically disabled for security
- Unused keys are sometimes cleaned up

### **🔮 Prevention:**
- **Set up monitoring** for API key usage
- **Create backup keys** for important projects
- **Use Service Accounts** for production apps (more reliable)

## 🎉 **After Fixing:**

Your Google Sheets integration will work perfectly:

✅ **Cross-device login**  
✅ **Real-time data sync**  
✅ **User registration sync**  
✅ **Camera management**  

---

**🚀 Fix your API key and your Google Sheets integration will work perfectly!**

**Time to fix: ~5 minutes** ⏰
