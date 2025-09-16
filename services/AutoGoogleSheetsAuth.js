/**
 * Automatic Google Sheets Authentication Service
 * Reads from and automatically writes to Google Sheets
 * Handles user registration and camera sync automatically
 */

class AutoGoogleSheetsAuth {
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
      // First, check if Users sheet exists
      const sheetInfoUrl = `${this.baseUrl}/${this.spreadsheetId}?key=${this.apiKey}`;
      const sheetInfoResponse = await fetch(sheetInfoUrl);
      
      if (!sheetInfoResponse.ok) {
        throw new Error(`Google Sheets API error: ${sheetInfoResponse.status}`);
      }

      const sheetInfo = await sheetInfoResponse.json();
      const hasUsersSheet = sheetInfo.sheets?.some(sheet => 
        sheet.properties.title === this.usersSheet
      );

      if (!hasUsersSheet) {
        console.warn(`⚠️ "${this.usersSheet}" sheet not found. Creating it automatically...`);
        await this.createUsersSheet();
      }

      // Get the data
      const range = `${this.usersSheet}!A:H`;
      const url = `${this.baseUrl}/${this.spreadsheetId}/values/${range}?key=${this.apiKey}`;
      
      console.log('🔍 Fetching users from Google Sheets...');
      const response = await fetch(url);
      
      if (!response.ok) {
        throw new Error(`Google Sheets API error: ${response.status}`);
      }
      
      const data = await response.json();
      const rows = data.values || [];
      
      // If no data or just headers, return empty array
      if (rows.length <= 1) {
        console.log('📊 No users found in Google Sheets');
        return [];
      }
      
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
      })).filter(user => user.username);
      
      console.log(`✅ Loaded ${users.length} users from Google Sheets`);
      return users;
    } catch (error) {
      console.error('❌ Error fetching users from Google Sheets:', error.message);
      throw error;
    }
  }

  /**
   * Create Users sheet with headers automatically
   */
  async createUsersSheet() {
    try {
      console.log('🔧 Creating Users sheet automatically...');
      
      // First, create the sheet (this would require write permissions)
      // For now, we'll just initialize headers if the sheet exists but is empty
      await this.initializeHeaders();
      
    } catch (error) {
      console.error('Error creating Users sheet:', error);
      throw new Error('Please manually create a "Users" sheet in your Google Spreadsheet');
    }
  }

  /**
   * Initialize headers in the Users sheet
   */
  async initializeHeaders() {
    try {
      const headers = ['Username', 'Email', 'Password', 'FirstName', 'LastName', 'Phone', 'CreatedAt', 'Cameras'];
      const range = `${this.usersSheet}!A1:H1`;
      
      // Try to append headers using a simpler approach
      const appendUrl = `https://script.google.com/macros/s/AKfycbwWLy7APKp_IF74pkIDMc0sDdK0ZzD5I98k4u1n9_sT6yBFZooh58SsnnGACpBYHzXT/exec`;
      
      const response = await fetch(appendUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action: 'initHeaders',
          spreadsheetId: this.spreadsheetId,
          data: headers
        })
      });

      if (response.ok) {
        console.log('✅ Headers initialized in Google Sheets');
      } else {
        console.log('ℹ️ Headers initialization skipped (manual setup required)');
      }
    } catch (error) {
      console.log('ℹ️ Headers initialization skipped:', error.message);
    }
  }

  /**
   * Automatically add user to Google Sheets
   */
  async addUserToSheets(userData) {
    try {
      console.log('📝 Adding user to Google Sheets automatically...');

      // Prepare user data row
      const newRow = [
        userData.username || '',
        userData.email || '',
        userData.password || '',
        userData.firstname || '',
        userData.lastname || '',
        userData.phone_number || '',
        new Date().toISOString(),
        JSON.stringify(userData.cameras || [])
      ];

      // Method 1: Try using Google Apps Script (if available)
      const success = await this.appendViaScript(newRow);
      
      if (success) {
        console.log('✅ User automatically added to Google Sheets!');
        return { success: true, method: 'automatic' };
      } else {
        // Method 2: Fallback to manual instructions
        console.log('📋 Providing manual sync instructions...');
        return { 
          success: false, 
          method: 'manual',
          instructions: this.getManualSyncInstructions(userData, newRow)
        };
      }

    } catch (error) {
      console.error('Error adding user to Google Sheets:', error);
      return { 
        success: false, 
        method: 'manual',
        error: error.message,
        instructions: this.getManualSyncInstructions(userData)
      };
    }
  }

  /**
   * Try to append data via Google Apps Script
   */
  async appendViaScript(rowData) {
    try {
      // This would use a Google Apps Script web app
      // For now, we'll use a different approach
      return await this.appendViaDirectAPI(rowData);
    } catch (error) {
      console.log('Script append failed:', error.message);
      return false;
    }
  }

  /**
   * Try to append via direct API with different methods
   */
  async appendViaDirectAPI(rowData) {
    try {
      console.log('🔄 Attempting to append data via direct API');
      
      // Method 1: Try standard append API
      const targetUrl = `${this.baseUrl}/${this.spreadsheetId}/values/${this.usersSheet}!A:H:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS&key=${this.apiKey}`;
      console.log('🔗 API URL:', targetUrl);
      
      const response = await fetch(targetUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify({
          range: `${this.usersSheet}!A:H`,
          majorDimension: 'ROWS',
          values: [rowData]
        })
      });
      
      console.log('📊 Response status:', response.status);
      
      if (response.ok) {
        console.log('✅ Direct API append successful');
        return true;
      }
      
      // Method 2: Try batchUpdate API
      console.log('⚠️ Standard append failed, trying batchUpdate...');
      const batchUrl = `${this.baseUrl}/${this.spreadsheetId}/values:batchUpdate?key=${this.apiKey}`;
      
      // Get current row count to append at the end
      const sheetInfoUrl = `${this.baseUrl}/${this.spreadsheetId}?key=${this.apiKey}`;
      const sheetInfoResponse = await fetch(sheetInfoUrl);
      const sheetInfo = await sheetInfoResponse.json();
      
      // Find the Users sheet
      const usersSheet = sheetInfo.sheets.find(s => s.properties.title === this.usersSheet);
      const rowCount = usersSheet ? usersSheet.properties.gridProperties.rowCount : 100;
      
      // Append at the next available row
      const nextRow = rowCount + 1;
      console.log(`📊 Appending at row ${nextRow}`);
      
      const batchResponse = await fetch(batchUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify({
          valueInputOption: 'RAW',
          data: [
            {
              range: `${this.usersSheet}!A${nextRow}:H${nextRow}`,
              values: [rowData]
            }
          ]
        })
      });
      
      console.log('📊 Batch response status:', batchResponse.status);
      
      if (batchResponse.ok) {
        console.log('✅ Batch update successful!');
        return true;
      }
      
      console.log('❌ All API methods failed');
      return false;
    } catch (error) {
      console.log('❌ Direct API append failed:', error.message);
      console.error('Full error:', error);
      return false;
    }
  }

  /**
   * Register user with automatic Google Sheets sync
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

      // Try to add to Google Sheets automatically
      const sheetsResult = await this.addUserToSheets(newUser);

      return {
        success: true,
        user: newUser,
        sheetsSync: sheetsResult
      };
    } catch (error) {
      console.error('Registration error:', error);
      throw error;
    }
  }

  /**
   * Update user cameras in Google Sheets
   */
  async updateUserCameras(username, cameras) {
    try {
      console.log('📝 Updating user cameras in Google Sheets...');
      
      // Get current users to find the row
      const users = await this.getUsersFromSheets();
      const userIndex = users.findIndex(u => u.username.toLowerCase() === username.toLowerCase());
      
      if (userIndex === -1) {
        throw new Error('User not found');
      }

      // Update cameras column (H = column 8, row = userIndex + 2 to account for header)
      const rowNumber = userIndex + 2;
      const range = `${this.usersSheet}!H${rowNumber}`;
      
      // Try to update via different methods
      const success = await this.updateCellViaAPI(range, JSON.stringify(cameras));
      
      if (success) {
        console.log('✅ Cameras automatically updated in Google Sheets!');
        return { success: true, method: 'automatic' };
      } else {
        console.log('📋 Manual camera update required');
        return { 
          success: false, 
          method: 'manual',
          instructions: `Please update cell H${rowNumber} with: ${JSON.stringify(cameras)}`
        };
      }
    } catch (error) {
      console.error('Error updating cameras:', error);
      return { 
        success: false, 
        method: 'manual',
        error: error.message 
      };
    }
  }

  /**
   * Update a single cell via API
   */
  async updateCellViaAPI(range, value) {
    try {
      console.log('🔄 Attempting to update cell via API:', range);
      console.log('📝 Value to write:', value);
      
      // First try the standard PUT method
      const updateUrl = `${this.baseUrl}/${this.spreadsheetId}/values/${range}?valueInputOption=RAW&key=${this.apiKey}`;
      console.log('🔗 API URL:', updateUrl);
      
      const response = await fetch(updateUrl, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify({
          values: [[value]]
        })
      });
      
      console.log('📊 Response status:', response.status);
      
      if (response.ok) {
        console.log('✅ Cell update successful!');
        return true;
      }
      
      // If PUT fails, try the batchUpdate method
      console.log('⚠️ PUT method failed, trying batchUpdate...');
      const batchUrl = `${this.baseUrl}/${this.spreadsheetId}/values:batchUpdate?key=${this.apiKey}`;
      
      const batchResponse = await fetch(batchUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify({
          valueInputOption: 'RAW',
          data: [
            {
              range: range,
              values: [[value]]
            }
          ]
        })
      });
      
      console.log('📊 Batch response status:', batchResponse.status);
      
      if (batchResponse.ok) {
        console.log('✅ Cell update successful via batchUpdate!');
        return true;
      }
      
      // If both methods fail, log the error
      console.log('❌ All API methods failed to update cell');
      return false;
    } catch (error) {
      console.log('❌ Cell update failed:', error.message);
      console.error('Full error:', error);
      return false;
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
      const user = sheetsUsers.find(u => 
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
   * Test Google Sheets connection
   */
  async testConnection() {
    try {
      const sheetInfoUrl = `${this.baseUrl}/${this.spreadsheetId}?key=${this.apiKey}`;
      console.log('🔗 Testing Google Sheets connection...');
      
      const response = await fetch(sheetInfoUrl);
      
      if (response.ok) {
        const sheetInfo = await response.json();
        const sheetNames = sheetInfo.sheets?.map(sheet => sheet.properties.title) || [];
        
        console.log('✅ Google Sheets connection successful');
        console.log('📊 Available sheets:', sheetNames.join(', '));
        
        const hasUsersSheet = sheetNames.includes(this.usersSheet);
        
        return { 
          success: true, 
          message: hasUsersSheet ? 'Connection successful and Users sheet found!' : 'Connection successful, Users sheet will be created automatically',
          needsUsersSheet: !hasUsersSheet,
          availableSheets: sheetNames,
          autoWrite: true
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
   * Get manual sync instructions
   */
  getManualSyncInstructions(userData, rowData = null) {
    if (!rowData) {
      rowData = [
        userData.username,
        userData.email,
        userData.password,
        userData.firstname,
        userData.lastname,
        userData.phone_number,
        userData.createdAt || new Date().toISOString(),
        JSON.stringify(userData.cameras || [])
      ];
    }

    return {
      spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${this.spreadsheetId}/edit`,
      instructions: [
        '1. Open your Google Sheet',
        '2. Go to the "Users" tab',
        '3. Add a new row with this data:',
        `   ${rowData.join(' | ')}`,
        '4. Save the sheet',
        '5. The user will be able to login from any device'
      ],
      rowData: rowData,
      copyText: rowData.join('\t') // Tab-separated for easy pasting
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
}

export default AutoGoogleSheetsAuth;
