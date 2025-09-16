import { Alert } from 'react-native';

class SimpleNotificationService {
  constructor() {
    this.notifications = [];
    this.onNotificationCallback = null;
  }

  // Set callback for when notifications are added
  setOnNotificationCallback(callback) {
    this.onNotificationCallback = callback;
  }

  // Add a smoke detection notification
  addSmokeNotification(notificationData) {
    const notification = {
      id: `notification_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      type: 'smoke_detection',
      timestamp: new Date().toISOString(),
      cameraId: notificationData.cameraId || 'unknown',
      location: notificationData.location || 'Unknown Location',
      confidenceLevel: notificationData.confidenceLevel || 0.8,
      imageUrl: notificationData.imageUrl || '',
      driveFolderUrl: notificationData.driveFolderUrl || '',
      detectionId: notificationData.detectionId || '',
      source: notificationData.source || 'unknown',
      title: this.getNotificationTitle(notificationData.confidenceLevel),
      message: this.getNotificationMessage(notificationData)
    };

    // Add to notifications array
    this.notifications.unshift(notification); // Add to beginning

    // Keep only last 50 notifications
    if (this.notifications.length > 50) {
      this.notifications = this.notifications.slice(0, 50);
    }

    console.log('🔔 Added notification:', notification);

    // Call callback if set
    if (this.onNotificationCallback) {
      this.onNotificationCallback(notification);
    }

    return notification;
  }

  // Get notification title based on confidence level
  getNotificationTitle(confidenceLevel) {
    if (confidenceLevel >= 0.8) {
      return '🚨 Severe Smoke Alert!';
    } else if (confidenceLevel >= 0.7) {
      return '⚠️ Smoke Warning';
    } else {
      return '🔍 Smoke Detected';
    }
  }

  // Get notification message
  getNotificationMessage(notificationData) {
    const confidence = Math.round(notificationData.confidenceLevel * 100);
    return `Smoke detected at ${notificationData.location}\nConfidence: ${confidence}%\nSource: ${notificationData.source}`;
  }

  // Get all notifications
  getNotifications() {
    return this.notifications;
  }

  // Get notifications count
  getNotificationsCount() {
    return this.notifications.length;
  }

  // Clear all notifications
  clearNotifications() {
    this.notifications = [];
    console.log('🗑️ All notifications cleared');
  }

  // Get status
  getStatus() {
    return {
      notificationsCount: this.notifications.length,
      lastNotification: this.notifications[0] || null
    };
  }
}

export default SimpleNotificationService;
