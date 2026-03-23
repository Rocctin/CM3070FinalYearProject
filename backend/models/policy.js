const db = require('../config/database');

/**
 * Policy Model (ABAC Layer)
 * Manages attribute-based access control policies.
 * 
 * Policies define conditions evaluated against subject (user) and resource
 * attributes to determine access. Conditions are stored as JSONB and support
 * operators: $eq, $neq, $in, $nin, $gt, $gte, $lt, $lte
 * 
 * Example condition:
 * { "subject.id": { "$eq": "resource.user_id" } }
 * This means: allow if the requesting user's ID equals the resource's user_id
 */
class Policy {
  // Create a new policy
  static async create(policyData) {
    const { name, description, resource, action, conditions, effect, priority, is_active } = policyData;

    const result = await db.run(
      `INSERT INTO policies (name, description, resource, action, conditions, effect, priority, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        name,
        description || null,
        resource,
        action,
        JSON.stringify(conditions),
        effect || 'allow',
        priority || 0,
        is_active !== undefined ? is_active : true
      ]
    );
    return result.id;
  }

  // Find policy by name
  static async findByName(name) {
    const policy = await db.get('SELECT * FROM policies WHERE name = $1', [name]);
    if (policy) policy.conditions = policy.conditions; // JSONB auto-parsed by pg
    return policy;
  }

  // Get all active policies for a resource and action
  static async getByResourceAction(resource, action) {
    return await db.all(
      `SELECT * FROM policies 
       WHERE resource = $1 AND action = $2 AND is_active = TRUE
       ORDER BY priority DESC`,
      [resource, action]
    );
  }

  // Get all policies
  static async getAll() {
    return await db.all('SELECT * FROM policies ORDER BY resource, action, priority DESC');
  }

  // Update policy
  static async update(id, policyData) {
    const { name, description, resource, action, conditions, effect, priority, is_active } = policyData;

    const result = await db.run(
      `UPDATE policies 
       SET name = $1, description = $2, resource = $3, action = $4,
           conditions = $5, effect = $6, priority = $7, is_active = $8
       WHERE id = $9`,
      [name, description, resource, action, JSON.stringify(conditions), effect, priority, is_active, id]
    );
    return result.changes > 0;
  }

  // Delete policy
  static async delete(id) {
    const result = await db.run('DELETE FROM policies WHERE id = $1', [id]);
    return result.changes > 0;
  }

  /**
   * Evaluate a policy's conditions against a subject and resource.
   * 
   * @param {Object} policy - The policy record (with parsed conditions)
   * @param {Object} subject - The user/subject attributes (e.g., { id, role, ... })
   * @param {Object} resource - The resource attributes (e.g., { user_id, game_id, ... })
   * @param {Object} context - Additional context (e.g., { timestamp, ip, ... })
   * @returns {boolean} - Whether all conditions are satisfied
   */
  static evaluate(policy, subject, resource, context = {}) {
    const conditions = typeof policy.conditions === 'string'
      ? JSON.parse(policy.conditions)
      : policy.conditions;

    // Every condition must pass for the policy to match
    for (const [field, operators] of Object.entries(conditions)) {
      const actualValue = this._resolveValue(field, subject, resource, context);

      for (const [operator, expected] of Object.entries(operators)) {
        const expectedValue = this._resolveValue(expected, subject, resource, context);

        if (!this._evaluateOperator(operator, actualValue, expectedValue)) {
          return false;
        }
      }
    }

    return true;
  }

  /**
   * Resolve a value reference.
   * If the value is a string like "subject.id" or "resource.user_id",
   * resolve it from the provided objects. Otherwise, return the literal value.
   */
  static _resolveValue(value, subject, resource, context) {
    if (typeof value !== 'string') return value;

    // Resolve dotted paths like "subject.id", "resource.user_id", "context.timestamp"
    const parts = value.split('.');
    if (parts.length === 2) {
      const [scope, key] = parts;
      switch (scope) {
        case 'subject': return subject[key];
        case 'resource': return resource[key];
        case 'context': return context[key];
      }
    }

    // Return as literal if not a known path
    return value;
  }

  /**
   * Evaluate a single operator condition.
   */
  static _evaluateOperator(operator, actual, expected) {
    switch (operator) {
      case '$eq':
        return actual === expected;
      case '$neq':
        return actual !== expected;
      case '$in':
        return Array.isArray(expected) && expected.includes(actual);
      case '$nin':
        return Array.isArray(expected) && !expected.includes(actual);
      case '$gt':
        return typeof actual === 'number' && typeof expected === 'number' && actual > expected;
      case '$gte':
        return typeof actual === 'number' && typeof expected === 'number' && actual >= expected;
      case '$lt':
        return typeof actual === 'number' && typeof expected === 'number' && actual < expected;
      case '$lte':
        return typeof actual === 'number' && typeof expected === 'number' && actual <= expected;
      case '$exists':
        return expected ? actual !== undefined && actual !== null : actual === undefined || actual === null;
      default:
        console.warn(`Unknown policy operator: ${operator}`);
        return false;
    }
  }
}

module.exports = Policy;
