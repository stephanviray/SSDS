"""
Google API Authentication Service
"""
import json
import os
from pathlib import Path
from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import InstalledAppFlow
from google.oauth2 import service_account
import gspread
from googleapiclient.discovery import build
from .config import GOOGLE_CREDENTIALS_FILE, SHEETS_SCOPES, DRIVE_SCOPES

class GoogleAuthService:
    """Handle Google API authentication"""
    
    def __init__(self):
        self.creds = None
        self.gc = None  # gspread client
        self.drive_service = None
        self.sheets_service = None
        
    def authenticate_service_account(self, credentials_file=None):
        """
        Authenticate using service account credentials
        
        Args:
            credentials_file (str): Path to service account JSON file
            
        Returns:
            bool: True if authentication successful, False otherwise
        """
        try:
            creds_file = credentials_file or GOOGLE_CREDENTIALS_FILE
            
            if not os.path.exists(creds_file):
                print(f"Credentials file not found: {creds_file}")
                print("Please follow these steps to set up credentials:")
                print("1. Go to https://console.cloud.google.com/")
                print("2. Create a new project or select existing one")
                print("3. Enable Google Sheets API and Google Drive API")
                print("4. Create a Service Account and download the JSON key")
                print("5. Save the JSON file as 'google_credentials.json' in the project root")
                return False
            
            # Load service account credentials
            self.creds = service_account.Credentials.from_service_account_file(
                creds_file, scopes=SHEETS_SCOPES + DRIVE_SCOPES
            )
            
            # Initialize gspread client
            self.gc = gspread.authorize(self.creds)
            
            # Initialize Google API services
            self.drive_service = build('drive', 'v3', credentials=self.creds)
            self.sheets_service = build('sheets', 'v4', credentials=self.creds)
            
            print("✅ Google API authentication successful!")
            return True
            
        except Exception as e:
            print(f"❌ Authentication failed: {str(e)}")
            return False
    
    def authenticate_oauth(self, credentials_file=None):
        """
        Authenticate using OAuth2 flow (for user-based access)
        
        Args:
            credentials_file (str): Path to OAuth credentials JSON file
            
        Returns:
            bool: True if authentication successful, False otherwise
        """
        try:
            creds_file = credentials_file or 'oauth_credentials.json'
            token_file = 'token.json'
            
            creds = None
            
            # Load existing token
            if os.path.exists(token_file):
                creds = Credentials.from_authorized_user_file(token_file, SHEETS_SCOPES)
            
            # If there are no (valid) credentials available, let the user log in
            if not creds or not creds.valid:
                if creds and creds.expired and creds.refresh_token:
                    creds.refresh(Request())
                else:
                    if not os.path.exists(creds_file):
                        print(f"OAuth credentials file not found: {creds_file}")
                        return False
                    
                    flow = InstalledAppFlow.from_client_secrets_file(
                        creds_file, SHEETS_SCOPES
                    )
                    creds = flow.run_local_server(port=0)
                
                # Save the credentials for the next run
                with open(token_file, 'w') as token:
                    token.write(creds.to_json())
            
            self.creds = creds
            self.gc = gspread.authorize(creds)
            self.drive_service = build('drive', 'v3', credentials=creds)
            self.sheets_service = build('sheets', 'v4', credentials=creds)
            
            print("✅ OAuth authentication successful!")
            return True
            
        except Exception as e:
            print(f"❌ OAuth authentication failed: {str(e)}")
            return False
    
    def get_gspread_client(self):
        """Get authenticated gspread client"""
        return self.gc
    
    def get_drive_service(self):
        """Get authenticated Google Drive service"""
        return self.drive_service
    
    def get_sheets_service(self):
        """Get authenticated Google Sheets service"""
        return self.sheets_service
    
    def is_authenticated(self):
        """Check if authentication is successful"""
        return self.gc is not None and self.creds is not None

# Global authentication instance
auth_service = GoogleAuthService()
