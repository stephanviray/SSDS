// Test script for real-time smoke detection notifications
// Run this to test the notification system

import notificationService from './services/NotificationService.js';

async function testNotifications() {
  console.log('🧪 Testing Real-Time Smoke Detection Notifications...\n');

  try {
    // Initialize notification service
    await notificationService.initialize();
    console.log('✅ Notification service initialized\n');

    // Test different notification levels
    const testCases = [
      {
        cameraId: 'camera_001',
        location: 'Living Room',
        confidenceLevel: 0.3,
        description: 'Light smoke detection'
      },
      {
        cameraId: 'camera_002', 
        location: 'Kitchen',
        confidenceLevel: 0.7,
        description: 'Moderate smoke detection'
      },
      {
        cameraId: 'camera_003',
        location: 'Office',
        confidenceLevel: 0.95,
        description: 'Severe smoke detection'
      }
    ];

    console.log('📱 Sending test notifications...\n');

    for (let i = 0; i < testCases.length; i++) {
      const testCase = testCases[i];
      console.log(`Test ${i + 1}: ${testCase.description}`);
      
      const notification = await notificationService.addSmokeNotification({
        cameraId: testCase.cameraId,
        location: testCase.location,
        confidenceLevel: testCase.confidenceLevel,
        detectionId: `test_${Date.now()}_${i}`
      });

      if (notification) {
        console.log(`  ✅ ${notification.title} - ${notification.location}`);
        console.log(`  📊 Confidence: ${(notification.confidenceLevel * 100).toFixed(1)}%`);
        console.log(`  🕒 Time: ${notification.time}\n`);
      } else {
        console.log(`  ❌ Failed to create notification\n`);
      }

      // Wait 2 seconds between notifications
      await new Promise(resolve => setTimeout(resolve, 2000));
    }

    // Show statistics
    const stats = notificationService.getStats();
    console.log('📊 Notification Statistics:');
    console.log(`  Total notifications: ${stats.total}`);
    console.log(`  Unread notifications: ${stats.unread}`);
    console.log(`  Today's notifications: ${stats.today}`);

    console.log('\n🎉 Test completed successfully!');
    console.log('Check your app to see the notifications in the notification screen.');

  } catch (error) {
    console.error('❌ Test failed:', error);
  }
}

// Run the test
testNotifications();
