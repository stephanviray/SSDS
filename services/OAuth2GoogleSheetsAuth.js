/**
 * OAuth2 Google Sheets Authentication Service
 * Uses OAuth2 access token for Google Sheets access
 */

class OAuth2GoogleSheetsAuth {
  constructor(accessToken, spreadsheetId) {
    this.accessToken = accessToken;
    this.spreadsheetId = spreadsheetId;
    this.baseUrl = 'https://sheets.googleapis.com/v4/spreadsheets';
  }

  /**
   * Test connection to Google Sheets using OAuth2 token
   */
  async testConnection() {
    try {
      console.log('🔗 Testing OAuth2 Google Sheets connection...');
      
      // Test basic spreadsheet access with OAuth2 Bearer token
      const sheetInfoUrl = `${this.baseUrl}/${this.spreadsheetId}`;
      const response = await fetch(sheetInfoUrl, {
        headers: {
          'Authorization': `Bearer ${this.accessToken}`,
          'Content-Type': 'application/json'
        }
      });
      
      if (!response.ok) {
        let errorMessage = `OAuth2 connection failed: ${response.status}`;
        
        try {
          const errorText = await response.text();
          const errorData = JSON.parse(errorText);
          
          if (errorData.error) {
            errorMessage = errorData.error.message || errorMessage;
            
            // Specific handling for OAuth errors
            if (errorData.error.message.includes('Invalid Credentials') || response.status === 401) {
              errorMessage = '🔑 OAuth2 token has EXPIRED or is INVALID! Please refresh your token.';
              console.error('❌ OAUTH2 TOKEN EXPIRED!');
              console.error('🔧 To fix: Generate a new OAuth2 access token');
            } else if (errorData.error.code === 403) {
              errorMessage = '🔑 OAuth2 token lacks permissions for Google Sheets API.';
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
      
      console.log('✅ OAuth2 connection successful!');
      console.log('📋 Spreadsheet:', sheetInfo.properties?.title);
      console.log('📋 Available sheets:', sheetNames.join(', '));
      
      // Try to find Users sheet or use first available
      let targetSheet = sheets.find(s => s.properties.title.toLowerCase() === 'users');
      if (!targetSheet) {
        targetSheet = sheets[0]; // Use first sheet
      }
      
      const activeSheetName = targetSheet.properties.title;
      
      // Check if sheet has proper headers
      const needsSetup = await this.checkIfSheetNeedsSetup(activeSheetName);
      
      return {
        success: true,
        needsSetup,
        activeSheet: activeSheetName,
        availableSheets: sheetNames,
        sheetsData: sheets
      };
      
    } catch (error) {
      console.error('❌ OAuth2 connection error:', error);
      return { 
        success: false, 
        message: `Network error: ${error.message}` 
      };
    }
  }

  /**
   * Check if sheet needs setup (headers)
   */
  async checkIfSheetNeedsSetup(sheetName) {
    try {
      const range = `${sheetName}!A1:D1`;
      const url = `${this.baseUrl}/${this.spreadsheetId}/values/${range}`;
      
      const response = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${this.accessToken}`,
          'Content-Type': 'application/json'
        }
      });
      
      if (response.ok) {
        const data = await response.json();
        const headers = data.values?.[0] || [];
        
        // Check for user-related headers
        const hasUserHeaders = headers.some(header => 
          header && header.toLowerCase().includes('user') || 
          header.toLowerCase().includes('email') ||
          header.toLowerCase().includes('password')
        );
        
        return !hasUserHeaders; // Needs setup if no user headers found
      }
      
      return true; // Assume needs setup if can't read
    } catch (error) {
      return true; // Assume needs setup if error
    }
  }

  /**
   * Get all users from Google Sheets
   */
  async getUsers(sheetName = 'Users') {
    try {
      // Try Users sheet first, then first available sheet
      const connectionTest = await this.testConnection();
      if (!connectionTest.success) {
        throw new Error('Connection failed');
      }
      
      const targetSheet = connectionTest.activeSheet;
      const range = `${targetSheet}!A:D`; // Assuming columns A-D for user data
      const url = `${this.baseUrl}/${this.spreadsheetId}/values/${range}`;
      
      const response = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${this.accessToken}`,
          'Content-Type': 'application/json'
        }
      });
      
      if (!response.ok) {
        throw new Error(`Failed to read users: ${response.status}`);
      }
      
      const data = await response.json();
      const rows = data.values || [];
      
      if (rows.length === 0) {
        return [];
      }
      
      // Skip header row, convert to user objects
      const users = [];
      for (let i = 1; i < rows.length; i++) {
        const row = rows[i];
        if (row[0]) { // If there's a username
          users.push({
            username: row[0] || '',
            email: row[1] || '',
            password: row[2] || '',
            createdAt: row[3] || new Date().toISOString()
          });
        }
      }
      
      console.log(`📊 Loaded ${users.length} users from Google Sheets`);
      return users;
      
    } catch (error) {
      console.error('❌ Error loading users from Google Sheets:', error);
      throw error;
    }
  }

  /**
   * Add user to Google Sheets (requires write permissions)
   */
  async addUser(user) {
    try {
      const connectionTest = await this.testConnection();
      if (!connectionTest.success) {
        throw new Error('Connection failed');
      }
      
      const targetSheet = connectionTest.activeSheet;
      const range = `${targetSheet}!A:D`;
      const url = `${this.baseUrl}/${this.spreadsheetId}/values/${range}:append`;
      
      const requestBody = {
        range: range,
        majorDimension: 'ROWS',
        values: [[
          user.username,
          user.email,
          user.password,
          user.createdAt || new Date().toISOString()
        ]]
      };
      
      const response = await fetch(`${url}?valueInputOption=RAW`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody)
      });
      
      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Failed to add user: ${response.status} - ${errorText}`);
      }
      
      console.log('✅ User added to Google Sheets successfully');
      return true;
      
    } catch (error) {
      console.error('❌ Error adding user to Google Sheets:', error);
      return false;
    }
  }

  /**
   * Get setup instructions
   */
  getSetupInstructions() {
    return {
      title: 'Google Sheets Setup (OAuth2)',
      steps: [
        '1. Open your Google Sheet',
        '2. In Row 1, add these headers: Username | Email | Password | Created',
        '3. (Optional) Add a test user in Row 2',
        '4. Save the sheet',
        '5. Restart your app'
      ],
      sheetUrl: `https://docs.google.com/spreadsheets/d/${this.spreadsheetId}/edit`,
      note: 'Using OAuth2 authentication for full read/write access'
    };
  }
}

export default OAuth2GoogleSheetsAuth;
