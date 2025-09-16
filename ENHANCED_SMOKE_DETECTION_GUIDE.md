# Enhanced Smoke Detection System with Google Drive Integration

## Overview

This enhanced smoke detection system automatically captures smoke detection frames from WebSocket connections and uploads them to your Google Drive folder with detailed timestamp, location, and metadata information.

## 🎯 **Your Google Drive Integration**

**Target Folder**: [https://drive.google.com/drive/folders/1WWdHeyJnr6DACOV5HkRogJqGPjrjch4q](https://drive.google.com/drive/folders/1WWdHeyJnr6DACOV5HkRogJqGPjrjch4q)

All smoke detection images will be automatically uploaded to this folder with comprehensive metadata.

## 🔥 **How It Works**

### 1. **Real-Time Detection**
- WebSocket receives smoke detection alerts
- System captures the exact frame when smoke is detected
- Processes image with confidence level and location data

### 2. **Automatic Google Drive Upload**
- Images are automatically uploaded to your specified Google Drive folder
- Each image includes detailed metadata (timestamp, location, confidence, etc.)
- Files are organized with descriptive names

### 3. **Enhanced Filename Format**
```
smoke_detection_YYYY-MM-DD_HH-MM-SS_Location_CameraID_Confidence%.jpg
```

**Example**: `smoke_detection_2024-01-15_14-30-25_Living_Room_camera_001_85%.jpg`

## 📊 **Detailed Information Captured**

### **Timestamp & Date**
- **ISO Timestamp**: `2024-01-15T14:30:25.123Z`
- **Human Date**: `January 15, 2024`
- **Human Time**: `2:30:25 PM`

### **Location Information**
- Camera location (e.g., "Living Room", "Kitchen", "Office")
- Camera ID for identification
- Geographic location (if available)

### **Detection Details**
- **Confidence Level**: Percentage of detection accuracy
- **Detection Type**: "smoke_detection"
- **Camera Information**: ID, name, location
- **Weather Conditions**: Temperature, humidity (expandable)

## 🛠️ **Configuration**

### **Detection Settings**
```javascript
DETECTION_SETTINGS: {
  MIN_CONFIDENCE: 0.5,        // Minimum 50% confidence required
  COOLDOWN_PERIOD: 30000,     // 30 seconds between detections
  MAX_DETECTIONS_PER_HOUR: 20 // Prevent spam
}
```

### **Image Settings**
```javascript
IMAGE_SETTINGS: {
  QUALITY: 90,        // High quality JPEG
  MAX_WIDTH: 1920,    // Full HD width
  MAX_HEIGHT: 1080,   // Full HD height
  FORMAT: 'jpeg'      // JPEG format
}
```

## 📁 **Google Drive File Structure**

### **File Metadata**
Each uploaded image includes:
- **detection_id**: Unique identifier
- **timestamp**: ISO timestamp
- **date**: Human-readable date
- **time**: Human-readable time
- **camera_id**: Camera identifier
- **location**: Physical location
- **confidence_level**: Detection confidence percentage
- **detection_type**: Type of detection
- **weather_conditions**: Environmental data
- **temperature**: Temperature reading
- **humidity**: Humidity reading

### **Google Sheets Integration**
All detections are also logged in Google Sheets with columns:
- Detection ID
- Timestamp, Date, Time
- Camera ID and Location
- Image filename and Google Drive URL
- Confidence level and detection type
- Weather and environmental data
- Status

## 🚀 **Usage Examples**

### **WebSocket Detection Data**
```javascript
// When smoke is detected, send this data:
{
  cameraId: 'camera_001',
  location: 'Living Room',
  imageData: 'base64_encoded_image_data',
  confidenceLevel: 0.85,
  cameraName: 'Living Room Camera',
  cameraLocation: '123 Main St, Living Room',
  detectionTime: '2024-01-15T14:30:25Z',
  weatherData: {
    temperature: '22°C',
    humidity: '45%'
  }
}
```

### **Automatic Processing**
1. **Frame Capture**: System captures the exact frame when smoke is detected
2. **Metadata Generation**: Creates detailed timestamp and location information
3. **Google Drive Upload**: Uploads image with metadata to your folder
4. **Google Sheets Logging**: Records detection in spreadsheet
5. **Notification**: Sends real-time notification to app

## 📱 **Real-Time Notifications**

The system also sends real-time notifications to your app with:
- **Immediate Alert**: Push notification when smoke is detected
- **Image Preview**: Thumbnail of the detected smoke
- **Location Info**: Where the smoke was detected
- **Confidence Level**: How certain the detection is
- **Google Drive Link**: Direct link to the uploaded image

## 🧪 **Testing the System**

### **Run Test Script**
```bash
node test-smoke-detection-enhanced.js
```

### **Manual Test**
1. **Send WebSocket Message**: Use the test endpoint to simulate smoke detection
2. **Check Google Drive**: Verify image appears in your folder
3. **Check Google Sheets**: Verify record appears in spreadsheet
4. **Check App Notifications**: Verify notification appears in app

## 📊 **Monitoring & Analytics**

### **Detection Statistics**
- Total detections count
- Today's detection count
- Detection trends over time
- Camera-specific statistics
- Location-based analytics

### **Google Drive Organization**
- Images organized by date and location
- Easy search by filename patterns
- Metadata searchable in Google Drive
- Automatic folder organization

## 🔧 **Customization Options**

### **Filename Format**
Customize how files are named:
```javascript
FILENAME_FORMAT: {
  PREFIX: 'smoke_detection',
  INCLUDE_TIMESTAMP: true,
  INCLUDE_LOCATION: true,
  INCLUDE_CAMERA_ID: true,
  INCLUDE_CONFIDENCE: true
}
```

### **Metadata Fields**
Add custom metadata fields:
```javascript
METADATA_FIELDS: [
  'detection_id',
  'timestamp',
  'date',
  'time',
  'camera_id',
  'location',
  'confidence_level',
  'detection_type',
  'weather_conditions',
  'temperature',
  'humidity',
  'custom_field_1',  // Add your custom fields
  'custom_field_2'
]
```

## 🛡️ **Security & Privacy**

- **Secure Upload**: All uploads use Google's secure APIs
- **Access Control**: Only authorized users can access the Google Drive folder
- **Data Encryption**: All data is encrypted in transit and at rest
- **Privacy Protection**: Location data can be anonymized if needed

## 📈 **Performance Features**

- **Cooldown Period**: Prevents spam from same camera
- **Confidence Filtering**: Only processes high-confidence detections
- **Rate Limiting**: Maximum detections per hour
- **Efficient Storage**: Optimized image compression
- **Background Processing**: Non-blocking uploads

## 🔗 **Integration Points**

### **WebSocket Integration**
- Receives real-time smoke detection data
- Processes frames immediately
- Maintains connection for continuous monitoring

### **Google Services Integration**
- **Google Drive**: Automatic image upload
- **Google Sheets**: Detection logging and analytics
- **Google APIs**: Secure authentication and access

### **App Integration**
- **Real-time Notifications**: Immediate alerts
- **Image Viewing**: Direct access to uploaded images
- **Statistics Dashboard**: Detection analytics

## 🎉 **Benefits**

✅ **Automatic Capture**: No manual intervention required  
✅ **Detailed Metadata**: Comprehensive information for each detection  
✅ **Cloud Storage**: Secure, accessible storage in Google Drive  
✅ **Real-time Alerts**: Immediate notifications when smoke is detected  
✅ **Analytics**: Detailed statistics and trends  
✅ **Scalable**: Handles multiple cameras and locations  
✅ **Reliable**: Robust error handling and retry mechanisms  

Your smoke detection system is now fully automated and will capture every smoke detection frame with complete timestamp, location, and metadata information, automatically uploading everything to your Google Drive folder!
