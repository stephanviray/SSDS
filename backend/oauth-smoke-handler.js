// Minimal stub for OAuthSmokeHandler to allow the server to start.
// Replace with real implementation if you plan to use OAuth mode.

export class OAuthSmokeHandler {
  constructor() {}

  async loadExistingTokens() {
    return false;
  }

  async initializeWithAuthCode(_code) {
    return false;
  }

  async handleSmokeDetection(body) {
    return {
      success: true,
      detectionId: `oauth_stub_${Date.now()}`,
      timestamp: new Date().toISOString(),
      imageUrl: body?.imageUrl || null,
      notificationData: body || {},
    };
  }

  async getRecentDetections(limit = 10) {
    return [];
  }

  async getStats() {
    return { detections: 0 };
  }

  async simulateDetection() {
    return {
      success: true,
      detectionId: `oauth_stub_test_${Date.now()}`,
      timestamp: new Date().toISOString(),
      imageUrl: 'simulated_image_data',
      notificationData: { test: true },
    };
  }
}

export default OAuthSmokeHandler;


