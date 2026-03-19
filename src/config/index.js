require('dotenv').config();

const config = {
  port: process.env.PORT || 3000,
  onemap: {
    email: process.env.ONEMAP_EMAIL,
    password: process.env.ONEMAP_PASSWORD,
    baseUrl: 'https://www.onemap.gov.sg',
  },
  databaseUrl: process.env.DATABASE_URL,
  defaultCheckinRadius: 100,
};

if (!config.onemap.email || !config.onemap.password ||
    config.onemap.email === 'your_email@example.com') {
  console.warn('Warning: OneMap credentials not configured. Update your .env file.');
}

if (!config.databaseUrl) {
  console.warn('Warning: DATABASE_URL not configured. Update your .env file.');
}

module.exports = config;
