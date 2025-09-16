// Direct Google Sheets integration using API key and existing spreadsheet
import fetch from 'node-fetch';

class DirectSheetsDB {
  constructor(apiKey, spreadsheetId, driveApiKey = null) {
    this.apiKey = apiKey;
    this.spreadsheetId = spreadsheetId;
    this.driveApiKey = driveApiKey || apiKey;
    this.baseUrl = 'https://sheets.googleapis.com/v4/spreadsheets';
    this.driveUrl = 'https://www.googleapis.com/drive/v3/files';
  }

  async setupSmokeDetectionHeaders() {
    try {
      console.log('📋 Setting up smoke detection headers...');
      
      // First, let's check if the sheet already has headers
      const existingData = await this.getSheetData('A1:I1');
      
      if (existingData.length === 0) {
        // Add headers if sheet is empty
        const headers = [
          'Detection ID',
          'Timestamp', 
          'Camera ID',
          'Location',
          'Image Filename',
          'Drive File ID',
          'Drive Image URL',
          'Confidence Level',
          'Status'
        ];
        
        console.log('✅ Headers would be added (API key can only read)');
        console.log('📝 Please manually add these headers to row 1:', headers.join(' | '));
        return headers;
      } else {
        console.log('✅ Sheet already has headers:', existingData[0]);
        return existingData[0];
      }
    } catch (error) {
      console.error('❌ Error setting up headers:', error.message);
      return [];
    }
  }

  async getSheetData(range = 'A:I') {
    try {
      const url = `${this.baseUrl}/${this.spreadsheetId}/values/${range}?key=${this.apiKey}`;
      const response = await fetch(url);
      const data = await response.json();
      
      if (data.error) {
        throw new Error(data.error.message);
      }
      
      return data.values || [];
    } catch (error) {
      console.error('❌ Error reading sheet:', error.message);
      return [];
    }
  }

  async logSmokeDetection(detection) {
    try {
      console.log('🔥 Logging smoke detection...');
      console.log('📊 Spreadsheet URL: https://docs.google.com/spreadsheets/d/' + this.spreadsheetId);
      
      // Since API key can't write, we'll log the data that should be added
      const rowData = [
        detection.detectionId,
        detection.timestamp,
        detection.cameraId,
        detection.location,
        detection.filename || 'no_image.jpg',
        detection.driveFileId || '',
        detection.imageUrl || '',
        detection.confidenceLevel?.toString() || '0',
        'detected'
      ];
      
      console.log('📝 Data to add to spreadsheet:');
      console.log('   Row:', rowData.join(' | '));
      console.log('   ✅ Please manually add this row to your sheet, or');
      console.log('   🔧 Set up Service Account for automatic writing');
      
      // Store in memory for retrieval
      if (!global.directSmokeDetections) {
        global.directSmokeDetections = [];
      }
      
      global.directSmokeDetections.push({
        ...detection,
        rowData: rowData,
        sheetUrl: `https://docs.google.com/spreadsheets/d/${this.spreadsheetId}`
      });
      
      return true;
    } catch (error) {
      console.error('❌ Error logging detection:', error);
      return false;
    }
  }

  async getRecentDetections(limit = 10) {
    try {
      // Try to read from actual sheet first
      const sheetData = await this.getSheetData('A2:I1000'); // Skip header row
      
      if (sheetData.length > 0) {
        console.log(`📊 Read ${sheetData.length} detections from Google Sheets`);
        
        const detections = sheetData.slice(-limit).reverse().map(row => ({
          detection_id: row[0] || '',
          timestamp: row[1] || '',
          camera_id: row[2] || '',
          location: row[3] || '',
          image_filename: row[4] || '',
          drive_file_id: row[5] || '',
          drive_image_url: row[6] || '',
          confidence_level: parseFloat(row[7]) || 0,
          status: row[8] || 'unknown'
        }));
        
        return detections;
      }
      
      // Fallback to memory if sheet is empty
      if (!global.directSmokeDetections) {
        global.directSmokeDetections = [];
      }
      
      return global.directSmokeDetections.slice(-limit).reverse();
      
    } catch (error) {
      console.error('❌ Error getting detections:', error);
      
      // Return memory data as fallback
      if (!global.directSmokeDetections) {
        global.directSmokeDetections = [];
      }
      return global.directSmokeDetections.slice(-limit).reverse();
    }
  }

  async getStats() {
    try {
      const detections = await this.getRecentDetections(1000); // Get all
      const today = new Date().toISOString().split('T')[0];
      
      const todayDetections = detections.filter(d => 
        d.timestamp && d.timestamp.startsWith(today)
      );

      return {
        total: detections.length,
        today: todayDetections.length,
        mode: 'direct_sheets',
        spreadsheet_id: this.spreadsheetId,
        spreadsheet_url: `https://docs.google.com/spreadsheets/d/${this.spreadsheetId}`,
        drive_folder_id: this.driveApiKey ? this.driveApiKey : null,
        message: 'Reading from your actual Google Sheet!'
      };
    } catch (error) {
      console.error('❌ Error getting stats:', error);
      return { 
        total: 0, 
        today: 0, 
        mode: 'direct_sheets_error',
        error: error.message 
      };
    }
  }

  async getSpreadsheetInfo() {
    try {
      const url = `${this.baseUrl}/${this.spreadsheetId}?key=${this.apiKey}`;
      const response = await fetch(url);
      const data = await response.json();
      
      if (data.error) {
        throw new Error(data.error.message);
      }
      
      return {
        title: data.properties?.title || 'Unknown',
        sheets: data.sheets?.map(s => s.properties.title) || [],
        url: `https://docs.google.com/spreadsheets/d/${this.spreadsheetId}`
      };
    } catch (error) {
      console.error('❌ Error getting spreadsheet info:', error);
      return null;
    }
  }
}

export { DirectSheetsDB };
