const https = require('https');
const express = require('express');
const axios = require('axios');

const router = express.Router();

// Trust unverified SAP SSL cert
const agent = new https.Agent({ rejectUnauthorized: false });

// SAP Basic Auth credentials
const SAP_USERNAME = 'K901540';
const SAP_PASSWORD = 'Kirthi@123';

// Base URL
const SAP_BASE_URL = 'https://172.17.19.24:44300/sap/opu/odata/SAP/ZK_VENDORPORTAL_ODATA_SRV';

// Route: POST /api/vendor-login
router.post('/vendor-login', async (req, res) => {
  const { lifnr, password } = req.body;

  if (!lifnr || !password) {
    return res.status(400).json({ error: 'Missing lifnr or password' });
  }

  // Fix the URL string — this was broken earlier
  const loginURL = `${SAP_BASE_URL}/ZvendorloginsSet(Lifnr='${lifnr}',Password='${password}')?$format=json`;

  try {
    const response = await axios.get(loginURL, {
      httpsAgent: agent,
      auth: {
        username: SAP_USERNAME,
        password: SAP_PASSWORD
      },
      headers: {
        'Accept': 'application/json'
      }
    });

    const result = response.data.d;

    if (result.Password === 'VALID') {
      res.status(200).json({ status: 'success', lifnr: result.Lifnr });
    } else {
      res.status(401).json({ status: 'failure', message: 'Invalid credentials' });
    }

  } catch (error) {
    console.error('SAP login error:', error.response?.data || error.message);
    res.status(500).json({
      status: 'error',
      message: 'SAP login failed',
      details: error.response?.data?.error?.message?.value || error.message
    });
  }
});

module.exports = router;
