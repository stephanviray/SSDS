/**
 * Google Sheets Configuration
 * Update these values with your Google Sheets credentials
 */

const GOOGLE_SHEETS_CONFIG = {
  // Your Google Sheets API Key (FRESH NEW KEY!)
  API_KEY: 'AIzaSyDqKxyNJuk0j-8W-4hrS9l1QE7LdAgFHlk',
  
  // Your OAuth2 Access Token (for full read/write access)
  OAUTH2_ACCESS_TOKEN: '', // Cleared - using API key instead
  
  // Your Google Spreadsheet ID (from the URL)
  // URL format: https://docs.google.com/spreadsheets/d/SPREADSHEET_ID/edit
  SPREADSHEET_ID: '1hdKEDFpwFCTrv8S94eVkEHTk0mkTkWXTAXiW8KvnPko',
  
  // Sheet names
  USERS_SHEET: 'Users',
  CAMERAS_SHEET: 'Cameras', // Optional: for storing camera details
  SMOKE_DETECTIONS_SHEET: 'SmokeDetections', // Optional: for storing detection logs
  
  // API endpoints
  SHEETS_BASE_URL: 'https://sheets.googleapis.com/v4/spreadsheets',
  
  // Settings
  ENABLE_PASSWORD_HASHING: false, // Set to true in production
  AUTO_INITIALIZE_SHEETS: true, // Automatically create headers if needed
  BACKUP_TO_LOCAL_STORAGE: true, // Fallback to local storage if Sheets fails
};

/**
 * Helper function to get spreadsheet URL for easy access
 */
export const getSpreadsheetUrl = () => {
  return `https://docs.google.com/spreadsheets/d/${GOOGLE_SHEETS_CONFIG.SPREADSHEET_ID}/edit`;
};

/**
 * Helper function to validate configuration
 */
export const validateConfig = () => {
  const errors = [];
  
  if (!GOOGLE_SHEETS_CONFIG.API_KEY) {
    errors.push('Google Sheets API Key is missing');
  }
  
  if (!GOOGLE_SHEETS_CONFIG.SPREADSHEET_ID) {
    errors.push('Google Spreadsheet ID is missing');
  }
  
  if (GOOGLE_SHEETS_CONFIG.API_KEY && GOOGLE_SHEETS_CONFIG.API_KEY.length < 20) {
    errors.push('Google Sheets API Key appears to be invalid (too short)');
  }
  
  if (GOOGLE_SHEETS_CONFIG.SPREADSHEET_ID && GOOGLE_SHEETS_CONFIG.SPREADSHEET_ID.length < 20) {
    errors.push('Google Spreadsheet ID appears to be invalid (too short)');
  }
  
  return {
    isValid: errors.length === 0,
    errors
  };
};

export default GOOGLE_SHEETS_CONFIG;
