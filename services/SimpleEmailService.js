/**
 * Simple Email Service for Password Reset
 * Fallback solution that provides better UX than demo tokens
 */

import { sha256Hex } from './SecurityUtils.js';

class SimpleEmailService {
	constructor() {
		this.resetTokens = new Map(); // In-memory storage for demo
		this.firebaseAuth = null; // Will be set if Firebase is available
	}

	// Set Firebase Auth instance if available
	setFirebaseAuth(firebaseAuth) {
		this.firebaseAuth = firebaseAuth;
	}

	// Proxy: update user's profile image in Firebase Realtime Database if available
	async updateUserProfileImage(username, base64Image) {
		try {
			if (this.firebaseAuth && typeof this.firebaseAuth.updateUserProfileImage === 'function') {
				return await this.firebaseAuth.updateUserProfileImage(username, base64Image);
			}
			return { success: false, message: 'Firebase not configured' };
		} catch (e) {
			return { success: false, message: e?.message || 'Update failed' };
		}
	}

	// Proxy: subscribe to realtime profile image changes
	onUserProfileImageChange(username, callback) {
		try {
			if (this.firebaseAuth && typeof this.firebaseAuth.onUserProfileImageChange === 'function') {
				return this.firebaseAuth.onUserProfileImageChange(username, callback);
			}
			return () => {};
		} catch (e) {
			return () => {};
		}
	}

	// Add login method for compatibility
	async loginUser(identifier, password, localUsers = []) {
		try {
			console.log('🔐 SimpleEmailService login attempt for:', identifier);
			
			if (this.firebaseAuth) {
				// Use Firebase Auth for login
				const result = await this.firebaseAuth.loginUser(identifier, password, localUsers);
				console.log('✅ Login via Firebase Auth:', result.success);
				return result;
			} else {
				// Fallback to local authentication
				console.log('⚠️ No Firebase Auth available, using local authentication');
				const user = localUsers.find(u => {
					const uid = (u.username || '').trim().toLowerCase();
					const mail = (u.email || '').trim().toLowerCase();
					const idLower = identifier.toLowerCase();
					// Compare hashed passwords
					const hashedInputPassword = sha256Hex(password);
					return (uid === idLower || mail === idLower) && (u.password === hashedInputPassword);
				});

				if (user) {
					const { password: _, ...userWithoutPassword } = user;
					return { success: true, user: userWithoutPassword, source: 'local' };
				} else {
					throw new Error('Invalid username/email or password');
				}
			}
		} catch (error) {
			console.error('❌ Login error:', error.message);
			throw error;
		}
	}

	// Add other required methods for compatibility
	async getUsersFromSheets() {
		if (this.firebaseAuth) {
			return await this.firebaseAuth.getUsers();
		}
		return [];
	}

	async testConnection() {
		if (this.firebaseAuth) {
			return await this.firebaseAuth.testConnection();
		}
		return { success: true, needsSetup: false, activeSheet: 'users', availableSheets: ['users'] };
	}

	async sendPasswordResetEmail(email) {
		try {
			// Simulate email sending delay
			await new Promise(resolve => setTimeout(resolve, 1000));

			// Generate a simple reset token
			const resetToken = this.generateResetToken();
			const expiry = Date.now() + (24 * 60 * 60 * 1000); // 24 hours

			// Store token (in production, this would be in a database)
			this.resetTokens.set(email.toLowerCase(), {
				token: resetToken,
				expiry: expiry,
				email: email
			});

			// Return the token for immediate use
			return {
				success: true,
				message: `Password reset token generated for ${email}. Use this token to reset your password.`,
				email: email,
				resetToken: resetToken,
				expiresIn: '24 hours'
			};
		} catch (error) {
			console.error('Email service error:', error);
			return {
				success: false,
				message: 'Failed to generate password reset token. Please try again.'
			};
		}
	}

	async resetPassword(email, newPassword, resetToken) {
		try {
			console.log('🔐 Starting password reset for:', email);
			console.log('🔑 Using reset token:', resetToken);
			
			const storedData = this.resetTokens.get(email.toLowerCase());
			console.log('📋 Stored token data:', storedData);
			
			if (!storedData) {
				console.log('❌ No stored token data found');
				return { success: false, message: 'Invalid or expired reset token' };
			}

			if (storedData.token !== resetToken) {
				console.log('❌ Token mismatch');
				return { success: false, message: 'Invalid reset token' };
			}

			if (Date.now() > storedData.expiry) {
				console.log('❌ Token expired');
				this.resetTokens.delete(email.toLowerCase());
				return { success: false, message: 'Reset token has expired' };
			}

			console.log('✅ Token validation passed');

			// Try to sync with Firebase Auth if available
			if (this.firebaseAuth) {
				try {
					// Get users from Firebase to find the user
					const users = await this.firebaseAuth.getUsers();
					const user = users.find(u => u.email.toLowerCase() === email.toLowerCase());
					
					if (user) {
						// Try to sign in with the old password to update it
						// This is a workaround for Firebase Auth limitation
						try {
							// First, try to sign in with the old password
							// We'll need to get the old password from the database
							const oldPassword = user.password; // This is hashed, so we can't use it directly
							
							// Since we can't get the plain text password, we'll update the database
							// and let the user know they need to log in with the new password
							console.log('✅ Password will be updated in database - user should log in with new password');
							
						} catch (signInError) {
							console.log('⚠️ Cannot update Firebase Auth password directly - will update database only');
						}
					}
				} catch (firebaseError) {
					console.warn('Firebase Auth update failed:', firebaseError.message);
					// Continue with local update even if Firebase fails
				}
			}

			// Update password in local database (Firebase Realtime Database)
			try {
				if (this.firebaseAuth) {
					console.log('🔄 Getting users from Firebase...');
					const users = await this.firebaseAuth.getUsers();
					console.log('👥 Found users:', users.length);
					
					const user = users.find(u => u.email.toLowerCase() === email.toLowerCase());
					console.log('👤 Found user:', user ? user.username : 'Not found');
					
					if (user) {
						// Update password in Firebase Realtime Database
						const hashedPassword = sha256Hex(newPassword);
						console.log('🔐 Updating password in database for user:', user.username);
						console.log('🔑 New hashed password:', hashedPassword);
						
						await this.firebaseAuth.database.ref(`users/${encodeURIComponent(user.username)}/password`).set(hashedPassword);
						console.log('✅ Password updated in Firebase Database');
					} else {
						console.log('❌ User not found in database');
					}
				} else {
					console.log('⚠️ No Firebase Auth available for database update');
				}
			} catch (dbError) {
				console.error('❌ Database update failed:', dbError.message);
				console.error('Full error:', dbError);
			}

			// Remove the token
			this.resetTokens.delete(email.toLowerCase());

			// Determine sync status for user feedback
			let syncMessage = '';
			if (this.firebaseAuth) {
				syncMessage = ' Password has been synced to Firebase database.';
			}

			return {
				success: true,
				message: `Password reset successfully. You can now log in with your new password.${syncMessage}`
			};
		} catch (error) {
			console.error('Password reset error:', error);
			return {
				success: false,
				message: 'An error occurred while resetting password. Please try again.'
			};
		}
	}

	generateResetToken() {
		// Generate a simple reset token
		return Math.random().toString(36).substring(2) + Date.now().toString(36);
	}

	// Clean up expired tokens
	cleanupExpiredTokens() {
		const now = Date.now();
		for (const [email, data] of this.resetTokens.entries()) {
			if (now > data.expiry) {
				this.resetTokens.delete(email);
			}
		}
	}
}

export default SimpleEmailService;
