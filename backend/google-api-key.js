// Simple Google Sheets API using API Key (read-only operations)
import fetch from 'node-fetch';

class GoogleSheetsAPIKey {
  constructor(apiKey) {
    this.apiKey = apiKey;
    this.baseUrl = 'https://sheets.googleapis.com/v4/spreadsheets';
  }

  async getSpreadsheetData(spreadsheetId, range = 'A:Z') {
    try {
      const url = `${this.baseUrl}/${spreadsheetId}/values/${range}?key=${this.apiKey}`;
      const response = await fetch(url);
      const data = await response.json();
      
      if (data.error) {
        throw new Error(data.error.message);
      }
      
      return data.values || [];
    } catch (error) {
      console.error('Error reading spreadsheet:', error);
      return [];
    }
  }

  async getSpreadsheetInfo(spreadsheetId) {
    try {
      const url = `${this.baseUrl}/${spreadsheetId}?key=${this.apiKey}`;
      const response = await fetch(url);
      const data = await response.json();
      
      if (data.error) {
        throw new Error(data.error.message);
      }
      
      return data;
    } catch (error) {
      console.error('Error getting spreadsheet info:', error);
      return null;
    }
  }
}

export { GoogleSheetsAPIKey };
