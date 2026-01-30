// Firebase Camera Authorization Service for Backend
import admin from 'firebase-admin';
import FIREBASE_CONFIG from '../config/firebaseConfig.js';

class FirebaseCameraAuthorizationService {
    constructor() {
        this.userCameraCache = new Map();
        this.cacheTimeout = 60000; // 1 minute
        this.lastCacheUpdate = 0;
        this.database = admin.database();
    }

    // Get all users and their camera IPs
    async getAllUserCameras() {
        const now = Date.now();
        if (now - this.lastCacheUpdate < this.cacheTimeout && this.userCameraCache.size > 0) {
            return this.userCameraCache;
        }

        try {
            // Get all users from Firebase Realtime Database
            const snapshot = await this.database.ref('users').once('value');
            const users = snapshot.val() || {};
            this.userCameraCache.clear();

            // For each user, get their cameras
            for (const [username, userData] of Object.entries(users)) {
                const cameras = userData.cameras || [];
                const cameraIPs = cameras.map(camera => {
                    return camera.ip || camera.ipAddress || camera.ip_address;
                }).filter(ip => ip);
                this.userCameraCache.set(username, cameraIPs);
            }

            this.lastCacheUpdate = now;
            console.log('🔄 Updated Firebase camera authorization cache');
            return this.userCameraCache;
        } catch (error) {
            console.error('Error loading user cameras for authorization:', error);
            return new Map();
        }
    }

    // Find users who have access to a specific camera IP
    async getUsersWithCameraAccess(cameraIP) {
        if (!cameraIP) return [];

        try {
            const userCameras = await this.getAllUserCameras();
            const authorizedUsers = [];

            // Normalize camera IP for comparison
            const normalizeIP = (ip) => {
                if (!ip) return '';
                // Convert camera_192_168_86_135 to 192.168.86.135
                if (ip.startsWith('camera_')) {
                    return ip.replace('camera_', '').replace(/_/g, '.');
                }
                // Convert 192_168_86_135 to 192.168.86.135
                if (ip.includes('_') && !ip.includes('.')) {
                    return ip.replace(/_/g, '.');
                }
                return ip;
            };

            const normalizedCameraIP = normalizeIP(cameraIP);

            for (const [username, cameraIPs] of userCameras.entries()) {
                const hasAccess = cameraIPs.some(ip => normalizeIP(ip) === normalizedCameraIP);
                if (hasAccess) {
                    authorizedUsers.push(username);
                }
            }

            return authorizedUsers;
        } catch (error) {
            console.error('Error getting users with camera access:', error);
            return [];
        }
    }

    // Check if a specific user has access to a camera IP
    async userHasCameraAccess(username, cameraIP) {
        try {
            const userCameras = await this.getAllUserCameras();
            const userIPs = userCameras.get(username) || [];
            
            // Normalize camera IP for comparison
            const normalizeIP = (ip) => {
                if (!ip) return '';
                // Convert camera_192_168_86_135 to 192.168.86.135
                if (ip.startsWith('camera_')) {
                    return ip.replace('camera_', '').replace(/_/g, '.');
                }
                // Convert 192_168_86_135 to 192.168.86.135
                if (ip.includes('_') && !ip.includes('.')) {
                    return ip.replace(/_/g, '.');
                }
                return ip;
            };
            
            const normalizedCameraIP = normalizeIP(cameraIP);
            return userIPs.some(ip => normalizeIP(ip) === normalizedCameraIP);
        } catch (error) {
            console.error('Error checking user camera access:', error);
            return false;
        }
    }

    // Clear cache (call when cameras are added/removed)
    clearCache() {
        this.userCameraCache.clear();
        this.lastCacheUpdate = 0;
    }
}

export { FirebaseCameraAuthorizationService };
