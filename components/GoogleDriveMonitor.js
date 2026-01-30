import React, { useState, useEffect, useCallback } from 'react';
import { Alert, Linking } from 'react-native';
import cameraAuthService from './CameraAuthorizationService';
import FirebaseAuthService from '../services/FirebaseAuthService';

// Google Drive API configuration
const GOOGLE_DRIVE_FOLDER_ID = '1pckAIrFdKgamBEL8908PRNqTpUcOeM96';
const GOOGLE_API_KEY = 'AIzaSyDqKxyNJuk0j-8W-4hrS9l1QE7LdAgFHlk';

class GoogleDriveService {
  constructor() {
    this.knownFiles = new Set();
    this.isMonitoring = false;
    this.monitoringInterval = null;
    this.onNewFileCallback = null;
    this.currentUser = null; // Track current user for filtering
  }

  // Set current user context for notifications
  setCurrentUser(user) {
    this.currentUser = user;
  }

  // Set callback for when new files are detected
  setOnNewFileCallback(callback) {
    this.onNewFileCallback = callback;
  }

  // Start monitoring Google Drive folder
  startMonitoring(intervalMs = 1000) {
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

  // Extract camera IP from filename
  extractCameraIPFromFilename(filename) {
    // Try different patterns for camera IP extraction
    const patterns = [
      // Pattern: smoke_detection_2024-01-15_14-30-25_192.168.1.100_conf85.jpg
      /(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})/,
      // Pattern: cam_192_168_1_100_smoke_detected.jpg  
      /cam_(\d{1,3})_(\d{1,3})_(\d{1,3})_(\d{1,3})/,
      // Pattern: detection_ip192-168-1-100_conf80.jpg
      /ip(\d{1,3})-(\d{1,3})-(\d{1,3})-(\d{1,3})/,
      // Pattern: 192-168-1-100_smoke_detection.jpg
      /(\d{1,3})-(\d{1,3})-(\d{1,3})-(\d{1,3})/
    ];

    for (const pattern of patterns) {
      const match = filename.match(pattern);
      if (match) {
        if (match.length === 2) {
          // Direct IP match (192.168.1.100)
          return match[1];
        } else if (match.length === 5) {
          // Segmented IP match (192_168_1_100 or 192-168-1-100)
          return `${match[1]}.${match[2]}.${match[3]}.${match[4]}`;
        }
      }
    }

    console.warn('⚠️ Could not extract camera IP from filename:', filename);
    return null;
  }

  // Extract location from filename or use IP-based location
  extractLocationFromFilename(filename, cameraIP) {
    // Try to extract location from filename
    const locationPatterns = [
      /location_([^_]+)/,
      /loc_([^_]+)/,
      /_([a-zA-Z]+[a-zA-Z\s]+)_/
    ];

    for (const pattern of locationPatterns) {
      const match = filename.match(pattern);
      if (match) {
        return match[1].replace(/[_-]/g, ' ');
      }
    }

    // Fallback to IP-based location
    return cameraIP ? `Camera ${cameraIP}` : 'Unknown Location';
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

      // Check for new files and ignore files older than 5 minutes
      const nowMs = Date.now();
      const maxAgeMs = 5 * 60 * 1000;
      const newFiles = data.files.filter(file => {
        const isNew = !this.knownFiles.has(file.id);
        if (!isNew) return false;
        const createdMs = file.createdTime ? new Date(file.createdTime).getTime() : nowMs;
        const isTooOld = (nowMs - createdMs) > maxAgeMs;
        if (isTooOld) {
          console.log('⏭️ Skipping old Drive file (>5m):', file.name);
          // mark known to avoid reconsidering next polls
          this.knownFiles.add(file.id);
          return false;
        }
        this.knownFiles.add(file.id);
        return true;
      });

      if (newFiles.length > 0) {
        console.log(`🆕 Found ${newFiles.length} new files!`);
        
        // Process each new file immediately
        for (const file of newFiles) {
          console.log('⚡ Processing new file ASAP:', file.name);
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

      // Age guard: skip if older than 5 minutes
      const nowMs = Date.now();
      const createdMs = file.createdTime ? new Date(file.createdTime).getTime() : nowMs;
      if ((nowMs - createdMs) > 5 * 60 * 1000) {
        console.log('⏭️ Skipping processing for old Drive file (>5m):', file.name);
        return;
      }

      // Extract camera IP from filename
      const cameraIP = this.extractCameraIPFromFilename(file.name);
      
      if (!cameraIP) {
        console.warn('⚠️ Skipping file - no camera IP found in filename:', file.name);
        return;
      }

      // Extract other data from filename
      const confidenceMatch = file.name.match(/conf(\d+)/);
      const confidenceLevel = confidenceMatch ? parseInt(confidenceMatch[1]) / 100 : 0.8;

      const timestampMatch = file.name.match(/(\d{8}_\d{6})/);
      const filenameTs = timestampMatch ? timestampMatch[1] : null;
      const detectionTimestamp = file.createdTime || (filenameTs ? filenameTs : new Date().toISOString());

      const location = this.extractLocationFromFilename(file.name, cameraIP);

      // Create smoke detection data with real camera info
      const smokeData = {
        detectionId: `gdrive_${file.id}`,
        timestamp: detectionTimestamp,
        cameraId: `camera_${cameraIP.replace(/\./g, '_')}`,
        cameraIP: cameraIP,
        location: location,
        filename: file.name,
        imageUrl: file.webViewLink,
        driveFolderUrl: `https://drive.google.com/drive/folders/${GOOGLE_DRIVE_FOLDER_ID}`,
        confidenceLevel: confidenceLevel,
        source: 'google_drive_camera'
      };

      console.log('🔥 Smoke detection data:', smokeData);

      // Dispatch notification ASAP (do not block on access checks)
      if (this.onNewFileCallback) {
        console.log('⚡ Dispatching notification immediately (Drive)');
        this.onNewFileCallback(smokeData);
      }

      // Access check can gate UI alerts or further actions, but not the notification dispatch
      if (this.currentUser) {
        try {
          const hasAccess = await cameraAuthService.userHasCameraAccess(this.currentUser.username, cameraIP);
          if (!hasAccess) {
            console.log(`🚫 User ${this.currentUser.username} has no access to ${cameraIP}; alert will be suppressed`);
          }
        } catch (e) {}
      }

    } catch (error) {
      console.error('❌ Error processing file:', error);
    }
  }

  // Check if a user has access to a specific camera IP
  async checkCameraAccess(username, cameraIP) {
    try {
      // Use FirebaseAuthService to check camera access
      const firebaseAuth = new FirebaseAuthService();
      
      // Check if user has access to this camera IP using Firebase
      const hasAccess = await firebaseAuth.userHasCameraAccess(username, cameraIP);
      console.log(`🔍 Camera access check: ${username} -> ${cameraIP} = ${hasAccess}`);
      return hasAccess;
    } catch (error) {
      console.error('Error checking camera access:', error);
      // Return false by default if check fails (fail-closed for security)
      console.log('⚠️ Camera access check failed, blocking notification for security');
      return false;
    }
  }

  // Get status
  getStatus() {
    return {
      isMonitoring: this.isMonitoring,
      knownFilesCount: this.knownFiles.size,
      folderId: GOOGLE_DRIVE_FOLDER_ID,
      currentUser: this.currentUser?.username || 'none'
    };
  }
}

// React hook for Google Drive monitoring with camera-based filtering
export const useGoogleDriveMonitor = (notificationService, currentUser) => {
  const [driveService] = useState(() => new GoogleDriveService());
  const [isMonitoring, setIsMonitoring] = useState(false);
  const [status, setStatus] = useState(null);

  // Update current user context
  useEffect(() => {
    if (currentUser) {
      driveService.setCurrentUser(currentUser);
    }
  }, [currentUser, driveService]);

  // Set up callback for new files
  useEffect(() => {
    if (notificationService) {
      driveService.setOnNewFileCallback(async (smokeData) => {
        console.log('🔔 New smoke detection from Google Drive:', smokeData);
        console.log('🔍 Current user context:', currentUser);
        
        // Check if current user has access to this camera IP
        if (currentUser?.username && smokeData.cameraIP) {
          console.log(`🔍 Checking camera access for user: ${currentUser.username}, camera IP: ${smokeData.cameraIP}`);
          try {
            const hasAccess = await driveService.checkCameraAccess(currentUser.username, smokeData.cameraIP);
            console.log(`🔍 Camera access result: ${hasAccess}`);
            if (!hasAccess) {
              console.log(`🚫 User ${currentUser.username} does not have access to camera ${smokeData.cameraIP} - notification blocked`);
              return;
            }
            console.log(`✅ User ${currentUser.username} has access to camera ${smokeData.cameraIP} - notification allowed`);
          } catch (error) {
            console.warn('⚠️ Failed to check camera access, blocking notification for security:', error.message);
            console.error('Full error:', error);
            // Block notification by default if access check fails (fail-closed for security)
            return;
          }
        } else {
          console.log(`⚠️ Missing user info or camera IP - user: ${currentUser?.username}, cameraIP: ${smokeData.cameraIP}`);
          console.log('⚠️ This notification will be blocked due to missing information');
          return;
        }
        
        // Add notification to the app (skip if alerts are suppressed)
        if (!notificationService.areAlertsSuppressed()) {
          notificationService.addSmokeNotification({
            cameraId: smokeData.cameraId,
            cameraIP: smokeData.cameraIP,
            location: smokeData.location,
            confidenceLevel: smokeData.confidenceLevel,
            imageUrl: smokeData.imageUrl,
            driveFolderUrl: smokeData.driveFolderUrl,
            detectionId: smokeData.detectionId,
            source: 'google_drive_camera',
            timestamp: smokeData.timestamp // pass through for 5m age filter
          });
        }

        // Show alert with camera-specific information
        if (notificationService.areAlertsSuppressed() || notificationService.isAlertVisible()) return;
        notificationService.setAlertVisible(true);
        Alert.alert(
          ' Smoke Detected!',
          `Camera: ${smokeData.cameraIP}\nAlert: ${smokeData.location}\nConfidence: ${Math.round(smokeData.confidenceLevel * 100)}%`,
          [
            { text: 'OK', style: 'default', onPress: () => notificationService.setAlertVisible(false) },
            {
              text: 'OK All',
              style: 'default',
              onPress: async () => {
                try {
                  await notificationService.markAllAsRead();
                  notificationService.setAlertVisible(false);
                } catch (e) {}
              }
            },
            { 
              text: 'View in Google Drive', 
              style: 'default',
              onPress: () => {
                if (smokeData.driveFolderUrl) {
                  Linking.openURL(smokeData.driveFolderUrl).catch(err => {
                    console.error('Failed to open Google Drive:', err);
                  });
                }
                notificationService.setAlertVisible(false);
              }
            }
          ]
        );
      });
    }
  }, [notificationService, driveService, currentUser]); // Added currentUser to dependency array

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
    }, 3000);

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
