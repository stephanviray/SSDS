import notificationService from './NotificationService';

class TestNotificationService {
  constructor() {
    this.testInterval = null;
    this.isRunning = false;
  }

  // Start sending test notifications every 30 seconds
  startTestNotifications() {
    if (this.isRunning) {
      console.log('⚠️ Test notifications already running');
      return;
    }

    this.isRunning = true;
    console.log('🧪 Starting test notifications...');

    this.testInterval = setInterval(async () => {
      await this.sendTestNotification();
    }, 30000); // Every 30 seconds

    // Send first notification immediately
    setTimeout(() => {
      this.sendTestNotification();
    }, 2000);
  }

  // Stop test notifications
  stopTestNotifications() {
    if (this.testInterval) {
      clearInterval(this.testInterval);
      this.testInterval = null;
      this.isRunning = false;
      console.log('🛑 Test notifications stopped');
    }
  }

  // Send a single test notification
  async sendTestNotification() {
    try {
      const testLevels = [1, 2, 3];
      const testLocations = [
        'Living Room',
        'Kitchen',
        'Office',
        'Bedroom',
        'Garage',
        'Basement'
      ];
      
      const level = testLevels[Math.floor(Math.random() * testLevels.length)];
      const location = testLocations[Math.floor(Math.random() * testLocations.length)];
      const confidenceLevel = 0.5 + (Math.random() * 0.4); // 0.5 to 0.9

      const notification = await notificationService.addSmokeNotification({
        cameraId: 'test_camera_' + Math.floor(Math.random() * 5),
        location: location,
        confidenceLevel: confidenceLevel,
        detectionId: 'test_' + Date.now()
      });

      if (notification) {
        console.log(`🧪 Test notification sent: ${notification.title} - ${location}`);
      }
    } catch (error) {
      console.error('❌ Error sending test notification:', error);
    }
  }

  // Send a high-priority test notification
  async sendHighPriorityTest() {
    try {
      const notification = await notificationService.addSmokeNotification({
        cameraId: 'test_camera_urgent',
        location: 'Kitchen',
        confidenceLevel: 0.95,
        detectionId: 'urgent_test_' + Date.now()
      });

      if (notification) {
        console.log(`🚨 High-priority test notification sent: ${notification.title}`);
      }
    } catch (error) {
      console.error('❌ Error sending high-priority test notification:', error);
    }
  }

  // Get test status
  getStatus() {
    return {
      isRunning: this.isRunning,
      hasInterval: !!this.testInterval
    };
  }
}

// Create singleton instance
const testNotificationService = new TestNotificationService();

export default testNotificationService;
