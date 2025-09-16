/**
 * Google Apps Script for Automatic Google Sheets Writing
 * Deploy this as a web app to enable automatic writing to your Google Sheets
 * 
 * SETUP INSTRUCTIONS:
 * 1. Go to https://script.google.com/
 * 2. Create a new project
 * 3. Paste this code
 * 4. Save and deploy as web app
 * 5. Set permissions to "Anyone can access"
 * 6. Copy the web app URL and use it in your React Native app
 */

// Your Google Spreadsheet ID
const SPREADSHEET_ID = '1hdKEDFpwFCTrv8S94eVkEHTk0mkTkWXTAXiW8KvnPko';

/**
 * Main function to handle HTTP requests
 */
function doPost(e) {
  try {
    // Parse the request
    const requestData = JSON.parse(e.postData.contents);
    const action = requestData.action;
    
    console.log('Received request:', action);
    
    switch (action) {
      case 'addUser':
        return addUser(requestData.userData);
      
      case 'updateUser':
        return updateUser(requestData.username, requestData.userData);
      
      case 'updateCameras':
        return updateUserCameras(requestData.username, requestData.cameras);
      
      case 'initHeaders':
        return initializeHeaders();
      
      case 'getUsers':
        return getUsers();
      
      default:
        return createResponse(false, 'Unknown action: ' + action);
    }
    
  } catch (error) {
    console.error('Error processing request:', error);
    return createResponse(false, 'Error: ' + error.message);
  }
}

/**
 * Handle GET requests for testing
 */
function doGet(e) {
  return ContentService
    .createTextOutput('Google Sheets Auto Writer is running! Use POST requests for operations.')
    .setMimeType(ContentService.MimeType.TEXT);
}

/**
 * Add a new user to the Google Sheet
 */
function addUser(userData) {
  try {
    const sheet = getOrCreateUsersSheet();
    
    // Check if user already exists
    const existingUsers = getAllUsers(sheet);
    const userExists = existingUsers.some(user => 
      user[0] && (user[0].toLowerCase() === userData.username.toLowerCase() || 
      user[1] && user[1].toLowerCase() === userData.email.toLowerCase())
    );
    
    if (userExists) {
      return createResponse(false, 'User with this username or email already exists');
    }
    
    // Prepare user data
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
    
    // Add the row
    sheet.appendRow(newRow);
    
    console.log('User added successfully:', userData.username);
    return createResponse(true, 'User added successfully', {
      username: userData.username,
      email: userData.email
    });
    
  } catch (error) {
    console.error('Error adding user:', error);
    return createResponse(false, 'Error adding user: ' + error.message);
  }
}

/**
 * Update existing user data
 */
function updateUser(username, userData) {
  try {
    const sheet = getOrCreateUsersSheet();
    const users = getAllUsers(sheet);
    
    // Find user row (add 2 to account for header and 0-based indexing)
    let userRowIndex = -1;
    for (let i = 0; i < users.length; i++) {
      if (users[i][0] && users[i][0].toLowerCase() === username.toLowerCase()) {
        userRowIndex = i + 2; // +2 for header row and 1-based indexing
        break;
      }
    }
    
    if (userRowIndex === -1) {
      return createResponse(false, 'User not found: ' + username);
    }
    
    // Update the row
    const updatedRow = [
      userData.username || username,
      userData.email || '',
      userData.password || '',
      userData.firstname || '',
      userData.lastname || '',
      userData.phone_number || '',
      userData.createdAt || new Date().toISOString(),
      JSON.stringify(userData.cameras || [])
    ];
    
    // Update the range
    const range = sheet.getRange(userRowIndex, 1, 1, 8);
    range.setValues([updatedRow]);
    
    console.log('User updated successfully:', username);
    return createResponse(true, 'User updated successfully');
    
  } catch (error) {
    console.error('Error updating user:', error);
    return createResponse(false, 'Error updating user: ' + error.message);
  }
}

/**
 * Update user cameras specifically
 */
function updateUserCameras(username, cameras) {
  try {
    const sheet = getOrCreateUsersSheet();
    const users = getAllUsers(sheet);
    
    // Find user row
    let userRowIndex = -1;
    for (let i = 0; i < users.length; i++) {
      if (users[i][0] && users[i][0].toLowerCase() === username.toLowerCase()) {
        userRowIndex = i + 2; // +2 for header row and 1-based indexing
        break;
      }
    }
    
    if (userRowIndex === -1) {
      return createResponse(false, 'User not found: ' + username);
    }
    
    // Update cameras column (H = column 8)
    const cell = sheet.getRange(userRowIndex, 8);
    cell.setValue(JSON.stringify(cameras));
    
    console.log('Cameras updated successfully for user:', username);
    return createResponse(true, 'Cameras updated successfully');
    
  } catch (error) {
    console.error('Error updating cameras:', error);
    return createResponse(false, 'Error updating cameras: ' + error.message);
  }
}

/**
 * Initialize headers in the sheet
 */
function initializeHeaders() {
  try {
    const sheet = getOrCreateUsersSheet();
    
    // Check if headers already exist
    const firstRow = sheet.getRange(1, 1, 1, 8).getValues()[0];
    if (firstRow[0] === 'Username') {
      return createResponse(true, 'Headers already exist');
    }
    
    // Add headers
    const headers = ['Username', 'Email', 'Password', 'FirstName', 'LastName', 'Phone', 'CreatedAt', 'Cameras'];
    sheet.getRange(1, 1, 1, 8).setValues([headers]);
    
    // Format headers
    const headerRange = sheet.getRange(1, 1, 1, 8);
    headerRange.setFontWeight('bold');
    headerRange.setBackground('#4285f4');
    headerRange.setFontColor('#ffffff');
    
    console.log('Headers initialized successfully');
    return createResponse(true, 'Headers initialized successfully');
    
  } catch (error) {
    console.error('Error initializing headers:', error);
    return createResponse(false, 'Error initializing headers: ' + error.message);
  }
}

/**
 * Get all users from the sheet
 */
function getUsers() {
  try {
    const sheet = getOrCreateUsersSheet();
    const users = getAllUsers(sheet);
    
    // Convert to user objects
    const userObjects = users.map(row => ({
      username: row[0] || '',
      email: row[1] || '',
      password: row[2] || '',
      firstname: row[3] || '',
      lastname: row[4] || '',
      phone_number: row[5] || '',
      createdAt: row[6] || '',
      cameras: parseJSON(row[7] || '[]')
    })).filter(user => user.username);
    
    return createResponse(true, 'Users retrieved successfully', { users: userObjects });
    
  } catch (error) {
    console.error('Error getting users:', error);
    return createResponse(false, 'Error getting users: ' + error.message);
  }
}

/**
 * Get or create the Users sheet
 */
function getOrCreateUsersSheet() {
  const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
  
  // Try to get existing Users sheet
  let sheet = spreadsheet.getSheetByName('Users');
  
  if (!sheet) {
    console.log('Creating Users sheet...');
    sheet = spreadsheet.insertSheet('Users');
    
    // Initialize headers
    const headers = ['Username', 'Email', 'Password', 'FirstName', 'LastName', 'Phone', 'CreatedAt', 'Cameras'];
    sheet.getRange(1, 1, 1, 8).setValues([headers]);
    
    // Format headers
    const headerRange = sheet.getRange(1, 1, 1, 8);
    headerRange.setFontWeight('bold');
    headerRange.setBackground('#4285f4');
    headerRange.setFontColor('#ffffff');
  }
  
  return sheet;
}

/**
 * Get all user data from sheet (excluding headers)
 */
function getAllUsers(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) {
    return []; // No data rows
  }
  
  const dataRange = sheet.getRange(2, 1, lastRow - 1, 8);
  return dataRange.getValues();
}

/**
 * Create standardized response
 */
function createResponse(success, message, data = null) {
  const response = {
    success: success,
    message: message,
    timestamp: new Date().toISOString()
  };
  
  if (data) {
    response.data = data;
  }
  
  return ContentService
    .createTextOutput(JSON.stringify(response))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Parse JSON safely
 */
function parseJSON(jsonString) {
  try {
    return JSON.parse(jsonString);
  } catch (error) {
    return [];
  }
}

/**
 * Test function for manual testing
 */
function testScript() {
  const testUser = {
    username: 'testuser2',
    email: 'test2@example.com',
    password: 'password123',
    firstname: 'Test',
    lastname: 'User2',
    phone_number: '+1234567890',
    cameras: []
  };
  
  const result = addUser(testUser);
  console.log('Test result:', result.getContent());
}
