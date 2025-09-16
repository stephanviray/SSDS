// Smoke detection handler using OAuth2 tokens
import { GoogleOAuthService } from './google-oauth.js';
import { v4 as uuidv4 } from 'uuid';

class OAuthSmokeHandler {
  constructor() {
    this.oauthService = new GoogleOAuthService();
    this.initialized = false;
    this.folderId = null;
    this.spreadsheetId = null; // You can set this to an existing spreadsheet ID
  }

  async initializeWithAuthCode(authCode) {
    try {
      console.log('🔥 Initializing OAuth Smoke Handler...');
      
      const success = await this.oauthService.initializeWithAuthCode(authCode);
      if (success) {
        // Save tokens for future use
        await this.oauthService.saveTokens();
        
        // Create or find smoke detection folder
        this.folderId = await this.oauthService.createSmokeDetectionFolder();
        
        this.initialized = true;
        console.log('✅ OAuth Smoke Handler initialized!');
        return true;
      }
      return false;
    } catch (error) {
      console.error('❌ OAuth initialization failed:', error);
      return false;
    }
  }

  async loadExistingTokens() {
    try {
      const success = await this.oauthService.loadTokens();
      if (success) {
        this.initialized = true;
        console.log('✅ OAuth Smoke Handler loaded from saved tokens!');
        return true;
      }
      return false;
    } catch (error) {
      console.error('❌ Failed to load existing tokens:', error);
      return false;
    }
  }

  async handleSmokeDetection(data) {
    try {
      if (!this.initialized) {
        throw new Error('OAuth service not initialized');
      }

      const { cameraId, location, imageData, filename, confidenceLevel } = data;
      const detectionId = uuidv4();
      const timestamp = new Date().toISOString();

      console.log('🔥 Processing smoke detection with OAuth...');

      let driveResult = null;
      
      // Upload image to Google Drive if provided
      if (imageData) {
        // Convert base64 to buffer
        const base64Data = imageData.replace(/^data:image\/[a-z]+;base64,/, '');
        const imageBuffer = Buffer.from(base64Data, 'base64');
        
        const finalFilename = filename || `smoke_detection_${Date.now()}.jpg`;
        
        driveResult = await this.oauthService.uploadImageToDrive(
          imageBuffer, 
          finalFilename, 
          this.folderId
        );
      }

      // Prepare detection record
      const detection = {
        detectionId,
        timestamp,
        cameraId: cameraId || 'unknown',
        location: location || 'unknown',
        imageUrl: driveResult?.webViewLink || '',
        driveFileId: driveResult?.fileId || '',
        confidenceLevel: confidenceLevel || 0.0,
        filename: driveResult?.name || filename || ''
      };

      // If you have a spreadsheet ID, save to Google Sheets
      if (this.spreadsheetId) {
        const sheetData = [
          detection.detectionId,
          detection.timestamp,
          detection.cameraId,
          detection.location,
          detection.filename,
          detection.driveFileId,
          detection.imageUrl,
          detection.confidenceLevel.toString(),
          'detected'
        ];

        await this.oauthService.appendToSheet(
          this.spreadsheetId, 
          'A:I', 
          sheetData
        );
      }

      // Store in memory for retrieval
      if (!global.oauthSmokeDetections) {
        global.oauthSmokeDetections = [];
      }
      global.oauthSmokeDetections.push(detection);

      console.log('✅ Smoke detection processed successfully!');
      console.log(`📁 Drive file: ${detection.imageUrl}`);

      return {
        success: true,
        ...detection,
        mode: 'oauth'
      };

    } catch (error) {
      console.error('❌ OAuth smoke detection failed:', error);
      return {
        success: false,
        error: error.message,
        mode: 'oauth'
      };
    }
  }

  async getRecentDetections(limit = 10) {
    if (!global.oauthSmokeDetections) {
      global.oauthSmokeDetections = [];
    }
    
    return global.oauthSmokeDetections
      .slice(-limit)
      .reverse();
  }

  async getStats() {
    if (!global.oauthSmokeDetections) {
      global.oauthSmokeDetections = [];
    }
    
    const today = new Date().toISOString().split('T')[0];
    const todayDetections = global.oauthSmokeDetections.filter(d => 
      d.timestamp.startsWith(today)
    );

    return {
      total: global.oauthSmokeDetections.length,
      today: todayDetections.length,
      mode: 'oauth',
      drive_folder_id: this.folderId,
      spreadsheet_id: this.spreadsheetId
    };
  }

  async simulateDetection() {
    // Create a simple test image (1x1 red pixel JPEG)
    const testImageBase64 = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAhEAACAQMDBQAAAAAAAAAAAAABAgMABAUGIWGRkbHB0f/EABUBAQEAAAAAAAAAAAAAAAAAAAMF/8QAGhEAAgIDAAAAAAAAAAAAAAAAAAECEgMRkf/aAAwDAQACEQMRAD8AltJagyeH0AthI5xdrLcNM91BF5pX2HaH9bcfaSXWGaRmknyuwjzPvvGPSNvlhz/Hh/2B5A=';

    return await this.handleSmokeDetection({
      cameraId: 'test_oauth_camera',
      location: 'OAuth Test Location',
      imageData: testImageBase64,
      filename: `oauth_test_${Date.now()}.jpg`,
      confidenceLevel: 0.98
    });
  }
}

export { OAuthSmokeHandler };
