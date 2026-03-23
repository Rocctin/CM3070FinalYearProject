const db = require('../config/database');

class Profile {
  // Create a new profile
  static async create(profileData) {
    const {
      user_id,
      game_id,
      display_name,
      notes
    } = profileData;

    const result = await db.run(
      `INSERT INTO profiles 
       (user_id, game_id, display_name, notes) 
       VALUES ($1, $2, $3, $4)`,
      [user_id, game_id, display_name, notes]
    );
    return result.id;
  }

  // Get profile by ID
  static async findById(id) {
    return await db.get('SELECT * FROM profiles WHERE id = $1', [id]);
  }

  // Get profile by user ID and game ID
  static async findByUserAndGame(userId, gameId) {
    return await db.get(
      'SELECT * FROM profiles WHERE user_id = $1 AND game_id = $2',
      [userId, gameId]
    );
  }

  // Get all profiles for a user
  static async findByUserId(userId) {
    return await db.all(
      `SELECT
        p.*,
        g.name AS game_name,
        g.slug AS game_slug
      FROM profiles p
      JOIN games g ON p.game_id = g.id
      WHERE p.user_id = $1
      ORDER BY p.display_name`,
      [userId]
    );
  }

  // Get all profiles with user information
  static async getAll() {
    return await db.all(`
      SELECT 
        p.*,
        u.username,
        u.email,
        u.role,
        g.name AS game_name,
        g.slug AS game_slug
      FROM profiles p
      JOIN users u ON p.user_id = u.id
      JOIN games g ON p.game_id = g.id
      ORDER BY p.display_name
    `);
  }

  // Get all profiles for a set of users.
  static async findByUserIds(userIds) {
    if (!userIds || userIds.length === 0) {
      return [];
    }

    return await db.all(
      `SELECT 
        p.*,
        u.username,
        u.email,
        u.role,
        g.name AS game_name,
        g.slug AS game_slug
      FROM profiles p
      JOIN users u ON p.user_id = u.id
      JOIN games g ON p.game_id = g.id
      WHERE p.user_id = ANY($1::int[])
      ORDER BY p.display_name`,
      [userIds]
    );
  }

  // Update profile
  static async update(id, profileData) {
    const {
      display_name,
      notes
    } = profileData;

    const result = await db.run(
      `UPDATE profiles 
       SET display_name = $1, notes = $2, updated_at = NOW()
       WHERE id = $3`,
      [display_name, notes, id]
    );
    return result.changes > 0;
  }

  // Delete profile (supports optional transaction client)
  static async delete(id, client = db) {
    const result = await client.run('DELETE FROM profiles WHERE id = $1', [id]);
    return result.changes > 0;
  }

  // Check if user already has a profile for a specific game
  static async userHasProfileForGame(userId, gameId) {
    const profile = await db.get(
      'SELECT id FROM profiles WHERE user_id = $1 AND game_id = $2',
      [userId, gameId]
    );
    return !!profile;
  }
}

module.exports = Profile;
