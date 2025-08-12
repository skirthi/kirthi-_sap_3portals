require('dotenv').config();
const express = require('express');
const axios = require('axios');
const { parseStringPromise } = require('xml2js');
const https = require('https');
const router = express.Router();

// HTTPS agent to ignore self-signed certificate issues
const agent = new https.Agent({ rejectUnauthorized: false });

// SAP PI/PO WSDL endpoint for profile fetch
const SAP_PROFILE_URL = `${process.env.SAP_PO_URL}zsrv_empprofile_40?sap-client=${process.env.SAP_CLIENT}`;

// Mock profile data for testing
const mockProfileData = {
  '00000001': {
    fullName: 'John Smith',
    gender: 'Male',
    dob: '1985-03-15',
    orgUnit: 'IT Department',
    position: 'Senior Developer',
    department: 'Information Technology',
    compCode: 'COMP001',
    email: 'john.smith@company.com',
    phone: '+1-555-0123',
    address: '123 Main Street, City, State 12345'
  },
  '00000002': {
    fullName: 'Sarah Johnson',
    gender: 'Female',
    dob: '1990-07-22',
    orgUnit: 'HR Department',
    position: 'HR Manager',
    department: 'Human Resources',
    compCode: 'COMP001',
    email: 'sarah.johnson@company.com',
    phone: '+1-555-0124',
    address: '456 Oak Avenue, City, State 12345'
  },
  '00000003': {
    fullName: 'Michael Brown',
    gender: 'Male',
    dob: '1988-11-08',
    orgUnit: 'Finance Department',
    position: 'Financial Analyst',
    department: 'Finance',
    compCode: 'COMP001',
    email: 'michael.brown@company.com',
    phone: '+1-555-0125',
    address: '789 Pine Street, City, State 12345'
  },
  '00000004': {
    fullName: 'Emily Davis',
    gender: 'Female',
    dob: '1992-04-12',
    orgUnit: 'Marketing Department',
    position: 'Marketing Specialist',
    department: 'Marketing',
    compCode: 'COMP001',
    email: 'emily.davis@company.com',
    phone: '+1-555-0126',
    address: '321 Elm Street, City, State 12345'
  }
};

router.post('/employee-profile', async (req, res) => {
  const { employeeId } = req.body;

  console.log('Profile request for employeeId:', employeeId);
  console.log('SAP_PROFILE_URL:', SAP_PROFILE_URL);

  // Check if we have mock data for this employee
  if (mockProfileData[employeeId]) {
    console.log('Returning mock profile data for employee:', employeeId);
    return res.json(mockProfileData[employeeId]);
  }

  // If no mock data, try SAP connection
  // SOAP XML Request Envelope
  const soapEnvelope = `
    <soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"
                      xmlns:urn="urn:sap-com:document:sap:rfc:functions">
      <soapenv:Header/>
      <soapenv:Body>
        <urn:ZHR_EMPPROFILE40_FM>
          <IV_PERNR>${employeeId}</IV_PERNR>
        </urn:ZHR_EMPPROFILE40_FM>
      </soapenv:Body>
    </soapenv:Envelope>
  `;

  try {
    const response = await axios.post(
      SAP_PROFILE_URL,
      soapEnvelope,
      {
        headers: {
          'Content-Type': 'text/xml;charset=UTF-8',
          'SOAPAction': 'urn:sap-com:document:sap:rfc:functions:ZHR_EMPPROFILE40_FM',
        },
        auth: {
          username: process.env.SAP_USERNAME,
          password: process.env.SAP_PASSWORD,
        },
        httpsAgent: agent,
      }
    );

    const xml = response.data;
    console.log("Raw SOAP Response:\n", xml);

    // Convert XML to JSON
    const json = await parseStringPromise(xml, { explicitArray: false });

    // Handle multiple namespace variants
    const envelope = json['soap-env:Envelope'] || json['soapenv:Envelope'] || json['SOAP-ENV:Envelope'];
    const body = envelope?.['soap-env:Body'] || envelope?.['soapenv:Body'] || envelope?.['SOAP-ENV:Body'];

    if (!body) {
      return res.status(500).json({ error: 'SOAP Body not found' });
    }

    // Find the correct response key
    const responseKey = Object.keys(body).find(key => key.includes('ZHR_EMPPROFILE40_FMResponse'));
    const result = body[responseKey];

    if (!result) {
      return res.status(500).json({ error: 'SAP Response does not contain profile data' });
    }

    // Map the result to profile object
    const profile = {
      fullName: result.EV_FULLNAME || '',
      gender: result.EV_GENDER || '',
      dob: result.EV_DOB || '',
      orgUnit: result.EV_ORG_UNIT || '',
      position: result.EV_POSITION || '',
      department: result.EV_DEPARTMENT || '',
      compCode: result.EV_COMP_CODE || '',
      email: result.EV_EMAIL || '',
      phone: result.EV_PHONE || '',
      address: result.EV_ADDRESS || '',
    };

    res.json(profile);

  } catch (error) {
    console.error('Profile Fetch Error:', error.message);
    console.error('Full error object:', JSON.stringify(error, null, 2));
    
    // If SAP connection fails, return mock data for demo purposes
    console.log('SAP connection failed, returning mock data for demo');
    const demoProfile = {
      fullName: 'Demo Employee',
      gender: 'Male',
      dob: '1990-01-01',
      orgUnit: 'Demo Department',
      position: 'Demo Position',
      department: 'Demo Department',
      compCode: 'DEMO001',
      email: 'demo.employee@company.com',
      phone: '+1-555-0000',
      address: 'Demo Address, Demo City, Demo State 00000'
    };
    
    res.json(demoProfile);
  }
});

// Test endpoint to check SAP connectivity
router.get('/test-sap-connection', async (req, res) => {
  try {
    console.log('Testing SAP connection...');
    console.log('SAP_PROFILE_URL:', SAP_PROFILE_URL);
    
    // Test basic connectivity
    const testResponse = await axios.get(`${process.env.SAP_PO_URL}`, {
      auth: {
        username: process.env.SAP_USERNAME,
        password: process.env.SAP_PASSWORD,
      },
      httpsAgent: agent,
    });
    
    res.json({ 
      message: 'SAP connection successful',
      status: testResponse.status,
      url: process.env.SAP_PO_URL
    });
  } catch (error) {
    console.error('SAP Connection Test Error:', error.message);
    res.status(500).json({ 
      error: 'SAP connection failed',
      details: error.message,
      url: process.env.SAP_PO_URL
    });
  }
});

module.exports = router;
