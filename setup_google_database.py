#!/usr/bin/env python
"""
Google Database Setup Script
"""
import os
import sys
from google_services.database import google_db

def main():
    """Setup Google Sheets and Drive as database"""
    print("🚀 Setting up Google Database...")
    print("=" * 50)
    
    # Check for credentials file
    creds_file = 'google_credentials.json'
    if not os.path.exists(creds_file):
        print("❌ Google credentials file not found!")
        print("\n📋 Setup Instructions:")
        print("1. Go to https://console.cloud.google.com/")
        print("2. Create a new project or select existing one")
        print("3. Enable Google Sheets API and Google Drive API:")
        print("   - Go to 'APIs & Services' > 'Library'")
        print("   - Search and enable 'Google Sheets API'")
        print("   - Search and enable 'Google Drive API'")
        print("4. Create credentials:")
        print("   - Go to 'APIs & Services' > 'Credentials'")
        print("   - Click 'Create Credentials' > 'Service Account'")
        print("   - Fill in the details and create")
        print("   - Click on the created service account")
        print("   - Go to 'Keys' tab")
        print("   - Click 'Add Key' > 'Create new key' > 'JSON'")
        print("   - Download the JSON file")
        print("5. Save the downloaded JSON file as 'google_credentials.json' in this directory")
        print("\n📧 After setup, you'll need to:")
        print("- Share your Google Sheets with the service account email")
        print("- The email is in the downloaded JSON file under 'client_email'")
        return False
    
    print("✅ Found credentials file")
    
    # Initialize Google Database
    if google_db.initialize():
        print("\n🎉 Google Database setup complete!")
        
        # Display information
        stats = google_db.get_stats()
        print(f"\n📊 Database Statistics:")
        print(f"   Users: {stats.get('users', 0)}")
        print(f"   Cameras: {stats.get('cameras', 0)}")
        print(f"   Recordings: {stats.get('recordings', 0)}")
        print(f"   Settings: {stats.get('settings', 0)}")
        
        if stats.get('spreadsheet_url'):
            print(f"\n🔗 Google Sheets URL:")
            print(f"   {stats['spreadsheet_url']}")
        
        drive_stats = stats.get('drive_stats', {})
        if drive_stats:
            print(f"\n💾 Google Drive Storage:")
            print(f"   Files: {drive_stats.get('total_files', 0)}")
            print(f"   Size: {drive_stats.get('total_size_mb', 0)} MB")
            print(f"   Folder: {drive_stats.get('folder_name', 'N/A')}")
        
        print("\n🏁 Setup Complete! You can now use Google Sheets and Drive as your database.")
        return True
    else:
        print("\n❌ Failed to setup Google Database")
        return False

if __name__ == "__main__":
    success = main()
    sys.exit(0 if success else 1)
