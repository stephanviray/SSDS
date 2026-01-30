import { registerRootComponent } from 'expo';
import * as Notifications from 'expo-notifications';
import App from './App';

// FCM removed - using Expo notifications only

// Configure how notifications are handled when the app is in the background
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

// Background notification handler for real-time processing
Notifications.addNotificationReceivedListener(notification => {
  console.log('📱 Background notification received:', notification.request.content.title);
  
  // Process the notification data
  const data = notification.request.content.data;
  if (data && data.type === 'smoke_detection') {
    console.log('🚨 Smoke detection notification received in background');
    console.log('📊 Camera:', data.cameraId);
    console.log('📍 Location:', data.location);
    console.log('🎯 Confidence:', data.confidenceLevel);
  }
});

// Handle notification responses (when user taps notification)
Notifications.addNotificationResponseReceivedListener(response => {
  console.log('👆 Notification tapped:', response.notification.request.content.title);
  
  const data = response.notification.request.content.data;
  if (data && data.type === 'smoke_detection') {
    console.log('🚨 Smoke detection notification tapped');
    // You can add navigation logic here if needed
  }
});

console.log('✅ Background notification handlers configured');

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);

