/**
 * Firebase Configuration
 * Toggle ENABLED to switch from Google Sheets to Firebase.
 * If using Firebase Realtime Database only, you can set DATABASE_URL.
 */

const FIREBASE_CONFIG = {
	ENABLED: true,
	USE_REALTIME_DB: true,
	USE_FIREBASE_AUTH: true, // Enable Firebase Auth for real password reset emails (set to true after configuring Firebase)
	// Realtime Database URL (no trailing slash)
	DATABASE_URL: 'https://ssds-e58ee-default-rtdb.firebaseio.com',
	// Optional: Realtime Database REST auth token (ID token or database secret)
	AUTH_TOKEN: '' ,
	// Firebase Android SDK configuration for Auth (using Android app ID from google-services.json)
	API_KEY: 'AIzaSyClPdSXsolXXR_IYLJjGB1DAbGdtkqEsK0',
	AUTH_DOMAIN: 'ssds-e58ee.firebaseapp.com',
	PROJECT_ID: 'ssds-e58ee',
	STORAGE_BUCKET: 'ssds-e58ee.firebasestorage.app',
	MESSAGING_SENDER_ID: '636412772028',
	// Use Android app ID instead of web app ID
	APP_ID: '1:636412772028:android:83e8d0772d25ea4d5e9ab9'
};

export const isFirebaseEnabled = () => FIREBASE_CONFIG.ENABLED === true;

export default FIREBASE_CONFIG;


