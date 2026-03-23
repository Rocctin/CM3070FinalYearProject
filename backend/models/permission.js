const db = require('../config/database');

/**
 * Permission Model (RBAC Layer)
 * Manages permissions and their role assignments.
 */
class Permission {
  // Create a new permission
  static async create(name, description, resource, action) {
    const result = await db.run(
      'INSERT INTO permissions (name, description, resource, action) VALUES ($1, $2, $3, $4)',
      [name, description, resource, action]
    );
    return result.id;
  }

  // Find permission by name
  static async findByName(name) {
    return await db.get('SELECT * FROM permissions WHERE name = $1', [name]);
  }

  // Find permission by ID
  static async findById(id) {
    return await db.get('SELECT * FROM permissions WHERE id = $1', [id]);
  }

  // Get all permissions
  static async getAll() {
    return await db.all('SELECT * FROM permissions ORDER BY resource, action');
  }

  // Get all permissions for a specific role
  static async getByRole(role) {
    return await db.all(
      `SELECT p.* FROM permissions p
       JOIN role_permissions rp ON p.id = rp.permission_id
       WHERE rp.role = $1
       ORDER BY p.resource, p.action`,
      [role]
    );
  }

  // Assign a permission to a role
  static async assignToRole(role, permissionId) {
    const result = await db.run(
      'INSERT INTO role_permissions (role, permission_id) VALUES ($1, $2)',
      [role, permissionId]
    );
    return result.id;
  }

  // Remove a permission from a role
  static async removeFromRole(role, permissionId) {
    const result = await db.run(
      'DELETE FROM role_permissions WHERE role = $1 AND permission_id = $2',
      [role, permissionId]
    );
    return result.changes > 0;
  }

  // Check if a role has a specific permission (by permission name)
  static async roleHasPermission(role, permissionName) {
    const row = await db.get(
      `SELECT 1 FROM role_permissions rp
       JOIN permissions p ON p.id = rp.permission_id
       WHERE rp.role = $1 AND p.name = $2`,
      [role, permissionName]
    );
    return !!row;
  }

  // Get all permission names for a role (for JWT enrichment)
  static async getPermissionNamesForRole(role) {
    const rows = await db.all(
      `SELECT p.name FROM permissions p
       JOIN role_permissions rp ON p.id = rp.permission_id
       WHERE rp.role = $1
       ORDER BY p.name`,
      [role]
    );
    return rows.map(row => row.name);
  }
}

module.exports = Permission;
