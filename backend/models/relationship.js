const db = require('../config/database');

/**
 * Relationship Model (ReBAC Layer)
 * Manages the relationship graph for relationship-based access control.
 * 
 * Relationships are directional edges: subject --[relation]--> object
 * e.g., user:5 --[owns]--> profile:12
 *        user:3 --[member_of]--> guild:1
 *        user:1 --[leads]--> guild:1
 */
class Relationship {
  // Create a new relationship edge (supports optional transaction client)
  static async create(subjectType, subjectId, relation, objectType, objectId, client = db) {
    const result = await client.run(
      `INSERT INTO relationships (subject_type, subject_id, relation, object_type, object_id)
       VALUES ($1, $2, $3, $4, $5)`,
      [subjectType, subjectId, relation, objectType, objectId]
    );
    return result.id;
  }

 
// Check if a specific relationship exists.

  static async check(subjectType, subjectId, relation, objectType, objectId) {
    const row = await db.get(
      `SELECT 1 FROM relationships 
       WHERE subject_type = $1 AND subject_id = $2 
         AND relation = $3 
         AND object_type = $4 AND object_id = $5`,
      [subjectType, subjectId, relation, objectType, objectId]
    );
    return !!row;
  }


  //  Get all objects related to a subject by a specific relation.
 
  static async getRelated(subjectType, subjectId, relation, objectType = null) {
    if (objectType) {
      return await db.all(
        `SELECT object_type, object_id FROM relationships
         WHERE subject_type = $1 AND subject_id = $2 
           AND relation = $3 AND object_type = $4`,
        [subjectType, subjectId, relation, objectType]
      );
    }

    return await db.all(
      `SELECT object_type, object_id FROM relationships
       WHERE subject_type = $1 AND subject_id = $2 AND relation = $3`,
      [subjectType, subjectId, relation]
    );
  }

  /**
   * Get all subjects related to an object.
   * e.g., Get all users who are members of guild 1: getSubjects('member_of', 'guild', 1)
   * 
   * @returns {Array} - Array of { subject_type, subject_id }
   */
  static async getSubjects(relation, objectType, objectId) {
    return await db.all(
      `SELECT subject_type, subject_id FROM relationships
       WHERE relation = $1 AND object_type = $2 AND object_id = $3`,
      [relation, objectType, objectId]
    );
  }

  // Get the current guild membership for a user.
  static async findCurrentGuild(userId) {
    return await db.get(
      `SELECT object_id FROM relationships
       WHERE subject_type = $1 AND subject_id = $2
         AND relation = $3 AND object_type = $4
       ORDER BY created_at DESC
       LIMIT 1`,
      ['user', userId, 'member_of', 'guild']
    ) || null;
  }

  // Get all user ids that are members of a guild.
  static async getGuildMemberIds(guildId) {
    const rows = await db.all(
      `SELECT subject_id FROM relationships
       WHERE subject_type = $1 AND relation = $2
         AND object_type = $3 AND object_id = $4
       ORDER BY subject_id`,
      ['user', 'member_of', 'guild', guildId]
    );

    return rows.map((row) => row.subject_id);
  }

  // Delete a specific relationship edge (supports optional transaction client)
  static async delete(subjectType, subjectId, relation, objectType, objectId, client = db) {
    const result = await client.run(
      `DELETE FROM relationships 
       WHERE subject_type = $1 AND subject_id = $2 
         AND relation = $3 
         AND object_type = $4 AND object_id = $5`,
      [subjectType, subjectId, relation, objectType, objectId]
    );
    return result.changes > 0;
  }

  // Delete all relationships for a subject (supports optional transaction client)
  static async deleteAllForSubject(subjectType, subjectId, client = db) {
    const result = await client.run(
      'DELETE FROM relationships WHERE subject_type = $1 AND subject_id = $2',
      [subjectType, subjectId]
    );
    return result.changes;
  }

  // Delete all relationships for an object (supports optional transaction client)
  static async deleteAllForObject(objectType, objectId, client = db) {
    const result = await client.run(
      'DELETE FROM relationships WHERE object_type = $1 AND object_id = $2',
      [objectType, objectId]
    );
    return result.changes;
  }
}

module.exports = Relationship;
