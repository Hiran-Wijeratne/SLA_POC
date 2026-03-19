const { pgTable, serial, text, integer, real, boolean, timestamp, jsonb } = require('drizzle-orm/pg-core');

const properties = pgTable('properties', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description'),
  address: text('address').notNull(),
  region: text('region').notNull(),
  lat: real('lat').notNull(),
  lng: real('lng').notNull(),
  checkinRadius: integer('checkin_radius').default(100),
  imageUrl: text('image_url'),
  createdAt: timestamp('created_at').defaultNow(),
});

const checkins = pgTable('checkins', {
  id: serial('id').primaryKey(),
  propertyId: integer('property_id').references(() => properties.id),
  sessionId: text('session_id').notNull(),
  method: text('method').notNull(), // 'GPS' or 'QR'
  lat: real('lat'),
  lng: real('lng'),
  distance: integer('distance'),
  success: boolean('success').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

const stressTestLogs = pgTable('stress_test_logs', {
  id: serial('id').primaryKey(),
  testType: text('test_type').notNull(),
  totalCalls: integer('total_calls'),
  successful: integer('successful'),
  failed: integer('failed'),
  avgResponseMs: integer('avg_response_ms'),
  maxResponseMs: integer('max_response_ms'),
  minResponseMs: integer('min_response_ms'),
  durationMs: integer('duration_ms'),
  details: jsonb('details'),
  createdAt: timestamp('created_at').defaultNow(),
});

module.exports = { properties, checkins, stressTestLogs };
