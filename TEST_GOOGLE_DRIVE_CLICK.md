# 🔗 Test Google Drive Click Functionality

## 🎯 **What to Test**

Test that clicking on smoke detection notifications opens Google Drive to view the detected files.

## 📱 **How to Test**

### **Step 1: Start Your App**
```bash
npm start
```

### **Step 2: Login to Your Account**
- Login with your credentials
- Google Drive monitoring should start automatically

### **Step 3: Trigger a Test Notification**
1. **Tap the cloud icon** in the header to manually check Google Drive
2. **Or wait** for automatic monitoring (every 30 seconds)
3. **Look for notifications** in the notification screen

### **Step 4: Test Clicking Notifications**
1. **Go to Notifications screen** (tap notification bell icon)
2. **Find a smoke detection notification**
3. **Look for the indicator**: "Tap to view in Google Drive"
4. **Tap the notification**
5. **Should open Google Drive** in your browser

## 🔍 **Expected Results**

### **When You Click a Notification:**
1. ✅ **Notification marked as read**
2. ✅ **Google Drive opens** in browser
3. ✅ **Shows your smoke detection folder**
4. ✅ **You can see the detected file**

### **Visual Indicators:**
- **"Tap to view in Google Drive"** text at bottom of notification
- **Open icon** (↗️) next to the text
- **Border line** separating the clickable indicator

## 🚨 **Alert Popup Test**

When a new smoke detection is found, you should see:
1. **Alert popup** with smoke detection details
2. **Two buttons**: "OK" and "View in Google Drive"
3. **Clicking "View in Google Drive"** opens the folder

## 🔧 **Troubleshooting**

### **If clicking doesn't work:**
1. **Check console logs** for error messages
2. **Verify Google Drive URL** is correct
3. **Check browser settings** allow opening links
4. **Try different browser** if needed

### **If no notifications appear:**
1. **Check Google API key** is correct
2. **Verify folder ID** is correct
3. **Check console** for monitoring status
4. **Try manual check** (tap cloud icon)

## 📊 **Console Messages to Look For**

```
🔍 Starting Google Drive monitoring...
✅ Google Drive monitoring started
📁 Found X files in Google Drive folder
🆕 Found X new files!
🔥 Smoke detection data: {...}
🔔 Added notification: {...}
🔗 Opening Google Drive folder: https://drive.google.com/drive/folders/1pckAIrFdKgamBEL8908PRNqTpUcOeM96
```

## 🎉 **Success Indicators**

- ✅ **Notifications show "Tap to view in Google Drive"**
- ✅ **Clicking opens Google Drive in browser**
- ✅ **Alert popup has "View in Google Drive" button**
- ✅ **Google Drive folder opens correctly**
- ✅ **You can see the smoke detection files**

Your app now has full Google Drive integration with clickable notifications! 🚀
