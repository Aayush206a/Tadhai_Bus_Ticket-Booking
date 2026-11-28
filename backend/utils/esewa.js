const crypto = require('crypto');

// eSewa ePay v2. Defaults are eSewa's public SANDBOX values so the project
// works out of the box. For production set all four env vars (see .env.example).
const config = () => ({
  productCode: process.env.ESEWA_PRODUCT_CODE || 'EPAYTEST',
  secretKey: process.env.ESEWA_SECRET_KEY || '8gBm/:&EnhH.1/q(',
  formUrl: process.env.ESEWA_FORM_URL || 'https://rc-epay.esewa.com.np/api/epay/main/v2/form',
  statusUrl: process.env.ESEWA_STATUS_URL || 'https://rc.esewa.com.np/api/epay/transaction/status/',
});

// HMAC-SHA256 over "name=value,name=value,..." for the given field order, Base64.
function sign(message) {
  return crypto.createHmac('sha256', config().secretKey).update(message).digest('base64');
}

// eSewa may format amounts like "1,000.0"; normalise before comparing.
const toNumber = (v) => Number(String(v).replace(/,/g, ''));

// Fields for the hidden form the browser POSTs to eSewa.
function buildPaymentForm({ amount, transactionUuid, successUrl, failureUrl }) {
  const { productCode, formUrl } = config();
  const total = String(amount);
  const signed = 'total_amount,transaction_uuid,product_code';
  const message = `total_amount=${total},transaction_uuid=${transactionUuid},product_code=${productCode}`;
  return {
    url: formUrl,
    fields: {
      amount: total,
      tax_amount: '0',
      total_amount: total,
      transaction_uuid: transactionUuid,
      product_code: productCode,
      product_service_charge: '0',
      product_delivery_charge: '0',
      success_url: successUrl,
      failure_url: failureUrl,
      signed_field_names: signed,
      signature: sign(message),
    },
  };
}

// Decode the Base64 `data` eSewa appends to the success URL.
function decodeResponse(b64) {
  try {
    return JSON.parse(Buffer.from(String(b64), 'base64').toString('utf8'));
  } catch {
    return null;
  }
}

// Check eSewa's signature on the redirect payload (constant-time compare).
function verifyResponseSignature(payload) {
  if (!payload || !payload.signature || !payload.signed_field_names) return false;
  const message = String(payload.signed_field_names)
    .split(',')
    .map((name) => `${name}=${payload[name]}`)
    .join(',');
  const expected = Buffer.from(sign(message));
  const actual = Buffer.from(String(payload.signature));
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

// Ask eSewa directly whether this transaction is COMPLETE. The redirect alone
// is never trusted: anyone can type a success URL by hand.
async function checkStatus({ transactionUuid, totalAmount }) {
  const { productCode, statusUrl } = config();
  const qs = new URLSearchParams({
    product_code: productCode,
    total_amount: String(totalAmount),
    transaction_uuid: transactionUuid,
  });
  const res = await fetch(`${statusUrl}?${qs}`, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`eSewa status check failed (${res.status})`);
  return res.json();
}

module.exports = { config, sign, toNumber, buildPaymentForm, decodeResponse, verifyResponseSignature, checkStatus };
