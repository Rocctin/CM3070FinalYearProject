const db = require('../config/database');

class GameField {
  // Create a new field for a game (supports optional transaction client)
  static async create(fieldData, client = db) {
    const {
      game_id,
      field_name,
      field_key,
      field_type,
      options,
      is_required,
      display_order
    } = fieldData;

    // Store options as JSON string if it's an array
    let optionsJson;
    try {
      optionsJson = Array.isArray(options) ? JSON.stringify(options) : options;
    } catch (e) {
      console.error('Failed to serialize options:', e.message);
      optionsJson = null;
    }

    const result = await client.run(
      `INSERT INTO game_fields 
       (game_id, field_name, field_key, field_type, options, is_required, display_order)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [game_id, field_name, field_key, field_type || 'text', optionsJson, is_required ? true : false, display_order || 0]
    );
    return result.id;
  }

  // Get field by ID
  static async findById(id) {
    const field = await db.get('SELECT * FROM game_fields WHERE id = $1', [id]);
    if (field && field.options) {
      try {
        field.options = JSON.parse(field.options);
      } catch (e) {
        field.options = [];
      }
    }
    return field;
  }

  // Get all fields for a game
  static async getByGameId(gameId) {
    const fields = await db.all(
      'SELECT * FROM game_fields WHERE game_id = $1 ORDER BY display_order, id',
      [gameId]
    );
    
    // Parse options JSON for each field
    return fields.map(field => {
      if (field.options) {
        try {
          field.options = JSON.parse(field.options);
        } catch (e) {
          field.options = [];
        }
      }
      return field;
    });
  }

  // Update field
  static async update(id, fieldData) {
    const {
      field_name,
      field_key,
      field_type,
      options,
      is_required,
      display_order
    } = fieldData;

    const optionsJson = Array.isArray(options) ? JSON.stringify(options) : options;

    const result = await db.run(
      `UPDATE game_fields 
       SET field_name = $1, field_key = $2, field_type = $3, 
           options = $4, is_required = $5, display_order = $6
       WHERE id = $7`,
      [field_name, field_key, field_type, optionsJson, is_required ? true : false, display_order, id]
    );
    return result.changes > 0;
  }

  // Delete field
  static async delete(id) {
    const result = await db.run('DELETE FROM game_fields WHERE id = $1', [id]);
    return result.changes > 0;
  }

  // Delete all fields for a game
  static async deleteByGameId(gameId) {
    const result = await db.run('DELETE FROM game_fields WHERE game_id = $1', [gameId]);
    return result.changes;
  }

  // Bulk create fields for a game (atomic - uses transaction)
  static async bulkCreate(gameId, fields) {
    return await db.transaction(async (client) => {
      const createdIds = [];
      for (const field of fields) {
        const id = await this.create({
          game_id: gameId,
          ...field
        }, client);
        createdIds.push(id);
      }
      return createdIds;
    });
  }
}

module.exports = GameField;