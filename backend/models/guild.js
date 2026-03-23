const db = require('../config/database');

class Guild {
  // Create a new guild (supports optional transaction client)
  static async create(guildData, client = db) {
    const { name, slug, description, created_by } = guildData;

    const result = await client.run(
      `INSERT INTO guilds (name, slug, description, created_by)
       VALUES ($1, $2, $3, $4)`,
      [name, slug, description || null, created_by || null]
    );
    return result.id;
  }

  static async findAll() {
    return await db.all(
      `SELECT
        g.id, g.name, g.slug, g.description, g.created_by, g.created_at,
        COUNT(r.id)::INTEGER AS member_count
      FROM guilds g
      LEFT JOIN relationships r
        ON r.object_type = 'guild'
       AND r.object_id = g.id
       AND r.relation = 'member_of'
      GROUP BY g.id, g.name, g.slug, g.description, g.created_by, g.created_at
      ORDER BY g.name`
    );
  }

  static async findById(id) {
    return await db.get('SELECT * FROM guilds WHERE id = $1', [id]);
  }

  static async findBySlug(slug) {
    return await db.get('SELECT * FROM guilds WHERE slug = $1', [slug]);
  }
}

module.exports = Guild;
