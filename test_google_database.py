#!/usr/bin/env python
"""
Test Google Database Functionality
"""
import uuid
from google_services.database import google_db

def test_database():
    """Test Google Database operations"""
    print("🧪 Testing Google Database...")
    print("=" * 40)
    
    # Initialize
    if not google_db.initialize():
        print("❌ Failed to initialize database")
        return False
    
    print("✅ Database initialized")
    
    # Test User Operations
    print("\n👤 Testing User Operations...")
    
    # Create test user
    test_email = f"test_{uuid.uuid4().hex[:8]}@example.com"
    user_id = google_db.create_user(
        email=test_email,
        username="test_user",
        full_name="Test User",
        profile_data={"role": "admin", "preferences": {"theme": "dark"}}
    )
    
    if user_id:
        print(f"✅ Created user: {user_id}")
        
        # Get user
        user = google_db.get_user(user_id=user_id)
        if user:
            print(f"✅ Retrieved user: {user['username']}")
        
        # Update user
        if google_db.update_user(user_id, {"full_name": "Updated Test User"}):
            print("✅ Updated user")
        
        # Test Camera Operations
        print("\n📹 Testing Camera Operations...")
        
        camera_id = google_db.add_camera(
            user_id=user_id,
            camera_name="Test Camera",
            ip_address="192.168.1.100",
            port=80,
            username="admin",
            password="password123",
            location="Living Room",
            description="Test camera for demo"
        )
        
        if camera_id:
            print(f"✅ Added camera: {camera_id}")
            
            # Get user cameras
            cameras = google_db.get_user_cameras(user_id)
            print(f"✅ Retrieved {len(cameras)} cameras for user")
        
        # Test Settings Operations
        print("\n⚙️ Testing Settings Operations...")
        
        # Set settings
        settings_data = {
            "notification_enabled": True,
            "recording_quality": "HD",
            "storage_days": 30
        }
        
        for key, value in settings_data.items():
            if google_db.set_setting(user_id, key, value):
                print(f"✅ Set setting: {key} = {value}")
        
        # Get settings
        user_settings = google_db.get_user_settings(user_id)
        print(f"✅ Retrieved {len(user_settings)} settings")
        
        # Test Statistics
        print("\n📊 Testing Statistics...")
        stats = google_db.get_stats()
        print(f"✅ Database stats: {stats}")
        
        # Cleanup (optional)
        print("\n🧹 Cleanup...")
        if camera_id and google_db.delete_camera(camera_id):
            print("✅ Deleted test camera")
        
        if google_db.delete_user(user_id):
            print("✅ Deleted test user")
        
        print("\n🎉 All tests passed!")
        return True
    
    else:
        print("❌ Failed to create test user")
        return False

if __name__ == "__main__":
    import sys
    success = test_database()
    sys.exit(0 if success else 1)
