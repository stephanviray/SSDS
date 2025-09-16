/**
 * Fixed Google Sheets Authentication Service
 * Works with any sheet name and automatically detects the structure
 */

class FixedGoogleSheetsAuth {
  constructor(apiKey, spreadsheetId) {
    this.apiKey = apiKey;
    this.spreadsheetId = spreadsheetId;
    this.baseUrl = 'https://sheets.googleapis.com/v4/spreadsheets';
    this.activeSheet = null; // Will be detected automatically
  }

  /**
   * Test connection and detect available sheets
   */
  async testConnection() {
    try {
      console.log('🔗 Testing Google Sheets connection...');
      
      // Test basic spreadsheet access
      const sheetInfoUrl = `${this.baseUrl}/${this.spreadsheetId}?key=${this.apiKey}`;
      const response = await fetch(sheetInfoUrl);
      
      if (!response.ok) {
        let errorMessage = `Connection failed: ${response.status}`;
        
        try {
          const errorText = await response.text();
          const errorData = JSON.parse(errorText);
          
          if (errorData.error) {
            errorMessage = errorData.error.message || errorMessage;
            
            // Specific handling for common errors
            if (errorData.error.message.includes('API key expired')) {
              errorMessage = '🔑 Google Sheets API key has EXPIRED! Please create a new API key and update your configuration.';
              console.error('❌ API KEY EXPIRED!');
              console.error('🔧 To fix: Go to https://console.cloud.google.com/apis/credentials');
              console.error('🔧 Create a new API key and update config/googleSheetsConfig.js');
            } else if (errorData.error.message.includes('API key invalid')) {
              errorMessage = '🔑 Google Sheets API key is INVALID! Please check your API key configuration.';
            } else if (errorData.error.code === 403) {
              errorMessage = '🔑 Google Sheets API access forbidden. Check API key permissions for Google Sheets API.';
            }
          }
        } catch (e) {
          // If we can't parse the error, use the status code
        }
        
        console.error('❌', errorMessage);
        return { success: false, message: errorMessage };
      }
      
      const sheetInfo = await response.json();
      const sheets = sheetInfo.sheets || [];
      const sheetNames = sheets.map(sheet => sheet.properties.title);
      
      console.log('✅ Google Sheets connection successful');
      console.log('📊 Available sheets:', sheetNames.join(', '));
      
      // Find the best sheet to use
      let targetSheet = null;
      
      // Priority order: Users > Sheet1 > first available sheet
      if (sheetNames.includes('Users')) {
        targetSheet = 'Users';
      } else if (sheetNames.includes('Sheet1')) {
        targetSheet = 'Sheet1';
      } else if (sheetNames.length > 0) {
        targetSheet = sheetNames[0];
      }
      
      this.activeSheet = targetSheet;
      
      if (targetSheet) {
        console.log(`📋 Using sheet: "${targetSheet}"`);
        
        // Check if sheet has data or needs setup
        const hasData = await this.checkSheetStructure(targetSheet);
        
        return { 
          success: true, 
          message: `Connected successfully using sheet "${targetSheet}"`,
          activeSheet: targetSheet,
          availableSheets: sheetNames,
          needsSetup: !hasData
        };
      } else {
        return { 
          success: false, 
          message: 'No sheets found in spreadsheet'
        };
      }
      
    } catch (error) {
      const errorMessage = `Connection error: ${error.message}`;
      console.error('❌', errorMessage);
      return { success: false, message: errorMessage };
    }
  }

  /**
   * Check if sheet has proper structure or is empty
   */
  async checkSheetStructure(sheetName) {
    try {
      const range = `${sheetName}!A1:H10`; // Check first 10 rows
      const url = `${this.baseUrl}/${this.spreadsheetId}/values/${range}?key=${this.apiKey}`;
      
      const response = await fetch(url);
      if (!response.ok) {
        return false;
      }
      
      const data = await response.json();
      const rows = data.values || [];
      
      if (rows.length === 0) {
        console.log('📄 Sheet is empty - needs headers');
        return false;
      }
      
      // Check if first row looks like headers
      const firstRow = rows[0];
      const hasUserHeaders = firstRow.some(cell => 
        cell && (cell.toLowerCase().includes('username') || 
                cell.toLowerCase().includes('email') ||
                cell.toLowerCase().includes('user'))
      );
      
      if (hasUserHeaders) {
        console.log('✅ Sheet has proper structure');
        return true;
      } else {
        console.log('📄 Sheet exists but needs user headers');
        return false;
      }
      
    } catch (error) {
      console.error('Error checking sheet structure:', error);
      return false;
    }
  }

  /**
   * Get users from the active sheet
   */
  async getUsersFromSheets() {
    try {
      if (!this.activeSheet) {
        const connectionTest = await this.testConnection();
        if (!connectionTest.success) {
          throw new Error('No active sheet available');
        }
      }
      
      console.log(`🔍 Fetching users from sheet: ${this.activeSheet}`);
      
      const range = `${this.activeSheet}!A:H`;
      const url = `${this.baseUrl}/${this.spreadsheetId}/values/${range}?key=${this.apiKey}`;
      
      const response = await fetch(url);
      
      if (!response.ok) {
        throw new Error(`Google Sheets API error: ${response.status}`);
      }
      
      const data = await response.json();
      const rows = data.values || [];
      
      if (rows.length <= 1) {
        console.log('📊 No user data found (empty or header only)');
        return [];
      }
      
      // Try to detect header structure
      const headers = rows[0] || [];
      const userDataRows = rows.slice(1);
      
      // Map data based on detected or assumed structure
      const users = userDataRows.map(row => {
        // Try to map common patterns
        return {
          username: row[0] || '',
          email: row[1] || '',
          password: row[2] || '',
          firstname: row[3] || '',
          lastname: row[4] || '',
          phone_number: row[5] || '',
          createdAt: row[6] || '',
          cameras: this.parseCameras(row[7] || '[]')
        };
      }).filter(user => user.username && user.username.trim()); // Only include rows with username
      
      console.log(`✅ Loaded ${users.length} users from Google Sheets`);
      return users;
      
    } catch (error) {
      console.error('❌ Error fetching users:', error.message);
      throw error;
    }
  }

  /**
   * Register user (local with sync instructions)
   */
  async registerUser(userData, existingUsers = []) {
    try {
      // Check if user exists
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
        password: userData.password || '',
        firstname: userData.firstname || '',
        lastname: userData.lastname || '',
        phone_number: userData.phone_number || '',
        createdAt: new Date().toISOString(),
        cameras: []
      };

      // Generate sync instructions
      const syncInstructions = this.getManualSyncInstructions(newUser);

      return {
        success: true,
        user: newUser,
        sheetsSync: {
          success: false,
          method: 'manual',
          instructions: syncInstructions
        }
      };
    } catch (error) {
      console.error('Registration error:', error);
      throw error;
    }
  }

  /**
   * Login user with automatic data sync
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

      // Find user
      const allUsers = sheetsUsers.length > 0 ? sheetsUsers : localUsers;
      const user = allUsers.find(u => 
        (u.username.toLowerCase() === identifier.toLowerCase() || 
         u.email.toLowerCase() === identifier.toLowerCase()) &&
        u.password === password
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
   * Generate setup instructions for the Google Sheet
   */
  getSetupInstructions() {
    return {
      spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${this.spreadsheetId}/edit`,
      steps: [
        `1. Open your Google Sheet: https://docs.google.com/spreadsheets/d/${this.spreadsheetId}/edit`,
        '2. Make sure you have a sheet (rename Sheet1 to "Users" if desired)',
        '3. Add headers in Row 1: Username | Email | Password | FirstName | LastName | Phone | CreatedAt | Cameras',
        '4. Add user data in subsequent rows',
        '5. Restart the app to load data from Google Sheets'
      ],
      sampleHeaders: ['Username', 'Email', 'Password', 'FirstName', 'LastName', 'Phone', 'CreatedAt', 'Cameras'],
      sampleData: ['testuser', 'test@example.com', 'password123', 'Test', 'User', '+1234567890', '2024-01-15T10:30:00Z', '[]']
    };
  }

  /**
   * Get manual sync instructions for a user
   */
  getManualSyncInstructions(userData) {
    const rowData = [
      userData.username,
      userData.email,
      userData.password,
      userData.firstname || '',
      userData.lastname || '',
      userData.phone_number || '',
      userData.createdAt || new Date().toISOString(),
      JSON.stringify(userData.cameras || [])
    ];

    return {
      spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${this.spreadsheetId}/edit`,
      message: 'To enable cross-device login, add this user to your Google Sheet:',
      instructions: [
        '1. Open your Google Sheet',
        `2. Go to the "${this.activeSheet || 'Users'}" sheet`,
        '3. Add this data as a new row:',
        `   ${rowData.join(' | ')}`,
        '4. Save the sheet',
        '5. User can now login from any device!'
      ],
      rowData: rowData,
      copyText: rowData.join('\t'), // Tab-separated for easy pasting
      activeSheet: this.activeSheet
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
   * Get connection info for debugging
   */
  async getConnectionInfo() {
    const connectionTest = await this.testConnection();
    
    return {
      apiKey: this.apiKey ? `${this.apiKey.substring(0, 15)}...` : 'Not set',
      spreadsheetId: this.spreadsheetId || 'Not set',
      spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${this.spreadsheetId}/edit`,
      activeSheet: this.activeSheet,
      status: connectionTest.success ? 'Connected' : 'Disconnected',
      message: connectionTest.message,
      availableSheets: connectionTest.availableSheets || [],
      needsSetup: connectionTest.needsSetup || false
    };
  }
}

export default FixedGoogleSheetsAuth;
