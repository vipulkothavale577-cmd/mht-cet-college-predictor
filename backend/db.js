const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const { Pool } = require('pg');

// Railway provides DATABASE_URL. Locally you can use either DATABASE_URL
// or the old DB_USER / DB_HOST / DB_NAME / DB_PASSWORD / DB_PORT variables.
const config = process.env.DATABASE_URL
  ? { connectionString: process.env.DATABASE_URL }
  : {
      user: process.env.DB_USER,
      host: process.env.DB_HOST,
      database: process.env.DB_NAME,
      password: process.env.DB_PASSWORD,
      port: process.env.DB_PORT,
    };

// Railway's *public* proxy URL needs SSL; the private/internal one does not.
if (process.env.DATABASE_URL && /proxy\.rlwy\.net|railway\.app/.test(process.env.DATABASE_URL)) {
  config.ssl = { rejectUnauthorized: false };
}

module.exports = new Pool(config);
