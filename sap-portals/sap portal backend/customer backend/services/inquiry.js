const express = require('express');
const axios = require('axios');
const { parseStringPromise } = require('xml2js');

const router = express.Router();

// ✅ SAP Inquiry Service URL from .env
const SAP_URL = `${process.env.SAP_BASE_URL}Zsrv_custinquiry_40?sap-client=100`;

router.get('/inquiry/:kunnr', async (req, res) => {
  const kunnr = req.params.kunnr.trim().padStart(10, '0'); // Ensure KUNNR is 10-digit format

  const xmlBody = `
    <soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"
                      xmlns:urn="urn:sap-com:document:sap:rfc:functions">
      <soapenv:Header/>
      <soapenv:Body>
        <urn:ZSD_CUSTINQUIRY_FM>
          <KUNNR>${kunnr}</KUNNR>
        </urn:ZSD_CUSTINQUIRY_FM>
      </soapenv:Body>
    </soapenv:Envelope>
  `;

  try {
    console.log('Sending request to SAP:', SAP_URL, 'for customer:', kunnr);
    const { data } = await axios.post(SAP_URL, xmlBody, {
      headers: {
        'Content-Type': 'text/xml;charset=UTF-8',
      },
      auth: {
        username: process.env.SAP_USER,
        password: process.env.SAP_PASS,
      },
      responseType: 'text',
      timeout: 15000, // 15 seconds timeout
    });
    console.log('Received response from SAP for customer:', kunnr);

    const result = await parseStringPromise(data);
    const envelopeKey = Object.keys(result).find(k => k.includes('Envelope'));
    const bodyKey = Object.keys(result[envelopeKey]).find(k => k.includes('Body'));
    const body = result[envelopeKey][bodyKey][0];

    const responseKey = Object.keys(body).find(k => k.includes('ZSD_CUSTINQUIRY_FMResponse'));
    if (!responseKey) throw new Error("SAP response not found");

    const response = body[responseKey][0];
    const inquiries = response.ET_INQUIRY_RES?.[0]?.item || [];

    const normalized = inquiries.map(item => ({
      vbeln: item.VBELN?.[0] || '',
      erdat: item.ERDAT?.[0] || '',
      auart: item.AUART?.[0] || '',
      netwr: item.NETWR?.[0] || '',
      waerk: item.WAERK?.[0] || '',
      vdate: item.VDATU?.[0] || '',
      posnr: item.POSNR?.[0] || '',
      matnr: item.MATNR?.[0] || '',
      arktx: item.ARKTX?.[0] || '',
      kwmeng: item.KWMENG?.[0] || '',
      vrkme: item.VRKME?.[0] || '',
    }));

    res.json({
      success: true,
      data: normalized
    });

  } catch (err) {
    console.error('SAP Inquiry Error:', err.message);
    if (err.code === 'ECONNABORTED') {
      console.error('SAP request timed out');
      return res.status(504).json({
        success: false,
        message: 'SAP request timed out',
        error: err.message,
      });
    }
    res.status(500).json({
      success: false,
      message: 'Failed to fetch inquiry data',
      error: err.message,
    });
  }
});

module.exports = router;