import AsyncStorage from '@react-native-async-storage/async-storage';

// Import expo-notifications with error handling
let Notifications;
try {
  Notifications = require('expo-notifications');
} catch (error) {
  console.warn('⚠️ expo-notifications not available:', error.message);
  Notifications = null;
}

// Basic notification functionality without external dependencies

// Configure notification behavior (only if available)
if (Notifications) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
}

class NotificationService {
  constructor() {
    this.notifications = [];
    this.listeners = [];
    this.isInitialized = false;
    this.lastNotificationId = 0;
    this.readDetectionIds = new Set();
    this.seenDetectionIds = new Set();
  }

  async initialize() {
    try {
      console.log('🔔 Initializing Notification Service...');
      
      // Check if expo-notifications is available
      if (!Notifications) {
        console.warn('⚠️ expo-notifications not available, using basic mode');
        await this.loadNotifications();
        this.isInitialized = true;
        console.log('✅ Notification Service initialized (basic mode)!');
        return true;
      }
      
      // Request permissions for notifications
      const { status } = await Notifications.requestPermissionsAsync();
      if (status !== 'granted') {
        console.warn('⚠️ Notification permissions not granted');
        await this.loadNotifications();
        this.isInitialized = true;
        console.log('✅ Notification Service initialized (no permissions)!');
        return true;
      }

      // Load existing notifications from storage
      await this.loadNotifications();
      
      this.isInitialized = true;
      console.log('✅ Notification Service initialized!');
      return true;
    } catch (error) {
      console.error('❌ Failed to initialize Notification Service:', error);
      return false;
    }
  }

  async loadNotifications() {
    try {
      const stored = await AsyncStorage.getItem('smoke_notifications');
      if (stored) {
        this.notifications = JSON.parse(stored);
        
        // Remove any duplicate notifications by ID
        const uniqueNotifications = this.notifications.filter((notification, index, self) => 
          index === self.findIndex(n => n.id === notification.id)
        );
        
        if (uniqueNotifications.length !== this.notifications.length) {
          console.log('🧹 Removed duplicate notifications from storage:', this.notifications.length - uniqueNotifications.length);
          this.notifications = uniqueNotifications;
          // Save the cleaned notifications back to storage
          await this.saveNotifications();
        }
        
        if (this.notifications.length > 0) {
          // Extract numeric part from timestamp-based IDs
          const numericIds = this.notifications.map(n => {
            if (typeof n.id === 'string' && n.id.includes('_')) {
              return parseInt(n.id.split('_')[1]) || 0;
            }
            return parseInt(n.id) || 0;
          });
          this.lastNotificationId = Math.max(...numericIds);
          // Build seen detection ids set from stored notifications
          this.notifications.forEach(n => {
            if (n.detectionId) {
              this.seenDetectionIds.add(n.detectionId);
              if (n.read) {
                this.readDetectionIds.add(n.detectionId);
              }
            }
          });
        } else {
          this.lastNotificationId = 0;
        }
      }
      // Load persisted read detection ids (if any)
      const storedReadIds = await AsyncStorage.getItem('smoke_notifications_read_ids');
      if (storedReadIds) {
        const ids = JSON.parse(storedReadIds);
        if (Array.isArray(ids)) {
          ids.forEach(id => this.readDetectionIds.add(id));
        }
      }
    } catch (error) {
      console.error('Error loading notifications:', error);
      this.notifications = [];
    }
  }

  async saveNotifications() {
    try {
      await AsyncStorage.setItem('smoke_notifications', JSON.stringify(this.notifications));
      // Persist read detection ids separately for cross-session suppression
      if (this.readDetectionIds && this.readDetectionIds.size > 0) {
        await AsyncStorage.setItem('smoke_notifications_read_ids', JSON.stringify(Array.from(this.readDetectionIds)));
      }
    } catch (error) {
      console.error('Error saving notifications:', error);
    }
  }

  // Add a new smoke detection notification
  async addSmokeNotification({
    cameraId = 'unknown',
    location = 'Unknown Location',
    confidenceLevel = 0.0,
    imageUrl = null,
    detectionId = null
  }) {
    try {
      const notificationId = Date.now() + '_' + (++this.lastNotificationId);
      console.log(`🔔 Creating notification with ID: ${notificationId}`);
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

      // Suppress repeats: if we have a detectionId
      if (detectionId) {
        // If this detection was already read in a past session, skip adding
        if (this.readDetectionIds.has(detectionId)) {
          console.log('🛑 Suppressing already-read detectionId:', detectionId);
          return null;
        }
        // If we have already seen this detection, avoid duplicates
        const existingByDetection = this.notifications.find(n => n.detectionId === detectionId);
        if (existingByDetection) {
          console.log('⚠️ Duplicate detection suppressed (already exists):', detectionId);
          return existingByDetection;
        }
        // Mark as seen so future arrivals in same session are ignored
        this.seenDetectionIds.add(detectionId);
      }

      // Check if notification with same generated ID already exists (edge case)
      const existingIndex = this.notifications.findIndex(n => n.id === notification.id);
      if (existingIndex !== -1) {
        this.notifications[existingIndex] = notification;
      } else {
        this.notifications.unshift(notification);
      }
      
      // Keep only last 100 notifications to prevent storage bloat
      if (this.notifications.length > 100) {
        this.notifications = this.notifications.slice(0, 100);
      }

      // Save to storage
      await this.saveNotifications();

      // Send push notification
      await this.sendPushNotification(notification);

      // Notify listeners
      this.notifyListeners('new_notification', notification);

      console.log(`🔔 Added smoke notification: ${title} - ${location}`);
      return notification;

    } catch (error) {
      console.error('❌ Error adding smoke notification:', error);
      return null;
    }
  }

  async sendPushNotification(notification) {
    try {
      if (!this.isInitialized || !Notifications) return;

      await Notifications.scheduleNotificationAsync({
        content: {
          title: notification.title,
          body: notification.message,
          data: {
            type: 'smoke_detection',
            cameraId: notification.cameraId,
            location: notification.location,
            confidenceLevel: notification.confidenceLevel,
            detectionId: notification.detectionId
          },
          sound: 'default',
          priority: notification.level === 3 ? 'high' : 'normal',
          badge: this.getUnreadCount()
        },
        trigger: null, // Show immediately
      });

      console.log('📱 Push notification sent:', notification.title);
    } catch (error) {
      console.error('❌ Error sending push notification:', error);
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

  // Get all notifications
  getNotifications() {
    return this.notifications;
  }

  // Get unread notifications
  getUnreadNotifications() {
    return this.notifications.filter(n => !n.read);
  }

  // Get unread count
  getUnreadCount() {
    return this.notifications.filter(n => !n.read).length;
  }

  // Mark notification as read
  async markAsRead(notificationId) {
    try {
      const notification = this.notifications.find(n => n.id === notificationId);
      if (notification) {
        notification.read = true;
        if (notification.detectionId) {
          this.readDetectionIds.add(notification.detectionId);
        }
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

  // Mark all notifications as read
  async markAllAsRead() {
    try {
      this.notifications.forEach(n => {
        n.read = true;
        if (n.detectionId) {
          this.readDetectionIds.add(n.detectionId);
        }
      });
      await this.saveNotifications();
      this.notifyListeners('all_notifications_read', null);
      return true;
    } catch (error) {
      console.error('Error marking all notifications as read:', error);
      return false;
    }
  }

  // Clear all notifications
  async clearAllNotifications() {
    try {
      this.notifications = [];
      // Do not clear readDetectionIds so previously-read detections remain suppressed across sessions
      await this.saveNotifications();
      this.notifyListeners('notifications_cleared', null);
      return true;
    } catch (error) {
      console.error('Error clearing notifications:', error);
      return false;
    }
  }

  // Clear old notifications (older than 7 days)
  async clearOldNotifications() {
    try {
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      
      this.notifications = this.notifications.filter(n => 
        new Date(n.timestamp) > sevenDaysAgo
      );
      
      await this.saveNotifications();
      this.notifyListeners('old_notifications_cleared', null);
      return true;
    } catch (error) {
      console.error('Error clearing old notifications:', error);
      return false;
    }
  }

  // Add event listener
  addListener(event, callback) {
    if (!this.listeners[event]) {
      this.listeners[event] = [];
    }
    this.listeners[event].push(callback);
  }

  // Remove event listener
  removeListener(event, callback) {
    if (this.listeners[event]) {
      this.listeners[event] = this.listeners[event].filter(cb => cb !== callback);
    }
  }

  // Notify all listeners of an event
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

  // Get notification statistics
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

  // Simulate a test notification
  async addTestNotification() {
    return await this.addSmokeNotification({
      cameraId: 'test_camera',
      location: 'Test Location',
      confidenceLevel: 0.85,
      detectionId: 'test_' + Date.now()
    });
  }
}

// Create singleton instance
const notificationService = new NotificationService();

export default notificationService;
