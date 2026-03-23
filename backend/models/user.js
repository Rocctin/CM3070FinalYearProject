const db = require('../config/database');
const bcrypt = require('bcryptjs');

class User {
  // Create a new user (supports optional transaction client)
  static async create(username, email, password, role = 'member', options = {}) {
    const { emailVerified = false, client = db } = options;
    const hashedPassword = await bcrypt.hash(password, 10);
    const result = await client.run(
      `INSERT INTO users (username, email, password, role, email_verified)
       VALUES ($1, $2, $3, $4, $5)`,
      [username, email, hashedPassword, role, emailVerified]
    );
    return result.id;
  }

  // Check if username or email exists (for atomic check in transaction)
  static async existsByUsernameOrEmail(username, email, client = db) {
    const result = await client.get(
      `SELECT 
        EXISTS(SELECT 1 FROM users WHERE username = $1) as username_exists,
        EXISTS(SELECT 1 FROM users WHERE email = $2) as email_exists`,
      [username, email]
    );
    return {
      usernameExists: result.username_exists,
      emailExists: result.email_exists
    };
  }

  // Find user by ID
  static async findById(id) {
    const user = await db.get('SELECT * FROM users WHERE id = $1', [id]);
    if (user) {
      delete user.password; // Don't return password
      delete user.email_verification_token;
      delete user.email_verification_expires;
    }
    return user;
  }

  // Find user by username (includes password for authentication)
  static async findByUsernameWithPassword(username) {
    return await db.get('SELECT * FROM users WHERE username = $1', [username]);
  }

  // Find user by username (safe - no password)
  static async findByUsername(username) {
    const user = await db.get('SELECT * FROM users WHERE username = $1', [username]);
    if (user) {
      delete user.password;
      delete user.email_verification_token;
      delete user.email_verification_expires;
    }
    return user;
  }

  // Find user by email (includes password for authentication)
  static async findByEmailWithPassword(email) {
    return await db.get('SELECT * FROM users WHERE email = $1', [email]);
  }

  // Find user by email (safe - no password)
  static async findByEmail(email) {
    const user = await db.get('SELECT * FROM users WHERE email = $1', [email]);
    if (user) {
      delete user.password;
      delete user.email_verification_token;
      delete user.email_verification_expires;
    }
    return user;
  }

  // Get all users
  static async getAll() {
    const users = await db.all('SELECT id, username, email, role, created_at FROM users');
    return users;
  }

  // Get users by a list of ids.
  static async findManyByIds(ids) {
    if (!ids || ids.length === 0) {
      return [];
    }

    return await db.all(
      `SELECT id, username, email, role, created_at
       FROM users
       WHERE id = ANY($1::int[])
       ORDER BY username`,
      [ids]
    );
  }

  // Update user role (supports optional transaction client)
  static async updateRole(id, role, client = db) {
    const result = await client.run(
      'UPDATE users SET role = $1 WHERE id = $2',
      [role, id]
    );
    return result.changes > 0;
  }

  static async setEmailVerification(userId, tokenHash, expiresAt, client = db) {
    const result = await client.run(
      `UPDATE users
       SET email_verification_token = $1, email_verification_expires = $2
       WHERE id = $3`,
      [tokenHash, expiresAt, userId]
    );
    return result.changes > 0;
  }

  static async findByVerificationToken(tokenHash) {
    return await db.get(
      `SELECT * FROM users
       WHERE email_verification_token = $1
         AND email_verification_expires IS NOT NULL
         AND email_verification_expires > NOW()
       LIMIT 1`,
      [tokenHash]
    );
  }

  static async clearEmailVerification(userId) {
    const result = await db.run(
      `UPDATE users
       SET email_verification_token = NULL,
           email_verification_expires = NULL
       WHERE id = $1`,
      [userId]
    );
    return result.changes > 0;
  }

  static async markEmailVerified(userId) {
    const result = await db.run(
      `UPDATE users
       SET email_verified = TRUE,
           email_verification_token = NULL,
           email_verification_expires = NULL
       WHERE id = $1`,
      [userId]
    );
    return result.changes > 0;
  }

  // Verify password
  static async verifyPassword(plainPassword, hashedPassword) {
    return await bcrypt.compare(plainPassword, hashedPassword);
  }

  // Delete user (supports optional transaction client)
  static async delete(id, client = db) {
    const result = await client.run('DELETE FROM users WHERE id = $1', [id]);
    return result.changes > 0;
  }
}

module.exports = User;
