/**
 * Firebase Singleton Service
 * Ensures Firebase is initialized only once across the entire app
 */

import firebase from 'firebase/compat/app';
import 'firebase/compat/auth';
import 'firebase/compat/database';
import FIREBASE_CONFIG from '../config/firebaseConfig.js';

class FirebaseSingleton {
    static instance = null;
    static isInitialized = false;

    constructor() {
        if (FirebaseSingleton.instance) {
            return FirebaseSingleton.instance;
        }

        this.initializeFirebase();
        FirebaseSingleton.instance = this;
    }

    initializeFirebase() {
        if (FirebaseSingleton.isInitialized) {
            console.log('✅ Firebase already initialized, using existing instance');
            return;
        }

        try {
            const config = {
                apiKey: FIREBASE_CONFIG.API_KEY,
                authDomain: FIREBASE_CONFIG.AUTH_DOMAIN,
                projectId: FIREBASE_CONFIG.PROJECT_ID,
                storageBucket: FIREBASE_CONFIG.STORAGE_BUCKET,
                messagingSenderId: FIREBASE_CONFIG.MESSAGING_SENDER_ID,
                appId: FIREBASE_CONFIG.APP_ID,
                databaseURL: FIREBASE_CONFIG.DATABASE_URL
            };

            // Check if Firebase app is already initialized
            if (!firebase.apps.length) {
                firebase.initializeApp(config);
                console.log('✅ Firebase app initialized successfully');
            } else {
                console.log('✅ Firebase app already exists, using existing instance');
            }

            FirebaseSingleton.isInitialized = true;
        } catch (error) {
            if (error.code === 'app/duplicate-app') {
                console.warn('⚠️ Firebase app already exists, using existing instance');
                FirebaseSingleton.isInitialized = true;
            } else {
                console.error('❌ Firebase initialization failed:', error);
                throw error;
            }
        }
    }

    getAuth() {
        return firebase.auth();
    }

    getDatabase() {
        return firebase.database();
    }

    getApp() {
        return firebase.app();
    }

    static getInstance() {
        if (!FirebaseSingleton.instance) {
            FirebaseSingleton.instance = new FirebaseSingleton();
        }
        return FirebaseSingleton.instance;
    }

    static reset() {
        FirebaseSingleton.instance = null;
        FirebaseSingleton.isInitialized = false;
    }
}

export default FirebaseSingleton;
