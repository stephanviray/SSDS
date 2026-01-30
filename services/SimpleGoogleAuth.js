/**
 * Simple Google Sheets Authentication Service
 * Read-only access with local storage for writes
 * Works with basic API key permissions
 */

import { sha256Hex, isHexSha256 } from './SecurityUtils.js';

class SimpleGoogleAuth {
  constructor(apiKey, spreadsheetId) {
    this.apiKey = apiKey;
    this.spreadsheetId = spreadsheetId;
    this.baseUrl = 'https://sheets.googleapis.com/v4/spreadsheets';
    this.usersSheet = 'Users';
  }

  /**
   * Get users from Google Sheets (Read-only)
   */
  async getUsersFromSheets() {
    try {
      // First, try to get the sheet info to see if Users sheet exists
      const sheetInfoUrl = `${this.baseUrl}/${this.spreadsheetId}?key=${this.apiKey}`;
      const sheetInfoResponse = await fetch(sheetInfoUrl);
      
      if (!sheetInfoResponse.ok) {
        if (sheetInfoResponse.status === 401) {
          throw new Error('Google Sheets API key invalid or expired');
        } else if (sheetInfoResponse.status === 403) {
          throw new Error('Google Sheets access forbidden. Check API key permissions.');
        } else if (sheetInfoResponse.status === 404) {
          throw new Error('Google Sheets not found. Check spreadsheet ID.');
        }
        throw new Error(`Google Sheets API error: ${sheetInfoResponse.status}`);
      }

      const sheetInfo = await sheetInfoResponse.json();
      const hasUsersSheet = sheetInfo.sheets?.some(sheet => 
        sheet.properties.title === this.usersSheet
      );

      if (!hasUsersSheet) {
        console.warn(`⚠️ "${this.usersSheet}" sheet not found. Please create it manually.`);
        throw new Error(`Sheet "${this.usersSheet}" not found. Create a sheet named "${this.usersSheet}" in your Google Spreadsheet.`);
      }

      // Now try to get the data
      const range = `${this.usersSheet}!A:H`;
      const url = `${this.baseUrl}/${this.spreadsheetId}/values/${range}?key=${this.apiKey}`;
      
      console.log('🔍 Fetching users from Google Sheets...');
      const response = await fetch(url);
      
      if (!response.ok) {
        throw new Error(`Google Sheets API error: ${response.status}`);
      }
      
      const data = await response.json();
      const rows = data.values || [];
      
      // Skip header row and convert to user objects
      const users = rows.slice(1).map(row => ({
        username: row[0] || '',
        email: row[1] || '',
        password: row[2] || '',
        firstname: row[3] || '',
        lastname: row[4] || '',
        phone_number: row[5] || '',
        createdAt: row[6] || '',
        cameras: this.parseCameras(row[7] || '[]')
      })).map(u => ({
        ...u,
        password: u.password && !isHexSha256(u.password) ? sha256Hex(u.password) : u.password
      })).filter(user => user.username);
      
      console.log(`✅ Loaded ${users.length} users from Google Sheets`);
      return users;
    } catch (error) {
      console.error('❌ Error fetching users from Google Sheets:', error.message);
      throw error;
    }
  }

  /**
   * Authenticate user (read from sheets, fallback to local)
   */
  async loginUser(identifier, password, localUsers = []) {
    try {
      // Try to get fresh data from Google Sheets
      let sheetsUsers = [];
      try {
        sheetsUsers = await this.getUsersFromSheets();
      } catch (sheetsError) {
        console.warn('Google Sheets login failed, using local data:', sheetsError.message);
        sheetsUsers = localUsers;
      }

      // Find user in sheets data or local data
      const user = sheetsUsers.find(u => 
        (u.username.toLowerCase() === identifier.toLowerCase() || 
         u.email.toLowerCase() === identifier.toLowerCase()) &&
        u.password === (password ? sha256Hex(password) : '')
      );

      if (!user) {
        throw new Error('Invalid username/email or password');
      }

      // Return user data without password
      const { password: _, ...userWithoutPassword } = user;
      return {
        success: true,
        user: userWithoutPassword,
        source: sheetsUsers.length > localUsers.length ? 'sheets' : 'local'
      };
    } catch (error) {
      console.error('Login error:', error);
      throw error;
    }
  }

  /**
   * Register user (local only, with optional manual sync instruction)
   */
  async registerUser(userData, existingUsers = []) {
    try {
      // Check if user exists locally
      const userExists = existingUsers.some(user => 
        user.username.toLowerCase() === userData.username.toLowerCase() || 
        user.email.toLowerCase() === userData.email.toLowerCase()
      );
      
      if (userExists) {
        throw new Error('User with this username or email already exists');
      }

      // Create user object
      const newUser = {
        username: userData.username || '',
        email: userData.email || '',
        password: userData.password ? sha256Hex(userData.password) : '',
        firstname: userData.firstname || '',
        lastname: userData.lastname || '',
        phone_number: userData.phone_number || '',
        createdAt: new Date().toISOString(),
        cameras: []
      };

      return {
        success: true,
        user: newUser,
        message: 'User registered locally. To sync to Google Sheets, manually add to the spreadsheet.'
      };
    } catch (error) {
      console.error('Registration error:', error);
      throw error;
    }
  }

  /**
   * Test Google Sheets connection
   */
  async testConnection() {
    try {
      // Test basic spreadsheet access first
      const sheetInfoUrl = `${this.baseUrl}/${this.spreadsheetId}?key=${this.apiKey}`;
      console.log('🔗 Testing Google Sheets connection...');
      
      const response = await fetch(sheetInfoUrl);
      
      if (response.ok) {
        const sheetInfo = await response.json();
        const sheetNames = sheetInfo.sheets?.map(sheet => sheet.properties.title) || [];
        
        console.log('✅ Google Sheets connection successful');
        console.log('📊 Available sheets:', sheetNames.join(', '));
        
        // Check if Users sheet exists
        const hasUsersSheet = sheetNames.includes(this.usersSheet);
        if (!hasUsersSheet) {
          return { 
            success: true, 
            message: 'Connection successful, but "Users" sheet not found. Please create it.',
            needsUsersSheet: true,
            availableSheets: sheetNames
          };
        }
        
        return { 
          success: true, 
          message: 'Connection successful and Users sheet found!',
          availableSheets: sheetNames
        };
      } else {
        const errorMessage = `Connection failed: ${response.status}`;
        console.error('❌', errorMessage);
        return { success: false, message: errorMessage };
      }
    } catch (error) {
      const errorMessage = `Connection error: ${error.message}`;
      console.error('❌', errorMessage);
      return { success: false, message: errorMessage };
    }
  }

  /**
   * Get connection status and info
   */
  async getConnectionInfo() {
    const connectionTest = await this.testConnection();
    
    return {
      apiKey: this.apiKey ? `${this.apiKey.substring(0, 10)}...` : 'Not set',
      spreadsheetId: this.spreadsheetId || 'Not set',
      spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${this.spreadsheetId}/edit`,
      status: connectionTest.success ? 'Connected' : 'Disconnected',
      message: connectionTest.message,
      features: {
        readUsers: connectionTest.success,
        writeUsers: false, // Read-only mode
        syncCameras: false // Local only
      }
    };
  }

  /**
   * Parse cameras JSON safely
   */
  parseCameras(camerasString) {
    try {
      return JSON.parse(camerasString || '[]');
    } catch (error) {
      return [];
    }
  }

  /**
   * Get manual sync instructions
   */
  getManualSyncInstructions(userData) {
    const row = [
      userData.username,
      userData.email,
      userData.password,
      userData.firstname,
      userData.lastname,
      userData.phone_number,
      userData.createdAt,
      JSON.stringify(userData.cameras || [])
    ];

    return {
      spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${this.spreadsheetId}/edit`,
      instructions: [
        '1. Open your Google Sheet',
        '2. Go to the "Users" tab',
        '3. Add a new row with this data:',
        `   ${row.join(' | ')}`,
        '4. Save the sheet',
        '5. The user will be able to login from any device'
      ],
      rowData: row
    };
  }
}

export default SimpleGoogleAuth;
