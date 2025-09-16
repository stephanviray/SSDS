import { GoogleSheetsDB } from './google-database.js';
import { GoogleDriveStorage } from './google-drive.js';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import { 
  SMOKE_DETECTION_CONFIG, 
  generateSmokeDetectionFilename, 
  generateSmokeDetectionMetadata 
} from '../config/smokeDetectionConfig.js';

class SmokeDetectionService {
  constructor() {
    this.googleDB = new GoogleSheetsDB('Smoke_Detection_Database');
    this.googleDrive = new GoogleDriveStorage(SMOKE_DETECTION_CONFIG.FOLDER_NAME);
    this.initialized = false;
    this.lastDetectionTimes = new Map(); // Track last detection time per camera
  }

  async initialize() {
    try {
      console.log('🔥 Initializing Smoke Detection Service...');
      
      const dbInit = await this.googleDB.initialize();
      const driveInit = await this.googleDrive.initialize();
      
      if (dbInit && driveInit) {
        await this.setupSmokeDetectionSheet();
        this.initialized = true;
        console.log('✅ Smoke Detection Service initialized!');
        return true;
      }
      return false;
    } catch (error) {
      console.error('❌ Failed to initialize Smoke Detection Service:', error);
      return false;
    }
  }

  async setupSmokeDetectionSheet() {
    // Create simple smoke detection sheet if it doesn't exist
    try {
      let sheet = this.googleDB.doc.sheetsByTitle['smoke_detections'];
      
      if (!sheet) {
        sheet = await this.googleDB.doc.addSheet({ 
          title: 'smoke_detections',
          headerValues: [
            'detection_id',
            'timestamp',
            'date',
            'time', 
            'camera_id',
            'location',
            'image_filename',
            'drive_file_id',
            'drive_image_url',
            'confidence_level',
            'detection_type',
            'weather_conditions',
            'temperature',
            'humidity',
            'status'
          ]
        });
        console.log('✅ Created smoke_detections worksheet');
      }
      
      this.googleDB.sheets['smoke_detections'] = sheet;
    } catch (error) {
      console.error('Error setting up smoke detection sheet:', error);
    }
  }

  async saveDetection({ 
    cameraId = 'unknown', 
    location = 'unknown',
    imageBuffer, 
    filename,
    confidenceLevel = 0.0 
  }) {
    try {
      if (!this.initialized) {
        throw new Error('Service not initialized');
      }

      // Check cooldown period to prevent spam
      const now = Date.now();
      const lastDetection = this.lastDetectionTimes.get(cameraId);
      if (lastDetection && (now - lastDetection) < SMOKE_DETECTION_CONFIG.DETECTION_SETTINGS.COOLDOWN_PERIOD) {
        console.log(`⏰ Skipping detection for ${cameraId} - cooldown period active`);
        return {
          success: false,
          error: 'Cooldown period active',
          skipped: true
        };
      }

      // Check minimum confidence
      if (confidenceLevel < SMOKE_DETECTION_CONFIG.DETECTION_SETTINGS.MIN_CONFIDENCE) {
        console.log(`⚠️ Confidence too low: ${confidenceLevel} < ${SMOKE_DETECTION_CONFIG.DETECTION_SETTINGS.MIN_CONFIDENCE}`);
        return {
          success: false,
          error: 'Confidence level too low',
          confidence: confidenceLevel
        };
      }

      const detectionId = uuidv4();
      const timestamp = new Date();
      
      // Generate enhanced filename with timestamp and location
      const enhancedFilename = generateSmokeDetectionFilename({
        cameraId,
        location,
        confidenceLevel,
        timestamp
      });
      
      // Generate detailed metadata
      const metadata = generateSmokeDetectionMetadata({
        detectionId,
        cameraId,
        location,
        confidenceLevel,
        timestamp
      });
      
      console.log(`🔥 Smoke detected! Saving image: ${enhancedFilename}`);
      console.log(`📊 Detection details:`, {
        camera: cameraId,
        location: location,
        confidence: `${Math.round(confidenceLevel * 100)}%`,
        timestamp: timestamp.toISOString()
      });

      // Update last detection time
      this.lastDetectionTimes.set(cameraId, now);

      // Upload image to Google Drive with enhanced metadata
      const driveFileId = await this.googleDrive.uploadFromBuffer(
        imageBuffer,
        enhancedFilename,
        'image/jpeg',
        'smoke_detections',
        metadata
      );

      if (!driveFileId) {
        throw new Error('Failed to upload image to Google Drive');
      }

      // Get shareable link
      const fileInfo = await this.googleDrive.getFileInfo(driveFileId);
      const imageUrl = fileInfo?.webViewLink || '';

      // Save detection record to Google Sheets with enhanced data
      const detectionData = {
        detection_id: detectionId,
        timestamp: metadata.timestamp,
        date: metadata.date,
        time: metadata.time,
        camera_id: cameraId,
        location: location,
        image_filename: enhancedFilename,
        drive_file_id: driveFileId,
        drive_image_url: imageUrl,
        confidence_level: metadata.confidence_level,
        detection_type: metadata.detection_type,
        weather_conditions: metadata.weather_conditions,
        temperature: metadata.temperature,
        humidity: metadata.humidity,
        status: 'detected'
      };

      await this.googleDB.sheets.smoke_detections.addRow(detectionData);

      console.log('✅ Smoke detection saved successfully!');
      console.log(`📊 Google Sheets: Detection ID ${detectionId}`);
      console.log(`📁 Google Drive: ${imageUrl}`);

      return {
        success: true,
        detectionId,
        driveFileId,
        imageUrl,
        timestamp
      };

    } catch (error) {
      console.error('❌ Failed to save smoke detection:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  async getRecentDetections(limit = 10) {
    try {
      if (!this.initialized) {
        throw new Error('Service not initialized');
      }

      const rows = await this.googleDB.sheets.smoke_detections.getRows();
      
      // Get recent detections (reverse order to get newest first)
      const detections = rows
        .slice(-limit)
        .reverse()
        .map(row => ({
          detection_id: row.get('detection_id'),
          timestamp: row.get('timestamp'),
          camera_id: row.get('camera_id'),
          location: row.get('location'),
          image_filename: row.get('image_filename'),
          drive_image_url: row.get('drive_image_url'),
          confidence_level: parseFloat(row.get('confidence_level')),
          status: row.get('status')
        }));

      return detections;
    } catch (error) {
      console.error('Failed to get recent detections:', error);
      return [];
    }
  }

  async getDetectionStats() {
    try {
      if (!this.initialized) {
        return { total: 0, today: 0 };
      }

      const rows = await this.googleDB.sheets.smoke_detections.getRows();
      const today = new Date().toISOString().split('T')[0];
      
      const todayDetections = rows.filter(row => 
        row.get('timestamp').startsWith(today)
      );

      return {
        total: rows.length,
        today: todayDetections.length,
        spreadsheet_url: this.googleDB.doc.spreadsheetUrl
      };
    } catch (error) {
      console.error('Failed to get detection stats:', error);
      return { total: 0, today: 0 };
    }
  }
}

export { SmokeDetectionService };
