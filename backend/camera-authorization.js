// Camera Authorization Service for Backend
class CameraAuthorizationService {
    constructor(googleDB) {
      this.googleDB = googleDB;
      this.userCameraCache = new Map();
      this.cacheTimeout = 60000; // 1 minute
      this.lastCacheUpdate = 0;
    }
  
    // Get all users and their camera IPs
    async getAllUserCameras() {
      const now = Date.now();
      if (now - this.lastCacheUpdate < this.cacheTimeout && this.userCameraCache.size > 0) {
        return this.userCameraCache;
      }
  
      try {
        // Get all users
        const users = await this.googleDB.getAllUsers();
        this.userCameraCache.clear();
  
        // For each user, get their cameras
        for (const user of users) {
          const cameras = await this.googleDB.getUserCameras(user.user_id);
          const cameraIPs = cameras.map(camera => camera.ip_address).filter(ip => ip);
          this.userCameraCache.set(user.username, cameraIPs);
        }
  
        this.lastCacheUpdate = now;
        console.log('🔄 Updated camera authorization cache');
        return this.userCameraCache;
      } catch (error) {
        console.error('Error loading user cameras for authorization:', error);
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
      const userCameras = await this.getAllUserCameras();
      const userIPs = userCameras.get(username) || [];
      return userIPs.includes(cameraIP);
    }
  
    // Clear cache when cameras are added/removed
    clearCache() {
      this.userCameraCache.clear();
      this.lastCacheUpdate = 0;
    }
  }
  
  module.exports = CameraAuthorizationService;