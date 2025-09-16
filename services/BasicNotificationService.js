import AsyncStorage from '@react-native-async-storage/async-storage';

// Basic notification service without external dependencies
class BasicNotificationService {
  constructor() {
    this.notifications = [];
    this.listeners = [];
    this.isInitialized = false;
    this.lastNotificationId = 0;
  }

  async initialize() {
    try {
      console.log('🔔 Initializing Basic Notification Service...');
      await this.loadNotifications();
      this.isInitialized = true;
      console.log('✅ Basic Notification Service initialized!');
      return true;
    } catch (error) {
      console.error('❌ Failed to initialize Basic Notification Service:', error);
      return false;
    }
  }

  async loadNotifications() {
    try {
      const stored = await AsyncStorage.getItem('smoke_notifications');
      if (stored) {
        this.notifications = JSON.parse(stored);
        this.lastNotificationId = Math.max(...this.notifications.map(n => n.id), 0);
      }
    } catch (error) {
      console.error('Error loading notifications:', error);
      this.notifications = [];
    }
  }

  async saveNotifications() {
    try {
      await AsyncStorage.setItem('smoke_notifications', JSON.stringify(this.notifications));
    } catch (error) {
      console.error('Error saving notifications:', error);
    }
  }

  async addSmokeNotification({
    cameraId = 'unknown',
    location = 'Unknown Location',
    confidenceLevel = 0.0,
    imageUrl = null,
    detectionId = null
  }) {
    try {
      const notificationId = ++this.lastNotificationId;
      const timestamp = new Date();
      
      // Determine notification level based on confidence
      let level = 1;
      let title = 'Light Smoke Detected';
      let message = `Light smoke detected in ${location}`;
      
      if (confidenceLevel >= 0.8) {
        level = 3;
        title = 'Severe Smoke Alert!';
        message = `Heavy smoke detected in ${location}! Immediate attention required.`;
      } else if (confidenceLevel >= 0.6) {
        level = 2;
        title = 'Moderate Smoke Warning';
        message = `Unusual smoke detected in ${location}.`;
      }

      const notification = {
        id: notificationId,
        type: 'smoke_detection',
        level,
        title,
        message,
        cameraId,
        location,
        confidenceLevel,
        imageUrl,
        detectionId,
        timestamp: timestamp.toISOString(),
        time: this.formatTime(timestamp),
        read: false
      };

      // Add to notifications array (newest first)
      this.notifications.unshift(notification);
      
      // Keep only last 100 notifications
      if (this.notifications.length > 100) {
        this.notifications = this.notifications.slice(0, 100);
      }

      // Save to storage
      await this.saveNotifications();

      // Notify listeners
      this.notifyListeners('new_notification', notification);

      console.log(`🔔 Added smoke notification: ${title} - ${location}`);
      return notification;

    } catch (error) {
      console.error('❌ Error adding smoke notification:', error);
      return null;
    }
  }

  formatTime(date) {
    const now = new Date();
    const diff = now - date;
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);

    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes} minute${minutes > 1 ? 's' : ''} ago`;
    if (hours < 24) return `${hours} hour${hours > 1 ? 's' : ''} ago`;
    if (days < 7) return `${days} day${days > 1 ? 's' : ''} ago`;
    
    return date.toLocaleDateString();
  }

  getNotifications() {
    return this.notifications;
  }

  getUnreadNotifications() {
    return this.notifications.filter(n => !n.read);
  }

  getUnreadCount() {
    return this.notifications.filter(n => !n.read).length;
  }

  async markAsRead(notificationId) {
    try {
      const notification = this.notifications.find(n => n.id === notificationId);
      if (notification) {
        notification.read = true;
        await this.saveNotifications();
        this.notifyListeners('notification_read', notification);
        return true;
      }
      return false;
    } catch (error) {
      console.error('Error marking notification as read:', error);
      return false;
    }
  }

  async markAllAsRead() {
    try {
      this.notifications.forEach(n => n.read = true);
      await this.saveNotifications();
      this.notifyListeners('all_notifications_read', null);
      return true;
    } catch (error) {
      console.error('Error marking all notifications as read:', error);
      return false;
    }
  }

  async clearAllNotifications() {
    try {
      this.notifications = [];
      await this.saveNotifications();
      this.notifyListeners('notifications_cleared', null);
      return true;
    } catch (error) {
      console.error('Error clearing notifications:', error);
      return false;
    }
  }

  addListener(event, callback) {
    if (!this.listeners[event]) {
      this.listeners[event] = [];
    }
    this.listeners[event].push(callback);
  }

  removeListener(event, callback) {
    if (this.listeners[event]) {
      this.listeners[event] = this.listeners[event].filter(cb => cb !== callback);
    }
  }

  notifyListeners(event, data) {
    if (this.listeners[event]) {
      this.listeners[event].forEach(callback => {
        try {
          callback(data);
        } catch (error) {
          console.error('Error in notification listener:', error);
        }
      });
    }
  }

  getStats() {
    const total = this.notifications.length;
    const unread = this.getUnreadCount();
    const today = new Date().toDateString();
    const todayCount = this.notifications.filter(n => 
      new Date(n.timestamp).toDateString() === today
    ).length;

    return {
      total,
      unread,
      today: todayCount,
      lastNotification: this.notifications[0] || null
    };
  }

  async addTestNotification() {
    return await this.addSmokeNotification({
      cameraId: 'test_camera',
      location: 'Test Location',
      confidenceLevel: 0.85,
      detectionId: 'test_' + Date.now()
    });
  }
}

export default BasicNotificationService;
