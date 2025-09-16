// Simple implementation using your API key
class SimpleSmokeSheetsDB {
  constructor(apiKey, spreadsheetId) {
    this.apiKey = apiKey;
    this.spreadsheetId = spreadsheetId;
    this.baseUrl = 'https://sheets.googleapis.com/v4/spreadsheets';
  }

  async logSmokeDetection(detection) {
    // For now, just log to console since API key can't write
    // We'll use Service Account for actual writing
    console.log('🔥 Smoke Detection Log:');
    console.log('Detection ID:', detection.detectionId);
    console.log('Timestamp:', detection.timestamp);
    console.log('Camera ID:', detection.cameraId);
    console.log('Location:', detection.location);
    console.log('Image URL:', detection.imageUrl);
    console.log('Confidence:', detection.confidenceLevel);
    console.log('---');
    
    // Store in memory for now
    if (!global.smokeDetections) {
      global.smokeDetections = [];
    }
    
    global.smokeDetections.push({
      detection_id: detection.detectionId,
      timestamp: detection.timestamp,
      camera_id: detection.cameraId,
      location: detection.location,
      image_url: detection.imageUrl,
      confidence_level: detection.confidenceLevel,
      status: 'detected'
    });
    
    return true;
  }

  async getRecentDetections(limit = 10) {
    if (!global.smokeDetections) {
      global.smokeDetections = [];
    }
    
    return global.smokeDetections
      .slice(-limit)
      .reverse();
  }

  async getStats() {
    if (!global.smokeDetections) {
      global.smokeDetections = [];
    }
    
    const today = new Date().toISOString().split('T')[0];
    const todayDetections = global.smokeDetections.filter(d => 
      d.timestamp.startsWith(today)
    );

    return {
      total: global.smokeDetections.length,
      today: todayDetections.length,
      api_key_mode: true,
      message: 'Using API key - data stored in memory only'
    };
  }
}

export { SimpleSmokeSheetsDB };
