"""
Google Services Configuration
"""
import os
from pathlib import Path

# Base directory
BASE_DIR = Path(__file__).resolve().parent.parent

# Google API Configuration
GOOGLE_CREDENTIALS_FILE = BASE_DIR / 'google_credentials.json'

# Google Sheets Configuration
SHEETS_SCOPES = [
    'https://www.googleapis.com/auth/spreadsheets',
    'https://www.googleapis.com/auth/drive.file',
    'https://www.googleapis.com/auth/drive'
]

# Google Drive Configuration
DRIVE_SCOPES = [
    'https://www.googleapis.com/auth/drive',
    'https://www.googleapis.com/auth/drive.file'
]

# Default spreadsheet configuration
DEFAULT_SPREADSHEET_NAME = 'NVR_App_Database'
DEFAULT_WORKSHEETS = {
    'users': 'Users',
    'cameras': 'Cameras',
    'recordings': 'Recordings',
    'settings': 'Settings'
}

# Headers for different worksheets
WORKSHEET_HEADERS = {
    'users': [
        'user_id', 'email', 'username', 'full_name', 
        'created_at', 'last_login', 'is_active', 'profile_data'
    ],
    'cameras': [
        'camera_id', 'user_id', 'camera_name', 'ip_address', 
        'port', 'username', 'password', 'stream_url', 
        'created_at', 'is_active', 'location', 'description'
    ],
    'recordings': [
        'recording_id', 'camera_id', 'user_id', 'filename', 
        'file_path', 'duration', 'file_size', 'created_at', 
        'recording_type', 'thumbnail_url', 'drive_file_id'
    ],
    'settings': [
        'setting_id', 'user_id', 'setting_key', 'setting_value', 
        'created_at', 'updated_at', 'description'
    ]
}
