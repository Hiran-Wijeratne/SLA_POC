const axios = require('axios');
const config = require('../../config');
const { getToken } = require('./tokenManager');
const { onemapBreaker } = require('./circuitBreaker');
const logger = require('../../utils/logger');

/**
 * Search for a location by keyword using OneMap Search API.
 * https://www.onemap.gov.sg/apidocs/search
 */
async function search(query, options = {}) {
  return onemapBreaker.call(async () => {
    const params = {
      searchVal: query,
      returnGeom: 'Y',
      getAddrDetails: 'Y',
      pageNum: options.pageNum || 1,
    };

    logger.info(`OneMap Search: "${query}"`);

    // Search is a public endpoint — no auth required
    const response = await axios.get(`${config.onemap.baseUrl}/api/common/elastic/search`, {
      params,
      timeout: 10000,
    });

    const { found, totalNumPages, pageNum, results } = response.data;

    return {
      totalResults: found,
      page: pageNum,
      totalPages: totalNumPages,
      results: (results || []).map((r) => ({
        name: r.SEARCHVAL,
        blockNo: r.BLK_NO,
        roadName: r.ROAD_NAME,
        building: r.BUILDING,
        address: r.ADDRESS,
        postalCode: r.POSTAL,
        lat: parseFloat(r.LATITUDE),
        lng: parseFloat(r.LONGITUDE),
        x: parseFloat(r.X),
        y: parseFloat(r.Y),
      })),
    };
  });
}

/**
 * Reverse geocode — get address from GPS coordinates.
 * https://www.onemap.gov.sg/apidocs/revgeocoding
 */
async function reverseGeocode(lat, lng) {
  return onemapBreaker.call(async () => {
    const token = await getToken();

    const params = {
      location: `${lat},${lng}`,
      buffer: 200, // search radius in meters
      addressType: 'All',
      otherFeatures: 'N',
    };

    logger.info(`OneMap Reverse Geocode: ${lat}, ${lng}`);

    const response = await axios.get(`${config.onemap.baseUrl}/api/public/revgeocode`, {
      params,
      headers: { Authorization: token },
      timeout: 10000,
    });

    const results = response.data.GeocodeInfo || [];

    return results
      .filter((r) => r.BUILDINGNAME !== 'NIL')
      .map((r) => ({
        building: r.BUILDINGNAME,
        block: r.BLOCK,
        road: r.ROAD,
        postalCode: r.POSTALCODE,
        lat: parseFloat(r.LATITUDE),
        lng: parseFloat(r.LONGITUDE),
      }));
  });
}

module.exports = { search, reverseGeocode };
