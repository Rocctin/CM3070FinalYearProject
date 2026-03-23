/**
 * Application Constants
 * Central source of truth for roles, permissions, and authorization configuration.
 * Roles are intentionally given generic name to support multi-game guild management.
 */

//RBAC: Generic Guild Roles
const ROLES = {
  LEADER: 'leader',
  OFFICER: 'officer',
  MODERATOR: 'moderator',
  MEMBER: 'member'
};

// Numeric hierarchy for comparison (higher number = more authority)
const ROLE_HIERARCHY = {
  [ROLES.LEADER]: 4,
  [ROLES.OFFICER]: 3,
  [ROLES.MODERATOR]: 2,
  [ROLES.MEMBER]: 1
};

// RBAC: Permission Definitions
const PERMISSIONS = {
  // Profile permissions
  PROFILE_CREATE: 'profile:create',
  PROFILE_READ: 'profile:read',
  PROFILE_UPDATE_OWN: 'profile:update:own',
  PROFILE_UPDATE_ANY: 'profile:update:any',
  PROFILE_UPDATE_MANAGE: 'profile:update:manage',
  PROFILE_DELETE_OWN: 'profile:delete:own',
  PROFILE_DELETE_ANY: 'profile:delete:any',
  PROFILE_DELETE_MANAGE: 'profile:delete:manage',

  // Member permissions
  MEMBER_READ: 'member:read',
  MEMBER_UPDATE_ROLE: 'member:update_role',
  MEMBER_DELETE: 'member:delete',
  MEMBER_MANAGE: 'member:manage',

  // Guild permissions
  GUILD_READ: 'guild:read',
  GUILD_CREATE: 'guild:create',
  GUILD_JOIN: 'guild:join',
  GUILD_LEAVE: 'guild:leave',
  GUILD_MANAGE: 'guild:manage',

  // Game management permissions
  GAME_CREATE: 'game:create',
  GAME_MANAGE: 'game:manage',

  // Policy/admin permissions
  POLICY_MANAGE: 'policy:manage'
};

// Default permission assignments per role
const ROLE_PERMISSIONS = {
  [ROLES.MEMBER]: [
    PERMISSIONS.PROFILE_CREATE,
    PERMISSIONS.PROFILE_READ,
    PERMISSIONS.PROFILE_UPDATE_OWN,
    PERMISSIONS.PROFILE_DELETE_OWN,
    PERMISSIONS.MEMBER_READ,
    PERMISSIONS.GUILD_READ,
    PERMISSIONS.GUILD_JOIN,
    PERMISSIONS.GUILD_LEAVE
  ],
  [ROLES.MODERATOR]: [
    PERMISSIONS.PROFILE_CREATE,
    PERMISSIONS.PROFILE_READ,
    PERMISSIONS.PROFILE_UPDATE_OWN,
    PERMISSIONS.PROFILE_UPDATE_ANY,
    PERMISSIONS.PROFILE_UPDATE_MANAGE,
    PERMISSIONS.PROFILE_DELETE_OWN,
    PERMISSIONS.MEMBER_READ,
    PERMISSIONS.GUILD_READ,
    PERMISSIONS.GUILD_JOIN,
    PERMISSIONS.GUILD_LEAVE
  ],
  [ROLES.OFFICER]: [
    PERMISSIONS.PROFILE_CREATE,
    PERMISSIONS.PROFILE_READ,
    PERMISSIONS.PROFILE_UPDATE_OWN,
    PERMISSIONS.PROFILE_UPDATE_ANY,
    PERMISSIONS.PROFILE_UPDATE_MANAGE,
    PERMISSIONS.PROFILE_DELETE_OWN,
    PERMISSIONS.PROFILE_DELETE_MANAGE,
    PERMISSIONS.MEMBER_READ,
    PERMISSIONS.MEMBER_UPDATE_ROLE,
    PERMISSIONS.MEMBER_MANAGE,
    PERMISSIONS.GUILD_READ,
    PERMISSIONS.GUILD_JOIN,
    PERMISSIONS.GUILD_LEAVE,
    PERMISSIONS.GAME_CREATE
  ],
  [ROLES.LEADER]: Object.values(PERMISSIONS) // Leader gets access to everything
};

// ABAC: Policy Effects
const POLICY_EFFECTS = {
  ALLOW: 'allow',
  DENY: 'deny'
};

// ReBAC: Relationship Types
const RELATIONSHIP_TYPES = {
  OWNS: 'owns',
  MANAGES: 'manages',
  MEMBER_OF: 'member_of',
  LEADS: 'leads'
};

module.exports = {
  ROLES,
  ROLE_HIERARCHY,
  PERMISSIONS,
  ROLE_PERMISSIONS,
  POLICY_EFFECTS,
  RELATIONSHIP_TYPES
};
