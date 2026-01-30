import AsyncStorage from '@react-native-async-storage/async-storage';
import API_CONFIG from '../api-config';

class CameraAuthorizationService {
  constructor() {
    this.userCameraCache = new Map();
    this.lastCacheUpdate = 0;
    this.cacheLifetime = 60000; // 1 minute cache
  }

  // Get all users and their cameras from local storage and backend
  async getAllUserCameras() {
    const now = Date.now();
    if (now - this.lastCacheUpdate < this.cacheLifetime && this.userCameraCache.size > 0) {
      return this.userCameraCache;
    }

    try {
      // Load from local storage first
      const usersData = await AsyncStorage.getItem('users');
      const localUsers = usersData ? JSON.parse(usersData) : [];
      
      // Build cache of user -> camera IPs
      this.userCameraCache.clear();
      
      localUsers.forEach(user => {
        if (user.cameras && Array.isArray(user.cameras)) {
          const cameraIPs = user.cameras.map(camera => {
            return camera.ip || camera.ipAddress || camera.ip_address;
          }).filter(ip => ip); // Remove null/undefined IPs
          
          this.userCameraCache.set(user.username, cameraIPs);
        }
      });

      // Also try to fetch from backend if available
      try {
        const response = await fetch(`${global.API_BASE_URL || 'http://localhost:3000'}/api/users/all`);
        if (response.ok) {
          const backendUsers = await response.json();
          backendUsers.forEach(user => {
            if (user.cameras) {
              const cameraIPs = user.cameras.map(camera => camera.ip_address).filter(ip => ip);
              this.userCameraCache.set(user.username, cameraIPs);
            }
          });
        }
      } catch (backendError) {
        console.log('Backend not available, using local data only');
      }

      this.lastCacheUpdate = now;
      return this.userCameraCache;
    } catch (error) {
      console.error('Error loading user cameras:', error);
      return new Map();
    }
  }

  // Find users who have access to a specific camera IP
  async getUsersWithCameraAccess(cameraIP) {
    if (!cameraIP) return [];

    const userCameras = await this.getAllUserCameras();
    const authorizedUsers = [];

    for (const [username, cameraIPs] of userCameras.entries()) {
      if (cameraIPs.includes(cameraIP)) {
        authorizedUsers.push(username);
      }
    }

    console.log(`🔐 Camera ${cameraIP} authorized for users:`, authorizedUsers);
    return authorizedUsers;
  }

  // Check if a specific user has access to a camera IP
  async userHasCameraAccess(username, cameraIP) {
    try {
      // Check cache first
      const userCameras = await this.getAllUserCameras();
      const userIPs = userCameras.get(username) || [];
      if (userIPs.includes(cameraIP)) return true;

      // If not found in cache, attempt backend lookup for this specific user
      const baseUrl = (API_CONFIG?.BASE_URL || '').replace(/\/$/, '');
      if (baseUrl) {
        // 1) Resolve userId by username
        const userResp = await fetch(`${baseUrl}/users?username=${encodeURIComponent(username)}`);
        if (userResp.ok) {
          const data = await userResp.json();
          const userId = data?.user?.user_id || data?.user?.id;
          if (userId) {
            // 2) Fetch cameras for that user (including shared)
            const camsResp = await fetch(`${baseUrl}/cameras?userId=${encodeURIComponent(userId)}&includeShared=true`);
            if (camsResp.ok) {
              const cams = await camsResp.json();
              const list = Array.isArray(cams?.cameras) ? cams.cameras : [];
              const found = list.some((cam) => {
                const ip = cam.ipAddress || cam.ip || cam.ip_address;
                return ip === cameraIP;
              });
              if (found) return true;
            }
          }
        }
      }

      // Last-resort fallback: if we have no info at all, do not block
      if (!userIPs || userIPs.length === 0) {
        console.log('CameraAuthorizationService: No cached/remote data, allowing notification by default');
        return true;
      }

      return false;
    } catch (e) {
      console.log('CameraAuthorizationService: backend check failed, allowing by default:', e?.message || e);
      return true;
    }
  }

  // Clear cache (call when cameras are added/removed)
  clearCache() {
    this.userCameraCache.clear();
    this.lastCacheUpdate = 0;
  }
}

// Singleton instance
const cameraAuthService = new CameraAuthorizationService();

export default cameraAuthService;
