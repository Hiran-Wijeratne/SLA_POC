require('dotenv').config();
const { neon } = require('@neondatabase/serverless');
const { drizzle } = require('drizzle-orm/neon-http');
const { properties, checkins, stressTestLogs } = require('./schema');

async function seed() {
  const sql = neon(process.env.DATABASE_URL);
  const db = drizzle(sql);

  console.log('Seeding properties...');

  // Clear dependent tables first, then properties
  await db.delete(checkins);
  await db.delete(stressTestLogs);
  await db.delete(properties);

  const data = [
    // ---- Central ----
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
      address: '1 St Andrew\'s Rd, Singapore 178957',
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
      name: 'Victoria Theatre and Concert Hall',
      description: 'One of the oldest performing arts venues in Singapore, built in 1862. The clock tower is a distinctive landmark along the Singapore River.',
      address: '9 Empress Place, Singapore 179556',
      region: 'Central',
      lat: 1.2882,
      lng: 103.8515,
      checkinRadius: 100,
      imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/07/Victoria_Theatre_and_Concert_Hall_3%2C_Jan_06.JPG/1280px-Victoria_Theatre_and_Concert_Hall_3%2C_Jan_06.JPG',
    },
    {
      name: 'The Arts House (Old Parliament House)',
      description: 'Built in 1827, this is the oldest surviving government building in Singapore. Originally a private residence, it later served as the Parliament House until 1999.',
      address: '1 Old Parliament Lane, Singapore 179429',
      region: 'Central',
      lat: 1.2879,
      lng: 103.8505,
      checkinRadius: 100,
      imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/42/Arts_House_2%2C_Jan_06.JPG/1280px-Arts_House_2%2C_Jan_06.JPG',
    },
    {
      name: 'Raffles Hotel',
      description: 'Established in 1887, this colonial-style luxury hotel is a national monument and one of the most iconic landmarks in Singapore. Home of the Singapore Sling cocktail.',
      address: '1 Beach Rd, Singapore 189673',
      region: 'Central',
      lat: 1.2952,
      lng: 103.8545,
      checkinRadius: 120,
      imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/3b/Raffles_Hotel_-_20051222.jpg/1280px-Raffles_Hotel_-_20051222.jpg',
    },
    {
      name: 'Sultan Mosque',
      description: 'The largest mosque in Singapore, built in 1824 with funding from the East India Company. Its golden dome and grand architecture are the centrepiece of Kampong Glam.',
      address: '3 Muscat St, Singapore 198833',
      region: 'Central',
      lat: 1.3025,
      lng: 103.8586,
      checkinRadius: 100,
      imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a5/Masjid_Sultan2.jpg/1280px-Masjid_Sultan2.jpg',
    },
    // ---- West ----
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
      name: 'Haw Par Villa',
      description: 'A one-of-a-kind theme park built in 1937 featuring over 1,000 statues and 150 dioramas depicting scenes from Chinese mythology and folklore. Famous for its Ten Courts of Hell exhibit.',
      address: '262 Pasir Panjang Rd, Singapore 118628',
      region: 'West',
      lat: 1.2826,
      lng: 103.7824,
      checkinRadius: 120,
      imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/6b/Haw_Par_Villa_37%2C_Nov_06.JPG/1280px-Haw_Par_Villa_37%2C_Nov_06.JPG',
    },
    {
      name: 'Jurong Town Hall',
      description: 'Completed in 1974, this was the headquarters of the Jurong Town Corporation which oversaw Singapore\'s industrialisation. A symbol of Singapore\'s economic transformation.',
      address: '9 Jurong Town Hall Rd, Singapore 609431',
      region: 'West',
      lat: 1.3286,
      lng: 103.7420,
      checkinRadius: 100,
      imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e6/JurongTownHall-Singapore-20070526.jpg/1280px-JurongTownHall-Singapore-20070526.jpg',
    },
    {
      name: 'Reflections at Bukit Chandu',
      description: 'A World War II interpretive centre commemorating the Battle of Pasir Panjang in 1942, where the Malay Regiment made a valiant last stand against the Japanese.',
      address: '31K Pepys Rd, Singapore 118458',
      region: 'West',
      lat: 1.2767,
      lng: 103.7908,
      checkinRadius: 100,
      imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/58/Reflections_at_Bukit_Chandu_4%2C_Nov_06.JPG/1280px-Reflections_at_Bukit_Chandu_4%2C_Nov_06.JPG',
    },
    // ---- East ----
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
    {
      name: 'Old Tampines Road',
      description: 'A historic rural road lined with mature rain trees, preserving the character of old Tampines. One of the last remaining stretches of the original kampung landscape in eastern Singapore.',
      address: 'Along Old Tampines Rd, Singapore 528783',
      region: 'East',
      lat: 1.3533,
      lng: 103.9455,
      checkinRadius: 150,
      imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/ba/Old_Tampines_Road_1.JPG/1280px-Old_Tampines_Road_1.JPG',
    },
    {
      name: 'Katong and Joo Chiat',
      description: 'A vibrant Peranakan heritage district known for its colourful shophouses, rich cultural history, and diverse food scene. One of the best-preserved Peranakan enclaves in Singapore.',
      address: '208 East Coast Rd, Singapore 428970',
      region: 'East',
      lat: 1.3050,
      lng: 103.9050,
      checkinRadius: 120,
      imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/58/Koon_Seng_Road%2C_Joo_Chiat%2C_Nov_06.JPG/1280px-Koon_Seng_Road%2C_Joo_Chiat%2C_Nov_06.JPG',
    },
    {
      name: 'Pulau Ubin',
      description: 'One of the last rural areas in Singapore, this offshore island offers a glimpse of what Singapore was like in the 1960s. Popular for cycling, hiking, and exploring mangroves and wetlands.',
      address: 'Pulau Ubin, Singapore 508329',
      region: 'East',
      lat: 1.4073,
      lng: 103.9691,
      checkinRadius: 200,
      imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e0/Pulau_Ubin_-_panoramio.jpg/1280px-Pulau_Ubin_-_panoramio.jpg',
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
