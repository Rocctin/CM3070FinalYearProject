/**
 * api.integration.test.js
 * 
 * Comprehensive API integration tests that verify both ALLOWED and DENIED requests
 * across the RBAC-ABAC-ReBAC authorization model.
 * 
 * Tests cover:
 * - Authentication (JWT token validation)
 * - RBAC (Role-Based Access Control)
 * - ABAC (Attribute-Based Access Control policies)
 * - ReBAC (Relationship-Based Access Control)
 * - Layered authorization (RBAC → ABAC → ReBAC)
 */

// ─── Mock Setup ───────────────────────────────────────────────────────────────
jest.mock('../config/database', () => ({
  initialize: jest.fn().mockResolvedValue(undefined),
  get: jest.fn(),
  all: jest.fn(),
  run: jest.fn(),
  close: jest.fn(),
  transaction: jest.fn(async (callback) => {
    const mockClient = {
      get: jest.fn(),
      all: jest.fn().mockResolvedValue([]),
      run: jest.fn().mockResolvedValue({ id: 1, changes: 1 })
    };
    return await callback(mockClient);
  })
}));

jest.mock('../models/permission');
jest.mock('../models/policy');
jest.mock('../models/relationship');
jest.mock('../models/user');
jest.mock('../models/guild');
jest.mock('../models/profile');
jest.mock('../models/game');
jest.mock('../services/emailService', () => ({
  sendVerificationEmail: jest.fn().mockResolvedValue({ delivered: true, messageId: 'test-123', method: 'test' }),
  getEmailProvider: jest.fn().mockReturnValue('test')
}));

const request = require('supertest');
const jwt = require('jsonwebtoken');

// Set environment variables before requiring app
process.env.JWT_SECRET = 'test_secret';
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://test:test@localhost/test';

const Permission = require('../models/permission');
const Policy = require('../models/policy');
const Relationship = require('../models/relationship');
const User = require('../models/user');
const Guild = require('../models/guild');
const Profile = require('../models/profile');

const app = require('../server');

// ─── Test Data & Helpers ──────────────────────────────────────────────────────

const makeToken = (payload) => jwt.sign(payload, 'test_secret', { expiresIn: '1h' });

// Test users with different roles
const testUsers = {
  member: { id: 10, username: 'member_user', role: 'member', email: 'member@test.com' },
  moderator: { id: 11, username: 'moderator_user', role: 'moderator', email: 'moderator@test.com' },
  officer: { id: 12, username: 'officer_user', role: 'officer', email: 'officer@test.com' },
  leader: { id: 13, username: 'leader_user', role: 'leader', email: 'leader@test.com' }
};

const tokens = {
  member: makeToken(testUsers.member),
  moderator: makeToken(testUsers.moderator),
  officer: makeToken(testUsers.officer),
  leader: makeToken(testUsers.leader),
  expired: jwt.sign(testUsers.member, 'test_secret', { expiresIn: '-1h' }),
  invalid: 'invalid.token.here'
};

// ─── Mock Defaults ────────────────────────────────────────────────────────────

beforeEach(() => {
  jest.clearAllMocks();

  // Default: User.findById returns the matching user
  User.findById.mockImplementation(async (id) => {
    return Object.values(testUsers).find(u => u.id === parseInt(id)) || null;
  });

  // Default: No ABAC policies
  Policy.getByResourceAction.mockResolvedValue([]);
  Policy.evaluate.mockReturnValue(false);

  // Default: No relationships
  Relationship.check.mockResolvedValue(false);
  Relationship.findCurrentGuild.mockResolvedValue({ object_id: 1 });
  Relationship.getGuildMemberIds.mockResolvedValue([10, 11, 12, 13]);

  // Default guild data
  Guild.findAll.mockResolvedValue([{ id: 1, name: 'Test Guild', slug: 'test-guild' }]);
  Guild.findById.mockResolvedValue({ id: 1, name: 'Test Guild', slug: 'test-guild' });
  Guild.create.mockResolvedValue(2);

  // Default profile data
  Profile.findById.mockResolvedValue({ id: 1, user_id: 10, game_id: 1, display_name: 'TestProfile' });
  Profile.findByUserIds.mockResolvedValue([]);
  Profile.userHasProfileForGame.mockResolvedValue(false);
  Profile.create.mockResolvedValue(1);
  Profile.update.mockResolvedValue(true);
  Profile.delete.mockResolvedValue(true);

  // Default game data
  const Game = require('../models/game');
  Game.findById = jest.fn().mockResolvedValue({ id: 1, name: 'Test Game', slug: 'test-game' });
  Game.getAll = jest.fn().mockResolvedValue([{ id: 1, name: 'Test Game', slug: 'test-game' }]);
  Game.create = jest.fn().mockResolvedValue(2);
  Game.slugExists = jest.fn().mockResolvedValue(false);

  // Default: All users visible
  User.findManyByIds.mockResolvedValue(Object.values(testUsers));
});

// ═════════════════════════════════════════════════════════════════════════════
// AUTHENTICATION TESTS
// ═════════════════════════════════════════════════════════════════════════════

describe('Authentication', () => {
  describe('No token provided', () => {
    it('DENY: GET /api/members without token returns 401', async () => {
      const res = await request(app).get('/api/members');
      expect(res.status).toBe(401);
      expect(res.body.error).toMatch(/token/i);
    });

    it('DENY: GET /api/guilds without token returns 401', async () => {
      const res = await request(app).get('/api/guilds');
      expect(res.status).toBe(401);
    });

    it('DENY: GET /api/profiles without token returns 401', async () => {
      const res = await request(app).get('/api/profiles');
      expect(res.status).toBe(401);
    });
  });

  describe('Invalid token', () => {
    it('DENY: Request with invalid token returns 401', async () => {
      const res = await request(app)
        .get('/api/members')
        .set('Authorization', `Bearer ${tokens.invalid}`);
      expect(res.status).toBe(401);
    });

    it('DENY: Request with expired token returns 401', async () => {
      const res = await request(app)
        .get('/api/members')
        .set('Authorization', `Bearer ${tokens.expired}`);
      expect(res.status).toBe(401);
    });
  });

  describe('Valid token', () => {
    it('ALLOW: Request with valid token passes authentication', async () => {
      Permission.roleHasPermission.mockResolvedValue(true);
      const res = await request(app)
        .get('/api/members')
        .set('Authorization', `Bearer ${tokens.member}`);
      expect(res.status).not.toBe(401);
    });
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// RBAC (Role-Based Access Control) TESTS
// ═════════════════════════════════════════════════════════════════════════════

describe('RBAC: Member Role Permissions', () => {
  describe('member:read (allowed)', () => {
    it('ALLOW: Member can view members list', async () => {
      Permission.roleHasPermission.mockResolvedValue(true);
      const res = await request(app)
        .get('/api/members')
        .set('Authorization', `Bearer ${tokens.member}`);
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('members');
    });
  });

  describe('member:update_role (denied)', () => {
    it('DENY: Member cannot update another member\'s role', async () => {
      Permission.roleHasPermission.mockResolvedValue(false);
      const res = await request(app)
        .put('/api/members/11/role')
        .set('Authorization', `Bearer ${tokens.member}`)
        .send({ role: 'moderator' });
      expect(res.status).toBe(403);
      expect(res.body.error).toMatch(/permission/i);
    });
  });

  describe('member:delete (denied)', () => {
    it('DENY: Member cannot delete another member', async () => {
      Permission.roleHasPermission.mockResolvedValue(false);
      const res = await request(app)
        .delete('/api/members/11')
        .set('Authorization', `Bearer ${tokens.member}`);
      expect(res.status).toBe(403);
    });
  });

  describe('profile:create (allowed)', () => {
    it('ALLOW: Member can create their own profile', async () => {
      Permission.roleHasPermission.mockResolvedValue(true);
      Profile.userHasProfileForGame.mockResolvedValue(false);
      Profile.create.mockResolvedValue(5);
      Profile.findById.mockResolvedValue({ 
        id: 5, user_id: 10, game_id: 1, display_name: 'NewProfile' 
      });

      const res = await request(app)
        .post('/api/profiles')
        .set('Authorization', `Bearer ${tokens.member}`)
        .send({ game_id: 1, display_name: 'NewProfile' });
      expect(res.status).toBe(201);
    });
  });
});

describe('RBAC: Officer Role Permissions', () => {
  describe('member:update_role (allowed)', () => {
    it('ALLOW: Officer can update member roles', async () => {
      Permission.roleHasPermission.mockResolvedValue(true);
      User.findById
        .mockResolvedValueOnce(testUsers.officer) // authMiddleware
        .mockResolvedValueOnce(testUsers.member)  // target user
        .mockResolvedValueOnce({ ...testUsers.member, role: 'moderator' }); // updated user
      User.updateRole.mockResolvedValue(true);

      const res = await request(app)
        .put('/api/members/10/role')
        .set('Authorization', `Bearer ${tokens.officer}`)
        .send({ role: 'moderator' });
      expect(res.status).toBe(200);
    });
  });

  describe('game:create (allowed)', () => {
    it('ALLOW: Officer can create custom games', async () => {
      Permission.roleHasPermission.mockResolvedValue(true);
      const res = await request(app)
        .post('/api/games')
        .set('Authorization', `Bearer ${tokens.officer}`)
        .send({ name: 'Custom Game', slug: 'custom-game' });
      expect(res.status).toBe(201);
    });
  });
});

describe('RBAC: Leader Role Permissions', () => {
  describe('member:delete (allowed)', () => {
    it('ALLOW: Leader can delete members', async () => {
      Permission.roleHasPermission.mockResolvedValue(true);
      User.findById
        .mockResolvedValueOnce(testUsers.leader) // authMiddleware
        .mockResolvedValueOnce(testUsers.member); // target user
      User.delete.mockResolvedValue(true);
      Relationship.deleteAllForSubject.mockResolvedValue(undefined);

      const res = await request(app)
        .delete('/api/members/10')
        .set('Authorization', `Bearer ${tokens.leader}`);
      expect(res.status).toBe(200);
    });
  });

  describe('policy:manage (allowed)', () => {
    it('ALLOW: Leader has access to all permissions', async () => {
      Permission.roleHasPermission.mockResolvedValue(true);
      const res = await request(app)
        .get('/api/members')
        .set('Authorization', `Bearer ${tokens.leader}`);
      expect(res.status).toBe(200);
    });
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// ABAC (Attribute-Based Access Control) TESTS
// ═════════════════════════════════════════════════════════════════════════════

describe('ABAC: Policy-Based Authorization', () => {
  describe('deny_self_demotion policy', () => {
    it('DENY: Officer cannot change their own role (ABAC DENY overrides RBAC)', async () => {
      // RBAC allows member:update_role for officers
      Permission.roleHasPermission.mockResolvedValue(true);

      // ABAC policy denies self role change
      Policy.getByResourceAction.mockResolvedValue([{
        id: 1,
        name: 'deny_self_demotion',
        resource: 'member',
        action: 'update_role',
        conditions: { 'subject.id': { $eq: 'resource.id' } },
        effect: 'deny',
        priority: 100
      }]);
      Policy.evaluate.mockReturnValue(true); // condition matches

      // Officer tries to change their own role
      User.findById.mockResolvedValue(testUsers.officer);

      const res = await request(app)
        .put('/api/members/12/role')
        .set('Authorization', `Bearer ${tokens.officer}`)
        .send({ role: 'member' });

      expect(res.status).toBe(403);
      expect(res.body.error).toMatch(/policy|denied/i);
    });

    it('ALLOW: Officer can change another member\'s role (policy doesn\'t match)', async () => {
      Permission.roleHasPermission.mockResolvedValue(true);
      
      Policy.getByResourceAction.mockResolvedValue([{
        id: 1,
        name: 'deny_self_demotion',
        resource: 'member',
        action: 'update_role',
        conditions: { 'subject.id': { $eq: 'resource.id' } },
        effect: 'deny',
        priority: 100
      }]);
      Policy.evaluate.mockReturnValue(false); // condition doesn't match (different IDs)

      User.findById
        .mockResolvedValueOnce(testUsers.officer) // authMiddleware
        .mockResolvedValueOnce(testUsers.member)  // target user
        .mockResolvedValueOnce({ ...testUsers.member, role: 'moderator' });
      User.updateRole.mockResolvedValue(true);

      const res = await request(app)
        .put('/api/members/10/role')
        .set('Authorization', `Bearer ${tokens.officer}`)
        .send({ role: 'moderator' });

      expect(res.status).toBe(200);
    });
  });

  describe('own_resource_edit policy', () => {
    it('ALLOW: User can update their own profile (ABAC ALLOW)', async () => {
      // RBAC: member only has profile:update:own
      Permission.roleHasPermission
        .mockResolvedValueOnce(false) // profile:update:any
        .mockResolvedValueOnce(true);  // profile:update:own

      // ABAC allows when subject.id == resource.user_id
      Policy.getByResourceAction.mockResolvedValue([{
        id: 2,
        name: 'own_resource_edit',
        resource: 'profile',
        action: 'update',
        conditions: { 'subject.id': { $eq: 'resource.user_id' } },
        effect: 'allow',
        priority: 10
      }]);
      Policy.evaluate.mockReturnValue(true);

      Profile.findById.mockResolvedValue({ 
        id: 1, user_id: 10, game_id: 1, display_name: 'OldName' 
      });
      Profile.update.mockResolvedValue(true);

      const res = await request(app)
        .put('/api/profiles/1')
        .set('Authorization', `Bearer ${tokens.member}`)
        .send({ display_name: 'NewName' });

      expect(res.status).toBe(200);
    });

    it('DENY: User cannot update another user\'s profile', async () => {
      Permission.roleHasPermission.mockResolvedValue(false);
      
      Policy.getByResourceAction.mockResolvedValue([{
        id: 2,
        name: 'own_resource_edit',
        resource: 'profile',
        action: 'update',
        conditions: { 'subject.id': { $eq: 'resource.user_id' } },
        effect: 'allow',
        priority: 10
      }]);
      Policy.evaluate.mockReturnValue(false); // different user_id

      Profile.findById.mockResolvedValue({ 
        id: 2, user_id: 11, game_id: 1, display_name: 'OtherProfile' 
      });

      const res = await request(app)
        .put('/api/profiles/2')
        .set('Authorization', `Bearer ${tokens.member}`)
        .send({ display_name: 'HackedName' });

      expect(res.status).toBe(403);
    });
  });

  describe('deny_join_while_in_guild policy', () => {
    it('DENY: User cannot join another guild while in current guild', async () => {
      Permission.roleHasPermission.mockResolvedValue(true);
      Relationship.findCurrentGuild.mockResolvedValue({ object_id: 1 });

      const res = await request(app)
        .post('/api/guilds/2/join')
        .set('Authorization', `Bearer ${tokens.member}`);

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/already in a guild/i);
    });

    it('ALLOW: User can join guild when not in any guild', async () => {
      Permission.roleHasPermission.mockResolvedValue(true);
      Relationship.findCurrentGuild.mockResolvedValue(null);
      Relationship.create.mockResolvedValue(undefined);

      const res = await request(app)
        .post('/api/guilds/2/join')
        .set('Authorization', `Bearer ${tokens.member}`);

      expect(res.status).toBe(200);
    });
  });

  describe('deny_leader_leave_without_successor policy', () => {
    it('DENY: Sole leader cannot leave guild', async () => {
      Permission.roleHasPermission.mockResolvedValue(true);
      Relationship.findCurrentGuild.mockResolvedValue({ object_id: 1 });
      Relationship.getGuildMemberIds.mockResolvedValue([13, 10]); // leader + member
      
      User.findById
        .mockResolvedValueOnce(testUsers.leader) // authMiddleware
        .mockResolvedValueOnce(testUsers.leader) // current user check
        .mockResolvedValueOnce(testUsers.member); // other member

      const res = await request(app)
        .post('/api/guilds/1/leave')
        .set('Authorization', `Bearer ${tokens.leader}`);

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/another leader/i);
    });

    it('ALLOW: Leader can leave when another leader exists', async () => {
      Permission.roleHasPermission.mockResolvedValue(true);
      Relationship.findCurrentGuild.mockResolvedValue({ object_id: 1 });
      Relationship.getGuildMemberIds.mockResolvedValue([13, 14]); // two leaders
      
      const anotherLeader = { id: 14, username: 'leader2', role: 'leader', email: 'leader2@test.com' };
      User.findById
        .mockResolvedValueOnce(testUsers.leader)  // authMiddleware
        .mockResolvedValueOnce(testUsers.leader)  // current user
        .mockResolvedValueOnce(anotherLeader);    // another leader
      
      User.updateRole.mockResolvedValue(true);
      Relationship.delete.mockResolvedValue(true);

      const res = await request(app)
        .post('/api/guilds/1/leave')
        .set('Authorization', `Bearer ${tokens.leader}`);

      expect(res.status).toBe(200);
    });
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// ReBAC (Relationship-Based Access Control) TESTS
// ═════════════════════════════════════════════════════════════════════════════

describe('ReBAC: Relationship-Based Authorization', () => {
  describe('OWNS relationship', () => {
    it('ALLOW: User can update profile they own via ReBAC', async () => {
      // RBAC denies profile:update:any
      Permission.roleHasPermission.mockResolvedValue(false);
      
      // No ABAC policies
      Policy.getByResourceAction.mockResolvedValue([]);
      
      // ReBAC: user owns profile
      Relationship.check.mockResolvedValue(true);
      
      Profile.findById.mockResolvedValue({ 
        id: 1, user_id: 10, game_id: 1, display_name: 'MyProfile' 
      });
      Profile.update.mockResolvedValue(true);

      const res = await request(app)
        .put('/api/profiles/1')
        .set('Authorization', `Bearer ${tokens.member}`)
        .send({ display_name: 'UpdatedProfile' });

      expect(res.status).toBe(200);
    });

    it('DENY: User cannot update profile they don\'t own', async () => {
      Permission.roleHasPermission.mockResolvedValue(false);
      Policy.getByResourceAction.mockResolvedValue([]);
      
      // ReBAC: user doesn't own profile
      Relationship.check.mockResolvedValue(false);
      
      Profile.findById.mockResolvedValue({ 
        id: 2, user_id: 11, game_id: 1, display_name: 'OtherProfile' 
      });

      const res = await request(app)
        .put('/api/profiles/2')
        .set('Authorization', `Bearer ${tokens.member}`)
        .send({ display_name: 'HackedName' });

      expect(res.status).toBe(403);
    });
  });

  describe('MANAGES relationship', () => {
    it('ALLOW: User with MANAGES relationship + :manage permission can update resource', async () => {
      // RBAC: moderator has profile:update:manage permission
      Permission.roleHasPermission.mockResolvedValue(true);
      
      // ReBAC: moderator manages the profile
      Relationship.check.mockResolvedValue(true);
      
      Profile.findById.mockResolvedValue({ 
        id: 3, user_id: 10, game_id: 1, display_name: 'ManagedProfile' 
      });
      Profile.update.mockResolvedValue(true);

      const res = await request(app)
        .put('/api/profiles/3')
        .set('Authorization', `Bearer ${tokens.moderator}`)
        .send({ display_name: 'ModeratorUpdate' });

      expect(res.status).toBe(200);
    });

    it('DENY: MANAGES relationship without :manage permission is denied', async () => {
      // RBAC: member doesn't have :manage permission
      Permission.roleHasPermission.mockResolvedValue(false);
      
      // ReBAC: relationship exists but permission is missing
      Relationship.check.mockResolvedValue(true);
      
      Profile.findById.mockResolvedValue({ 
        id: 3, user_id: 11, game_id: 1, display_name: 'Profile' 
      });

      const res = await request(app)
        .put('/api/profiles/3')
        .set('Authorization', `Bearer ${tokens.member}`)
        .send({ display_name: 'Hack' });

      expect(res.status).toBe(403);
    });
  });

  describe('MEMBER_OF relationship', () => {
    it('ALLOW: Guild member can view other members', async () => {
      Permission.roleHasPermission.mockResolvedValue(true);
      Relationship.findCurrentGuild.mockResolvedValue({ object_id: 1 });
      Relationship.getGuildMemberIds.mockResolvedValue([10, 11, 12]);
      User.findManyByIds.mockResolvedValue([testUsers.member, testUsers.moderator, testUsers.officer]);

      const res = await request(app)
        .get('/api/members')
        .set('Authorization', `Bearer ${tokens.member}`);

      expect(res.status).toBe(200);
      expect(res.body.members).toHaveLength(3);
    });

    it('DENY: User not in guild gets empty member list', async () => {
      Permission.roleHasPermission.mockResolvedValue(true);
      Relationship.findCurrentGuild.mockResolvedValue(null);

      const res = await request(app)
        .get('/api/members')
        .set('Authorization', `Bearer ${tokens.member}`);

      expect(res.status).toBe(200);
      expect(res.body.members).toEqual([]);
    });
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// LAYERED AUTHORIZATION TESTS (RBAC → ABAC → ReBAC)
// ═════════════════════════════════════════════════════════════════════════════

describe('Layered Authorization: RBAC → ABAC → ReBAC', () => {
  it('Layer 1: RBAC grants access immediately', async () => {
    // Leader has all permissions via RBAC
    Permission.roleHasPermission.mockResolvedValue(true);
    
    Profile.findById.mockResolvedValue({ 
      id: 5, user_id: 11, game_id: 1, display_name: 'AnyProfile' 
    });
    Profile.update.mockResolvedValue(true);

    const res = await request(app)
      .put('/api/profiles/5')
      .set('Authorization', `Bearer ${tokens.leader}`)
      .send({ display_name: 'LeaderUpdate' });

    expect(res.status).toBe(200);
    // Should not check ABAC or ReBAC when RBAC succeeds
  });

  it('Layer 2: RBAC fails, ABAC grants access', async () => {
    // RBAC denies
    Permission.roleHasPermission.mockResolvedValue(false);
    
    // ABAC allows (own resource)
    Policy.getByResourceAction.mockResolvedValue([{
      name: 'own_resource_edit',
      resource: 'profile',
      action: 'update',
      conditions: { 'subject.id': { $eq: 'resource.user_id' } },
      effect: 'allow',
      priority: 10
    }]);
    Policy.evaluate.mockReturnValue(true);
    
    Profile.findById.mockResolvedValue({ 
      id: 1, user_id: 10, game_id: 1, display_name: 'MyProfile' 
    });
    Profile.update.mockResolvedValue(true);

    const res = await request(app)
      .put('/api/profiles/1')
      .set('Authorization', `Bearer ${tokens.member}`)
      .send({ display_name: 'Updated' });

    expect(res.status).toBe(200);
  });

  it('Layer 3: RBAC fails, ABAC fails, ReBAC grants access', async () => {
    // RBAC denies
    Permission.roleHasPermission.mockResolvedValue(false);
    
    // ABAC doesn't match
    Policy.getByResourceAction.mockResolvedValue([]);
    
    // ReBAC grants (owns relationship)
    Relationship.check.mockResolvedValue(true);
    
    Profile.findById.mockResolvedValue({ 
      id: 1, user_id: 10, game_id: 1, display_name: 'OwnedProfile' 
    });
    Profile.update.mockResolvedValue(true);

    const res = await request(app)
      .put('/api/profiles/1')
      .set('Authorization', `Bearer ${tokens.member}`)
      .send({ display_name: 'ViaReBAC' });

    expect(res.status).toBe(200);
  });

  it('All layers fail: Request is denied', async () => {
    // RBAC denies
    Permission.roleHasPermission.mockResolvedValue(false);
    
    // ABAC doesn't apply
    Policy.getByResourceAction.mockResolvedValue([]);
    
    // ReBAC denies
    Relationship.check.mockResolvedValue(false);
    
    Profile.findById.mockResolvedValue({ 
      id: 99, user_id: 999, game_id: 1, display_name: 'UnauthorizedProfile' 
    });

    const res = await request(app)
      .put('/api/profiles/99')
      .set('Authorization', `Bearer ${tokens.member}`)
      .send({ display_name: 'Unauthorized' });

    expect(res.status).toBe(403);
  });

  it('ABAC DENY overrides everything', async () => {
    // RBAC would allow
    Permission.roleHasPermission.mockResolvedValue(true);
    
    // But ABAC DENY overrides
    Policy.getByResourceAction.mockResolvedValue([{
      name: 'deny_self_demotion',
      resource: 'member',
      action: 'update_role',
      conditions: { 'subject.id': { $eq: 'resource.id' } },
      effect: 'deny',
      priority: 100
    }]);
    Policy.evaluate.mockReturnValue(true);
    
    User.findById.mockResolvedValue(testUsers.officer);

    const res = await request(app)
      .put('/api/members/12/role')
      .set('Authorization', `Bearer ${tokens.officer}`)
      .send({ role: 'member' });

    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/policy|denied/i);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// EDGE CASES & ERROR HANDLING
// ═════════════════════════════════════════════════════════════════════════════

describe('Edge Cases', () => {
  it('DENY: Invalid role in PUT /api/members/:id/role', async () => {
    Permission.roleHasPermission.mockResolvedValue(true);
    User.findById
      .mockResolvedValueOnce(testUsers.officer)
      .mockResolvedValueOnce(testUsers.member);

    const res = await request(app)
      .put('/api/members/10/role')
      .set('Authorization', `Bearer ${tokens.officer}`)
      .send({ role: 'superadmin' }); // invalid role

    expect(res.status).toBe(400);
  });

  it('DENY: Missing required fields returns 400', async () => {
    Permission.roleHasPermission.mockResolvedValue(true);

    const res = await request(app)
      .post('/api/profiles')
      .set('Authorization', `Bearer ${tokens.member}`)
      .send({ game_id: 1 }); // missing display_name

    expect(res.status).toBe(400);
  });

  it('DENY: Non-existent resource returns 404', async () => {
    Permission.roleHasPermission.mockResolvedValue(true);
    Profile.findById.mockResolvedValue(null);

    const res = await request(app)
      .put('/api/profiles/99999')
      .set('Authorization', `Bearer ${tokens.leader}`)
      .send({ display_name: 'Test' });

    expect(res.status).toBe(404);
  });

  it('DENY: Self-deletion prevented', async () => {
    Permission.roleHasPermission.mockResolvedValue(true);
    User.findById.mockResolvedValue(testUsers.leader);

    const res = await request(app)
      .delete('/api/members/13') // leader deleting themselves
      .set('Authorization', `Bearer ${tokens.leader}`);

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/cannot delete yourself/i);
  });
});
