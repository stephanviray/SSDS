import AsyncStorage from '@react-native-async-storage/async-storage';
import API_CONFIG from '../api-config';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import FirebaseAuthService from './FirebaseAuthService';

// FCM removed - using Expo notifications only

class NotificationService {
  constructor() {
    this.notifications = [];
    this.listeners = [];
    this.isInitialized = false;
    this.lastNotificationId = 0;
    this.readDetectionIds = new Set();
    this.seenDetectionIds = new Set();
    this.suppressAlertsUntil = 0;
    this.alertVisible = false;
    this.fcmToken = null;
    this.expoPushToken = null;
    
    // Configure Expo notifications for foreground
    this.configureExpoNotifications();
  }

  // Configure Expo notifications for foreground display
  configureExpoNotifications() {
    try {
      // Set notification handler for foreground
      Notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowAlert: true,
          shouldPlaySound: true,
          shouldSetBadge: true,
        }),
      });
      console.log('✅ Expo notification handler configured for foreground');
    } catch (error) {
      console.warn('⚠️ Failed to configure Expo notifications:', error);
    }
  }

  // Helper function to safely extract strings from FCM data
  safeStringExtract(value) {
    try {
      if (value === null || value === undefined) return null;
      if (typeof value === 'string') return value;
      return String(value);
    } catch (error) {
      console.warn('⚠️ Error extracting string value:', error);
      return null;
    }
  }

  // Helper function to safely extract numbers from FCM data
  safeNumberExtract(value) {
    try {
      if (value === null || value === undefined) return 0;
      if (typeof value === 'number') return value;
      const parsed = parseFloat(value);
      return isNaN(parsed) ? 0 : parsed;
    } catch (error) {
      console.warn('⚠️ Error extracting number value:', error);
      return 0;
    }
  }

  // Check if notification permissions are granted
  async checkNotificationPermissions() {
    if (!messaging) return false;
    try {
      const authStatus = await messaging().hasPermission();
      return authStatus === messaging.AuthorizationStatus.AUTHORIZED || authStatus === messaging.AuthorizationStatus.PROVISIONAL;
    } catch (error) {
      console.error('❌ Error checking notification permissions:', error);
      return false;
    }
  }

  // Request notification permissions for both Expo and FCM
  async requestNotificationPermissions() {
    let granted = false;
    
    try {
      console.log('🔐 Requesting notification permissions for Expo...');
      
      // Request Expo notification permissions
      try {
        const { status: existingStatus } = await Notifications.getPermissionsAsync();
        let finalStatus = existingStatus;
        
        if (existingStatus !== 'granted') {
          const { status } = await Notifications.requestPermissionsAsync();
          finalStatus = status;
        }
        
        if (finalStatus === 'granted') {
          console.log('✅ Expo notification permissions granted!');
          granted = true;
        } else {
          console.warn('⚠️ Expo notification permissions denied');
        }
      } catch (expoError) {
        console.warn('⚠️ Expo permission request failed:', expoError.message);
      }
      
    } catch (error) {
      console.error('❌ Permission request failed:', error.message);
      granted = false;
    }
    
    return granted;
  }

  // Show permission alert to user
  showPermissionAlert() {
    const { Alert, Linking } = require('react-native');
    Alert.alert(
      '🔔 Notifications Required',
      'This app needs notification permissions to alert you about smoke detection. Without notifications, you won\'t receive alerts or vibrations when smoke is detected.',
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Enable Notifications', 
          onPress: () => {
            // Try to request permissions again
            this.requestNotificationPermissions();
          }
        },
        { 
          text: 'Open Settings', 
          onPress: () => {
            Linking.openSettings().catch(err => {
              console.error('Failed to open settings:', err);
            });
          }
        }
      ]
    );
  }

  // Manual permission request (can be called from UI)
  async requestPermissionsManually() {
    console.log('🔐 Manually requesting notification permissions...');
    const granted = await this.requestNotificationPermissions();
    
    if (granted) {
      const { Alert } = require('react-native');
      Alert.alert('✅ Success', 'Notification permissions granted! You will now receive smoke detection alerts and vibrations.');
    } else {
      this.showPermissionAlert();
    }
    
    return granted;
  }

  async initialize() {
    try {
      console.log('🔔 Initializing Notification Service...');
      // Request permissions for Expo notifications
      const granted = await this.requestNotificationPermissions();
      
      if (!granted) {
        console.warn('⚠️ Notification permissions not granted - notifications and vibrations may not work properly');
        console.log('💡 To fix: Go to app settings and enable notifications');
        // Show alert to user after a short delay
        setTimeout(() => {
          this.showPermissionAlert();
        }, 2000);
      }

      // Load existing notifications from storage
      await this.loadNotifications();

      // Set up background notification handlers
      this.setupBackgroundHandlers();

      this.isInitialized = true;
      console.log('✅ Notification Service initialized with background support!');
      return true;
    } catch (error) {
      console.error('❌ Failed to initialize Notification Service:', error.message);
      return false;
    }
  }

  // FCM ingestRemoteMessage function removed - using Expo notifications only

  // Set up background notification handlers
  setupBackgroundHandlers() {
    try {
      // Handle notifications received while app is in background
      Notifications.addNotificationReceivedListener(notification => {
        console.log('📱 Background notification received in service:', notification.request.content.title);
        
        // Process the notification data
        const data = notification.request.content.data;
        if (data && data.type === 'smoke_detection') {
          console.log('🚨 Smoke detection notification received in background');
          
          // Check if this is a locally-created notification (skip if it has the local flag)
          if (data.isLocalNotification === true) {
            console.log('⏭️ Skipping locally-created notification to prevent duplicates');
            return;
          }
          
          // Check if we already have this detectionId to prevent duplicates
          if (data.detectionId && this.seenDetectionIds.has(data.detectionId)) {
            console.log('⏭️ Skipping duplicate detection:', data.detectionId);
            return;
          }
          
          // Create notification object from background data
          const backgroundNotification = {
            id: `bg_${Date.now()}`,
            type: 'smoke_detection',
            level: data.confidenceLevel >= 0.8 ? 3 : (data.confidenceLevel >= 0.6 ? 2 : 1),
            title: notification.request.content.title || 'Smoke Alert',
            message: notification.request.content.body || 'Smoke detected',
            cameraId: data.cameraId || 'unknown',
            location: data.location || 'Unknown Location',
            confidenceLevel: parseFloat(data.confidenceLevel) || 0.8,
            imageUrl: data.imageUrl || null,
            detectionId: data.detectionId || null,
            timestamp: new Date().toISOString(),
            time: this.formatTime(new Date()),
            read: false,
            isBackground: true // Flag for background processing
          };

          // Mark as seen if we have a detectionId
          if (data.detectionId) {
            this.seenDetectionIds.add(data.detectionId);
          }

          // Add to notifications list
          this.notifications.unshift(backgroundNotification);
          
          // Keep only last 100 notifications
          if (this.notifications.length > 100) {
            this.notifications = this.notifications.slice(0, 100);
          }

          // Save to storage in background
          this.saveNotifications().catch(error => {
            console.warn('⚠️ Background save failed:', error.message);
          });

          // Notify listeners
          this.notifyListeners('background_notification', backgroundNotification);
          this.notifyListeners('new_notification', backgroundNotification);
        }
      });

      // Handle notification responses (when user taps notification)
      Notifications.addNotificationResponseReceivedListener(response => {
        console.log('👆 Notification tapped in service:', response.notification.request.content.title);
        
        const data = response.notification.request.content.data;
        if (data && data.type === 'smoke_detection') {
          console.log('🚨 Smoke detection notification tapped');
          
          // Mark as read if it exists in our notifications
          const notification = this.notifications.find(n => n.detectionId === data.detectionId);
          if (notification) {
            notification.read = true;
            this.saveNotifications().catch(() => {});
            this.notifyListeners('notification_read', notification);
          }
        }
      });

      console.log('✅ Background notification handlers set up');
    } catch (error) {
      console.error('❌ Failed to setup background handlers:', error.message);
    }
  }

  // Create immediate notification for instant display (minimal processing)
  async createImmediateNotification(remoteMessage) {
    try {
      const timestamp = new Date();
      const notificationId = `immediate_${Date.now()}`;
      
      // Extract basic info quickly
      const title = this.safeStringExtract(remoteMessage?.notification?.title) || 'Smoke Alert';
      const body = this.safeStringExtract(remoteMessage?.notification?.body) || 'Smoke detected';
      const data = remoteMessage?.data || {};
      
      const immediateNotification = {
        id: notificationId,
        type: 'smoke_detection',
        level: 3, // High priority for immediate notifications
        title,
        message: body,
        cameraId: this.safeStringExtract(data.cameraId) || 'unknown',
        location: this.safeStringExtract(data.location) || 'Unknown Location',
        confidenceLevel: this.safeNumberExtract(data.confidenceLevel) || 0.8,
        imageUrl: this.safeStringExtract(data.imageUrl) || null,
        detectionId: this.safeStringExtract(data.detectionId) || null,
        timestamp: timestamp.toISOString(),
        time: this.formatTime(timestamp),
        read: false,
        isImmediate: true // Flag for immediate processing
      };

      // Show notification immediately
      await this.showExpoNotification(immediateNotification);
      
      // Notify listeners immediately
      this.notifyListeners('immediate_notification', immediateNotification);
      
      console.log('⚡ Immediate notification created and displayed');
      return immediateNotification;
    } catch (error) {
      console.error('❌ Error creating immediate notification:', error.message);
      return null;
    }
  }

  // Handle foreground-specific notification actions
  handleForegroundNotification(notification) {
    try {
      console.log('🎯 Handling foreground notification:', notification.title);
      
      // Trigger foreground-specific events
      this.notifyListeners('foreground_notification', notification);
      
      // For smoke detection notifications, you might want to:
      // - Show an in-app alert
      // - Navigate to camera view
      // - Play a sound
      // - Vibrate the device
      
      if (notification.type === 'smoke_detection') {
        this.notifyListeners('smoke_detection_foreground', notification);
        
        // You can add custom foreground behavior here
        // For example, show an immediate alert or navigate to camera
        console.log('🚨 Smoke detection received in foreground!');
      }
    } catch (error) {
      console.error('❌ Error handling foreground notification:', error);
    }
  }

  // Get Expo push token for foreground notifications
  async getExpoPushToken() {
    try {
      const token = await Notifications.getExpoPushTokenAsync();
      this.expoPushToken = token.data;
      console.log('📱 Expo push token:', this.expoPushToken);
      return this.expoPushToken;
    } catch (error) {
      console.warn('⚠️ Failed to get Expo push token:', error);
      return null;
    }
  }

  // Show Expo notification for real-time display
  async showExpoNotification(notification) {
    try {
      // Use high-priority channel for smoke detection notifications
      const channelId = notification.type === 'smoke_detection' ? 'smoke_alerts' : 'default';
      
      const expoNotification = {
        title: notification.title,
        body: notification.message,
        data: {
          type: notification.type,
          cameraId: notification.cameraId,
          location: notification.location,
          confidenceLevel: notification.confidenceLevel,
          imageUrl: notification.imageUrl,
          detectionId: notification.detectionId,
          isLocalNotification: true // Mark as locally-created to prevent duplicates
        },
        sound: true,
        priority: notification.level >= 3 ? 'high' : 'normal',
        // Robust ~5s vibration pulses for smoke alerts; shorter tap for others
        vibrate: notification.type === 'smoke_detection' 
          ? [0, 1000, 200, 1000, 200, 1000, 200, 1000, 200, 1000]
          : [300],
        channelId: channelId // Use high-priority channel for smoke alerts
      };

      await Notifications.scheduleNotificationAsync({
        content: expoNotification,
        trigger: null // Show immediately
      });

      console.log(`📱 Real-time notification displayed via ${channelId} channel`);
    } catch (error) {
      console.warn('⚠️ Failed to show Expo notification:', error.message);
    }
  }

  // Register device for both Expo and FCM push notifications
  async registerDeviceForPush(userId) {
    try {
      // Get Expo push token for foreground notifications
      const expoToken = await this.getExpoPushToken();
      
      // Get FCM token for background notifications
      let fcmToken = null;
      if (messaging) {
        const authStatus = await messaging().requestPermission();
        const enabled = authStatus === messaging.AuthorizationStatus.AUTHORIZED || authStatus === messaging.AuthorizationStatus.PROVISIONAL;
        if (enabled) {
          fcmToken = await messaging().getToken();
          this.fcmToken = fcmToken;
          
          // Subscribe to FCM topics for Pi server notifications
          try {
            await messaging().subscribeToTopic('alerts');
            console.log('📨 Subscribed to FCM topic: alerts');
          } catch (topicError) {
            console.warn('⚠️ Failed to subscribe to alerts topic:', topicError);
          }
        }
      }

      // Persist tokens locally
      try { 
        if (fcmToken) await AsyncStorage.setItem('fcm_token', fcmToken);
        if (expoToken) await AsyncStorage.setItem('expo_token', expoToken);
      } catch {}

      // Send tokens to backend
      const discoveredBase = (API_CONFIG.getBaseUrl && await API_CONFIG.getBaseUrl()) || API_CONFIG.BASE_URL;
      const baseUrl = discoveredBase.replace(/\/$/, '');
      await fetch(`${baseUrl}/push/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          userId: userId || 'anonymous', 
          fcmToken: fcmToken,
          expoToken: expoToken
        })
      }).catch(() => {});

      console.log('📨 Registered tokens with backend - FCM:', !!fcmToken, 'Expo:', !!expoToken);
      return { fcmToken, expoToken };
    } catch (e) {
      console.warn('Push registration failed:', e?.message || String(e));
      return null;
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
      // Always persist read detection ids (even if empty) to properly clear storage
      if (this.readDetectionIds && this.readDetectionIds.size > 0) {
        await AsyncStorage.setItem('smoke_notifications_read_ids', JSON.stringify(Array.from(this.readDetectionIds)));
      } else {
        // Clear persisted read ids when set is empty
        await AsyncStorage.removeItem('smoke_notifications_read_ids');
      }
    } catch (error) {
      console.error('Error saving notifications:', error);
    }
  }

  // Suppress showing any in-app Alert overlays for a duration
  suppressAllAlerts(durationMs = 60000) {
    const now = Date.now();
    this.suppressAlertsUntil = now + Math.max(0, durationMs);
    this.notifyListeners('suppress_alerts', { until: this.suppressAlertsUntil });
  }

  areAlertsSuppressed() {
    return Date.now() < this.suppressAlertsUntil;
  }

  setAlertVisible(isVisible) {
    this.alertVisible = !!isVisible;
  }

  isAlertVisible() {
    return this.alertVisible === true;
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
      // ⚡ RACE CONDITION FIX: Mark as seen IMMEDIATELY to prevent duplicates
      if (detectionId) {
        // If this detection was already read in a past session, skip adding
        if (this.readDetectionIds.has(detectionId)) {
          console.log('🛑 Suppressing already-read detectionId:', detectionId);
          return null;
        }
        // If we have already seen this detection, avoid duplicates
        if (this.seenDetectionIds.has(detectionId)) {
          console.log('⚠️ Duplicate detection suppressed (already marked as seen):', detectionId);
          return null;
        }
        // Mark as seen IMMEDIATELY before any other operations
        this.seenDetectionIds.add(detectionId);
        console.log('✅ Detection marked as seen:', detectionId);
      }
      
      // If a detection timestamp is included in the payload via higher-level callers
      // allow skipping if older than 5 minutes. We'll infer from detectionId when possible.
      const nowMs = Date.now();
      const fiveMinMs = 5 * 60 * 1000;

      // Attempt to parse timestamp from detectionId patterns or Google Drive URL params if present later
      // Primary source: callers should pass a timestamp field in future; as a fallback we accept
      // detectionId pattern gdrive_<id> without reliable time, so we rely on upstream filtering.

      const notificationId = Date.now() + '_' + (++this.lastNotificationId);
      console.log(`🔔 Creating notification with ID: ${notificationId}`);
      const timestamp = new Date();
      
      // Determine notification level based on confidence
      let level = 1;
      let title = 'Light Smoke';
      let message = `Light smoke detected. Please check the area.`;
      
      if (confidenceLevel >= 0.85) {
        level = 3;
        title = 'Severe Smoke Alert!';
        message = `Heavy smoke ${location}. Immediate attention required.`;
      } else if (confidenceLevel >= 0.8) {
        level = 2;
        title = 'Moderate Smoke Warning';
        message = `Immediate attention required.`;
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
        read: false,
        // Add Google Drive specific fields
        googleDriveUrl: imageUrl && imageUrl.includes('drive.google.com') ? imageUrl : null,
        hasImage: !!imageUrl
      };

      // Age filter: if the caller attached a timestamp in the payload via extended fields
      // (e.g., Google Drive monitor passes file.createdTime via detection timestamp), then
      // block creating local notification if older than 5 minutes.
      try {
        // Some callers use extended props when calling addSmokeNotification.
        // We can peek at the argument object via arguments[0] safely.
        const args = arguments[0] || {};
        const detTsRaw = args.timestamp || args.detectionTimestamp || null;
        if (detTsRaw) {
          const detMs = isNaN(detTsRaw) ? new Date(detTsRaw).getTime() : Number(detTsRaw);
          if (detMs && (nowMs - detMs) > fiveMinMs) {
            console.log('⏭️ Skipping notification older than 5 minutes (timestamp):', detTsRaw);
            // Remove from seenDetectionIds since we're not actually adding it
            if (detectionId) this.seenDetectionIds.delete(detectionId);
            return null;
          }
        }
      } catch {}

      // Double-check if notification already exists in the list
      if (detectionId) {
        const existingByDetection = this.notifications.find(n => n.detectionId === detectionId);
        if (existingByDetection) {
          console.log('⚠️ Duplicate detection found in notifications list:', detectionId);
          return existingByDetection;
        }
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

      // ⚡ IMMEDIATE: Send push notification first for instant delivery
      await this.sendPushNotification(notification);

      // Notify listeners immediately
      this.notifyListeners('new_notification', notification);

      // Save to storage in background (non-blocking)
      this.saveNotifications().catch(error => {
        console.warn('⚠️ Background save failed:', error.message);
      });

      console.log(`🔔 Added smoke notification: ${title} - ${location}`);
      return notification;

    } catch (error) {
      console.error('❌ Error adding smoke notification:', error);
      return null;
    }
  }

  async sendPushNotification(notification) {
    try {
      if (!this.isInitialized) return;
      
      // ⚡ IMMEDIATE: Show local Expo notification first for instant delivery
      await this.showExpoNotification(notification);
      
      // Then request backend broadcast (non-blocking)
      this.requestBackendBroadcast(notification).catch(() => {});

      console.log('📱 Immediate notification sent:', notification.title);
    } catch (error) {
      console.error('❌ Error sending push notification:', error.message);
    }
  }

  // Non-blocking backend broadcast request
  async requestBackendBroadcast(notification) {
    try {
      const discoveredBase = (API_CONFIG.getBaseUrl && await API_CONFIG.getBaseUrl()) || API_CONFIG.BASE_URL;
      const baseUrl = discoveredBase.replace(/\/$/, '');
      await fetch(`${baseUrl}/push/broadcast`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: notification.title,
          body: notification.message,
          data: {
            type: 'smoke_detection',
            cameraId: notification.cameraId,
            location: notification.location,
            confidenceLevel: notification.confidenceLevel,
            detectionId: notification.detectionId
          },
          priority: notification.level === 3 ? 'high' : 'normal'
        })
      });
      console.log('📡 Backend broadcast requested:', notification.title);
    } catch (error) {
      console.warn('⚠️ Backend broadcast failed:', error.message);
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

  // Get filtered unread count based on camera access
  async getFilteredUnreadCount(currentUser) {
    if (!currentUser?.username) {
      return this.getUnreadCount();
    }

    try {
      // Use FirebaseAuthService to check camera access
      const firebaseAuth = new FirebaseAuthService();
      
      const unreadNotifications = this.notifications.filter(n => !n.read);
      let filteredCount = 0;
      
      for (const notification of unreadNotifications) {
        // Check if notification has camera IP
        if (notification.cameraIP || notification.cameraId) {
          const cameraIP = notification.cameraIP || notification.cameraId;
          
          // Check if user has access to this camera
          const hasAccess = await firebaseAuth.userHasCameraAccess(currentUser.username, cameraIP);
          
          if (hasAccess) {
            filteredCount++;
          }
        } else {
          // If no camera IP, count the notification (for backward compatibility)
          filteredCount++;
        }
      }
      
      return filteredCount;
    } catch (error) {
      console.error('Error getting filtered unread count:', error);
      // Return all unread count if filtering fails (fail-open for user experience)
      return this.getUnreadCount();
    }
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
      // Also suppress any subsequent in-app alerts briefly to avoid a cascade
      this.suppressAllAlerts(30000);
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
      // Clear tracking sets so new notifications can appear
      this.seenDetectionIds.clear();
      this.readDetectionIds.clear();
      console.log('✅ Cleared all notifications and tracking sets');
      await this.saveNotifications();
      this.notifyListeners('notifications_cleared', null);
      return true;
    } catch (error) {
      console.error('Error clearing notifications:', error);
      return false;
    }
  }

  // Delete a single notification by id
  async deleteNotification(notificationId) {
    try {
      // Find the notification to get its detectionId
      const notificationToDelete = this.notifications.find(n => n.id === notificationId);
      
      const before = this.notifications.length;
      this.notifications = this.notifications.filter(n => n.id !== notificationId);
      
      if (before !== this.notifications.length) {
        // Remove detectionId from tracking sets so new notifications can appear
        if (notificationToDelete?.detectionId) {
          this.seenDetectionIds.delete(notificationToDelete.detectionId);
          this.readDetectionIds.delete(notificationToDelete.detectionId);
          console.log('✅ Removed detectionId from tracking:', notificationToDelete.detectionId);
        }
        
        await this.saveNotifications();
        this.notifyListeners('notifications_deleted', [notificationId]);
      }
      return true;
    } catch (error) {
      console.error('Error deleting notification:', error);
      return false;
    }
  }

  // Delete multiple notifications by ids
  async deleteNotifications(notificationIds = []) {
    try {
      const idSet = new Set(notificationIds);
      
      // Collect detectionIds from notifications being deleted
      const detectionIdsToRemove = this.notifications
        .filter(n => idSet.has(n.id) && n.detectionId)
        .map(n => n.detectionId);
      
      const before = this.notifications.length;
      this.notifications = this.notifications.filter(n => !idSet.has(n.id));
      
      if (before !== this.notifications.length) {
        // Remove detectionIds from tracking sets so new notifications can appear
        detectionIdsToRemove.forEach(detectionId => {
          this.seenDetectionIds.delete(detectionId);
          this.readDetectionIds.delete(detectionId);
        });
        
        if (detectionIdsToRemove.length > 0) {
          console.log('✅ Removed detectionIds from tracking:', detectionIdsToRemove.length);
        }
        
        await this.saveNotifications();
        this.notifyListeners('notifications_deleted', Array.from(idSet));
      }
      return true;
    } catch (error) {
      console.error('Error deleting notifications:', error);
      return false;
    }
  }

  // Clear old notifications (older than 7 days)
  async clearOldNotifications() {
    try {
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      
      // Collect detectionIds from old notifications being cleared
      const oldDetectionIds = this.notifications
        .filter(n => new Date(n.timestamp) <= sevenDaysAgo && n.detectionId)
        .map(n => n.detectionId);
      
      this.notifications = this.notifications.filter(n => 
        new Date(n.timestamp) > sevenDaysAgo
      );
      
      // Remove old detectionIds from tracking sets
      oldDetectionIds.forEach(detectionId => {
        this.seenDetectionIds.delete(detectionId);
        this.readDetectionIds.delete(detectionId);
      });
      
      if (oldDetectionIds.length > 0) {
        console.log('✅ Removed old detectionIds from tracking:', oldDetectionIds.length);
      }
      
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
