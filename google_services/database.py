"""
Unified Google Services Database Interface
"""
import uuid
import json
from datetime import datetime
from typing import List, Dict, Any, Optional
from .sheets_service import sheets_db
from .drive_service import drive_storage

class GoogleDatabase:
    """
    Unified interface for Google Sheets (database) and Google Drive (file storage)
    """
    
    def __init__(self):
        self.sheets = sheets_db
        self.drive = drive_storage
        self.initialized = False
    
    def initialize(self):
        """Initialize both Google Sheets and Drive services"""
        try:
            sheets_ok = self.sheets.initialize()
            drive_ok = self.drive.initialize()
            
            if sheets_ok and drive_ok:
                self.initialized = True
                print("✅ Google Database fully initialized!")
                return True
            else:
                print("❌ Failed to initialize Google Database")
                return False
                
        except Exception as e:
            print(f"❌ Google Database initialization error: {str(e)}")
            return False
    
    # User Management
    def create_user(self, email: str, username: str, full_name: str = "", 
                   profile_data: Dict[str, Any] = None) -> Optional[str]:
        """Create a new user"""
        try:
            user_id = str(uuid.uuid4())
            user_data = {
                'user_id': user_id,
                'email': email,
                'username': username,
                'full_name': full_name,
                'created_at': datetime.now().isoformat(),
                'last_login': '',
                'is_active': 'true',
                'profile_data': profile_data or {}
            }
            
            if self.sheets.create_record('users', user_data):
                print(f"✅ Created user: {username}")
                return user_id
            return None
            
        except Exception as e:
            print(f"❌ Failed to create user: {str(e)}")
            return None
    
    def get_user(self, user_id: str = None, email: str = None, username: str = None) -> Optional[Dict[str, Any]]:
        """Get user by ID, email, or username"""
        try:
            filters = {}
            if user_id:
                filters['user_id'] = user_id
            elif email:
                filters['email'] = email
            elif username:
                filters['username'] = username
            else:
                return None
            
            users = self.sheets.read_records('users', filters)
            return users[0] if users else None
            
        except Exception as e:
            print(f"❌ Failed to get user: {str(e)}")
            return None
    
    def update_user(self, user_id: str, data: Dict[str, Any]) -> bool:
        """Update user information"""
        return self.sheets.update_record('users', user_id, 'user_id', data)
    
    def delete_user(self, user_id: str) -> bool:
        """Delete a user"""
        return self.sheets.delete_record('users', user_id, 'user_id')
    
    # Camera Management
    def add_camera(self, user_id: str, camera_name: str, ip_address: str, 
                  port: int = 80, username: str = "", password: str = "",
                  stream_url: str = "", location: str = "", description: str = "") -> Optional[str]:
        """Add a new camera"""
        try:
            camera_id = str(uuid.uuid4())
            camera_data = {
                'camera_id': camera_id,
                'user_id': user_id,
                'camera_name': camera_name,
                'ip_address': ip_address,
                'port': str(port),
                'username': username,
                'password': password,
                'stream_url': stream_url,
                'created_at': datetime.now().isoformat(),
                'is_active': 'true',
                'location': location,
                'description': description
            }
            
            if self.sheets.create_record('cameras', camera_data):
                print(f"✅ Added camera: {camera_name}")
                return camera_id
            return None
            
        except Exception as e:
            print(f"❌ Failed to add camera: {str(e)}")
            return None
    
    def get_user_cameras(self, user_id: str) -> List[Dict[str, Any]]:
        """Get all cameras for a user"""
        return self.sheets.read_records('cameras', {'user_id': user_id})
    
    def get_camera(self, camera_id: str) -> Optional[Dict[str, Any]]:
        """Get camera by ID"""
        cameras = self.sheets.read_records('cameras', {'camera_id': camera_id})
        return cameras[0] if cameras else None
    
    def update_camera(self, camera_id: str, data: Dict[str, Any]) -> bool:
        """Update camera information"""
        return self.sheets.update_record('cameras', camera_id, 'camera_id', data)
    
    def delete_camera(self, camera_id: str) -> bool:
        """Delete a camera"""
        return self.sheets.delete_record('cameras', camera_id, 'camera_id')
    
    # Recording Management
    def save_recording(self, camera_id: str, user_id: str, filename: str, 
                      file_path: str = "", duration: float = 0, 
                      recording_type: str = "manual") -> Optional[str]:
        """Save recording metadata"""
        try:
            recording_id = str(uuid.uuid4())
            
            # Upload file to Google Drive if local path provided
            drive_file_id = ""
            if file_path:
                drive_file_id = self.drive.upload_file(
                    file_path, 
                    filename, 
                    subfolder="recordings",
                    metadata={
                        'camera_id': camera_id,
                        'user_id': user_id,
                        'recording_type': recording_type
                    }
                )
            
            recording_data = {
                'recording_id': recording_id,
                'camera_id': camera_id,
                'user_id': user_id,
                'filename': filename,
                'file_path': file_path,
                'duration': str(duration),
                'file_size': str(os.path.getsize(file_path) if file_path and os.path.exists(file_path) else 0),
                'created_at': datetime.now().isoformat(),
                'recording_type': recording_type,
                'thumbnail_url': '',
                'drive_file_id': drive_file_id or ''
            }
            
            if self.sheets.create_record('recordings', recording_data):
                print(f"✅ Saved recording: {filename}")
                return recording_id
            return None
            
        except Exception as e:
            print(f"❌ Failed to save recording: {str(e)}")
            return None
    
    def get_user_recordings(self, user_id: str, camera_id: str = None) -> List[Dict[str, Any]]:
        """Get recordings for a user, optionally filtered by camera"""
        filters = {'user_id': user_id}
        if camera_id:
            filters['camera_id'] = camera_id
        return self.sheets.read_records('recordings', filters)
    
    def get_recording(self, recording_id: str) -> Optional[Dict[str, Any]]:
        """Get recording by ID"""
        recordings = self.sheets.read_records('recordings', {'recording_id': recording_id})
        return recordings[0] if recordings else None
    
    def delete_recording(self, recording_id: str) -> bool:
        """Delete recording and its file"""
        try:
            recording = self.get_recording(recording_id)
            if not recording:
                return False
            
            # Delete from Google Drive if file exists
            if recording.get('drive_file_id'):
                self.drive.delete_file(recording['drive_file_id'])
            
            # Delete metadata from Sheets
            return self.sheets.delete_record('recordings', recording_id, 'recording_id')
            
        except Exception as e:
            print(f"❌ Failed to delete recording: {str(e)}")
            return False
    
    # Settings Management
    def set_setting(self, user_id: str, setting_key: str, setting_value: Any, 
                   description: str = "") -> bool:
        """Set a user setting"""
        try:
            # Check if setting exists
            existing = self.sheets.read_records('settings', {
                'user_id': user_id, 
                'setting_key': setting_key
            })
            
            if existing:
                # Update existing setting
                return self.update_setting(user_id, setting_key, setting_value)
            else:
                # Create new setting
                setting_id = str(uuid.uuid4())
                setting_data = {
                    'setting_id': setting_id,
                    'user_id': user_id,
                    'setting_key': setting_key,
                    'setting_value': json.dumps(setting_value) if isinstance(setting_value, (dict, list)) else str(setting_value),
                    'created_at': datetime.now().isoformat(),
                    'updated_at': datetime.now().isoformat(),
                    'description': description
                }
                
                return self.sheets.create_record('settings', setting_data)
                
        except Exception as e:
            print(f"❌ Failed to set setting: {str(e)}")
            return False
    
    def get_setting(self, user_id: str, setting_key: str, default_value: Any = None) -> Any:
        """Get a user setting"""
        try:
            settings = self.sheets.read_records('settings', {
                'user_id': user_id,
                'setting_key': setting_key
            })
            
            if settings:
                value = settings[0]['setting_value']
                # Try to parse JSON
                try:
                    return json.loads(value)
                except:
                    return value
            
            return default_value
            
        except Exception as e:
            print(f"❌ Failed to get setting: {str(e)}")
            return default_value
    
    def update_setting(self, user_id: str, setting_key: str, setting_value: Any) -> bool:
        """Update an existing setting"""
        try:
            settings = self.sheets.read_records('settings', {
                'user_id': user_id,
                'setting_key': setting_key
            })
            
            if not settings:
                return False
            
            setting_id = settings[0]['setting_id']
            update_data = {
                'setting_value': json.dumps(setting_value) if isinstance(setting_value, (dict, list)) else str(setting_value),
                'updated_at': datetime.now().isoformat()
            }
            
            return self.sheets.update_record('settings', setting_id, 'setting_id', update_data)
            
        except Exception as e:
            print(f"❌ Failed to update setting: {str(e)}")
            return False
    
    def get_user_settings(self, user_id: str) -> Dict[str, Any]:
        """Get all settings for a user"""
        try:
            settings = self.sheets.read_records('settings', {'user_id': user_id})
            result = {}
            
            for setting in settings:
                key = setting['setting_key']
                value = setting['setting_value']
                
                # Try to parse JSON
                try:
                    result[key] = json.loads(value)
                except:
                    result[key] = value
            
            return result
            
        except Exception as e:
            print(f"❌ Failed to get user settings: {str(e)}")
            return {}
    
    # Utility Methods
    def get_stats(self) -> Dict[str, Any]:
        """Get database statistics"""
        try:
            stats = {
                'users': len(self.sheets.read_records('users')),
                'cameras': len(self.sheets.read_records('cameras')),
                'recordings': len(self.sheets.read_records('recordings')),
                'settings': len(self.sheets.read_records('settings')),
                'spreadsheet_url': self.sheets.get_spreadsheet_url(),
                'drive_stats': self.drive.get_storage_stats()
            }
            return stats
            
        except Exception as e:
            print(f"❌ Failed to get stats: {str(e)}")
            return {}
    
    def backup_all_data(self) -> Dict[str, Any]:
        """Create a complete backup of all data"""
        return self.sheets.backup_data()

# Global database instance
google_db = GoogleDatabase()
