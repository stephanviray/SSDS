/**
 * Google Sheets Authentication Service
 * Handles user registration and login using Google Sheets as database
 */

class GoogleSheetsAuth {
  constructor(apiKey, spreadsheetId) {
    this.apiKey = apiKey;
    this.spreadsheetId = spreadsheetId;
    this.baseUrl = 'https://sheets.googleapis.com/v4/spreadsheets';
    this.usersSheet = 'Users'; // Sheet name for users
  }

  /**
   * Get all users from Google Sheets
   */
  async getUsers() {
    try {
      const range = `${this.usersSheet}!A:H`; // A=Username, B=Email, C=Password, D=FirstName, E=LastName, F=Phone, G=CreatedAt, H=Cameras
      const url = `${this.baseUrl}/${this.spreadsheetId}/values/${range}?key=${this.apiKey}`;
      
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
        password: row[2] || '', // Note: In production, passwords should be hashed
        firstname: row[3] || '',
        lastname: row[4] || '',
        phone_number: row[5] || '',
        createdAt: row[6] || '',
        cameras: this.parseCameras(row[7] || '[]')
      })).filter(user => user.username); // Filter out empty rows
      
      return users;
    } catch (error) {
      console.error('Error fetching users from Google Sheets:', error);
      throw error;
    }
  }

  /**
   * Add new user to Google Sheets
   */
  async addUser(userData) {
    try {
      // First, check if user already exists
      const existingUsers = await this.getUsers();
      const userExists = existingUsers.some(user => 
        user.username.toLowerCase() === userData.username.toLowerCase() || 
        user.email.toLowerCase() === userData.email.toLowerCase()
      );
      
      if (userExists) {
        throw new Error('User with this username or email already exists');
      }

      // Prepare user data for Google Sheets
      const newRow = [
        userData.username || '',
        userData.email || '',
        userData.password || '', // Note: In production, hash the password
        userData.firstname || '',
        userData.lastname || '',
        userData.phone_number || '',
        new Date().toISOString(),
        JSON.stringify([]) // Empty cameras array
      ];

      // Use the append method to add new row - Updated URL format
      const appendUrl = `${this.baseUrl}/${this.spreadsheetId}/values/${this.usersSheet}:append`;
      
      const response = await fetch(appendUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.apiKey}`, // Try Bearer token format
        },
        body: JSON.stringify({
          range: `${this.usersSheet}!A:H`,
          majorDimension: 'ROWS',
          values: [newRow]
        })
      });

      // If Bearer fails, try with API key parameter
      if (!response.ok && response.status === 401) {
        const fallbackUrl = `${this.baseUrl}/${this.spreadsheetId}/values/${this.usersSheet}:append?valueInputOption=RAW&key=${this.apiKey}`;
        
        const fallbackResponse = await fetch(fallbackUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            range: `${this.usersSheet}!A:H`,
            majorDimension: 'ROWS',
            values: [newRow]
          })
        });

        if (!fallbackResponse.ok) {
          const errorText = await fallbackResponse.text();
          throw new Error(`Google Sheets API error: ${fallbackResponse.status} - ${errorText}`);
        }

        const result = await fallbackResponse.json();
        console.log('User added to Google Sheets (fallback):', result);
      } else if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Google Sheets API error: ${response.status} - ${errorText}`);
      } else {
        const result = await response.json();
        console.log('User added to Google Sheets:', result);
      }
      
      return {
        success: true,
        user: {
          username: userData.username,
          email: userData.email,
          firstname: userData.firstname,
          lastname: userData.lastname,
          phone_number: userData.phone_number,
          cameras: []
        }
      };
    } catch (error) {
      console.error('Error adding user to Google Sheets:', error);
      throw error;
    }
  }

  /**
   * Authenticate user login
   */
  async loginUser(identifier, password) {
    try {
      const users = await this.getUsers();
      
      // Find user by username or email
      const user = users.find(u => 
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
        user: userWithoutPassword
      };
    } catch (error) {
      console.error('Error during login:', error);
      throw error;
    }
  }

  /**
   * Update user cameras in Google Sheets
   */
  async updateUserCameras(username, cameras) {
    try {
      const users = await this.getUsers();
      const userIndex = users.findIndex(u => u.username.toLowerCase() === username.toLowerCase());
      
      if (userIndex === -1) {
        throw new Error('User not found');
      }

      // Update cameras column (H = column 8, row = userIndex + 2 to account for header and 0-indexing)
      const range = `${this.usersSheet}!H${userIndex + 2}`;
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

      if (!response.ok) {
        throw new Error(`Failed to update user cameras: ${response.status}`);
      }

      return { success: true };
    } catch (error) {
      console.error('Error updating user cameras:', error);
      throw error;
    }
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
   * Initialize Google Sheets with headers if needed
   */
  async initializeSheet() {
    try {
      // Check if sheet exists and has headers
      const range = `${this.usersSheet}!A1:H1`;
      const url = `${this.baseUrl}/${this.spreadsheetId}/values/${range}?key=${this.apiKey}`;
      
      const response = await fetch(url);
      const data = await response.json();
      
      // If no data or wrong headers, create/update headers
      if (!data.values || data.values.length === 0) {
        const headers = ['Username', 'Email', 'Password', 'FirstName', 'LastName', 'Phone', 'CreatedAt', 'Cameras'];
        
        const updateUrl = `${this.baseUrl}/${this.spreadsheetId}/values/${this.usersSheet}!A1:H1?valueInputOption=RAW&key=${this.apiKey}`;
        
        await fetch(updateUrl, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            values: [headers]
          })
        });
        
        console.log('Google Sheets headers initialized');
      }
      
      return true;
    } catch (error) {
      console.error('Error initializing Google Sheets:', error);
      return false;
    }
  }

  /**
   * Test Google Sheets connection
   */
  async testConnection() {
    try {
      const range = `${this.usersSheet}!A1:A1`;
      const url = `${this.baseUrl}/${this.spreadsheetId}/values/${range}?key=${this.apiKey}`;
      
      const response = await fetch(url);
      if (response.ok) {
        console.log('✅ Google Sheets connection successful');
        return true;
      } else {
        console.error('❌ Google Sheets connection failed:', response.status);
        return false;
      }
    } catch (error) {
      console.error('❌ Google Sheets connection error:', error);
      return false;
    }
  }
}

export default GoogleSheetsAuth;
