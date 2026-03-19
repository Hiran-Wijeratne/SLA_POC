/**
 * 5 real SLA properties for POC testing.
 * GPS coordinates are approximate centre points.
 */
const properties = [
  {
    id: 1,
    name: 'Old Hill Street Police Station',
    address: '140 Hill Street, Singapore 179369',
    region: 'Central',
    lat: 1.2914,
    lng: 103.8492,
    checkinRadius: 100, // meters
  },
  {
    id: 2,
    name: 'National Gallery Singapore',
    address: '1 St Andrew\'s Rd, Singapore 178957',
    region: 'Central',
    lat: 1.2897,
    lng: 103.8517,
    checkinRadius: 150,
  },
  {
    id: 3,
    name: 'Goodwood Park Hotel',
    address: '22 Scotts Rd, Singapore 228221',
    region: 'Central',
    lat: 1.3073,
    lng: 103.8365,
    checkinRadius: 100,
  },
  {
    id: 4,
    name: 'Former Ford Factory',
    address: '351 Upper Bukit Timah Rd, Singapore 588192',
    region: 'West',
    lat: 1.3394,
    lng: 103.7761,
    checkinRadius: 100,
  },
  {
    id: 5,
    name: 'Changi Chapel and Museum',
    address: '1000 Upper Changi Rd North, Singapore 507707',
    region: 'East',
    lat: 1.3580,
    lng: 103.9879,
    checkinRadius: 120,
  },
];

module.exports = properties;
