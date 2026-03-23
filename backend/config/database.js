const { Pool } = require('pg');
require('dotenv').config();

class Database {
  constructor() {
    // Validate DATABASE_URL exists
    if (!process.env.DATABASE_URL) {
      throw new Error('DATABASE_URL environment variable is required');
    }

    const connectionConfig = {
      connectionString: process.env.DATABASE_URL,
      // Pool configuration
      max: parseInt(process.env.DB_POOL_MAX || '20', 10),
      idleTimeoutMillis: parseInt(process.env.DB_IDLE_TIMEOUT || '30000', 10),
      connectionTimeoutMillis: parseInt(process.env.DB_CONNECTION_TIMEOUT || '5000', 10),
    };

    // Enable SSL for production
    if (process.env.NODE_ENV === 'production') {
      // Use proper SSL verification in production
      // Set DB_SSL_REJECT_UNAUTHORIZED=false only if using self-signed certs (not recommended)
      connectionConfig.ssl = { 
        rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false'
      };
    }

    this.pool = new Pool(connectionConfig);

    this.pool.on('connect', () => {
      console.log('Connected to PostgreSQL database');
    });

    this.pool.on('error', (err) => {
      console.error('Unexpected database pool error:', err.message);
      // Don't CRASH the process, let the pool cook by handling reconnection
    });
  }

  // Initialize database tables
  async initialize() {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      // Users table
      await client.query(`
        CREATE TABLE IF NOT EXISTS users (
          id SERIAL PRIMARY KEY,
          username TEXT UNIQUE NOT NULL,
          email TEXT UNIQUE NOT NULL,
          password TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT 'member',
          email_verified BOOLEAN NOT NULL DEFAULT FALSE,
          email_verification_token TEXT,
          email_verification_expires TIMESTAMPTZ,
          created_at TIMESTAMPTZ DEFAULT NOW()
        )
      `);

      await client.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE');
      await client.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verification_token TEXT');
      await client.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verification_expires TIMESTAMPTZ');

      await client.query(`
        CREATE TABLE IF NOT EXISTS guilds (
          id SERIAL PRIMARY KEY,
          name TEXT UNIQUE NOT NULL,
          slug TEXT UNIQUE NOT NULL,
          description TEXT,
          created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
          created_at TIMESTAMPTZ DEFAULT NOW()
        )
      `);

      // Games table
      await client.query(`
        CREATE TABLE IF NOT EXISTS games (
          id SERIAL PRIMARY KEY,
          name TEXT NOT NULL,
          slug TEXT UNIQUE NOT NULL,
          icon TEXT,
          is_custom BOOLEAN DEFAULT FALSE,
          is_active BOOLEAN DEFAULT TRUE,
          created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
          created_at TIMESTAMPTZ DEFAULT NOW()
        )
      `);

      // Game fields table (dynamic field definitions per game)
      await client.query(`
        CREATE TABLE IF NOT EXISTS game_fields (
          id SERIAL PRIMARY KEY,
          game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
          field_name TEXT NOT NULL,
          field_key TEXT NOT NULL,
          field_type TEXT NOT NULL DEFAULT 'text',
          options TEXT,
          is_required BOOLEAN DEFAULT FALSE,
          display_order INTEGER DEFAULT 0,
          created_at TIMESTAMPTZ DEFAULT NOW()
        )
      `);

      // Profiles table (user profiles per game)
      await client.query(`
        CREATE TABLE IF NOT EXISTS profiles (
          id SERIAL PRIMARY KEY,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
          display_name TEXT NOT NULL,
          notes TEXT,
          created_at TIMESTAMPTZ DEFAULT NOW(),
          updated_at TIMESTAMPTZ DEFAULT NOW(),
          UNIQUE(user_id, game_id)
        )
      `);

      // Profile field values table (dynamic field data per profile)
      await client.query(`
        CREATE TABLE IF NOT EXISTS profile_field_values (
          id SERIAL PRIMARY KEY,
          profile_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
          field_id INTEGER NOT NULL REFERENCES game_fields(id) ON DELETE CASCADE,
          value TEXT,
          created_at TIMESTAMPTZ DEFAULT NOW(),
          updated_at TIMESTAMPTZ DEFAULT NOW(),
          UNIQUE(profile_id, field_id)
        )
      `);

      // Gonna do a hybrid Authorization model  Tables (RBAC-ABAC-ReBAC)

      // Permissions table (RBAC)
      await client.query(`
        CREATE TABLE IF NOT EXISTS permissions (
          id SERIAL PRIMARY KEY,
          name TEXT UNIQUE NOT NULL,
          description TEXT,
          resource TEXT NOT NULL,
          action TEXT NOT NULL,
          created_at TIMESTAMPTZ DEFAULT NOW()
        )
      `);

      // Role-Permission mappings (RBAC)
      await client.query(`
        CREATE TABLE IF NOT EXISTS role_permissions (
          id SERIAL PRIMARY KEY,
          role TEXT NOT NULL,
          permission_id INTEGER NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
          created_at TIMESTAMPTZ DEFAULT NOW(),
          UNIQUE(role, permission_id)
        )
      `);

      // Attribute-based policies (ABAC)
      await client.query(`
        CREATE TABLE IF NOT EXISTS policies (
          id SERIAL PRIMARY KEY,
          name TEXT UNIQUE NOT NULL,
          description TEXT,
          resource TEXT NOT NULL,
          action TEXT NOT NULL,
          conditions JSONB NOT NULL,
          effect TEXT NOT NULL DEFAULT 'allow',
          priority INTEGER DEFAULT 0,
          is_active BOOLEAN DEFAULT TRUE,
          created_at TIMESTAMPTZ DEFAULT NOW()
        )
      `);

      // Relationship graph (ReBAC)
      await client.query(`
        CREATE TABLE IF NOT EXISTS relationships (
          id SERIAL PRIMARY KEY,
          subject_type TEXT NOT NULL,
          subject_id INTEGER NOT NULL,
          relation TEXT NOT NULL,
          object_type TEXT NOT NULL,
          object_id INTEGER NOT NULL,
          created_at TIMESTAMPTZ DEFAULT NOW(),
          UNIQUE(subject_type, subject_id, relation, object_type, object_id)
        )
      `);

      await client.query('COMMIT');
      console.log('All database tables initialized successfully');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  // Gonna match previous SQLITE query helpers. 

  /**
   * Run a query (INSERT, UPDATE, DELETE).
   * Returns { id, changes } for compatibility with the old SQLite interface.
   * Use $1, $2, ... for parameter placeholders.
   */
  async run(sql, params = []) {
    // Convert INSERT to use RETURNING id for auto-generated IDs
    let query = sql;
    const isInsert = sql.trim().toUpperCase().startsWith('INSERT');
    if (isInsert && !sql.toUpperCase().includes('RETURNING')) {
      query = sql.replace(/;?\s*$/, ' RETURNING id');
    }

    const result = await this.pool.query(query, params);

    return {
      id: result.rows && result.rows[0] ? result.rows[0].id : null,
      changes: result.rowCount
    };
  }

  /**
   * Get a single row.
   * Returns the row object or undefined.
   */
  async get(sql, params = []) {
    const result = await this.pool.query(sql, params);
    return result.rows[0] || undefined;
  }

  /**
   * Get all matching rows.
   * Returns an array of row objects.
   */
  async all(sql, params = []) {
    const result = await this.pool.query(sql, params);
    return result.rows;
  }

  /**
   * Close the connection pool.
   */
  async close() {
    await this.pool.end();
    console.log('Database connection pool closed');
  }

  /**
   * Execute a function within a transaction.
   * Automatically commits on success, rolls back on error.
   * @param {Function} fn - Async function that receives the client
   * @returns {Promise<any>} - Result of the function
   */
  async transaction(fn) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      
      const txClient = {
        async run(sql, params = []) {
          let query = sql;
          const isInsert = sql.trim().toUpperCase().startsWith('INSERT');
          if (isInsert && !sql.toUpperCase().includes('RETURNING')) {
            query = sql.replace(/;?\s*$/, ' RETURNING id');
          }
          const result = await client.query(query, params);
          return {
            id: result.rows && result.rows[0] ? result.rows[0].id : null,
            changes: result.rowCount
          };
        },
        async get(sql, params = []) {
          const result = await client.query(sql, params);
          return result.rows[0] || undefined;
        },
        async all(sql, params = []) {
          const result = await client.query(sql, params);
          return result.rows;
        }
      };
      
      const result = await fn(txClient);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}

module.exports = new Database();
