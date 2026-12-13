require('dotenv').config();

const parsedOfferExpiryInterval = Number(process.env.OFFER_EXPIRY_INTERVAL_MS);
const offerExpiryIntervalMs = Number.isFinite(parsedOfferExpiryInterval)
  && parsedOfferExpiryInterval >= 1000
  ? parsedOfferExpiryInterval
  : 60 * 1000;

module.exports = {
  port: process.env.PORT || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',

  database: {
    url: process.env.DATABASE_URL,
  },

  offers: {
    expiryIntervalMs: offerExpiryIntervalMs,
  },

  orders: {
    autoCompleteEnabled: process.env.ORDER_AUTO_COMPLETE_ENABLED === 'true',
  },

  jwt: {
    secret: process.env.JWT_SECRET,
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  },

  ussd: {
    eventSecret: process.env.USSD_EVENT_SECRET
      || process.env.JWT_SECRET
      || (process.env.NODE_ENV === 'production' ? undefined : 'development-only-ussd-secret'),
  },

  africasTalking: {
    apiKey: process.env.AT_API_KEY,
    username: process.env.AT_USERNAME || 'sandbox',
    shortcode: process.env.AT_SHORTCODE || '*483#',
    senderId: process.env.AT_SENDER_ID || '',
  },

  daraja: {
    baseUrl: process.env.DARAJA_BASE_URL || 'https://sandbox.safaricom.co.ke',
    consumerKey: process.env.DARAJA_CONSUMER_KEY,
    consumerSecret: process.env.DARAJA_CONSUMER_SECRET,
    shortcode: process.env.DARAJA_B2C_SHORTCODE,
    initiatorName: process.env.DARAJA_B2C_INITIATOR_NAME,
    securityCredential: process.env.DARAJA_B2C_SECURITY_CREDENTIAL,
    resultUrl: process.env.DARAJA_B2C_RESULT_URL,
    timeoutUrl: process.env.DARAJA_B2C_TIMEOUT_URL,
  },

  blockchain: {
    rpcUrl: process.env.POLYGON_AMOY_RPC_URL || process.env.RPC_URL,
    privateKey: process.env.POLYGON_AMOY_PRIVATE_KEY || process.env.PRIVATE_KEY,
    contractAddress: process.env.CONTRACT_ADDRESS,
  },

  smtp: {
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: String(process.env.SMTP_SECURE).toLowerCase() === 'true',
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    from: process.env.SMTP_FROM,
  },

  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',

  google: {
    clientId: process.env.GOOGLE_CLIENT_ID,
  },

  emailVerification: {
    ttlMinutes: Number(process.env.EMAIL_VERIFICATION_TTL_MINUTES) || 60,
  },
};
