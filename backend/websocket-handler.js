import { SmokeDetectionService } from './smoke-detection.js';

class WebSocketSmokeHandler {
  constructor() {
    this.smokeService = new SmokeDetectionService();
    this.initialized = false;
  }

  async initialize() {
    this.initialized = await this.smokeService.initialize();
    return this.initialized;
  }

  async handleSmokeDetection(data) {
    try {
      console.log('🔥 Received smoke detection from WebSocket');
      
      // Extract image data from WebSocket message
      const { 
        cameraId, 
        location, 
        imageData,  // Base64 encoded image
        filename,
        confidenceLevel = 0.0,
        cameraName,
        cameraLocation,
        detectionTime,
        weatherData
      } = data;

      // Convert base64 to buffer
      let imageBuffer;
      if (imageData) {
        // Remove data:image/jpeg;base64, prefix if present
        const base64Data = imageData.replace(/^data:image\/[a-z]+;base64,/, '');
        imageBuffer = Buffer.from(base64Data, 'base64');
      } else {
        throw new Error('No image data provided');
      }

      // Generate filename if not provided
      const finalFilename = filename || `smoke_detection_${Date.now()}.jpg`;

      // Use enhanced location information
      const enhancedLocation = cameraLocation || location || 'Unknown Location';
      const enhancedCameraId = cameraId || 'websocket_camera';
      
      // Save detection to Google services with enhanced data
      const result = await this.smokeService.saveDetection({
        cameraId: enhancedCameraId,
        location: enhancedLocation,
        imageBuffer,
        filename: finalFilename,
        confidenceLevel,
        cameraName: cameraName || enhancedCameraId,
        weatherData: weatherData || {}
      });

      // If detection was successful, prepare notification data
      if (result.success) {
        result.notificationData = {
          cameraId: cameraId || 'websocket_camera',
          location: location || 'Unknown Location',
          confidenceLevel,
          imageUrl: result.imageUrl,
          detectionId: result.detectionId
        };
      }

      return result;

    } catch (error) {
      console.error('❌ Error handling smoke detection:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  // Simulate smoke detection for testing
  async simulateDetection(testImagePath = null) {
    try {
      let imageBuffer;
      
      if (testImagePath && require('fs').existsSync(testImagePath)) {
        // Use provided test image
        imageBuffer = require('fs').readFileSync(testImagePath);
      } else {
        // Create a simple test image (1x1 pixel red image)
        imageBuffer = Buffer.from([
          0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01,
          0x01, 0x01, 0x00, 0x48, 0x00, 0x48, 0x00, 0x00, 0xFF, 0xDB, 0x00, 0x43,
          0x00, 0x08, 0x06, 0x06, 0x07, 0x06, 0x05, 0x08, 0x07, 0x07, 0x07, 0x09,
          0x09, 0x08, 0x0A, 0x0C, 0x14, 0x0D, 0x0C, 0x0B, 0x0B, 0x0C, 0x19, 0x12,
          0x13, 0x0F, 0x14, 0x1D, 0x1A, 0x1F, 0x1E, 0x1D, 0x1A, 0x1C, 0x1C, 0x20,
          0x24, 0x2E, 0x27, 0x20, 0x22, 0x2C, 0x23, 0x1C, 0x1C, 0x28, 0x37, 0x29,
          0x2C, 0x30, 0x31, 0x34, 0x34, 0x34, 0x1F, 0x27, 0x39, 0x3D, 0x38, 0x32,
          0x3C, 0x2E, 0x33, 0x34, 0x32, 0xFF, 0xC0, 0x00, 0x11, 0x08, 0x00, 0x01,
          0x00, 0x01, 0x01, 0x01, 0x11, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01,
          0xFF, 0xC4, 0x00, 0x14, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
          0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xFF, 0xC4,
          0x00, 0x14, 0x10, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
          0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xFF, 0xDA, 0x00, 0x0C,
          0x03, 0x01, 0x00, 0x02, 0x11, 0x03, 0x11, 0x00, 0x3F, 0x00, 0x00, 0xFF, 0xD9
        ]);
      }

      const result = await this.smokeService.saveDetection({
        cameraId: 'test_camera_001',
        location: 'Test Location - Living Room',
        imageBuffer,
        filename: `test_smoke_detection_${Date.now()}.jpg`,
        confidenceLevel: 0.95
      });

      return result;

    } catch (error) {
      console.error('❌ Error simulating detection:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }
}

export { WebSocketSmokeHandler };
