/**
 * Auto-Write Google Sheets Authentication Service
 * Enables automatic writing to Google Sheets using Google Apps Script
 */

class AutoWriteGoogleSheetsAuth {
  constructor(apiKey, spreadsheetId) {
    this.apiKey = apiKey;
    this.spreadsheetId = spreadsheetId;
    this.baseUrl = 'https://sheets.googleapis.com/v4/spreadsheets';
    
    // Google Apps Script Web App URL for writing (NEEDS REDEPLOYMENT)
    // IMPORTANT: After redeploying with "Anyone" access, replace this URL with your new deployment URL
    this.appsScriptUrl = 'https://script.google.com/macros/s/AKfycbwWLy7APKp_IF74pkIDMc0sDdK0ZzD5I98k4u1n9_sT6yBFZooh58SsnnGACpBYHzXT/exec';
  }

  /**
   * Test connection to Google Sheets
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
            
            if (errorData.error.message.includes('API key expired')) {
              errorMessage = '🔑 Google Sheets API key has EXPIRED! Please create a new API key.';
              console.error('❌ API KEY EXPIRED!');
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
      console.log('📋 Spreadsheet:', sheetInfo.properties?.title);
      console.log('📊 Available sheets:', sheetNames.join(', '));
      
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
      console.error('❌ Connection error:', error);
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
      const range = `${sheetName}!A1:H1`;
      const url = `${this.baseUrl}/${this.spreadsheetId}/values/${range}?key=${this.apiKey}`;
      
      const response = await fetch(url);
      
      if (response.ok) {
        const data = await response.json();
        const headers = data.values?.[0] || [];
        
        // Expected headers
        const expectedHeaders = ['Username', 'Email', 'Password', 'FirstName', 'LastName', 'Phone', 'CreatedAt', 'Cameras'];
        
        // Check if headers match expected structure
        const hasCorrectHeaders = expectedHeaders.every((header, index) => 
          headers[index] && headers[index].toLowerCase() === header.toLowerCase()
        );
        
        if (hasCorrectHeaders) {
          console.log('✅ Sheet has proper structure');
          return false; // No setup needed
        } else {
          console.log('⚠️ Sheet headers need to be updated');
          console.log('Expected:', expectedHeaders.join(' | '));
          console.log('Found:', headers.join(' | '));
          return true; // Setup needed
        }
      }
      
      return true; // Assume needs setup if can't read
    } catch (error) {
      return true; // Assume needs setup if error
    }
  }

  /**
   * Get all users from Google Sheets
   */
  async getUsersFromSheets() {
    try {
      const connectionTest = await this.testConnection();
      if (!connectionTest.success) {
        throw new Error('Connection failed');
      }
      
      const targetSheet = connectionTest.activeSheet;
      const range = `${targetSheet}!A:H`; // Assuming columns A-H for user data
      const url = `${this.baseUrl}/${this.spreadsheetId}/values/${range}?key=${this.apiKey}`;
      
      console.log('🔍 Fetching users from sheet:', targetSheet);
      
      const response = await fetch(url);
      
      if (!response.ok) {
        throw new Error(`Failed to read users: ${response.status}`);
      }
      
      const data = await response.json();
      console.log('📊 Raw Google Sheets data:', JSON.stringify(data).substring(0, 200) + '...');
      const rows = data.values || [];
      console.log('📊 Number of rows found:', rows.length);
      
      if (rows.length <= 1) {
        console.log('📊 No user data found (empty or header only)');
        return [];
      }
      
      // Skip header row, convert to user objects
      const users = [];
      
      // Debug each row
      for (let i = 0; i < rows.length; i++) {
        console.log(`📊 Row ${i}: ${JSON.stringify(rows[i])}`);
      }
      
      // Process user data starting from row 1 (after header)
      for (let i = 1; i < rows.length; i++) {
        const row = rows[i];
        
        // More robust check - ensure we have a username and it's not empty
        if (row && row.length > 0 && row[0] && row[0].trim() !== '') {
          console.log(`✅ Found valid user at row ${i}: ${row[0]}`);
          
          const user = {
            username: row[0] || '',
            email: row[1] || '',
            password: row[2] || '',
            firstname: row[3] || '',
            lastname: row[4] || '',
            phone_number: row[5] || '',
            createdAt: row[6] || new Date().toISOString(),
            cameras: this.parseCameras(row[7] || '[]')
          };
          
          users.push(user);
          console.log(`📝 Added user: ${user.username}, email: ${user.email}`);
        } else if (row) {
          console.log(`⚠️ Skipping invalid row ${i}: ${JSON.stringify(row)}`);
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
   * Register user with AUTOMATIC Google Sheets writing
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

      // Try multiple methods for automatic writing
      let writeSuccess = false;
      let writeMethod = '';

      // Method 1: Try Google Apps Script (most reliable)
      try {
        console.log('🔄 Attempting user registration via Google Apps Script...');
        const appsScriptResult = await this.writeViaAppsScript(newUser);
        console.log('📋 Google Apps Script response:', appsScriptResult);
        if (appsScriptResult.success) {
          writeSuccess = true;
          writeMethod = 'Google Apps Script';
          console.log('✅ User automatically added via Google Apps Script!');
        } else {
          console.log('⚠️ Google Apps Script failed:', appsScriptResult.message);
        }
      } catch (e) {
        console.log('❌ Google Apps Script error:', e.message);
      }

      // Method 2: Try direct API with POST (limited success)
      if (!writeSuccess) {
        try {
          const directResult = await this.writeViaDirectAPI(newUser);
          if (directResult.success) {
            writeSuccess = true;
            writeMethod = 'Direct API';
            console.log('✅ User automatically added via Direct API!');
          }
        } catch (e) {
          console.log('📝 Direct API write failed (expected for API key auth)');
        }
      }

      // Method 3: Use webhook/form (fallback)
      if (!writeSuccess) {
        try {
          const webhookResult = await this.writeViaWebhook(newUser);
          if (webhookResult.success) {
            writeSuccess = true;
            writeMethod = 'Webhook';
            console.log('✅ User automatically added via Webhook!');
          }
        } catch (e) {
          console.log('📝 Webhook method not available');
        }
      }

      return {
        success: true,
        user: newUser,
        sheetsSync: {
          success: writeSuccess,
          method: writeMethod,
          message: writeSuccess 
            ? `✅ Automatically synced via ${writeMethod}!`
            : '📋 Manual sync required - automatic methods not available',
          instructions: writeSuccess ? null : this.getManualSyncInstructions(newUser)
        }
      };
    } catch (error) {
      console.error('Registration error:', error);
      throw error;
    }
  }

  /**
   * Write user data via Google Apps Script (BEST METHOD)
   */
  async writeViaAppsScript(userData) {
    try {
      console.log('📝 Attempting Google Apps Script write to URL:', this.appsScriptUrl);
      console.log('📝 User data being sent:', JSON.stringify(userData));
      
      const requestBody = {
        action: 'addUser',
        userData: userData
      };
      
      console.log('📝 Full request body:', JSON.stringify(requestBody));
      
      console.log('🔄 Sending POST request to Google Apps Script...');
      const response = await fetch(this.appsScriptUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify(requestBody)
      });
      
      console.log('📊 Response status:', response.status);
      
      if (response.ok) {
        const responseText = await response.text();
        console.log('📊 Raw response text:', responseText);
        
        try {
          const result = JSON.parse(responseText);
          console.log('📊 Parsed response:', result);
          
          if (result.success) {
            console.log('✅ Google Apps Script write successful!');
            return { success: true, message: result.message };
          } else {
            console.log('⚠️ Google Apps Script returned error:', result.message);
            return { success: false, message: result.message };
          }
        } catch (parseError) {
          console.log('❌ Failed to parse response as JSON:', parseError.message);
          return { success: false, message: `Failed to parse response: ${parseError.message}. Raw response: ${responseText}` };
        }
      } else {
        const errorText = await response.text();
        console.log('❌ Google Apps Script HTTP error:', response.status, errorText);
        return { success: false, message: `HTTP ${response.status}: ${errorText}` };
      }
    } catch (error) {
      console.log('❌ Google Apps Script network error:', error.message);
      console.error('Full error:', error);
      return { success: false, message: error.message };
    }
  }

  /**
   * Write user data via direct API (IMPROVED VERSION)
   */
  async writeViaDirectAPI(userData) {
    try {
      console.log('📝 Attempting direct API write for user:', userData.username);
      
      const connectionTest = await this.testConnection();
      if (!connectionTest.success) {
        throw new Error('Connection failed');
      }
      
      const targetSheet = connectionTest.activeSheet;
      const range = `${targetSheet}!A:H`;
      console.log('📊 Target sheet for writing:', targetSheet);
      
      // Prepare row data
      const rowData = [
        userData.username,
        userData.email,
        userData.password,
        userData.firstname,
        userData.lastname,
        userData.phone_number,
        userData.createdAt,
        JSON.stringify(userData.cameras)
      ];
      
      console.log('📝 Row data prepared:', rowData);

      // Try to append using the API with insertDataOption=INSERT_ROWS
      const appendUrl = `${this.baseUrl}/${this.spreadsheetId}/values/${range}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS&key=${this.apiKey}`;
      console.log('🔗 API URL:', appendUrl);
      
      console.log('🔄 Sending POST request to Google Sheets API...');
      const response = await fetch(appendUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify({
          range: range,
          majorDimension: 'ROWS',
          values: [rowData]
        })
      });
      
      console.log('📊 Response status:', response.status);
      
      if (response.ok) {
        const responseText = await response.text();
        console.log('📊 API response:', responseText);
        return { success: true, message: 'Direct API write successful' };
      } else {
        const errorText = await response.text();
        console.log('❌ API error:', errorText);
        
        // Try alternative method with different URL format
        console.log('🔄 Trying alternative API method...');
        const altUrl = `${this.baseUrl}/${this.spreadsheetId}/values:batchUpdate?key=${this.apiKey}`;
        
        const altResponse = await fetch(altUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json'
          },
          body: JSON.stringify({
            valueInputOption: 'RAW',
            data: [
              {
                range: `${targetSheet}!A${connectionTest.sheetsData[0].properties.gridProperties.rowCount + 1}:H${connectionTest.sheetsData[0].properties.gridProperties.rowCount + 1}`,
                majorDimension: 'ROWS',
                values: [rowData]
              }
            ]
          })
        });
        
        if (altResponse.ok) {
          const altResponseText = await altResponse.text();
          console.log('✅ Alternative API method succeeded:', altResponseText);
          return { success: true, message: 'Alternative API write successful' };
        } else {
          const altErrorText = await altResponse.text();
          console.log('❌ Alternative API method failed:', altErrorText);
          return { success: false, message: `API write failed: ${response.status} - ${errorText}` };
        }
      }
    } catch (error) {
      console.error('❌ Direct API error:', error);
      return { success: false, message: error.message };
    }
  }

  /**
   * Write user data via webhook/form submission
   */
  async writeViaWebhook(userData) {
    try {
      // This would use a Google Form or custom webhook
      // For now, return false since it needs to be set up
      return { success: false, message: 'Webhook not configured yet' };
    } catch (error) {
      return { success: false, message: error.message };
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
      console.log(`🔍 Searching for user with identifier: ${identifier}`);
      console.log(`📊 Total users available: ${allUsers.length}`);
      
      // Log all available users for debugging
      allUsers.forEach((u, index) => {
        console.log(`👤 User ${index}: username=${u.username}, email=${u.email}`);
      });
      
      const user = allUsers.find(u => {
        // Safely handle null/undefined values
        const uUsername = (u.username || '').toLowerCase();
        const uEmail = (u.email || '').toLowerCase();
        const inputId = (identifier || '').toLowerCase();
        const inputPass = password || '';
        const uPass = u.password || '';
        
        const usernameMatch = uUsername === inputId;
        const emailMatch = uEmail === inputId;
        const passwordMatch = uPass === inputPass;
        
        if (usernameMatch || emailMatch) {
          console.log(`🔍 Found matching user: ${u.username} (password match: ${passwordMatch})`);
        }
        
        return (usernameMatch || emailMatch) && passwordMatch;
      });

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
   * Get manual sync instructions
   */
  getManualSyncInstructions(userData) {
    return {
      title: 'Manual Google Sheets Sync Required',
      instructions: [
        `1. Open your Google Sheet: https://docs.google.com/spreadsheets/d/${this.spreadsheetId}/edit`,
        `2. Go to the next empty row`,
        `3. Add this data: ${userData.username} | ${userData.email} | ${userData.password} | ${userData.firstname} | ${userData.lastname} | ${userData.phone_number} | ${userData.createdAt} | []`,
        `4. Save the sheet (Ctrl+S)`
      ],
      note: 'This is temporary until automatic sync is fully configured.'
    };
  }

  /**
   * Update user cameras in Google Sheets
   */
  async updateUserCameras(username, cameras) {
    try {
      console.log('📝 Updating user cameras in Google Sheets...');
      
      // Check if user exists in Google Sheets
      const users = await this.getUsersFromSheets();
      const userExists = users.some(user => user.username.toLowerCase() === username.toLowerCase());
      
      // If user doesn't exist, create them automatically
      if (!userExists) {
        console.log('⚠️ User does not exist in Google Sheets. Creating user automatically...');
        const newUserData = {
          username: username,
          email: `${username}@example.com`, // Default email
          password: "password123", // Default password (should be changed later)
          firstname: username,
          lastname: "User",
          phone_number: "",
          createdAt: new Date().toISOString(),
          cameras: cameras // Include the cameras right away
        };
        
        // Try to create user
        const userCreationResult = await this.createUserIfNotExists(newUserData);
        if (userCreationResult.success) {
          console.log('✅ User created automatically in Google Sheets!');
          return {
            success: true,
            method: userCreationResult.method,
            message: `✅ User created and cameras synced via ${userCreationResult.method}!`,
            instructions: null
          };
        } else {
          console.log('⚠️ Failed to create user automatically.');
        }
      }
      
      // Try multiple methods for automatic camera update
      let updateSuccess = false;
      let updateMethod = '';

      // Method 1: Try Google Apps Script (most reliable)
      try {
        console.log('🔄 Attempting camera update via Google Apps Script for user:', username);
        const appsScriptResult = await this.updateCamerasViaAppsScript(username, cameras);
        console.log('📋 Camera update response:', appsScriptResult);
        if (appsScriptResult.success) {
          updateSuccess = true;
          updateMethod = 'Google Apps Script';
          console.log('✅ Cameras automatically updated via Google Apps Script!');
        } else {
          console.log('⚠️ Google Apps Script camera update failed:', appsScriptResult.message);
        }
      } catch (e) {
        console.log('❌ Google Apps Script camera update error:', e.message);
      }

      // Method 2: Try direct API update (limited success with API key)
      if (!updateSuccess) {
        try {
          const directResult = await this.updateCamerasViaDirectAPI(username, cameras);
          if (directResult.success) {
            updateSuccess = true;
            updateMethod = 'Direct API';
            console.log('✅ Cameras automatically updated via Direct API!');
          }
        } catch (e) {
          console.log('📝 Direct API camera update failed (expected for API key auth)');
        }
      }

      return {
        success: updateSuccess,
        method: updateMethod,
        message: updateSuccess 
          ? `✅ Cameras automatically synced via ${updateMethod}!`
          : '📋 Manual camera sync required - automatic methods not available',
        instructions: updateSuccess ? null : this.getCameraUpdateInstructions(username, cameras)
      };
    } catch (error) {
      console.error('Error updating user cameras:', error);
      throw error;
    }
  }
  
  /**
   * Create user if they don't exist in Google Sheets
   */
  async createUserIfNotExists(userData) {
    try {
      console.log('🔄 Creating user in Google Sheets if not exists:', userData.username);
      
      // Try multiple methods for automatic writing
      let writeSuccess = false;
      let writeMethod = '';

      // Method 1: Try Google Apps Script (most reliable)
      try {
        console.log('🔄 Attempting user creation via Google Apps Script...');
        const appsScriptResult = await this.writeViaAppsScript(userData);
        console.log('📋 Google Apps Script response:', appsScriptResult);
        if (appsScriptResult.success) {
          writeSuccess = true;
          writeMethod = 'Google Apps Script';
          console.log('✅ User automatically created via Google Apps Script!');
        } else {
          console.log('⚠️ Google Apps Script failed:', appsScriptResult.message);
        }
      } catch (e) {
        console.log('❌ Google Apps Script error:', e.message);
      }

      // Method 2: Try direct API with POST (limited success)
      if (!writeSuccess) {
        try {
          const directResult = await this.writeViaDirectAPI(userData);
          if (directResult.success) {
            writeSuccess = true;
            writeMethod = 'Direct API';
            console.log('✅ User automatically created via Direct API!');
          }
        } catch (e) {
          console.log('📝 Direct API write failed (expected for API key auth)');
        }
      }

      return {
        success: writeSuccess,
        method: writeMethod,
        message: writeSuccess 
          ? `✅ User automatically created via ${writeMethod}!`
          : '📋 Manual user creation required'
      };
    } catch (error) {
      console.error('Error creating user:', error);
      return {
        success: false,
        message: `Error: ${error.message}`
      };
    }
  }

  /**
   * Update cameras via Google Apps Script
   */
  async updateCamerasViaAppsScript(username, cameras) {
    try {
      const requestBody = {
        action: 'updateCameras',
        username: username,
        cameras: cameras
      };
      
      const response = await fetch(this.appsScriptUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify(requestBody)
      });
      
      if (response.ok) {
        const result = await response.json();
        if (result.success) {
          console.log('✅ Google Apps Script camera update successful!');
          return { success: true, message: result.message };
        } else {
          console.log('⚠️ Google Apps Script returned error:', result.message);
          return { success: false, message: result.message };
        }
      } else {
        const errorText = await response.text();
        console.log('❌ Google Apps Script HTTP error:', response.status, errorText);
        return { success: false, message: `HTTP ${response.status}: ${errorText}` };
      }
    } catch (error) {
      console.log('❌ Google Apps Script network error:', error.message);
      return { success: false, message: error.message };
    }
  }

  /**
   * Update cameras via direct API
   */
  async updateCamerasViaDirectAPI(username, cameras) {
    try {
      // Get current users to find the row index
      const sheetsUsers = await this.getUsersFromSheets();
      const userIndex = sheetsUsers.findIndex(u => u.username.toLowerCase() === username.toLowerCase());
      
      if (userIndex === -1) {
        throw new Error('User not found in sheets');
      }

      // Get connection test for sheet name
      const connectionTest = await this.testConnection();
      if (!connectionTest.success) {
        throw new Error('Connection failed');
      }
      
      const targetSheet = connectionTest.activeSheet;
      
      // Update cameras column (H = column 8, row = userIndex + 2 to account for header and 0-indexing)
      const range = `${targetSheet}!H${userIndex + 2}`;
      const updateUrl = `${this.baseUrl}/${this.spreadsheetId}/values/${range}?valueInputOption=RAW&key=${this.apiKey}`;
      
      const response = await fetch(updateUrl, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          values: [[JSON.stringify(cameras)]]
        })
      });

      if (response.ok) {
        return { success: true, message: 'Direct API camera update successful' };
      } else {
        const errorText = await response.text();
        return { success: false, message: `API camera update failed: ${response.status} - ${errorText}` };
      }
    } catch (error) {
      return { success: false, message: error.message };
    }
  }

  /**
   * Get camera update instructions for manual sync
   */
  getCameraUpdateInstructions(username, cameras) {
    return {
      title: 'Manual Camera Sync Required',
      instructions: [
        `1. Open your Google Sheet: https://docs.google.com/spreadsheets/d/${this.spreadsheetId}/edit`,
        `2. Find the row for user: ${username}`,
        `3. In the "Cameras" column (column H), replace the current value with: ${JSON.stringify(cameras)}`,
        `4. Save the sheet (Ctrl+S)`
      ],
      note: 'This will sync your cameras so they appear when you login on other devices.'
    };
  }

  /**
   * Parse cameras JSON string safely
   */
  parseCameras(camerasString) {
    try {
      return JSON.parse(camerasString || '[]');
    } catch (error) {
      console.error('Error parsing cameras:', error);
      return [];
    }
  }

  /**
   * Get setup instructions
   */
  getSetupInstructions() {
    return {
      title: 'Google Sheets Setup',
      steps: [
        '1. Open your Google Sheet',
        '2. In Row 1, add these headers exactly: Username | Email | Password | FirstName | LastName | Phone | CreatedAt | Cameras',
        '3. Save the sheet',
        '4. Restart your app'
      ],
      sheetUrl: `https://docs.google.com/spreadsheets/d/${this.spreadsheetId}/edit`,
      note: 'Headers must match exactly for automatic sync to work'
    };
  }
}

export default AutoWriteGoogleSheetsAuth;
