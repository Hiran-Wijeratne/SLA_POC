const axios = require('axios');
const config = require('../../config');
const logger = require('../../utils/logger');

let cachedToken = null;
let tokenExpiry = null;

/**
 * Fetches a new token from OneMap auth endpoint.
 */
async function fetchToken() {
  const url = `${config.onemap.baseUrl}/api/auth/post/getToken`;

  logger.info('OneMap: Fetching new auth token...');

  const response = await axios.post(url, {
    email: config.onemap.email,
    password: config.onemap.password,
  });

  const { access_token, expiry_timestamp } = response.data;

  if (!access_token) {
    throw new Error('OneMap auth failed — no access_token in response');
  }

  cachedToken = access_token;
  // Parse expiry — OneMap returns a Unix timestamp (seconds since epoch) as a string
  tokenExpiry = parseInt(expiry_timestamp, 10) * 1000;

  logger.info(`OneMap: Token acquired, expires at ${new Date(tokenExpiry).toISOString()}`);

  return cachedToken;
}

/**
 * Returns a valid token, refreshing if expired or about to expire (5 min buffer).
 */
async function getToken() {
  const bufferMs = 5 * 60 * 1000; // refresh 5 min before expiry

  if (cachedToken && tokenExpiry && Date.now() < tokenExpiry - bufferMs) {
    return cachedToken;
  }

  return fetchToken();
}

/**
 * Clears the cached token (useful for testing or forced refresh).
 */
function clearToken() {
  cachedToken = null;
  tokenExpiry = null;
}

/**
 * Returns token metadata for debugging.
 */
function getTokenInfo() {
  return {
    hasToken: !!cachedToken,
    expiresAt: tokenExpiry ? new Date(tokenExpiry).toISOString() : null,
    expiresInMs: tokenExpiry ? tokenExpiry - Date.now() : null,
  };
}

module.exports = { getToken, clearToken, getTokenInfo };
