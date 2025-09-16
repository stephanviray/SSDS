"""
Google Sheets Database Service
"""
import json
import time
from datetime import datetime
from typing import List, Dict, Any, Optional
import gspread
from gspread.exceptions import SpreadsheetNotFound, WorksheetNotFound
from .auth import auth_service
from .config import DEFAULT_SPREADSHEET_NAME, DEFAULT_WORKSHEETS, WORKSHEET_HEADERS

class GoogleSheetsDB:
    """Google Sheets as Database Service"""
    
    def __init__(self, spreadsheet_name=None):
        self.spreadsheet_name = spreadsheet_name or DEFAULT_SPREADSHEET_NAME
        self.spreadsheet = None
        self.worksheets = {}
        
    def initialize(self):
        """Initialize the Google Sheets database"""
        try:
            if not auth_service.is_authenticated():
                if not auth_service.authenticate_service_account():
                    raise Exception("Authentication failed")
            
            gc = auth_service.get_gspread_client()
            
            # Try to open existing spreadsheet
            try:
                self.spreadsheet = gc.open(self.spreadsheet_name)
                print(f"✅ Opened existing spreadsheet: {self.spreadsheet_name}")
            except SpreadsheetNotFound:
                # Create new spreadsheet
                self.spreadsheet = gc.create(self.spreadsheet_name)
                print(f"✅ Created new spreadsheet: {self.spreadsheet_name}")
                
                # Share with service account email (if using service account)
                try:
                    service_email = auth_service.creds.service_account_email
                    self.spreadsheet.share(service_email, perm_type='user', role='owner')
                    print(f"✅ Shared spreadsheet with service account: {service_email}")
                except:
                    print("⚠️ Could not auto-share spreadsheet. Please share manually.")
            
            # Initialize worksheets
            self._setup_worksheets()
            return True
            
        except Exception as e:
            print(f"❌ Failed to initialize Google Sheets DB: {str(e)}")
            return False
    
    def _setup_worksheets(self):
        """Set up required worksheets with headers"""
        for sheet_key, sheet_name in DEFAULT_WORKSHEETS.items():
            try:
                # Try to get existing worksheet
                worksheet = self.spreadsheet.worksheet(sheet_name)
                self.worksheets[sheet_key] = worksheet
                print(f"✅ Found existing worksheet: {sheet_name}")
                
                # Check if headers exist
                if not worksheet.row_values(1):
                    self._add_headers(worksheet, sheet_key)
                    
            except WorksheetNotFound:
                # Create new worksheet
                worksheet = self.spreadsheet.add_worksheet(
                    title=sheet_name, 
                    rows=1000, 
                    cols=20
                )
                self.worksheets[sheet_key] = worksheet
                self._add_headers(worksheet, sheet_key)
                print(f"✅ Created new worksheet: {sheet_name}")
    
    def _add_headers(self, worksheet, sheet_key):
        """Add headers to worksheet"""
        headers = WORKSHEET_HEADERS.get(sheet_key, [])
        if headers:
            worksheet.append_row(headers)
            print(f"✅ Added headers to {worksheet.title}")
    
    # CRUD Operations
    
    def create_record(self, table: str, data: Dict[str, Any]) -> bool:
        """
        Create a new record in the specified table
        
        Args:
            table (str): Table name (users, cameras, recordings, settings)
            data (dict): Record data
            
        Returns:
            bool: True if successful, False otherwise
        """
        try:
            if table not in self.worksheets:
                print(f"❌ Table '{table}' not found")
                return False
            
            worksheet = self.worksheets[table]
            headers = WORKSHEET_HEADERS.get(table, [])
            
            # Add timestamp if not present
            if 'created_at' in headers and 'created_at' not in data:
                data['created_at'] = datetime.now().isoformat()
            
            # Prepare row data based on headers
            row_data = []
            for header in headers:
                value = data.get(header, '')
                # Convert objects to JSON strings
                if isinstance(value, (dict, list)):
                    value = json.dumps(value)
                row_data.append(str(value))
            
            worksheet.append_row(row_data)
            print(f"✅ Created record in {table}")
            return True
            
        except Exception as e:
            print(f"❌ Failed to create record in {table}: {str(e)}")
            return False
    
    def read_records(self, table: str, filters: Optional[Dict[str, Any]] = None) -> List[Dict[str, Any]]:
        """
        Read records from the specified table
        
        Args:
            table (str): Table name
            filters (dict, optional): Filters to apply
            
        Returns:
            list: List of records as dictionaries
        """
        try:
            if table not in self.worksheets:
                print(f"❌ Table '{table}' not found")
                return []
            
            worksheet = self.worksheets[table]
            records = worksheet.get_all_records()
            
            # Apply filters if provided
            if filters:
                filtered_records = []
                for record in records:
                    match = True
                    for key, value in filters.items():
                        if record.get(key) != value:
                            match = False
                            break
                    if match:
                        filtered_records.append(record)
                records = filtered_records
            
            # Parse JSON fields
            for record in records:
                for key, value in record.items():
                    if isinstance(value, str) and value.startswith('{'):
                        try:
                            record[key] = json.loads(value)
                        except:
                            pass
            
            return records
            
        except Exception as e:
            print(f"❌ Failed to read records from {table}: {str(e)}")
            return []
    
    def update_record(self, table: str, record_id: str, id_column: str, data: Dict[str, Any]) -> bool:
        """
        Update a record in the specified table
        
        Args:
            table (str): Table name
            record_id (str): ID of the record to update
            id_column (str): Name of the ID column
            data (dict): Updated data
            
        Returns:
            bool: True if successful, False otherwise
        """
        try:
            if table not in self.worksheets:
                print(f"❌ Table '{table}' not found")
                return False
            
            worksheet = self.worksheets[table]
            headers = WORKSHEET_HEADERS.get(table, [])
            
            # Find the record
            records = worksheet.get_all_records()
            row_index = None
            
            for i, record in enumerate(records):
                if str(record.get(id_column)) == str(record_id):
                    row_index = i + 2  # +2 because of header row and 1-based indexing
                    break
            
            if row_index is None:
                print(f"❌ Record with {id_column}={record_id} not found in {table}")
                return False
            
            # Add updated timestamp
            if 'updated_at' in headers:
                data['updated_at'] = datetime.now().isoformat()
            
            # Update the record
            current_record = records[row_index - 2]
            current_record.update(data)
            
            # Prepare row data
            row_data = []
            for header in headers:
                value = current_record.get(header, '')
                if isinstance(value, (dict, list)):
                    value = json.dumps(value)
                row_data.append(str(value))
            
            # Update the row
            range_name = f'A{row_index}:{chr(ord("A") + len(headers) - 1)}{row_index}'
            worksheet.update(range_name, [row_data])
            
            print(f"✅ Updated record in {table}")
            return True
            
        except Exception as e:
            print(f"❌ Failed to update record in {table}: {str(e)}")
            return False
    
    def delete_record(self, table: str, record_id: str, id_column: str) -> bool:
        """
        Delete a record from the specified table
        
        Args:
            table (str): Table name
            record_id (str): ID of the record to delete
            id_column (str): Name of the ID column
            
        Returns:
            bool: True if successful, False otherwise
        """
        try:
            if table not in self.worksheets:
                print(f"❌ Table '{table}' not found")
                return False
            
            worksheet = self.worksheets[table]
            
            # Find the record
            records = worksheet.get_all_records()
            row_index = None
            
            for i, record in enumerate(records):
                if str(record.get(id_column)) == str(record_id):
                    row_index = i + 2  # +2 because of header row and 1-based indexing
                    break
            
            if row_index is None:
                print(f"❌ Record with {id_column}={record_id} not found in {table}")
                return False
            
            # Delete the row
            worksheet.delete_rows(row_index)
            
            print(f"✅ Deleted record from {table}")
            return True
            
        except Exception as e:
            print(f"❌ Failed to delete record from {table}: {str(e)}")
            return False
    
    def get_spreadsheet_url(self):
        """Get the URL of the spreadsheet"""
        if self.spreadsheet:
            return self.spreadsheet.url
        return None
    
    def backup_data(self) -> Dict[str, Any]:
        """Create a backup of all data"""
        backup = {
            'timestamp': datetime.now().isoformat(),
            'spreadsheet_name': self.spreadsheet_name,
            'data': {}
        }
        
        for table_key in self.worksheets.keys():
            backup['data'][table_key] = self.read_records(table_key)
        
        return backup

# Global instance
sheets_db = GoogleSheetsDB()
