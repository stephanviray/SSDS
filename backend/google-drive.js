import { google } from 'googleapis';
import fs from 'fs';
import path from 'path';

class GoogleDriveStorage {
  constructor(folderName = 'NVR_App_Files') {
    this.folderName = folderName;
    this.drive = null;
    this.folderId = null;
    this.initialized = false;
  }

  async initialize() {
    try {
      console.log('📁 Initializing Google Drive...');
      
      // Check for credentials
      const credentialsPath = './google_credentials.json';
      if (!fs.existsSync(credentialsPath)) {
        console.error('❌ Google credentials file not found!');
        return false;
      }

      // Load credentials
      const credentials = JSON.parse(fs.readFileSync(credentialsPath));
      
      const auth = new google.auth.JWT(
        credentials.client_email,
        null,
        credentials.private_key,
        ['https://www.googleapis.com/auth/drive.file']
      );

      this.drive = google.drive({ version: 'v3', auth });
      
      // Setup main folder
      await this.setupFolder();
      
      this.initialized = true;
      console.log('✅ Google Drive initialized successfully!');
      return true;

    } catch (error) {
      console.error('❌ Failed to initialize Google Drive:', error);
      return false;
    }
  }

  async setupFolder() {
    try {
      // Search for existing folder
      const response = await this.drive.files.list({
        q: `name='${this.folderName}' and mimeType='application/vnd.google-apps.folder'`,
        fields: 'files(id, name)',
      });

      if (response.data.files.length > 0) {
        this.folderId = response.data.files[0].id;
        console.log(`✅ Found existing folder: ${this.folderName}`);
      } else {
        // Create new folder
        const folderMetadata = {
          name: this.folderName,
          mimeType: 'application/vnd.google-apps.folder',
        };

        const folder = await this.drive.files.create({
          resource: folderMetadata,
          fields: 'id',
        });

        this.folderId = folder.data.id;
        console.log(`✅ Created new folder: ${this.folderName}`);
      }
    } catch (error) {
      console.error('Failed to setup folder:', error);
      throw error;
    }
  }

  async uploadFile(filePath, fileName = null, subfolder = null, metadata = {}) {
    try {
      if (!fs.existsSync(filePath)) {
        console.error(`File not found: ${filePath}`);
        return null;
      }

      const fileMetadata = {
        name: fileName || path.basename(filePath),
        parents: [await this.getOrCreateSubfolder(subfolder)],
        properties: metadata
      };

      const media = {
        mimeType: 'application/octet-stream',
        body: fs.createReadStream(filePath),
      };

      const response = await this.drive.files.create({
        resource: fileMetadata,
        media: media,
        fields: 'id,name,size,createdTime,webViewLink',
      });

      console.log(`✅ Uploaded file: ${fileMetadata.name}`);
      return response.data.id;

    } catch (error) {
      console.error('Failed to upload file:', error);
      return null;
    }
  }

  async uploadFromBuffer(buffer, fileName, mimeType = 'application/octet-stream', subfolder = null, metadata = {}) {
    try {
      const fileMetadata = {
        name: fileName,
        parents: [await this.getOrCreateSubfolder(subfolder)],
        properties: metadata
      };

      const media = {
        mimeType: mimeType,
        body: buffer,
      };

      const response = await this.drive.files.create({
        resource: fileMetadata,
        media: media,
        fields: 'id,name,size,createdTime,webViewLink',
      });

      console.log(`✅ Uploaded file from buffer: ${fileName}`);
      return response.data.id;

    } catch (error) {
      console.error('Failed to upload file from buffer:', error);
      return null;
    }
  }

  async downloadFile(fileId, localPath) {
    try {
      const response = await this.drive.files.get({
        fileId: fileId,
        alt: 'media',
      });

      fs.writeFileSync(localPath, response.data);
      console.log(`✅ Downloaded file to: ${localPath}`);
      return true;

    } catch (error) {
      console.error('Failed to download file:', error);
      return false;
    }
  }

  async getFileInfo(fileId) {
    try {
      const response = await this.drive.files.get({
        fileId: fileId,
        fields: 'id,name,size,createdTime,modifiedTime,webViewLink,webContentLink,properties'
      });

      return response.data;

    } catch (error) {
      console.error('Failed to get file info:', error);
      return null;
    }
  }

  async deleteFile(fileId) {
    try {
      await this.drive.files.delete({
        fileId: fileId,
      });

      console.log(`✅ Deleted file: ${fileId}`);
      return true;

    } catch (error) {
      console.error('Failed to delete file:', error);
      return false;
    }
  }

  async listFiles(subfolder = null, fileType = null, limit = 100) {
    try {
      const parentId = await this.getOrCreateSubfolder(subfolder);
      
      let query = `'${parentId}' in parents`;
      if (fileType) {
        query += ` and mimeType='${fileType}'`;
      }
      query += " and mimeType != 'application/vnd.google-apps.folder'";

      const response = await this.drive.files.list({
        q: query,
        pageSize: limit,
        fields: 'files(id,name,size,createdTime,modifiedTime,webViewLink,properties)',
      });

      return response.data.files || [];

    } catch (error) {
      console.error('Failed to list files:', error);
      return [];
    }
  }

  async getOrCreateSubfolder(subfolderName) {
    if (!subfolderName) {
      return this.folderId;
    }

    try {
      // Search for existing subfolder
      const response = await this.drive.files.list({
        q: `name='${subfolderName}' and '${this.folderId}' in parents and mimeType='application/vnd.google-apps.folder'`,
        fields: 'files(id, name)',
      });

      if (response.data.files.length > 0) {
        return response.data.files[0].id;
      } else {
        // Create new subfolder
        const folderMetadata = {
          name: subfolderName,
          parents: [this.folderId],
          mimeType: 'application/vnd.google-apps.folder',
        };

        const folder = await this.drive.files.create({
          resource: folderMetadata,
          fields: 'id',
        });

        console.log(`✅ Created subfolder: ${subfolderName}`);
        return folder.data.id;
      }
    } catch (error) {
      console.error('Failed to get/create subfolder:', error);
      return this.folderId;
    }
  }

  async getStorageStats() {
    try {
      const files = await this.listFiles(null, null, 1000);
      
      const totalFiles = files.length;
      const totalSize = files.reduce((sum, file) => sum + parseInt(file.size || 0), 0);
      
      // Group by file types
      const fileTypes = {};
      files.forEach(file => {
        const ext = path.extname(file.name).toLowerCase();
        fileTypes[ext] = (fileTypes[ext] || 0) + 1;
      });

      return {
        totalFiles,
        totalSizeBytes: totalSize,
        totalSizeMB: Math.round(totalSize / (1024 * 1024) * 100) / 100,
        fileTypes,
        folderId: this.folderId,
        folderName: this.folderName
      };

    } catch (error) {
      console.error('Failed to get storage stats:', error);
      return {};
    }
  }
}

export { GoogleDriveStorage };
