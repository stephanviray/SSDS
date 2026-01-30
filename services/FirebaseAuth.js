/**
 * Firebase Auth Service (Realtime Database via REST)
 * Matches the interface of AutoWriteGoogleSheetsAuth for drop-in replacement.
 */

import { sha256Hex, maskPhone, isHexSha256 } from './SecurityUtils.js';
import FIREBASE_CONFIG from '../config/firebaseConfig.js';

class FirebaseAuth {
	constructor(databaseUrl, authToken = '') {
		this.databaseUrl = databaseUrl.replace(/\/$/, '');
		this.authToken = authToken;
	}

	async testConnection() {
		try {
			const url = this._url('/.json');
			const res = await fetch(url);
			if (res.ok) {
				return { success: true, needsSetup: false, activeSheet: 'users', availableSheets: ['users'] };
			}
			return { success: false, message: `HTTP ${res.status}` };
		} catch (e) {
			return { success: false, message: e.message };
		}
	}

	// Keep method name for compatibility with existing usage
	async getUsersFromSheets() {
		const users = await this.getUsers();
		return users;
	}

	async getUsers() {
		try {
			const url = this._url('/users.json');
			const res = await fetch(url);
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			const data = await res.json();
			// data is an object keyed by uid/username; normalize to array
			const users = [];
			if (data && typeof data === 'object') {
				for (const key of Object.keys(data)) {
					const u = data[key] || {};
					const user = {
						username: u.username || key || '',
						email: u.email || '',
						password: u.password || '',
						firstname: u.firstname || '',
						lastname: u.lastname || '',
						phone_number: u.phone_number || '',
						createdAt: u.createdAt || '',
						cameras: Array.isArray(u.cameras) ? u.cameras : ([]),
						profileImage: u.profileImage || ''
					};
					if (user.password && !isHexSha256(user.password)) {
						user.password = sha256Hex(user.password);
					}
					users.push(user);
				}
			}
			return users;
		} catch (e) {
			console.error('Firebase getUsers error:', e);
			throw e;
		}
	}

	async registerUser(userData, existingUsers = []) {
		// Check duplication
		const userExists = existingUsers.some(u =>
			u.username.toLowerCase() === (userData.username || '').toLowerCase() ||
			u.email.toLowerCase() === (userData.email || '').toLowerCase()
		);
		if (userExists) {
			throw new Error('User with this username or email already exists');
		}

		// Generate safe username for Firebase (no dots, special chars)
		const safeUsername = (userData.username || userData.email.split('@')[0])
			.replace(/[.#$[\]]/g, '_') // Replace invalid Firebase path chars with underscore
			.replace(/\./g, '_'); // Replace dots with underscore

		const newUser = {
			username: safeUsername,
			email: userData.email || '',
			password: userData.password ? sha256Hex(userData.password) : '',
			firstname: userData.firstname || '',
			lastname: userData.lastname || '',
			phone_number: userData.phone_number ? maskPhone(userData.phone_number) : '',
			createdAt: new Date().toISOString(),
			cameras: [],
			profileImage: '' // Initialize empty profile image
		};

		// Use username as key for simplicity
		const key = encodeURIComponent(newUser.username);
		const url = this._url(`/users/${key}.json`);
		const res = await fetch(url, {
			method: 'PUT',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(newUser)
		});
		if (!res.ok) throw new Error(`HTTP ${res.status}`);
		return { success: true, user: newUser, sheetsSync: { success: true, method: 'firebase' } };
	}

	async loginUser(identifier, password, localUsers = []) {
		const users = await this.getUsers();
		const user = users.find(u =>
			(u.username.toLowerCase() === identifier.toLowerCase() || u.email.toLowerCase() === identifier.toLowerCase()) &&
			u.password === (password ? sha256Hex(password) : '')
		);
		if (!user) throw new Error('Invalid username/email or password');
		const { password: _, ...userWithoutPassword } = user;
		return { success: true, user: userWithoutPassword, source: 'firebase' };
	}

	async updateUserCameras(username, cameras) {
		const key = encodeURIComponent(username);
		const url = this._url(`/users/${key}/cameras.json`);
		const res = await fetch(url, {
			method: 'PUT',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(cameras)
		});
		if (!res.ok) {
			const text = await res.text();
			return { success: false, message: `HTTP ${res.status}: ${text}` };
		}
		return { success: true, method: 'firebase' };
	}

	/**
	 * Update user's profile image (base64 string) via REST
	 */
	async updateUserProfileImage(username, base64Image) {
		const key = encodeURIComponent(username);
		const url = this._url(`/users/${key}/profileImage.json`);
		const res = await fetch(url, {
			method: 'PUT',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(base64Image || '')
		});
		if (!res.ok) {
			const text = await res.text();
			return { success: false, message: `HTTP ${res.status}: ${text}` };
		}
		return { success: true, method: 'firebase' };
	}

	/**
	 * Update username/email. If username changes, copy to new key then delete old.
	 */
	async updateUserProfile(oldUsername, updates = {}) {
		const oldKey = encodeURIComponent(oldUsername);
		// Read current
		let url = this._url(`/users/${oldKey}.json`);
		let res = await fetch(url);
		if (!res.ok) return { success: false, message: `HTTP ${res.status}` };
		const current = await res.json();
		if (!current) return { success: false, message: 'User not found' };

		const newUsername = (updates.username || '').trim();
		const newEmail = (updates.email || '').trim();
		const updated = { ...current };
		if (newUsername) updated.username = newUsername;
		if (newEmail) updated.email = newEmail;

		if (newUsername && newUsername !== oldUsername) {
			const newKey = encodeURIComponent(newUsername);
			// Write new
			url = this._url(`/users/${newKey}.json`);
			res = await fetch(url, {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(updated)
			});
			if (!res.ok) return { success: false, message: `HTTP ${res.status}` };
			// Delete old
			url = this._url(`/users/${oldKey}.json`);
			await fetch(url, { method: 'DELETE' });
			return { success: true, user: updated, usernameChanged: true };
		} else {
			// Overwrite same key
			url = this._url(`/users/${oldKey}.json`);
			res = await fetch(url, {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(updated)
			});
			if (!res.ok) return { success: false, message: `HTTP ${res.status}` };
			return { success: true, user: updated, usernameChanged: false };
		}
	}

	async sendPasswordResetEmail(email) {
		try {
			// Check if user exists in Firebase
			const users = await this.getUsers();
			const user = users.find(u => u.email.toLowerCase() === email.toLowerCase());
			
			if (!user) {
				return { success: false, message: 'No account found with this email address' };
			}

			// For now, we'll simulate sending an email by generating a reset token
			// In a real implementation, you would integrate with Firebase Auth or a service like SendGrid
			const resetToken = this._generateResetToken();
			const resetExpiry = Date.now() + (24 * 60 * 60 * 1000); // 24 hours
			
			// Store reset token in user's data
			const key = encodeURIComponent(user.username);
			const url = this._url(`/users/${key}/resetToken.json`);
			const res = await fetch(url, {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					token: resetToken,
					expiry: resetExpiry,
					email: email
				})
			});

			if (!res.ok) {
				return { success: false, message: 'Failed to generate reset token' };
			}

			// In a real app, you would send an email here
			// For demo purposes, we'll return the token (in production, this should be sent via email)
			return { 
				success: true, 
				message: 'Password reset email sent successfully',
				resetToken: resetToken, // Remove this in production
				email: email
			};
		} catch (error) {
			console.error('Password reset error:', error);
			return { success: false, message: 'An error occurred while sending reset email' };
		}
	}

	async resetPassword(email, newPassword, resetToken) {
		try {
			// Verify reset token
			const users = await this.getUsers();
			const user = users.find(u => u.email.toLowerCase() === email.toLowerCase());
			
			if (!user) {
				return { success: false, message: 'Invalid email address' };
			}

			// Get stored reset token
			const key = encodeURIComponent(user.username);
			const tokenUrl = this._url(`/users/${key}/resetToken.json`);
			const tokenRes = await fetch(tokenUrl);
			
			if (!tokenRes.ok) {
				return { success: false, message: 'Invalid reset token' };
			}

			const tokenData = await tokenRes.json();
			
			if (!tokenData || tokenData.token !== resetToken || Date.now() > tokenData.expiry) {
				return { success: false, message: 'Invalid or expired reset token' };
			}

			// Update password
			const hashedPassword = sha256Hex(newPassword);
			const updateUrl = this._url(`/users/${key}/password.json`);
			const updateRes = await fetch(updateUrl, {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(hashedPassword)
			});

			if (!updateRes.ok) {
				return { success: false, message: 'Failed to update password' };
			}

			// Clear reset token
			await fetch(tokenUrl, { method: 'DELETE' });

			return { success: true, message: 'Password reset successfully' };
		} catch (error) {
			console.error('Password reset error:', error);
			return { success: false, message: 'An error occurred while resetting password' };
		}
	}

	_generateResetToken() {
		// Generate a simple reset token (in production, use crypto.randomBytes)
		return Math.random().toString(36).substring(2) + Date.now().toString(36);
	}

	_url(path) {
		const base = `${this.databaseUrl}${path}`;
		if (this.authToken && this.authToken.trim()) {
			const sep = base.includes('?') ? '&' : '?';
			return `${base}${sep}auth=${encodeURIComponent(this.authToken.trim())}`;
		}
		return base;
	}

	getSetupInstructions() {
		return {
			title: 'Firebase Realtime Database Setup',
			steps: [
				'1. Ensure Realtime Database is created and rules allow authenticated writes/reads or use test mode for development.',
				`2. Set database URL in config: ${FIREBASE_CONFIG.DATABASE_URL}`,
				'3. Set FIREBASE_CONFIG.ENABLED = true to switch from Google Sheets.'
			],
			note: 'This app uses REST calls; you can later swap to Firebase SDK if preferred.'
		};
	}
}

export default FirebaseAuth;


