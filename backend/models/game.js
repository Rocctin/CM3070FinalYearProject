const db = require('../config/database');

class Game {
  // Create a new game
  static async create(gameData) {
    const { name, slug, icon, is_custom, created_by } = gameData;

    const result = await db.run(
      `INSERT INTO games (name, slug, icon, is_custom, created_by)
       VALUES ($1, $2, $3, $4, $5)`,
      [name, slug, icon || null, is_custom ? true : false, created_by || null]
    );
    return result.id;
  }

  // Get game by ID
  static async findById(id) {
    return await db.get('SELECT * FROM games WHERE id = $1', [id]);
  }

  // Get game by slug
  static async findBySlug(slug) {
    return await db.get('SELECT * FROM games WHERE slug = $1', [slug]);
  }

  // Get all active games
  static async getAll(includeInactive = false) {
    const query = includeInactive
      ? 'SELECT * FROM games ORDER BY is_custom, name'
      : 'SELECT * FROM games WHERE is_active = TRUE ORDER BY is_custom, name';
    return await db.all(query);
  }

  // Get all custom games
  static async getCustomGames() {
    return await db.all(
      'SELECT * FROM games WHERE is_custom = TRUE AND is_active = TRUE ORDER BY name'
    );
  }

  // Update game
  static async update(id, gameData) {
    const { name, icon, is_active } = gameData;
    const result = await db.run(
      'UPDATE games SET name = $1, icon = $2, is_active = $3 WHERE id = $4',
      [name, icon, is_active ? true : false, id]
    );
    return result.changes > 0;
  }

  // Delete game
  static async delete(id) {
    const result = await db.run(
      'UPDATE games SET is_active = FALSE WHERE id = $1',
      [id]
    );
    return result.changes > 0;
  }

  // Hard delete (for custom games only)
  static async hardDelete(id) {
    const result = await db.run(
      'DELETE FROM games WHERE id = $1 AND is_custom = TRUE',
      [id]
    );
    return result.changes > 0;
  }

  // Check if slug exists
  static async slugExists(slug) {
    const game = await db.get('SELECT id FROM games WHERE slug = $1', [slug]);
    return !!game;
  }
}

module.exports = Game;