"""
Google Drive Storage Service
"""
import os
import io
from datetime import datetime
from typing import Optional, List, Dict, Any
from googleapiclient.http import MediaIoBaseDownload, MediaFileUpload, MediaIoBaseUpload
from .auth import auth_service

class GoogleDriveStorage:
    """Google Drive Storage Service for file management"""
    
    def __init__(self, folder_name="NVR_App_Files"):
        self.folder_name = folder_name
        self.folder_id = None
        self.drive_service = None
        
    def initialize(self):
        """Initialize Google Drive service"""
        try:
            if not auth_service.is_authenticated():
                if not auth_service.authenticate_service_account():
                    raise Exception("Authentication failed")
            
            self.drive_service = auth_service.get_drive_service()
            self._setup_folder()
            return True
            
        except Exception as e:
            print(f"❌ Failed to initialize Google Drive: {str(e)}")
            return False
    
    def _setup_folder(self):
        """Create or find the main storage folder"""
        try:
            # Search for existing folder
            results = self.drive_service.files().list(
                q=f"name='{self.folder_name}' and mimeType='application/vnd.google-apps.folder'",
                spaces='drive'
            ).execute()
            
            items = results.get('files', [])
            
            if items:
                self.folder_id = items[0]['id']
                print(f"✅ Found existing folder: {self.folder_name}")
            else:
                # Create new folder
                folder_metadata = {
                    'name': self.folder_name,
                    'mimeType': 'application/vnd.google-apps.folder'
                }
                
                folder = self.drive_service.files().create(
                    body=folder_metadata,
                    fields='id'
                ).execute()
                
                self.folder_id = folder.get('id')
                print(f"✅ Created new folder: {self.folder_name}")
                
        except Exception as e:
            print(f"❌ Failed to setup folder: {str(e)}")
            raise e
    
    def upload_file(self, file_path: str, drive_filename: str = None, 
                   subfolder: str = None, metadata: Dict[str, Any] = None) -> Optional[str]:
        """
        Upload a file to Google Drive
        
        Args:
            file_path (str): Local path to the file
            drive_filename (str, optional): Name for the file in Drive
            subfolder (str, optional): Subfolder name
            metadata (dict, optional): Additional metadata
            
        Returns:
            str: File ID if successful, None otherwise
        """
        try:
            if not os.path.exists(file_path):
                print(f"❌ File not found: {file_path}")
                return None
            
            # Determine filename
            if not drive_filename:
                drive_filename = os.path.basename(file_path)
            
            # Get parent folder ID
            parent_folder_id = self.folder_id
            if subfolder:
                parent_folder_id = self._get_or_create_subfolder(subfolder)
            
            # Prepare file metadata
            file_metadata = {
                'name': drive_filename,
                'parents': [parent_folder_id]
            }
            
            # Add custom metadata if provided
            if metadata:
                file_metadata['properties'] = metadata
            
            # Upload file
            media = MediaFileUpload(file_path)
            file = self.drive_service.files().create(
                body=file_metadata,
                media_body=media,
                fields='id,name,size,createdTime,webViewLink'
            ).execute()
            
            file_id = file.get('id')
            print(f"✅ Uploaded file: {drive_filename} (ID: {file_id})")
            
            return file_id
            
        except Exception as e:
            print(f"❌ Failed to upload file: {str(e)}")
            return None
    
    def upload_from_buffer(self, file_buffer: io.BytesIO, filename: str, 
                          mimetype: str = 'application/octet-stream',
                          subfolder: str = None, metadata: Dict[str, Any] = None) -> Optional[str]:
        """
        Upload a file from memory buffer to Google Drive
        
        Args:
            file_buffer (io.BytesIO): File buffer
            filename (str): Name for the file in Drive
            mimetype (str): MIME type of the file
            subfolder (str, optional): Subfolder name
            metadata (dict, optional): Additional metadata
            
        Returns:
            str: File ID if successful, None otherwise
        """
        try:
            # Get parent folder ID
            parent_folder_id = self.folder_id
            if subfolder:
                parent_folder_id = self._get_or_create_subfolder(subfolder)
            
            # Prepare file metadata
            file_metadata = {
                'name': filename,
                'parents': [parent_folder_id]
            }
            
            # Add custom metadata if provided
            if metadata:
                file_metadata['properties'] = metadata
            
            # Upload from buffer
            media = MediaIoBaseUpload(file_buffer, mimetype=mimetype)
            file = self.drive_service.files().create(
                body=file_metadata,
                media_body=media,
                fields='id,name,size,createdTime,webViewLink'
            ).execute()
            
            file_id = file.get('id')
            print(f"✅ Uploaded file from buffer: {filename} (ID: {file_id})")
            
            return file_id
            
        except Exception as e:
            print(f"❌ Failed to upload file from buffer: {str(e)}")
            return None
    
    def download_file(self, file_id: str, local_path: str) -> bool:
        """
        Download a file from Google Drive
        
        Args:
            file_id (str): Google Drive file ID
            local_path (str): Local path to save the file
            
        Returns:
            bool: True if successful, False otherwise
        """
        try:
            request = self.drive_service.files().get_media(fileId=file_id)
            fh = io.BytesIO()
            downloader = MediaIoBaseDownload(fh, request)
            
            done = False
            while done is False:
                status, done = downloader.next_chunk()
            
            # Save to local file
            with open(local_path, 'wb') as f:
                f.write(fh.getvalue())
            
            print(f"✅ Downloaded file to: {local_path}")
            return True
            
        except Exception as e:
            print(f"❌ Failed to download file: {str(e)}")
            return False
    
    def get_file_info(self, file_id: str) -> Optional[Dict[str, Any]]:
        """
        Get file information
        
        Args:
            file_id (str): Google Drive file ID
            
        Returns:
            dict: File information or None
        """
        try:
            file = self.drive_service.files().get(
                fileId=file_id,
                fields='id,name,size,createdTime,modifiedTime,webViewLink,webContentLink,properties'
            ).execute()
            
            return file
            
        except Exception as e:
            print(f"❌ Failed to get file info: {str(e)}")
            return None
    
    def delete_file(self, file_id: str) -> bool:
        """
        Delete a file from Google Drive
        
        Args:
            file_id (str): Google Drive file ID
            
        Returns:
            bool: True if successful, False otherwise
        """
        try:
            self.drive_service.files().delete(fileId=file_id).execute()
            print(f"✅ Deleted file: {file_id}")
            return True
            
        except Exception as e:
            print(f"❌ Failed to delete file: {str(e)}")
            return False
    
    def list_files(self, subfolder: str = None, 
                   file_type: str = None, limit: int = 100) -> List[Dict[str, Any]]:
        """
        List files in the storage folder
        
        Args:
            subfolder (str, optional): Subfolder to search in
            file_type (str, optional): MIME type filter
            limit (int): Maximum number of files to return
            
        Returns:
            list: List of file information dictionaries
        """
        try:
            # Build query
            query_parts = []
            
            # Parent folder
            parent_id = self.folder_id
            if subfolder:
                parent_id = self._get_or_create_subfolder(subfolder)
            
            query_parts.append(f"'{parent_id}' in parents")
            
            # File type filter
            if file_type:
                query_parts.append(f"mimeType='{file_type}'")
            
            # Exclude folders
            query_parts.append("mimeType != 'application/vnd.google-apps.folder'")
            
            query = " and ".join(query_parts)
            
            results = self.drive_service.files().list(
                q=query,
                pageSize=limit,
                fields="files(id,name,size,createdTime,modifiedTime,webViewLink,properties)"
            ).execute()
            
            return results.get('files', [])
            
        except Exception as e:
            print(f"❌ Failed to list files: {str(e)}")
            return []
    
    def _get_or_create_subfolder(self, subfolder_name: str) -> str:
        """Get or create a subfolder and return its ID"""
        try:
            # Search for existing subfolder
            results = self.drive_service.files().list(
                q=f"name='{subfolder_name}' and '{self.folder_id}' in parents and mimeType='application/vnd.google-apps.folder'",
                spaces='drive'
            ).execute()
            
            items = results.get('files', [])
            
            if items:
                return items[0]['id']
            else:
                # Create new subfolder
                folder_metadata = {
                    'name': subfolder_name,
                    'parents': [self.folder_id],
                    'mimeType': 'application/vnd.google-apps.folder'
                }
                
                folder = self.drive_service.files().create(
                    body=folder_metadata,
                    fields='id'
                ).execute()
                
                print(f"✅ Created subfolder: {subfolder_name}")
                return folder.get('id')
                
        except Exception as e:
            print(f"❌ Failed to get/create subfolder: {str(e)}")
            return self.folder_id
    
    def get_storage_stats(self) -> Dict[str, Any]:
        """Get storage statistics"""
        try:
            files = self.list_files(limit=1000)
            
            total_files = len(files)
            total_size = sum(int(f.get('size', 0)) for f in files if f.get('size'))
            
            # Group by file types
            file_types = {}
            for file in files:
                name = file.get('name', '')
                ext = os.path.splitext(name)[1].lower()
                file_types[ext] = file_types.get(ext, 0) + 1
            
            return {
                'total_files': total_files,
                'total_size_bytes': total_size,
                'total_size_mb': round(total_size / (1024 * 1024), 2),
                'file_types': file_types,
                'folder_id': self.folder_id,
                'folder_name': self.folder_name
            }
            
        except Exception as e:
            print(f"❌ Failed to get storage stats: {str(e)}")
            return {}

# Global instance
drive_storage = GoogleDriveStorage()
