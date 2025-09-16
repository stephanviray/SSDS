import React, { useState, useEffect, useCallback } from 'react';
import { Alert, Linking } from 'react-native';

// Google Drive API configuration
const GOOGLE_DRIVE_FOLDER_ID = '1pckAIrFdKgamBEL8908PRNqTpUcOeM96';
// You need to replace this with your actual Google API key
const GOOGLE_API_KEY = 'AIzaSyDqKxyNJuk0j-8W-4hrS9l1QE7LdAgFHlk';

class GoogleDriveService {
  constructor() {
    this.knownFiles = new Set();
    this.isMonitoring = false;
    this.monitoringInterval = null;
    this.onNewFileCallback = null;
  }

  // Set callback for when new files are detected
  setOnNewFileCallback(callback) {
    this.onNewFileCallback = callback;
  }

  // Start monitoring Google Drive folder
  startMonitoring(intervalMs = 30000) {
    if (this.isMonitoring) {
      console.log('🔍 Google Drive monitoring already running');
      return;
    }

    console.log('🔍 Starting Google Drive monitoring...');
    this.isMonitoring = true;

    // Initial check
    this.checkForNewFiles();

    // Set up interval
    this.monitoringInterval = setInterval(() => {
      this.checkForNewFiles();
    }, intervalMs);

    console.log('✅ Google Drive monitoring started');
  }

  // Stop monitoring
  stopMonitoring() {
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
      this.monitoringInterval = null;
    }
    this.isMonitoring = false;
    console.log('⏹️ Google Drive monitoring stopped');
  }

  // Check for new files in Google Drive folder
  async checkForNewFiles() {
    try {
      console.log('🔍 Checking Google Drive for new files...');
      
      const response = await fetch(
        `https://www.googleapis.com/drive/v3/files?q='${GOOGLE_DRIVE_FOLDER_ID}'+in+parents&key=${GOOGLE_API_KEY}&fields=files(id,name,createdTime,webViewLink)`
      );

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      
      if (!data.files) {
        console.log('📁 No files found in Google Drive folder');
        return;
      }

      console.log(`📁 Found ${data.files.length} files in Google Drive folder`);

      // Check for new files
      const newFiles = data.files.filter(file => {
        const isNew = !this.knownFiles.has(file.id);
        if (isNew) {
          this.knownFiles.add(file.id);
        }
        return isNew;
      });

      if (newFiles.length > 0) {
        console.log(`🆕 Found ${newFiles.length} new files!`);
        
        // Process each new file
        for (const file of newFiles) {
          await this.processNewFile(file);
        }
      } else {
        console.log('✅ No new files found');
      }

    } catch (error) {
      console.error('❌ Error checking Google Drive:', error);
    }
  }

  // Process a new file and extract smoke detection data
  async processNewFile(file) {
    try {
      console.log(`📄 Processing new file: ${file.name}`);

      // Extract confidence level from filename
      const confidenceMatch = file.name.match(/conf(\d+)/);
      const confidenceLevel = confidenceMatch ? parseInt(confidenceMatch[1]) / 100 : 0.8;

      // Extract timestamp from filename
      const timestampMatch = file.name.match(/(\d{8}_\d{6})/);
      const timestamp = timestampMatch ? timestampMatch[1] : new Date().toISOString();

      // Create smoke detection data
      const smokeData = {
        detectionId: `gdrive_${file.id}`,
        timestamp: new Date().toISOString(),
        cameraId: 'google_drive',
        location: 'Google Drive',
        filename: file.name,
        imageUrl: file.webViewLink,
        driveFolderUrl: `https://drive.google.com/drive/folders/${GOOGLE_DRIVE_FOLDER_ID}`,
        confidenceLevel: confidenceLevel,
        source: 'google_drive_direct'
      };

      console.log('🔥 Smoke detection data:', smokeData);

      // Call the callback if set
      if (this.onNewFileCallback) {
        this.onNewFileCallback(smokeData);
      }

    } catch (error) {
      console.error('❌ Error processing file:', error);
    }
  }

  // Get status
  getStatus() {
    return {
      isMonitoring: this.isMonitoring,
      knownFilesCount: this.knownFiles.size,
      folderId: GOOGLE_DRIVE_FOLDER_ID
    };
  }
}

// React hook for Google Drive monitoring
export const useGoogleDriveMonitor = (notificationService) => {
  const [driveService] = useState(() => new GoogleDriveService());
  const [isMonitoring, setIsMonitoring] = useState(false);
  const [status, setStatus] = useState(null);

  // Set up callback for new files
  useEffect(() => {
    if (notificationService) {
      driveService.setOnNewFileCallback((smokeData) => {
        console.log('🔔 New smoke detection from Google Drive:', smokeData);
        
        // Add notification to the app
        notificationService.addSmokeNotification({
          cameraId: smokeData.cameraId,
          location: smokeData.location,
          confidenceLevel: smokeData.confidenceLevel,
          imageUrl: smokeData.imageUrl,
          driveFolderUrl: smokeData.driveFolderUrl,
          detectionId: smokeData.detectionId,
          source: 'google_drive_direct'
        });

        // Show alert with option to open Google Drive
        Alert.alert(
          '🔥 Smoke Detected!',
          `New smoke detection found: ${smokeData.filename}\nConfidence: ${Math.round(smokeData.confidenceLevel * 100)}%`,
          [
            { text: 'OK', style: 'default' },
            { 
              text: 'View in Google Drive', 
              style: 'default',
              onPress: () => {
                if (smokeData.driveFolderUrl) {
                  Linking.openURL(smokeData.driveFolderUrl).catch(err => {
                    console.error('Failed to open Google Drive:', err);
                  });
                }
              }
            }
          ]
        );
      });
    }
  }, [notificationService, driveService]);

  // Start monitoring
  const startMonitoring = useCallback(() => {
    driveService.startMonitoring();
    setIsMonitoring(true);
    setStatus(driveService.getStatus());
  }, [driveService]);

  // Stop monitoring
  const stopMonitoring = useCallback(() => {
    driveService.stopMonitoring();
    setIsMonitoring(false);
    setStatus(driveService.getStatus());
  }, [driveService]);

  // Manual check
  const manualCheck = useCallback(async () => {
    await driveService.checkForNewFiles();
    setStatus(driveService.getStatus());
  }, [driveService]);

  // Update status
  useEffect(() => {
    const interval = setInterval(() => {
      setStatus(driveService.getStatus());
    }, 5000);

    return () => clearInterval(interval);
  }, [driveService]);

  return {
    startMonitoring,
    stopMonitoring,
    manualCheck,
    isMonitoring,
    status
  };
};

export default GoogleDriveService;
