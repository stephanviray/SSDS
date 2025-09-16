# Real-Time Smoke Detection Notifications

This guide explains the real-time notification system implemented for smoke detection alerts in the CCTV application.

## Overview

The notification system provides real-time alerts when smoke is detected by the websocket-based smoke detection system. It includes:

- **Real-time notifications** when smoke is detected via websocket
- **Push notifications** for immediate alerts
- **Persistent notification history** with read/unread status
- **Visual indicators** for different smoke severity levels
- **Location and confidence level** information

## Architecture

### Components

1. **NotificationService** (`services/NotificationService.js`)
   - Core notification management
   - Handles notification storage and retrieval
   - Manages push notifications
   - Provides event listeners for real-time updates

2. **WebSocket Integration** (`backend/websocket-handler.js`, `backend/server.js`)
   - Enhanced to include notification data in smoke detection results
   - Broadcasts notification events to all connected clients

3. **NotificationsScreen** (`components/NotificationsScreen.js`)
   - Updated to display real-time notifications
   - Shows smoke detection details (location, confidence, timestamp)
   - Provides read/unread status management

4. **App Integration** (`App.js`)
   - Initializes notification service
   - Handles websocket smoke detection messages
   - Updates notification count in real-time

5. **WebView Integration** (`components/WebViewCameraStream.js`)
   - Forwards smoke detection events from WebView to React Native
   - Handles Socket.IO smoke detection broadcasts

## Features

### Real-Time Notifications
- Automatically triggered when smoke is detected via websocket
- Immediate push notifications on device
- Visual alerts in the app interface

### Notification Levels
- **Level 1 (Light)**: Low confidence smoke detection
- **Level 2 (Moderate)**: Medium confidence smoke detection  
- **Level 3 (Severe)**: High confidence smoke detection

### Notification Details
- **Camera ID**: Which camera detected the smoke
- **Location**: Physical location of the camera
- **Confidence Level**: Detection confidence (0.0 - 1.0)
- **Timestamp**: When the detection occurred
- **Image URL**: Link to captured smoke detection image

### Management Features
- **Mark as Read**: Individual notification read status
- **Mark All as Read**: Bulk read status update
- **Clear All**: Remove all notifications
- **Auto-cleanup**: Old notifications (7+ days) are automatically removed

## Usage

### For Users

1. **Viewing Notifications**
   - Tap the notification bell icon in the app header
   - See unread count badge
   - View detailed notification list

2. **Managing Notifications**
   - Tap individual notifications to mark as read
   - Use "Mark All as Read" button for bulk actions
   - Use "Clear All" to remove all notifications

3. **Test Notifications**
   - Use the flask icon (🧪) to send test notifications
   - Useful for testing the notification system

### For Developers

#### Adding New Notifications

```javascript
import notificationService from './services/NotificationService';

// Add a smoke detection notification
await notificationService.addSmokeNotification({
  cameraId: 'camera_001',
  location: 'Living Room',
  confidenceLevel: 0.85,
  imageUrl: 'https://example.com/smoke-image.jpg',
  detectionId: 'detection_123'
});
```

#### Listening for Notifications

```javascript
// Add event listener
notificationService.addListener('new_notification', (notification) => {
  console.log('New notification:', notification);
});

// Remove event listener
notificationService.removeListener('new_notification', callback);
```

#### Testing Notifications

```javascript
import testNotificationService from './services/TestNotificationService';

// Send single test notification
await testNotificationService.sendTestNotification();

// Start continuous test notifications (every 30 seconds)
testNotificationService.startTestNotifications();

// Stop test notifications
testNotificationService.stopTestNotifications();
```

## WebSocket Integration

### Backend Events

The backend emits the following events when smoke is detected:

1. **`new_smoke_detection`**: Broadcast to all clients
2. **`smoke_notification`**: Specific notification event

### Event Data Structure

```javascript
{
  type: 'smoke_notification',
  data: {
    detectionId: 'uuid',
    timestamp: '2024-01-01T12:00:00Z',
    imageUrl: 'https://drive.google.com/...',
    cameraId: 'camera_001',
    location: 'Living Room',
    confidenceLevel: 0.85,
    notificationData: {
      cameraId: 'camera_001',
      location: 'Living Room',
      confidenceLevel: 0.85,
      imageUrl: 'https://drive.google.com/...',
      detectionId: 'uuid'
    }
  }
}
```

## Configuration

### Dependencies

The following packages are required:

```json
{
  "expo-notifications": "~0.30.1"
}
```

### Permissions

The app requests notification permissions on startup:

```javascript
const { status } = await Notifications.requestPermissionsAsync();
```

### Storage

Notifications are stored locally using AsyncStorage:
- Key: `'smoke_notifications'`
- Format: JSON array of notification objects
- Limit: 100 notifications (oldest removed automatically)

## Troubleshooting

### Common Issues

1. **Notifications not appearing**
   - Check notification permissions are granted
   - Verify websocket connection is active
   - Check console for error messages

2. **Push notifications not working**
   - Ensure device supports push notifications
   - Check notification service initialization
   - Verify expo-notifications is properly installed

3. **WebSocket connection issues**
   - Check backend server is running
   - Verify websocket URL is correct
   - Check network connectivity

### Debug Mode

Enable debug logging by checking the console for:
- `🔔 Notification Service initialized!`
- `🔥 Received smoke detection from WebSocket`
- `📱 Push notification sent`

## Future Enhancements

Potential improvements for the notification system:

1. **Email Notifications**: Send email alerts for critical smoke detections
2. **SMS Alerts**: Text message notifications for severe smoke detection
3. **Notification Scheduling**: Quiet hours and notification preferences
4. **Geofencing**: Location-based notification rules
5. **Notification Templates**: Customizable notification messages
6. **Analytics**: Notification engagement tracking
7. **Multi-language Support**: Localized notification messages

## Security Considerations

- Notifications contain sensitive location information
- Images are stored securely in Google Drive
- Notification data is encrypted in local storage
- WebSocket connections use secure protocols
- Access control for notification management

## Performance

- Notifications are processed asynchronously
- Local storage is optimized for fast retrieval
- Push notifications are queued to prevent spam
- Old notifications are automatically cleaned up
- Memory usage is minimized with notification limits
