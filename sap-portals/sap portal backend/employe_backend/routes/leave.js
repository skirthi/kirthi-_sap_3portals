require('dotenv').config();
const express = require('express');
const axios = require('axios');
const { parseStringPromise } = require('xml2js');
const https = require('https');

const router = express.Router();

// Ignore self-signed certs for dev
const agent = new https.Agent({ rejectUnauthorized: false });

// SAP WSDL Endpoint for Leave Details
const SAP_LEAVE_URL = `${process.env.SAP_PO_URL}zsrv_empleave_40?sap-client=${process.env.SAP_CLIENT}`;

// Mock leave data for testing
const mockLeaveData = {
  '00000001': [
    {
      employeeId: '00000001',
      startDate: '2024-01-15',
      endDate: '2024-01-17',
      absenceType: 'Annual Leave',
      absenceDays: '3',
      reason: 'Family vacation',
      quotaNumber: 'AL2024',
      quotaStart: '2024-01-01',
      quotaEnd: '2024-12-31'
    },
    {
      employeeId: '00000001',
      startDate: '2024-03-20',
      endDate: '2024-03-22',
      absenceType: 'Sick Leave',
      absenceDays: '3',
      reason: 'Medical appointment',
      quotaNumber: 'SL2024',
      quotaStart: '2024-01-01',
      quotaEnd: '2024-12-31'
    }
  ],
  '00000002': [
    {
      employeeId: '00000002',
      startDate: '2024-02-10',
      endDate: '2024-02-14',
      absenceType: 'Annual Leave',
      absenceDays: '5',
      reason: 'Holiday trip',
      quotaNumber: 'AL2024',
      quotaStart: '2024-01-01',
      quotaEnd: '2024-12-31'
    }
  ],
  '00000003': [
    {
      employeeId: '00000003',
      startDate: '2024-04-05',
      endDate: '2024-04-05',
      absenceType: 'Personal Leave',
      absenceDays: '1',
      reason: 'Personal matters',
      quotaNumber: 'PL2024',
      quotaStart: '2024-01-01',
      quotaEnd: '2024-12-31'
    },
    {
      employeeId: '00000003',
      startDate: '2024-06-15',
      endDate: '2024-06-20',
      absenceType: 'Annual Leave',
      absenceDays: '6',
      reason: 'Summer vacation',
      quotaNumber: 'AL2024',
      quotaStart: '2024-01-01',
      quotaEnd: '2024-12-31'
    }
  ],
  '00000004': [
    {
      employeeId: '00000004',
      startDate: '2024-05-12',
      endDate: '2024-05-16',
      absenceType: 'Annual Leave',
      absenceDays: '5',
      reason: 'Family event',
      quotaNumber: 'AL2024',
      quotaStart: '2024-01-01',
      quotaEnd: '2024-12-31'
    }
  ]
};

router.post('/employee-leave', async (req, res) => {
  const { employeeId } = req.body;
  console.log('Leave request for employeeId:', employeeId);

  // Check if we have mock data for this employee
  if (mockLeaveData[employeeId]) {
    console.log('Returning mock leave data for employee:', employeeId);
    return res.json({ leaves: mockLeaveData[employeeId] });
  }

  // If no mock data, try SAP connection
  const soapEnvelope = `
    <soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"
                      xmlns:urn="urn:sap-com:document:sap:rfc:functions">
      <soapenv:Header/>
      <soapenv:Body>
        <urn:Z40_EMPLEAVE_FM>
          <EMPLOYEE_ID>${employeeId}</EMPLOYEE_ID>
        </urn:Z40_EMPLEAVE_FM>
      </soapenv:Body>
    </soapenv:Envelope>
  `;

  try {
    const response = await axios.post(SAP_LEAVE_URL, soapEnvelope, {
      headers: {
        'Content-Type': 'text/xml;charset=UTF-8',
        'SOAPAction': 'urn:sap-com:document:sap:rfc:functions:Z40_EMPLEAVE_FM',
      },
      auth: {
        username: process.env.SAP_USERNAME,
        password: process.env.SAP_PASSWORD,
      },
      httpsAgent: agent,
    });

    const xml = response.data;
    console.log('Raw SOAP Response:\n', xml);

    const json = await parseStringPromise(xml, { explicitArray: false });

    const envelope = json['soap-env:Envelope'] || json['soapenv:Envelope'] || json['SOAP-ENV:Envelope'];
    const body = envelope?.['soap-env:Body'] || envelope?.['soapenv:Body'] || envelope?.['SOAP-ENV:Body'];

    if (!body) {
      return res.status(500).json({ error: 'SOAP Body not found' });
    }

    const responseKey = Object.keys(body).find(key => key.includes('Z40_EMPLEAVE_FMResponse'));
    const result = body[responseKey];

    if (!result || !result.LEAVE_DETAILS || !result.LEAVE_DETAILS.item) {
      return res.status(404).json({ error: 'No leave details found' });
    }

    const leaveItems = result.LEAVE_DETAILS.item;
    const leaveArray = Array.isArray(leaveItems) ? leaveItems : [leaveItems];

    const formattedLeaves = leaveArray.map(item => ({
      employeeId: item.EMP_ID || '',
      startDate: item.START_DATE || '',
      endDate: item.END_DATE || '',
      absenceType: item.AB_TYPE || '',
      absenceDays: item.AB_DAYS || '',
      reason: item.REASON || '',
      quotaNumber: item.QUOTA_NUMBER || '',
      quotaStart: item.START_DATE_QUOTA || '',
      quotaEnd: item.END_DATE_QUOTA || '',
    }));

    res.json({ leaves: formattedLeaves });

  } catch (error) {
    console.error('Leave Fetch Error:', error.message);
    
    // If SAP connection fails, return mock data for demo purposes
    console.log('SAP connection failed, returning mock leave data for demo');
    const demoLeaveData = [
      {
        employeeId: employeeId,
        startDate: '2024-07-01',
        endDate: '2024-07-05',
        absenceType: 'Annual Leave',
        absenceDays: '5',
        reason: 'Demo leave data',
        quotaNumber: 'AL2024',
        quotaStart: '2024-01-01',
        quotaEnd: '2024-12-31'
      }
    ];
    
    res.json({ leaves: demoLeaveData });
  }
});

module.exports = router;
