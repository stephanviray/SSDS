// Configuration for smoke detection and Google Drive integration
export const SMOKE_DETECTION_CONFIG = {
  // Your Google Drive folder ID from the URL
  GOOGLE_DRIVE_FOLDER_ID: '1WWdHeyJnr6DACOV5HkRogJqGPjrjch4q',
  
  // Google Drive folder name for organization
  FOLDER_NAME: 'Smoke_Detection_Images',
  
  // Image settings
  IMAGE_SETTINGS: {
    QUALITY: 90, // JPEG quality (1-100)
    MAX_WIDTH: 1920,
    MAX_HEIGHT: 1080,
    FORMAT: 'jpeg'
  },
  
  // File naming convention
  FILENAME_FORMAT: {
    PREFIX: 'smoke_detection',
    INCLUDE_TIMESTAMP: true,
    INCLUDE_LOCATION: true,
    INCLUDE_CAMERA_ID: true,
    INCLUDE_CONFIDENCE: true
  },
  
  // Detection settings
  DETECTION_SETTINGS: {
    MIN_CONFIDENCE: 0.5,
    COOLDOWN_PERIOD: 30000, // 30 seconds between detections from same camera
    MAX_DETECTIONS_PER_HOUR: 20
  },
  
  // Metadata to include in Google Drive file
  METADATA_FIELDS: [
    'detection_id',
    'timestamp',
    'date',
    'time',
    'camera_id',
    'location',
    'confidence_level',
    'detection_type',
    'weather_conditions',
    'temperature',
    'humidity'
  ]
};

// Helper function to generate filename with timestamp and location
export function generateSmokeDetectionFilename({
  cameraId,
  location,
  confidenceLevel,
  timestamp = new Date()
}) {
  const config = SMOKE_DETECTION_CONFIG.FILENAME_FORMAT;
  const date = timestamp.toISOString().split('T')[0]; // YYYY-MM-DD
  const time = timestamp.toTimeString().split(' ')[0].replace(/:/g, '-'); // HH-MM-SS
  const locationClean = location.replace(/[^a-zA-Z0-9]/g, '_');
  const cameraClean = cameraId.replace(/[^a-zA-Z0-9]/g, '_');
  const confidence = Math.round(confidenceLevel * 100);
  
  let filename = config.PREFIX;
  
  if (config.INCLUDE_TIMESTAMP) {
    filename += `_${date}_${time}`;
  }
  
  if (config.INCLUDE_LOCATION) {
    filename += `_${locationClean}`;
  }
  
  if (config.INCLUDE_CAMERA_ID) {
    filename += `_${cameraClean}`;
  }
  
  if (config.INCLUDE_CONFIDENCE) {
    filename += `_${confidence}%`;
  }
  
  return `${filename}.jpg`;
}

// Helper function to generate detailed metadata
export function generateSmokeDetectionMetadata({
  detectionId,
  cameraId,
  location,
  confidenceLevel,
  timestamp = new Date()
}) {
  const date = timestamp.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
  
  const time = timestamp.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true
  });
  
  return {
    detection_id: detectionId,
    timestamp: timestamp.toISOString(),
    date: date,
    time: time,
    camera_id: cameraId,
    location: location,
    confidence_level: `${Math.round(confidenceLevel * 100)}%`,
    detection_type: 'smoke_detection',
    weather_conditions: 'unknown', // Can be enhanced with weather API
    temperature: 'unknown', // Can be enhanced with sensor data
    humidity: 'unknown' // Can be enhanced with sensor data
  };
}

export default SMOKE_DETECTION_CONFIG;
