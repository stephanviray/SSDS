import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  TouchableOpacity, 
  ScrollView,
  Dimensions,
  Alert,
  Modal,
  Linking
} from 'react-native';
import { BlurView } from 'expo-blur';
import { Ionicons } from '@expo/vector-icons';
import notificationService from '../services/NotificationService';
import FirebaseAuthService from '../services/FirebaseAuthService';

const { width } = Dimensions.get('window');
const SCALE = Math.min(Math.max(width / 375, 0.9), 1.2);

const NotificationsScreen = ({ onClose, currentUser }) => {
  const [notifications, setNotifications] = useState([]);
  const [filteredNotifications, setFilteredNotifications] = useState([]);
  const [showConfirmClear, setShowConfirmClear] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [currentTime, setCurrentTime] = useState(new Date());

  // Filter notifications based on camera access
  const filterNotificationsByCameraAccess = async (notifications) => {
    if (!currentUser?.username) {
      console.log('⚠️ No current user, showing all notifications');
      return notifications;
    }

    try {
      // Use FirebaseAuthService to check camera access
      const firebaseAuth = new FirebaseAuthService();
      
      const filteredNotifications = [];
      
      for (const notification of notifications) {
        // Check if notification has camera IP
        if (notification.cameraIP || notification.cameraId) {
          const cameraIP = notification.cameraIP || notification.cameraId;
          
          // Check if user has access to this camera
          const hasAccess = await firebaseAuth.userHasCameraAccess(currentUser.username, cameraIP);
          
          if (hasAccess) {
            filteredNotifications.push(notification);
            console.log(`✅ Notification ${notification.id} allowed for ${currentUser.username} (camera: ${cameraIP})`);
          } else {
            console.log(`🚫 Notification ${notification.id} blocked for ${currentUser.username} (camera: ${cameraIP})`);
          }
        } else {
          // If no camera IP, allow the notification (for backward compatibility)
          filteredNotifications.push(notification);
          console.log(`⚠️ Notification ${notification.id} has no camera IP, allowing by default`);
        }
      }
      
      console.log(`🔍 Filtered notifications: ${filteredNotifications.length}/${notifications.length} for user ${currentUser.username}`);
      return filteredNotifications;
    } catch (error) {
      console.error('Error filtering notifications:', error);
      // Return all notifications if filtering fails (fail-open for user experience)
      return notifications;
    }
  };

  // Initialize notification service and load notifications
  useEffect(() => {
    const initializeNotifications = async () => {
      try {
        console.log('🔍 Initializing notifications...');
        console.log('🔍 Notification service before init:', notificationService);
        console.log('🔍 Initialize method:', typeof notificationService.initialize);
        
        await notificationService.initialize();
        console.log('✅ Notification service initialized successfully');
        
        const loadedNotifications = notificationService.getNotifications();
        console.log('📱 Loaded notifications:', loadedNotifications.length, loadedNotifications.map(n => n.id));
        
        // Ensure unique IDs by removing duplicates
        const uniqueNotifications = loadedNotifications.filter((notification, index, self) => 
          index === self.findIndex(n => n.id === notification.id)
        );
        
        if (uniqueNotifications.length !== loadedNotifications.length) {
          console.log('🧹 Removed duplicate notifications:', loadedNotifications.length - uniqueNotifications.length);
        }
        
        setNotifications(uniqueNotifications);
        
        // Filter notifications based on camera access
        const filtered = await filterNotificationsByCameraAccess(uniqueNotifications);
        setFilteredNotifications(filtered);
        setIsLoading(false);
      } catch (error) {
        console.error('Error initializing notifications:', error);
        setIsLoading(false);
      }
    };

    initializeNotifications();

    // Set up real-time notification listeners
    const handleNewNotification = async (notification) => {
      console.log('📱 New notification received:', notification.id, notification.title);
      setNotifications(prev => {
        // Check if notification already exists to prevent duplicates
        const exists = prev.some(n => n.id === notification.id);
        if (exists) {
          console.log('⚠️ Duplicate notification prevented:', notification.id);
          return prev;
        }
        return [notification, ...prev];
      });
      
      // Filter the new notification and add to filtered list if authorized
      const filtered = await filterNotificationsByCameraAccess([notification]);
      if (filtered.length > 0) {
        setFilteredNotifications(prev => {
          const exists = prev.some(n => n.id === notification.id);
          if (exists) return prev;
          return [notification, ...prev];
        });
      }
    };

    const handleNotificationRead = (notification) => {
      setNotifications(prev => 
        prev.map(n => n.id === notification.id ? { ...n, read: true } : n)
      );
      setFilteredNotifications(prev => 
        prev.map(n => n.id === notification.id ? { ...n, read: true } : n)
      );
    };

    const handleAllNotificationsRead = () => {
      setNotifications(prev => prev.map(n => ({ ...n, read: true })));
      setFilteredNotifications(prev => prev.map(n => ({ ...n, read: true })));
    };

    const handleNotificationsCleared = () => {
      setNotifications([]);
      setFilteredNotifications([]);
    };

    const handleNotificationsDeleted = (ids) => {
      setNotifications(prev => prev.filter(n => !ids.includes(n.id)));
      setFilteredNotifications(prev => prev.filter(n => !ids.includes(n.id)));
      setSelectedIds(new Set());
      setSelectionMode(false);
    };

    // Add listeners
    notificationService.addListener('new_notification', handleNewNotification);
    notificationService.addListener('notification_read', handleNotificationRead);
    notificationService.addListener('all_notifications_read', handleAllNotificationsRead);
    notificationService.addListener('notifications_cleared', handleNotificationsCleared);
    notificationService.addListener('notifications_deleted', handleNotificationsDeleted);

    // Cleanup listeners on unmount
    return () => {
      notificationService.removeListener('new_notification', handleNewNotification);
      notificationService.removeListener('notification_read', handleNotificationRead);
      notificationService.removeListener('all_notifications_read', handleAllNotificationsRead);
      notificationService.removeListener('notifications_cleared', handleNotificationsCleared);
      notificationService.removeListener('notifications_deleted', handleNotificationsDeleted);
    };
  }, []);

  // Re-filter notifications when currentUser changes
  useEffect(() => {
    if (notifications.length > 0) {
      const reFilterNotifications = async () => {
        const filtered = await filterNotificationsByCameraAccess(notifications);
        setFilteredNotifications(filtered);
      };
      reFilterNotifications();
    }
  }, [currentUser]);

  // Real-time timestamp updates
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000); // Update every second

    return () => clearInterval(timer);
  }, []);

  // Format time with real-time updates
  const formatTime = (dateString) => {
    const date = new Date(dateString);
    const diff = currentTime - date;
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
  };

  // Check if notification is very recent (for visual effects)
  const isVeryRecent = (dateString) => {
    const date = new Date(dateString);
    const diff = currentTime - date;
    const seconds = Math.floor(diff / 1000);
    return seconds < 30; // Less than 30 seconds old
  };

  const handleClearAll = () => {
    if (!filteredNotifications || filteredNotifications.length === 0) return;
    setShowConfirmClear(true);
  };

  const confirmClearAll = async () => {
    try {
      await notificationService.clearAllNotifications();
      setShowConfirmClear(false);
    } catch (error) {
      console.error('Error clearing notifications:', error);
      Alert.alert('Error', 'Failed to clear notifications');
    }
  };

  const handleMarkAsRead = async (notificationId) => {
    try {
      console.log('🔍 Attempting to mark notification as read:', notificationId);
      console.log('🔍 Notification service:', notificationService);
      console.log('🔍 Mark as read method:', typeof notificationService.markAsRead);
      
      if (!notificationService || typeof notificationService.markAsRead !== 'function') {
        throw new Error('Notification service or markAsRead method not available');
      }
      
      const result = await notificationService.markAsRead(notificationId);
      console.log('✅ Notification marked as read successfully:', result);
      // The markAsRead method already triggers the notification_read event
    } catch (error) {
      console.error('❌ Error marking notification as read:', error);
      console.error('❌ Error details:', error.message, error.stack);
    }
  };

  const handleNotificationPress = async (notification) => {
    try {
      // Mark as read first
      await handleMarkAsRead(notification.id);
      
      // If it's a smoke detection notification with Google Drive URL, open it
      if (notification.type === 'smoke_detection' && notification.driveFolderUrl) {
        console.log('🔗 Opening Google Drive folder:', notification.driveFolderUrl);
        
        const canOpen = await Linking.canOpenURL(notification.driveFolderUrl);
        if (canOpen) {
          await Linking.openURL(notification.driveFolderUrl);
        } else {
          Alert.alert(
            'Cannot Open Link',
            'Unable to open Google Drive. Please check your browser settings.',
            [{ text: 'OK' }]
          );
        }
      } else if (notification.imageUrl) {
        // If there's a direct image URL, try to open that
        console.log('🔗 Opening image URL:', notification.imageUrl);
        
        const canOpen = await Linking.canOpenURL(notification.imageUrl);
        if (canOpen) {
          await Linking.openURL(notification.imageUrl);
        } else {
          Alert.alert(
            'Cannot Open Link',
            'Unable to open the image. Please check your browser settings.',
            [{ text: 'OK' }]
          );
        }
      } else {
        // Just mark as read if no URL available
        console.log('📱 Notification clicked (no URL available)');
      }
    } catch (error) {
      console.error('Error handling notification press:', error);
      Alert.alert(
        'Error',
        'Failed to open link. Please try again.',
        [{ text: 'OK' }]
      );
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      await notificationService.markAllAsRead();
      // The markAllAsRead method already triggers the all_notifications_read event
    } catch (error) {
      console.error('Error marking all notifications as read:', error);
    }
  };

  

  const handleClearAllData = async () => {
    try {
      await notificationService.clearAllNotifications();
      setNotifications([]);
      Alert.alert('Success', 'All notification data cleared!');
    } catch (error) {
      console.error('Error clearing notifications:', error);
      Alert.alert('Error', 'Failed to clear notifications');
    }
  };

  const getLevelText = (level) => {
    switch (level) {
      case 1: return 'Level 1';
      case 2: return 'Level 2';
      case 3: return 'Level 3';
      default: return 'Level 1';
    }
  };

  const getLevelColor = (level) => {
    switch (level) {
      case 1: return '#FF9500';
      case 2: return '#FF3B30';
      case 3: return '#FF3B30';
      default: return '#FF9500';
    }
  };

  const getSeverityDotColor = (level) => {
    switch (level) {
      case 1: return '#2ECC71'; // Green
      case 2: return '#F39C12'; // Orange
      case 3: return '#E74C3C'; // Red
      default: return '#2ECC71';
    }
  };

  const getSeverityName = (level) => {
    switch (level) {
      case 1: return 'Green';
      case 2: return 'Orange';
      case 3: return 'Red';
      default: return 'Green';
    }
  };

  const getNotificationIcon = (notification) => {
    if (notification.type === 'smoke_detection') {
      return 'flame';
    }
    return 'notifications';
  };

  const getSeverityWord = (level) => {
    switch (level) {
      case 1: return 'Warning';
      case 2: return 'Alert';
      case 3: return 'Danger';
      default: return 'Warning';
    }
  };

  const getLevelColors = (level) => {
    // Background and border per level, plus text colors for contrast
    switch (level) {
      case 1:
        return {
          background: '#008000',
          border: '#C6EBD6',
          title: '#0B1220',
          text: '#1F2A37',
          meta: '#334155',
        };
      case 2:
        return {
          background: '#FFA500',
          border: '#FAD7A0',
          title: '#5C3B00',
          text: '#5C3B00',
          meta: '#7A5C24',
        };
      case 3:
        return {
          background: '#ff0000', 
          border: '#F5B7B1',
          title: '#7A0B0B',
          text: '#7A0B0B',
          meta: '#8B2B2B',
        };
      default:
        return {
          background: '#FFFFFF',
          border: '#E8ECF1',
          title: '#0B1220',
          text: '#3C4758',
          meta: '#7A8699',
        };
    }
  };

  const toggleSelect = (id) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const renderNotification = (notification) => {
    const levelColors = getLevelColors(notification.level);
    const isUnread = !notification.read;
    const isSelected = selectedIds.has(notification.id);
    
    return (
      <TouchableOpacity 
        style={[styles.notificationItem, selectionMode && isSelected && styles.selectedItem]}
        onPress={() => selectionMode ? toggleSelect(notification.id) : handleNotificationPress(notification)}
        onLongPress={() => { setSelectionMode(true); toggleSelect(notification.id); }}
        activeOpacity={0.7}
      >
        <View style={[ 
          styles.card,
          { backgroundColor: levelColors.background }
        ]}>
          {Boolean(selectionMode) && (
            <View style={styles.checkboxWrap}>
              <Ionicons name={isSelected ? 'checkbox' : 'square-outline'} size={18} color="#FFFFFF" />
            </View>
          )}
          <View style={styles.cardHeaderRow}>
            <View style={styles.titleRow}>
              <Text style={[styles.cardTitle, { color: '#FFFFFF' }]}>
                {notification.title}
              </Text>
            </View>
            <View style={styles.timeContainer}>
              <Text style={[styles.cardTime, { color: '#FFFFFF' }]}>
                {formatTime(notification.timestamp)}
              </Text>
            </View>
          </View>
          <Text style={[styles.cardMessage, { color: '#FFFFFF' }]}>
            {notification.message}
          </Text>

          {Boolean(notification.confidenceLevel) && (
            <View style={styles.confidenceRow}>
              <Text style={[styles.confidenceText, { color: '#FFFFFF' }]}>
                Confidence: {(notification.confidenceLevel * 100).toFixed(1)}%
              </Text>
            </View>
          )}
          {Boolean(notification.driveFolderUrl || notification.imageUrl) && (
            <View style={styles.clickableIndicator}>
              <Ionicons name="open-outline" size={12} color="#FFFFFF" />
              <Text style={[styles.clickableText, { color: '#FFFFFF' }]}>
                Tap to view in Google Drive
              </Text>
            </View>
          )}
        </View>
        <View style={styles.separatorBar} />
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <BlurView intensity={80} tint="dark" style={styles.headerBlur}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Notifications</Text>
          <View style={styles.headerButtons}>
            {selectionMode ? (
              <>
                <TouchableOpacity 
                  onPress={async () => {
                    try {
                      await notificationService.deleteNotifications(Array.from(selectedIds));
                    } catch (e) {
                      Alert.alert('Error', 'Failed to delete selected');
                    }
                  }}
                  style={styles.clearAllButton}
                >
                  <Ionicons name="trash-outline" size={20} color="#FF3B30" />
                </TouchableOpacity>
                <TouchableOpacity 
                  onPress={() => { setSelectionMode(false); setSelectedIds(new Set()); }}
                  style={styles.clearAllButton}
                >
                </TouchableOpacity>
              </>
            ) : (
              <>
              <TouchableOpacity onPress={handleClearAll} style={[styles.clearAllButton, filteredNotifications.length === 0 && styles.disabledIconButton]} disabled={filteredNotifications.length === 0}>
              <Ionicons name="trash-outline" size={20} color={filteredNotifications.length === 0 ? '#9AA5B1' : '#FF3B30'} />
            </TouchableOpacity>
              </>
            )}
            <TouchableOpacity onPress={onClose} style={styles.closeButton}>
              <Ionicons name="close" size={24} color="#fff" />
            </TouchableOpacity>
          </View>
        </View>
      </BlurView>

      <ScrollView 
        style={styles.content} 
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
      >

        {filteredNotifications.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="notifications-off-outline" size={40} color="#9AA5B1" />
            <Text style={styles.emptyTitle}>No notifications</Text>
            <Text style={styles.emptySubtitle}>You're all caught up for now.</Text>
          </View>
        ) : (
          <View style={styles.notificationsList}>
            {filteredNotifications.map((notification) => (
              <View key={notification.id}>
                {renderNotification(notification)}
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      {/* Confirm Clear All Modal */}
      <Modal
        visible={showConfirmClear}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowConfirmClear(false)}
      >
        <BlurView intensity={50} tint="dark" style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={styles.modalIcon}>
                <Ionicons name="trash-outline" size={20} color="#FF3B30" />
              </View>
              <Text style={styles.modalTitle}>Clear All Notifications</Text>
            </View>
            <Text style={styles.modalMessage}>
              Are you sure you want to clear all notifications?
            </Text>
            <View style={styles.modalActions}>
              <TouchableOpacity
                onPress={() => setShowConfirmClear(false)}
                style={styles.modalButton}
                activeOpacity={0.8}
              >
                <Text style={styles.modalButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={confirmClearAll}
                style={[styles.modalButton, styles.modalDestructive]}
                activeOpacity={0.8}
              >
                <Text style={[styles.modalButtonText, styles.modalDestructiveText]}>Clear All</Text>
              </TouchableOpacity>
            </View>
          </View>
        </BlurView>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0B1220',
  },
  headerBlur: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 70,
    zIndex: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    paddingTop: 0,
    backgroundColor: 'transparent',
    width: '100%',
    height: 90,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
    top: -3,
  },
  headerButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  closeButton: {
    padding: 8,
  },
  clearAllButton: {
    padding: 8,
  },

  // removed markReadButton and clearDataButton styles
  clearAllTextButton: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    marginRight: 6,
  },
  clearAllText: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  disabledButton: {
    opacity: 0.6,
  },
  disabledIconButton: {
    opacity: 0.6,
  },
  disabledText: {
    color: '#9AA5B1',
  },
  content: {
    flex: 1,
    padding: 20,
    paddingTop: 120,
  },
  contentContainer: {
    paddingBottom: 100,
  },
  statsContainer: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statNumber: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#007AFF',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
    color: '#9AA5B1',
    fontWeight: '500',
  },
  notificationsList: {
    gap: 0,
  },
  notificationItem: {
    marginVertical: 4,
  },
  selectedItem: {
    opacity: 0.85,
  },
  checkboxWrap: {
    position: 'absolute',
    top: 100,
    left: 270,
    zIndex: 2,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    gap: 8,
  },
  emptyTitle: {
    color: '#E6E9EF',
    fontWeight: '700',
    fontSize: 16,
  },
  emptySubtitle: {
    color: '#9AA5B1',
    fontSize: 13,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    borderWidth: 0,
    shadowColor: '#09101D',
    shadowOpacity: 0.07,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  cardTitle: {
    flex: 1,
    fontSize: 14 * SCALE,
    fontWeight: '700',
    color: '#0B1220',
    paddingRight: 10,
  },
  timeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cardTime: {
    fontSize: 12 * SCALE,
    fontWeight: '600',
    color: '#7A8699',
  },
  recentIndicator: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#FFD700',
    shadowColor: '#FFD700',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 4,
    elevation: 4,
  },
  cardMessage: {
    fontSize: 13 * SCALE,
    color: '#3C4758',
    lineHeight: 18 * SCALE,
    marginBottom: 10,
  },
  cardMessageEmphasis: {
    fontWeight: '700',
    color: '#0B1220',
  },
  cardFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  severityContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  severityDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  severityText: {
    fontSize: 12 * SCALE,
    fontWeight: '600',
    color: '#0B1220',
  },
  separatorBar: {
    height: 6,
    backgroundColor: '#0B1220',
    borderRadius: 6,
    marginVertical: 4,
  },
  // Confirmation modal styles
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    backgroundColor: '#001229',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    padding: 16,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  modalIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,59,48,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#E6E9EF',
    backgroundColor: 'blur(10px)',
  },
  modalMessage: {
    fontSize: 14,
    color: '#9AA5B1',
    lineHeight: 20,
    marginBottom: 16,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
  },
  modalButton: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  modalButtonText: {
    color: '#E6E9EF',
    fontWeight: '600',
  },
  modalDestructive: {
    backgroundColor: 'rgba(255,59,48,0.15)',
    borderColor: 'rgba(255,59,48,0.3)',
  },
  modalDestructiveText: {
    color: '#FF3B30',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  notificationIcon: {
    marginRight: 8,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FFD700',
    marginLeft: 8,
  },
  unreadCard: {
    borderLeftWidth: 4,
    borderLeftColor: '#FFD700',
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  locationText: {
    fontSize: 12 * SCALE,
    marginLeft: 4,
    opacity: 0.8,
  },
  confidenceRow: {
    marginTop: 4,
  },
  confidenceText: {
    fontSize: 11 * SCALE,
    opacity: 0.7,
    fontStyle: 'italic',
  },
  clickableIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.2)',
  },
  clickableText: {
    fontSize: 10 * SCALE,
    marginLeft: 4,
    opacity: 0.8,
    fontStyle: 'italic',
  },
});

export default NotificationsScreen;
