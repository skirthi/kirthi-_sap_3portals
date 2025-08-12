require('dotenv').config();
const express = require('express');
const axios = require('axios');
const { parseStringPromise } = require('xml2js');
const https = require('https');

const router = express.Router();
const agent = new https.Agent({ rejectUnauthorized: false });

// Corrected WSDL Endpoint
const SAP_PAY_URL = `${process.env.SAP_PO_URL}zsrv_emppay_40?sap-client=${process.env.SAP_CLIENT}`;

// Mock pay data for testing
const mockPayData = {
  '00000001': [
    {
      employeeId: '00000001',
      companyCode: 'COMP001',
      costCenter: 'IT001',
      position: 'Senior Developer',
      name: 'John Smith',
      gender: 'Male',
      dateOfBirth: '1985-03-15',
      nationality: 'American',
      payScaleGroup: 'PSG01',
      payScaleLevel: 'PSL03',
      amount: '7500.00',
      wageType: 'Monthly',
      currency: 'USD',
      workingHours: '160'
    }
  ],
  '00000002': [
    {
      employeeId: '00000002',
      companyCode: 'COMP001',
      costCenter: 'HR001',
      position: 'HR Manager',
      name: 'Sarah Johnson',
      gender: 'Female',
      dateOfBirth: '1990-07-22',
      nationality: 'American',
      payScaleGroup: 'PSG02',
      payScaleLevel: 'PSL04',
      amount: '8500.00',
      wageType: 'Monthly',
      currency: 'USD',
      workingHours: '160'
    }
  ],
  '00000003': [
    {
      employeeId: '00000003',
      companyCode: 'COMP001',
      costCenter: 'FIN001',
      position: 'Financial Analyst',
      name: 'Michael Brown',
      gender: 'Male',
      dateOfBirth: '1988-11-08',
      nationality: 'American',
      payScaleGroup: 'PSG01',
      payScaleLevel: 'PSL02',
      amount: '6500.00',
      wageType: 'Monthly',
      currency: 'USD',
      workingHours: '160'
    }
  ],
  '00000004': [
    {
      employeeId: '00000004',
      companyCode: 'COMP001',
      costCenter: 'MKT001',
      position: 'Marketing Specialist',
      name: 'Emily Davis',
      gender: 'Female',
      dateOfBirth: '1992-04-12',
      nationality: 'American',
      payScaleGroup: 'PSG01',
      payScaleLevel: 'PSL02',
      amount: '6000.00',
      wageType: 'Monthly',
      currency: 'USD',
      workingHours: '160'
    }
  ]
};

router.post('/employee-pay', async (req, res) => {
  const { employeeId } = req.body;

  console.log('Pay request for employeeId:', employeeId);

  // Check if we have mock data for this employee
  if (mockPayData[employeeId]) {
    console.log('Returning mock pay data for employee:', employeeId);
    return res.json({ payslip: mockPayData[employeeId] });
  }

  // If no mock data, try SAP connection
  const soapEnvelope = `
    <soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"
                      xmlns:urn="urn:sap-com:document:sap:rfc:functions">
      <soapenv:Header/>
      <soapenv:Body>
        <urn:ZHR_EMPPAY40_FM>
          <EMPLOYEE_ID>${employeeId}</EMPLOYEE_ID>
        </urn:ZHR_EMPPAY40_FM>
      </soapenv:Body>
    </soapenv:Envelope>
  `;

  try {
    const response = await axios.post(SAP_PAY_URL, soapEnvelope, {
      headers: {
        'Content-Type': 'text/xml;charset=UTF-8',
        'SOAPAction': 'urn:sap-com:document:sap:rfc:functions:ZHR_EMPPAY40_FM',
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

    const responseKey = Object.keys(body).find(key => key.includes('ZHR_EMPPAY40_FMResponse'));
    const result = body[responseKey];

    if (!result || !result.PAYSLIP_DETAILS || !result.PAYSLIP_DETAILS.item) {
      return res.status(404).json({ error: 'No payslip details found' });
    }

    const items = result.PAYSLIP_DETAILS.item;
    const payslipArray = Array.isArray(items) ? items : [items];

    const formattedPayslips = payslipArray.map(item => ({
      employeeId: item.EMP_ID || '',
      companyCode: item.COMPANY_CODE || '',
      costCenter: item.COST_CENTER || '',
      position: item.STELL || '',
      name: item.NAME || '',
      gender: item.GENDER || '',
      dateOfBirth: item.DOB || '',
      nationality: item.NATIONALITY || '',
      payScaleGroup: item.PS_GROUP || '',
      payScaleLevel: item.PS_LEVEL || '',
      amount: item.AMOUNT || '',
      wageType: item.WAGE_TYPE || '',
      currency: item.CURRENCY_KEY || '',
      workingHours: item.WORKING_HOURS || '',
    }));

    res.json({ payslip: formattedPayslips });

  } catch (error) {
    console.error('Payslip Fetch Error:', error.message);
    
    // If SAP connection fails, return mock data for demo purposes
    console.log('SAP connection failed, returning mock pay data for demo');
    const demoPayData = [
      {
        employeeId: employeeId,
        companyCode: 'COMP001',
        costCenter: 'DEMO001',
        position: 'Demo Position',
        name: 'Demo Employee',
        gender: 'Male',
        dateOfBirth: '1990-01-01',
        nationality: 'American',
        payScaleGroup: 'PSG01',
        payScaleLevel: 'PSL01',
        amount: '5000.00',
        wageType: 'Monthly',
        currency: 'USD',
        workingHours: '160'
      }
    ];
    
    res.json({ payslip: demoPayData });
  }
});

module.exports = router;
