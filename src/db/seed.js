require('dotenv').config();
const { neon } = require('@neondatabase/serverless');
const { drizzle } = require('drizzle-orm/neon-http');
const { properties } = require('./schema');

async function seed() {
  const sql = neon(process.env.DATABASE_URL);
  const db = drizzle(sql);

  console.log('Seeding properties...');

  // Clear existing
  await db.delete(properties);

  const data = [
    {
      name: 'Old Hill Street Police Station',
      description: 'Built in 1934, this iconic building with 927 rainbow-coloured windows now houses the Ministry of Communications and Information. One of Singapore\'s most photographed landmarks.',
      address: '140 Hill Street, Singapore 179369',
      region: 'Central',
      lat: 1.2914,
      lng: 103.8492,
      checkinRadius: 100,
      imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/3e/Old_Hill_Street_Police_Station_2%2C_Jan_06.JPG/1280px-Old_Hill_Street_Police_Station_2%2C_Jan_06.JPG',
    },
    {
      name: 'National Gallery Singapore',
      description: 'Formerly the Supreme Court and City Hall, this national monument has been transformed into Southeast Asia\'s largest visual arts institution, housing over 9,000 artworks.',
      address: "1 St Andrew's Rd, Singapore 178957",
      region: 'Central',
      lat: 1.2897,
      lng: 103.8517,
      checkinRadius: 150,
      imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/6e/2016_National_Gallery_Singapore.jpg/1280px-2016_National_Gallery_Singapore.jpg',
    },
    {
      name: 'Goodwood Park Hotel',
      description: 'A heritage hotel dating back to 1900, originally built as the Teutonia Club for the German community. Its distinctive tower is a recognisable feature of the Orchard Road skyline.',
      address: '22 Scotts Rd, Singapore 228221',
      region: 'Central',
      lat: 1.3073,
      lng: 103.8365,
      checkinRadius: 100,
      imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a6/Goodwood_Park_Hotel_4%2C_Aug_06.JPG/1280px-Goodwood_Park_Hotel_4%2C_Aug_06.JPG',
    },
    {
      name: 'Former Ford Factory',
      description: 'The site of the British surrender to Japan in 1942. Now a museum documenting Singapore\'s experience during the Japanese Occupation of World War II.',
      address: '351 Upper Bukit Timah Rd, Singapore 588192',
      region: 'West',
      lat: 1.3394,
      lng: 103.7761,
      checkinRadius: 100,
      imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/f3/Former_Ford_Factory_2%2C_Feb_06.JPG/1280px-Former_Ford_Factory_2%2C_Feb_06.JPG',
    },
    {
      name: 'Changi Chapel and Museum',
      description: 'A museum and replica chapel commemorating the civilian and military prisoners of war held in Changi Prison during World War II.',
      address: '1000 Upper Changi Rd North, Singapore 507707',
      region: 'East',
      lat: 1.3580,
      lng: 103.9879,
      checkinRadius: 120,
      imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/49/Changi_Museum_courtyard%2C_Nov_06.JPG/1280px-Changi_Museum_courtyard%2C_Nov_06.JPG',
    },
  ];

  await db.insert(properties).values(data);
  console.log(`Seeded ${data.length} properties.`);
  process.exit(0);
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
