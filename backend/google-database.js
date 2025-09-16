import { GoogleSpreadsheet } from 'google-spreadsheet';
import { JWT } from 'google-auth-library';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';

class GoogleSheetsDB {
  constructor(spreadsheetName = 'NVR_App_Database') {
    this.spreadsheetName = spreadsheetName;
    this.doc = null;
    this.sheets = {};
    this.initialized = false;
  }

  async initialize() {
    try {
      console.log('🔐 Initializing Google Sheets...');
      
      // Check for credentials
      const credentialsPath = './google_credentials.json';
      if (!fs.existsSync(credentialsPath)) {
        console.error('❌ Google credentials file not found!');
        console.log('\n📋 Setup Instructions:');
        console.log('1. Go to https://console.cloud.google.com/');
        console.log('2. Create a new project or select existing one');
        console.log('3. Enable Google Sheets API and Google Drive API');
        console.log('4. Create Service Account credentials');
        console.log('5. Download JSON key and save as "google_credentials.json"');
        return false;
      }

      // Load credentials
      const serviceAccountAuth = new JWT({
        keyFile: credentialsPath,
        scopes: [
          'https://www.googleapis.com/auth/spreadsheets',
          'https://www.googleapis.com/auth/drive.file',
        ],
      });

      // Create or open spreadsheet
      try {
        // Try to find existing spreadsheet by name
        const files = await this.searchSpreadsheets(serviceAccountAuth);
        let spreadsheetId = null;
        
        for (const file of files) {
          if (file.name === this.spreadsheetName) {
            spreadsheetId = file.id;
            break;
          }
        }

        if (spreadsheetId) {
          this.doc = new GoogleSpreadsheet(spreadsheetId, serviceAccountAuth);
          console.log('✅ Found existing spreadsheet');
        } else {
          // Create new spreadsheet
          this.doc = await GoogleSpreadsheet.createNewSpreadsheetDocument(
            serviceAccountAuth,
            { title: this.spreadsheetName }
          );
          console.log('✅ Created new spreadsheet');
        }

      } catch (error) {
        console.error('Error with spreadsheet:', error);
        return false;
      }

      await this.doc.loadInfo();
      await this.setupWorksheets();
      
      this.initialized = true;
      console.log('✅ Google Sheets initialized successfully!');
      return true;

    } catch (error) {
      console.error('❌ Failed to initialize Google Sheets:', error);
      return false;
    }
  }

  async searchSpreadsheets(auth) {
    const { google } = await import('googleapis');
    const drive = google.drive({ version: 'v3', auth });
    
    const response = await drive.files.list({
      q: "mimeType='application/vnd.google-apps.spreadsheet'",
      fields: 'files(id, name)',
    });
    
    return response.data.files || [];
  }

  async setupWorksheets() {
    const worksheets = {
      users: ['user_id', 'email', 'username', 'full_name', 'created_at', 'last_login', 'is_active', 'profile_data'],
      cameras: ['camera_id', 'user_id', 'camera_name', 'ip_address', 'port', 'username', 'password', 'stream_url', 'created_at', 'is_active', 'location', 'description'],
      recordings: ['recording_id', 'camera_id', 'user_id', 'filename', 'file_path', 'duration', 'file_size', 'created_at', 'recording_type', 'thumbnail_url', 'drive_file_id'],
      settings: ['setting_id', 'user_id', 'setting_key', 'setting_value', 'created_at', 'updated_at', 'description'],
      shares: ['share_id', 'owner_user_id', 'camera_id', 'target_user_id', 'status', 'permissions', 'created_at']
    };

    for (const [sheetName, headers] of Object.entries(worksheets)) {
      try {
        let sheet = this.doc.sheetsByTitle[sheetName];
        
        if (!sheet) {
          sheet = await this.doc.addSheet({ 
            title: sheetName,
            headerValues: headers
          });
          console.log(`✅ Created worksheet: ${sheetName}`);
        } else {
          console.log(`✅ Found existing worksheet: ${sheetName}`);
        }
        
        this.sheets[sheetName] = sheet;
      } catch (error) {
        console.error(`Error setting up worksheet ${sheetName}:`, error);
      }
    }
  }

  // User methods
  async createUser({ email, username, fullName, profileData = {} }) {
    try {
      const userId = uuidv4();
      const userData = {
        user_id: userId,
        email,
        username,
        full_name: fullName,
        created_at: new Date().toISOString(),
        last_login: '',
        is_active: 'true',
        profile_data: JSON.stringify(profileData)
      };

      await this.sheets.users.addRow(userData);
      console.log(`✅ Created user: ${username}`);
      return userId;
    } catch (error) {
      console.error('Failed to create user:', error);
      return null;
    }
  }

  async getUser({ email, username, userId }) {
    try {
      const rows = await this.sheets.users.getRows();
      
      for (const row of rows) {
        if (
          (email && row.get('email') === email) ||
          (username && row.get('username') === username) ||
          (userId && row.get('user_id') === userId)
        ) {
          return {
            user_id: row.get('user_id'),
            email: row.get('email'),
            username: row.get('username'),
            full_name: row.get('full_name'),
            created_at: row.get('created_at'),
            last_login: row.get('last_login'),
            is_active: row.get('is_active'),
            profile_data: this.parseJSON(row.get('profile_data'))
          };
        }
      }
      return null;
    } catch (error) {
      console.error('Failed to get user:', error);
      return null;
    }
  }

  async updateUser(userId, data) {
    try {
      const rows = await this.sheets.users.getRows();
      
      for (const row of rows) {
        if (row.get('user_id') === userId) {
          Object.keys(data).forEach(key => {
            if (typeof data[key] === 'object') {
              row.set(key, JSON.stringify(data[key]));
            } else {
              row.set(key, data[key]);
            }
          });
          await row.save();
          console.log(`✅ Updated user: ${userId}`);
          return true;
        }
      }
      return false;
    } catch (error) {
      console.error('Failed to update user:', error);
      return false;
    }
  }

  // Camera methods
  async addCamera({ userId, cameraName, ipAddress, port, username, password, streamUrl, location, description }) {
    try {
      const cameraId = uuidv4();
      const cameraData = {
        camera_id: cameraId,
        user_id: userId,
        camera_name: cameraName,
        ip_address: ipAddress,
        port: port.toString(),
        username,
        password,
        stream_url: streamUrl,
        created_at: new Date().toISOString(),
        is_active: 'true',
        location,
        description
      };

      await this.sheets.cameras.addRow(cameraData);
      console.log(`✅ Added camera: ${cameraName}`);
      return cameraId;
    } catch (error) {
      console.error('Failed to add camera:', error);
      return null;
    }
  }

  async getUserCameras(userId) {
    try {
      const rows = await this.sheets.cameras.getRows();
      const cameras = [];
      
      for (const row of rows) {
        if (row.get('user_id') === userId) {
          cameras.push({
            camera_id: row.get('camera_id'),
            user_id: row.get('user_id'),
            camera_name: row.get('camera_name'),
            ip_address: row.get('ip_address'),
            port: parseInt(row.get('port')),
            username: row.get('username'),
            password: row.get('password'),
            stream_url: row.get('stream_url'),
            created_at: row.get('created_at'),
            is_active: row.get('is_active') === 'true',
            location: row.get('location'),
            description: row.get('description')
          });
        }
      }
      
      return cameras;
    } catch (error) {
      console.error('Failed to get cameras:', error);
      return [];
    }
  }

  async deleteCamera(cameraId) {
    try {
      const rows = await this.sheets.cameras.getRows();
      
      for (const row of rows) {
        if (row.get('camera_id') === cameraId) {
          await row.delete();
          console.log(`✅ Deleted camera: ${cameraId}`);
          return true;
        }
      }
      return false;
    } catch (error) {
      console.error('Failed to delete camera:', error);
      return false;
    }
  }

  // Share methods
  async createShare({ ownerUserId, cameraId, targetUserId, permissions = 'view' }) {
    try {
      const shareId = uuidv4();
      const shareData = {
        share_id: shareId,
        owner_user_id: ownerUserId,
        camera_id: cameraId,
        target_user_id: targetUserId,
        status: 'pending',
        permissions,
        created_at: new Date().toISOString()
      };
      await this.sheets.shares.addRow(shareData);
      return shareId;
    } catch (error) {
      console.error('Failed to create share:', error);
      return null;
    }
  }

  async approveShare(shareId) {
    try {
      const rows = await this.sheets.shares.getRows();
      for (const row of rows) {
        if (row.get('share_id') === shareId) {
          row.set('status', 'approved');
          await row.save();
          return true;
        }
      }
      return false;
    } catch (error) {
      console.error('Failed to approve share:', error);
      return false;
    }
  }

  async rejectShare(shareId) {
    try {
      const rows = await this.sheets.shares.getRows();
      for (const row of rows) {
        if (row.get('share_id') === shareId) {
          await row.delete();
          return true;
        }
      }
      return false;
    } catch (error) {
      console.error('Failed to reject share:', error);
      return false;
    }
  }

  async getPendingSharesForUser(userId) {
    try {
      const rows = await this.sheets.shares.getRows();
      const shares = [];
      for (const row of rows) {
        if (row.get('target_user_id') === userId && row.get('status') === 'pending') {
          shares.push({
            share_id: row.get('share_id'),
            owner_user_id: row.get('owner_user_id'),
            camera_id: row.get('camera_id'),
            target_user_id: row.get('target_user_id'),
            status: row.get('status'),
            permissions: row.get('permissions'),
            created_at: row.get('created_at')
          });
        }
      }
      return shares;
    } catch (error) {
      console.error('Failed to get pending shares:', error);
      return [];
    }
  }

  async getSharedCamerasForUser(userId) {
    try {
      const shareRows = await this.sheets.shares.getRows();
      const cameraRows = await this.sheets.cameras.getRows();
      const result = [];
      for (const share of shareRows) {
        if (share.get('target_user_id') === userId && share.get('status') === 'approved') {
          const cameraId = share.get('camera_id');
          for (const cam of cameraRows) {
            if (cam.get('camera_id') === cameraId) {
              result.push({
                camera_id: cam.get('camera_id'),
                user_id: cam.get('user_id'),
                camera_name: cam.get('camera_name'),
                ip_address: cam.get('ip_address'),
                port: parseInt(cam.get('port')),
                username: cam.get('username'),
                password: cam.get('password'),
                stream_url: cam.get('stream_url'),
                created_at: cam.get('created_at'),
                is_active: cam.get('is_active') === 'true',
                location: cam.get('location'),
                description: cam.get('description'),
                is_shared: true
              });
              break;
            }
          }
        }
      }
      return result;
    } catch (error) {
      console.error('Failed to get shared cameras:', error);
      return [];
    }
  }

  // Recording methods
  async saveRecording({ cameraId, userId, filename, filePath, duration, recordingType }) {
    try {
      const recordingId = uuidv4();
      const recordingData = {
        recording_id: recordingId,
        camera_id: cameraId,
        user_id: userId,
        filename,
        file_path: filePath,
        duration: duration.toString(),
        file_size: '0', // Will be updated when file is uploaded
        created_at: new Date().toISOString(),
        recording_type: recordingType,
        thumbnail_url: '',
        drive_file_id: ''
      };

      await this.sheets.recordings.addRow(recordingData);
      console.log(`✅ Saved recording: ${filename}`);
      return recordingId;
    } catch (error) {
      console.error('Failed to save recording:', error);
      return null;
    }
  }

  async getUserRecordings(userId, cameraId = null) {
    try {
      const rows = await this.sheets.recordings.getRows();
      const recordings = [];
      
      for (const row of rows) {
        if (row.get('user_id') === userId && (!cameraId || row.get('camera_id') === cameraId)) {
          recordings.push({
            recording_id: row.get('recording_id'),
            camera_id: row.get('camera_id'),
            user_id: row.get('user_id'),
            filename: row.get('filename'),
            file_path: row.get('file_path'),
            duration: parseFloat(row.get('duration')),
            file_size: parseInt(row.get('file_size')),
            created_at: row.get('created_at'),
            recording_type: row.get('recording_type'),
            thumbnail_url: row.get('thumbnail_url'),
            drive_file_id: row.get('drive_file_id')
          });
        }
      }
      
      return recordings;
    } catch (error) {
      console.error('Failed to get recordings:', error);
      return [];
    }
  }

  // Settings methods
  async setSetting(userId, key, value, description = '') {
    try {
      // Check if setting exists
      const rows = await this.sheets.settings.getRows();
      
      for (const row of rows) {
        if (row.get('user_id') === userId && row.get('setting_key') === key) {
          // Update existing
          row.set('setting_value', typeof value === 'object' ? JSON.stringify(value) : value.toString());
          row.set('updated_at', new Date().toISOString());
          await row.save();
          return true;
        }
      }
      
      // Create new setting
      const settingId = uuidv4();
      const settingData = {
        setting_id: settingId,
        user_id: userId,
        setting_key: key,
        setting_value: typeof value === 'object' ? JSON.stringify(value) : value.toString(),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        description
      };

      await this.sheets.settings.addRow(settingData);
      return true;
    } catch (error) {
      console.error('Failed to set setting:', error);
      return false;
    }
  }

  async getUserSettings(userId) {
    try {
      const rows = await this.sheets.settings.getRows();
      const settings = {};
      
      for (const row of rows) {
        if (row.get('user_id') === userId) {
          const key = row.get('setting_key');
          const value = this.parseJSON(row.get('setting_value'));
          settings[key] = value;
        }
      }
      
      return settings;
    } catch (error) {
      console.error('Failed to get settings:', error);
      return {};
    }
  }

  async getStats() {
    try {
      const stats = {};
      
      for (const [sheetName, sheet] of Object.entries(this.sheets)) {
        const rows = await sheet.getRows();
        stats[sheetName] = rows.length;
      }
      
      stats.spreadsheet_url = this.doc.spreadsheetUrl;
      return stats;
    } catch (error) {
      console.error('Failed to get stats:', error);
      return {};
    }
  }

  parseJSON(str) {
    try {
      return JSON.parse(str);
    } catch {
      return str;
    }
  }
}

export { GoogleSheetsDB };
