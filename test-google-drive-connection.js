#!/usr/bin/env node

/**
 * Test Google Drive API Connection
 * This script helps verify that your Google Drive API key and folder ID are working correctly
 */

// Configuration - Updated with your new API key
const GOOGLE_API_KEY = 'AIzaSyBwr8Skigo7gPORpcozHZOGsGeV2zN0RjQ';
const GOOGLE_DRIVE_FOLDER_ID = '1pckAIrFdKgamBEL8908PRNqTpUcOeM96';

async function testGoogleDriveConnection() {
  console.log('🔍 Testing Google Drive API connection...');
  console.log('📁 Folder ID:', GOOGLE_DRIVE_FOLDER_ID);
  console.log('🔑 API Key:', GOOGLE_API_KEY.substring(0, 10) + '...');
  console.log('');

  try {
    // Test 1: Check if we can access the folder
    console.log('📋 Test 1: Checking folder access...');
    const params = new URLSearchParams({
      q: `'${GOOGLE_DRIVE_FOLDER_ID}' in parents`,
      key: GOOGLE_API_KEY,
      fields: 'files(id,name,createdTime,webViewLink)',
      orderBy: 'createdTime desc',
      pageSize: '5',
      spaces: 'drive'
    });

    const apiUrl = `https://www.googleapis.com/drive/v3/files?${params.toString()}`;
    console.log('🌐 API URL:', apiUrl.replace(GOOGLE_API_KEY, 'API_KEY_HIDDEN'));

    const response = await fetch(apiUrl);

    if (!response.ok) {
      const errorText = await response.text();
      console.error('❌ API Request Failed!');
      console.error('Status:', response.status);
      console.error('Status Text:', response.statusText);
      console.error('Error Body:', errorText);
      
      // Provide specific guidance based on error
      if (response.status === 400) {
        if (errorText.includes('API key') || errorText.includes('expired') || errorText.includes('invalid')) {
          console.error('');
          console.error('🔑 API KEY ISSUE DETECTED!');
          console.error('💡 Your Google Drive API key appears to be invalid or expired.');
          console.error('🔧 Solution:');
          console.error('   1. Go to: https://console.cloud.google.com/apis/credentials');
          console.error('   2. Create a new API key');
          console.error('   3. Enable Google Drive API');
          console.error('   4. Update the GOOGLE_API_KEY in this script');
        } else if (errorText.includes('folder') || errorText.includes('not found')) {
          console.error('');
          console.error('📁 FOLDER ACCESS ISSUE DETECTED!');
          console.error('💡 The Google Drive folder cannot be accessed.');
          console.error('🔧 Solution:');
          console.error('   1. Check if the folder ID is correct:', GOOGLE_DRIVE_FOLDER_ID);
          console.error('   2. Ensure the folder exists and is accessible');
          console.error('   3. Verify the API key has permission to access this folder');
        }
      } else if (response.status === 403) {
        console.error('');
        console.error('🚫 PERMISSION ISSUE DETECTED!');
        console.error('💡 The API key does not have permission to access Google Drive.');
        console.error('🔧 Solution:');
        console.error('   1. Go to: https://console.cloud.google.com/apis/library/drive.googleapis.com');
        console.error('   2. Enable Google Drive API');
        console.error('   3. Ensure your API key has the correct permissions');
      }
      
      return false;
    }

    const data = await response.json();
    console.log('✅ API Request Successful!');
    console.log('📊 Response Data:');
    console.log('   Files found:', data.files ? data.files.length : 0);
    
    if (data.files && data.files.length > 0) {
      console.log('📄 Recent files:');
      data.files.slice(0, 3).forEach((file, index) => {
        console.log(`   ${index + 1}. ${file.name} (${file.id})`);
      });
    } else {
      console.log('📁 No files found in the folder (this is normal for empty folders)');
    }

    // Test 2: Check folder metadata
    console.log('');
    console.log('📋 Test 2: Checking folder metadata...');
    const folderResponse = await fetch(`https://www.googleapis.com/drive/v3/files/${GOOGLE_DRIVE_FOLDER_ID}?key=${GOOGLE_API_KEY}&fields=id,name,mimeType,createdTime`);
    
    if (folderResponse.ok) {
      const folderData = await folderResponse.json();
      console.log('✅ Folder metadata retrieved successfully!');
      console.log('📁 Folder Info:');
      console.log('   Name:', folderData.name);
      console.log('   ID:', folderData.id);
      console.log('   Type:', folderData.mimeType);
      console.log('   Created:', folderData.createdTime);
    } else {
      console.log('⚠️ Could not retrieve folder metadata (this might be normal)');
    }

    console.log('');
    console.log('🎉 Google Drive API connection test completed successfully!');
    console.log('✅ Your Google Drive integration should work correctly.');
    
    return true;

  } catch (error) {
    console.error('❌ Test failed with error:', error.message);
    console.error('');
    console.error('🔧 Troubleshooting steps:');
    console.error('   1. Check your internet connection');
    console.error('   2. Verify the API key is correct');
    console.error('   3. Ensure Google Drive API is enabled');
    console.error('   4. Check if the folder ID exists');
    
    return false;
  }
}

// Run the test
testGoogleDriveConnection().then(success => {
  if (success) {
    console.log('');
    console.log('🚀 Your Google Drive integration is ready to use!');
    process.exit(0);
  } else {
    console.log('');
    console.log('🔧 Please fix the issues above and run this test again.');
    process.exit(1);
  }
});
