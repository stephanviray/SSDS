/**
 * Simple Google Apps Script for Automatic User Registration
 * Deploy this as a web app to enable automatic writing to Google Sheets
 * 
 * Instructions:
 * 1. Open script.google.com
 * 2. Create new project
 * 3. Paste this code
 * 4. Deploy as web app
 * 5. Copy the web app URL to your React Native app
 */

function doPost(e) {
  try {
    // Parse the incoming data
    var data = JSON.parse(e.postData.contents);
    
    if (data.action === 'addUser') {
      return addUser(data.userData);
    } else if (data.action === 'updateUser') {
      return updateUser(data.username, data.userData);
    } else {
      return ContentService
        .createTextOutput(JSON.stringify({
          success: false,
          message: 'Invalid action'
        }))
        .setMimeType(ContentService.MimeType.JSON);
    }
  } catch (error) {
    return ContentService
      .createTextOutput(JSON.stringify({
        success: false,
        message: 'Error: ' + error.toString()
      }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet(e) {
  // Handle GET requests for testing
  return ContentService
    .createTextOutput(JSON.stringify({
      success: true,
      message: 'Google Apps Script is working!',
      timestamp: new Date().toISOString()
    }))
    .setMimeType(ContentService.MimeType.JSON);
}

function addUser(userData) {
  try {
    // Get the spreadsheet - UPDATE THIS WITH YOUR SPREADSHEET ID
    var SPREADSHEET_ID = '1hdKEDFpwFCTrv8S94eVkEHTk0mkTkWXTAXiW8KvnPko';
    var spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    
    // Get the first sheet (or specify sheet name)
    var sheet = spreadsheet.getSheets()[0]; // Uses first sheet
    
    // Check if headers exist, if not add them
    var range = sheet.getRange(1, 1, 1, 8);
    var headers = range.getValues()[0];
    
    var expectedHeaders = ['Username', 'Email', 'Password', 'FirstName', 'LastName', 'Phone', 'CreatedAt', 'Cameras'];
    
    // Add headers if they don't exist or are wrong
    if (!headers || headers.length === 0 || headers[0] !== 'Username') {
      sheet.getRange(1, 1, 1, expectedHeaders.length).setValues([expectedHeaders]);
      
      // Format headers (bold, background color)
      sheet.getRange(1, 1, 1, expectedHeaders.length)
        .setFontWeight('bold')
        .setBackground('#E8F0FE');
    }
    
    // Check if user already exists
    var dataRange = sheet.getDataRange();
    var values = dataRange.getValues();
    
    for (var i = 1; i < values.length; i++) {
      var row = values[i];
      if (row[0] === userData.username || row[1] === userData.email) {
        return ContentService
          .createTextOutput(JSON.stringify({
            success: false,
            message: 'User with this username or email already exists'
          }))
          .setMimeType(ContentService.MimeType.JSON);
      }
    }
    
    // Find the next empty row
    var lastRow = sheet.getLastRow();
    var nextRow = lastRow + 1;
    
    // Prepare user data row
    var userRow = [
      userData.username || '',
      userData.email || '',
      userData.password || '',
      userData.firstname || '',
      userData.lastname || '',
      userData.phone_number || '',
      userData.createdAt || new Date().toISOString(),
      JSON.stringify(userData.cameras || [])
    ];
    
    // Add the user data
    sheet.getRange(nextRow, 1, 1, userRow.length).setValues([userRow]);
    
    // Auto-resize columns
    sheet.autoResizeColumns(1, userRow.length);
    
    return ContentService
      .createTextOutput(JSON.stringify({
        success: true,
        message: 'User added successfully',
        row: nextRow,
        user: userData
      }))
      .setMimeType(ContentService.MimeType.JSON);
      
  } catch (error) {
    return ContentService
      .createTextOutput(JSON.stringify({
        success: false,
        message: 'Error adding user: ' + error.toString()
      }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function updateUser(username, userData) {
  try {
    // Get the spreadsheet
    var SPREADSHEET_ID = '1hdKEDFpwFCTrv8S94eVkEHTk0mkTkWXTAXiW8KvnPko';
    var spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    var sheet = spreadsheet.getSheets()[0];
    
    // Find the user row
    var dataRange = sheet.getDataRange();
    var values = dataRange.getValues();
    
    for (var i = 1; i < values.length; i++) {
      var row = values[i];
      if (row[0] === username) {
        // Update the user data
        var updatedRow = [
          userData.username || row[0],
          userData.email || row[1],
          userData.password || row[2],
          userData.firstname || row[3],
          userData.lastname || row[4],
          userData.phone_number || row[5],
          row[6], // Keep original creation date
          JSON.stringify(userData.cameras || [])
        ];
        
        sheet.getRange(i + 1, 1, 1, updatedRow.length).setValues([updatedRow]);
        
        return ContentService
          .createTextOutput(JSON.stringify({
            success: true,
            message: 'User updated successfully',
            row: i + 1
          }))
          .setMimeType(ContentService.MimeType.JSON);
      }
    }
    
    return ContentService
      .createTextOutput(JSON.stringify({
        success: false,
        message: 'User not found'
      }))
      .setMimeType(ContentService.MimeType.JSON);
      
  } catch (error) {
    return ContentService
      .createTextOutput(JSON.stringify({
        success: false,
        message: 'Error updating user: ' + error.toString()
      }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

// Test function (you can run this in the script editor to test)
function testAddUser() {
  var testUser = {
    username: 'testuser',
    email: 'test@example.com',
    password: 'password123',
    firstname: 'Test',
    lastname: 'User',
    phone_number: '1234567890',
    createdAt: new Date().toISOString(),
    cameras: []
  };
  
  var result = addUser(testUser);
  console.log(result.getContent());
}