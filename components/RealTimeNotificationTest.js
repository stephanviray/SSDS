import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import notificationService from '../services/NotificationService';

const RealTimeNotificationTest = () => {
  const [currentTime, setCurrentTime] = useState(new Date());
  const [notifications, setNotifications] = useState([]);

  // Update time every second for real-time display
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  // Load notifications
  useEffect(() => {
    const loadNotifications = () => {
      const loadedNotifications = notificationService.getNotifications();
      setNotifications(loadedNotifications);
    };

    loadNotifications();

    // Set up real-time listener
    const handleNewNotification = (notification) => {
      setNotifications(prev => [notification, ...prev]);
    };

    notificationService.addListener('new_notification', handleNewNotification);

    return () => {
      notificationService.removeListener('new_notification', handleNewNotification);
    };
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

  // Test function to add a notification
  const addTestNotification = () => {
    notificationService.addSmokeNotification({
      cameraId: 'test_camera',
      location: 'Test Location',
      confidenceLevel: 0.85,
      source: 'test'
    });
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Real-Time Notification Test</Text>
      <Text style={styles.subtitle}>
        Current Time: {currentTime.toLocaleTimeString()}
      </Text>
      
      <TouchableOpacity style={styles.button} onPress={addTestNotification}>
        <Text style={styles.buttonText}>Add Test Notification</Text>
      </TouchableOpacity>

      <View style={styles.notificationsContainer}>
        <Text style={styles.sectionTitle}>Notifications ({notifications.length})</Text>
        {notifications.slice(0, 5).map((notification, index) => (
          <View key={notification.id} style={styles.notificationItem}>
            <Text style={styles.notificationTitle}>{notification.title}</Text>
            <Text style={styles.notificationMessage}>{notification.message}</Text>
            <Text style={styles.notificationTime}>
              {formatTime(notification.timestamp)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
    backgroundColor: '#f5f5f5',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 10,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 16,
    color: '#666',
    marginBottom: 20,
    textAlign: 'center',
  },
  button: {
    backgroundColor: '#007AFF',
    padding: 15,
    borderRadius: 8,
    marginBottom: 20,
  },
  buttonText: {
    color: 'white',
    textAlign: 'center',
    fontWeight: 'bold',
    fontSize: 16,
  },
  notificationsContainer: {
    flex: 1,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 15,
  },
  notificationItem: {
    backgroundColor: 'white',
    padding: 15,
    borderRadius: 8,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  notificationTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 5,
  },
  notificationMessage: {
    fontSize: 14,
    color: '#666',
    marginBottom: 5,
  },
  notificationTime: {
    fontSize: 12,
    color: '#999',
    fontStyle: 'italic',
  },
});

export default RealTimeNotificationTest;
