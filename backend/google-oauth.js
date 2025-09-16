// Google OAuth2 integration for Drive access
import { google } from 'googleapis';
import fs from 'fs';

class GoogleOAuthService {
  constructor() {
    this.oauth2Client = null;
    this.drive = null;
    this.sheets = null;
    this.tokens = null;
  }

  async initializeWithAuthCode(authCode) {
    try {
      console.log('🔐 Initializing Google OAuth with authorization code...');
      
      // You'll need to create OAuth2 credentials in Google Cloud Console
      // For now, using common redirect URI
      const oauth2Client = new google.auth.OAuth2(
        'YOUR_CLIENT_ID',     // You'll need to get this from Google Cloud Console
        'YOUR_CLIENT_SECRET', // You'll need to get this from Google Cloud Console
        'urn:ietf:wg:oauth:2.0:oob' // Out-of-band redirect
      );

      // Exchange authorization code for tokens
      const { tokens } = await oauth2Client.getToken(authCode);
      oauth2Client.setCredentials(tokens);
      
      this.oauth2Client = oauth2Client;
      this.tokens = tokens;
      
      // Initialize Google services
      this.drive = google.drive({ version: 'v3', auth: oauth2Client });
      this.sheets = google.sheets({ version: 'v4', auth: oauth2Client });
      
      console.log('✅ Google OAuth initialized successfully!');
      console.log('🔑 Access Token:', tokens.access_token?.substring(0, 20) + '...');
      
      return true;
    } catch (error) {
      console.error('❌ OAuth initialization failed:', error.message);
      return false;
    }
  }

  async saveTokens(filePath = './google_tokens.json') {
    try {
      if (this.tokens) {
        fs.writeFileSync(filePath, JSON.stringify(this.tokens, null, 2));
        console.log('💾 Tokens saved to:', filePath);
        return true;
      }
      return false;
    } catch (error) {
      console.error('❌ Failed to save tokens:', error);
      return false;
    }
  }

  async loadTokens(filePath = './google_tokens.json') {
    try {
      if (fs.existsSync(filePath)) {
        const tokens = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        
        if (!this.oauth2Client) {
          const oauth2Client = new google.auth.OAuth2(
            'YOUR_CLIENT_ID',
            'YOUR_CLIENT_SECRET',
            'urn:ietf:wg:oauth:2.0:oob'
          );
          this.oauth2Client = oauth2Client;
        }
        
        this.oauth2Client.setCredentials(tokens);
        this.tokens = tokens;
        
        // Initialize services
        this.drive = google.drive({ version: 'v3', auth: this.oauth2Client });
        this.sheets = google.sheets({ version: 'v4', auth: this.oauth2Client });
        
        console.log('✅ Tokens loaded from file');
        return true;
      }
      return false;
    } catch (error) {
      console.error('❌ Failed to load tokens:', error);
      return false;
    }
  }

  async uploadImageToDrive(imageBuffer, filename, folderId = null) {
    try {
      if (!this.drive) {
        throw new Error('Drive service not initialized');
      }

      const fileMetadata = {
        name: filename,
        parents: folderId ? [folderId] : undefined
      };

      const media = {
        mimeType: 'image/jpeg',
        body: imageBuffer
      };

      const response = await this.drive.files.create({
        resource: fileMetadata,
        media: media,
        fields: 'id,name,webViewLink,webContentLink'
      });

      console.log('✅ Image uploaded to Drive:', response.data.name);
      return {
        fileId: response.data.id,
        webViewLink: response.data.webViewLink,
        webContentLink: response.data.webContentLink,
        name: response.data.name
      };
    } catch (error) {
      console.error('❌ Drive upload failed:', error);
      return null;
    }
  }

  async createSmokeDetectionFolder() {
    try {
      if (!this.drive) {
        throw new Error('Drive service not initialized');
      }

      const folderMetadata = {
        name: 'Smoke_Detection_Images',
        mimeType: 'application/vnd.google-apps.folder'
      };

      const response = await this.drive.files.create({
        resource: folderMetadata,
        fields: 'id,name'
      });

      console.log('✅ Created folder:', response.data.name);
      return response.data.id;
    } catch (error) {
      console.error('❌ Folder creation failed:', error);
      return null;
    }
  }

  async appendToSheet(spreadsheetId, range, values) {
    try {
      if (!this.sheets) {
        throw new Error('Sheets service not initialized');
      }

      const response = await this.sheets.spreadsheets.values.append({
        spreadsheetId: spreadsheetId,
        range: range,
        valueInputOption: 'RAW',
        resource: {
          values: [values]
        }
      });

      console.log('✅ Data appended to sheet');
      return response.data;
    } catch (error) {
      console.error('❌ Sheet append failed:', error);
      return null;
    }
  }
}

export { GoogleOAuthService };
