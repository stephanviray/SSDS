import { Alert } from 'react-native';

class SimpleNotificationService {
  constructor() {
    this.notifications = [];
    this.onNotificationCallback = null;
    this.alertsSupressed = false;
    this.alertVisible = false;
  }

  // Set callback for when notifications are added
  setOnNotificationCallback(callback) {
    this.onNotificationCallback = callback;
  }

  // Check if alerts are suppressed
  areAlertsSuppressed() {
    return this.alertsSupressed;
  }

  // Set alert suppression state
  setAlertsSuppressed(suppressed) {
    this.alertsSupressed = suppressed;
  }

  // Check if alert is visible
  isAlertVisible() {
    return this.alertVisible;
  }

  // Set alert visibility
  setAlertVisible(visible) {
    this.alertVisible = visible;
  }

  // Add a smoke detection notification
  addSmokeNotification(notificationData) {
    const now = new Date();
    const notification = {
      id: `notification_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      type: 'smoke_detection',
      timestamp: now.toISOString(),
      createdTime: now.getTime(), // Store as timestamp for easier calculations
      cameraId: notificationData.cameraId || 'unknown',
      cameraIP: notificationData.cameraIP || null, // New field for camera IP
      location: notificationData.location || 'Unknown Location',
      confidenceLevel: notificationData.confidenceLevel || 0.8,
      imageUrl: notificationData.imageUrl || '',
      driveFolderUrl: notificationData.driveFolderUrl || '',
      detectionId: notificationData.detectionId || '',
      source: notificationData.source || 'unknown',
      title: this.getNotificationTitle(notificationData.confidenceLevel),
      message: this.getNotificationMessage(notificationData),
      read: false,
      // Add real-time time formatting
      time: 'Just now' // Initial time, will be updated by the UI
    };

    // Add to notifications array
    this.notifications.unshift(notification); // Add to beginning

    // Keep only last 50 notifications
    if (this.notifications.length > 50) {
      this.notifications = this.notifications.slice(0, 50);
    }

    console.log('🔔 Added camera-specific notification:', notification);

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

  // Get notification message with camera IP
  getNotificationMessage(notificationData) {
    const confidence = Math.round(notificationData.confidenceLevel * 100);
    const cameraInfo = notificationData.cameraIP ? ` (${notificationData.cameraIP})` : '';
    return `Smoke detected at ${notificationData.location}${cameraInfo}\nConfidence: ${confidence}%\nSource: ${notificationData.source}`;
  }

  // Mark notification as read
  markAsRead(notificationId) {
    const notification = this.notifications.find(n => n.id === notificationId);
    if (notification) {
      notification.read = true;
      console.log('✅ Marked notification as read:', notificationId);
    }
  }

  // Mark all notifications as read
  async markAllAsRead() {
    this.notifications.forEach(notification => {
      notification.read = true;
    });
    console.log('✅ Marked all notifications as read');
  }

  // Get all notifications
  getNotifications() {
    return this.notifications;
  }

  // Get unread notifications count
  getUnreadCount() {
    return this.notifications.filter(n => !n.read).length;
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

  // Format time with real-time updates
  formatTime(dateString) {
    const date = new Date(dateString);
    const now = new Date();
    const diff = now - date;
    const seconds = Math.floor(diff / 1000);
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);

    if (seconds < 10) return 'Just now';
    if (seconds < 60) return `${seconds} second${seconds > 1 ? 's' : ''} ago`;
    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes} minute${minutes > 1 ? 's' : ''} ago`;
    if (hours < 24) return `${hours} hour${hours > 1 ? 's' : ''} ago`;
    if (days < 7) return `${days} day${days > 1 ? 's' : ''} ago`;
    
    return date.toLocaleDateString();
  }

  // Get status
  getStatus() {
    return {
      notificationsCount: this.notifications.length,
      unreadCount: this.getUnreadCount(),
      lastNotification: this.notifications[0] || null
    };
  }
}

export default SimpleNotificationService;
