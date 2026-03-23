/**
 * routes.test.js
 * HTTP-level route tests using supertest.
 * All DB, model, and middleware dependencies are mocked — no live server needed.
 */

// ─── Mock everything that touches the database ────────────────────────────────
jest.mock('../config/database', () => ({
  initialize: jest.fn().mockResolvedValue(undefined),
  get: jest.fn(),
  all: jest.fn(),
  run: jest.fn(),
  close: jest.fn(),
  // Mock transaction to execute the callback with a mock client
  transaction: jest.fn(async (fn) => {
    const mockClient = {
      run: jest.fn().mockResolvedValue({ id: 1, changes: 1 }),
      get: jest.fn(),
      all: jest.fn().mockResolvedValue([])
    };
    return await fn(mockClient);
  })
}));

jest.mock('../models/permission');
jest.mock('../models/policy');
jest.mock('../models/relationship');
jest.mock('../models/user');
jest.mock('../models/guild');
jest.mock('../services/emailService', () => ({
  sendVerificationEmail: jest.fn().mockResolvedValue({ delivered: true, messageId: 'test-123', method: 'test' }),
  getEmailProvider: jest.fn().mockReturnValue('test')
}));

const request = require('supertest');
const jwt = require('jsonwebtoken');

// Set environment variables before requiring app so jwt.verify works
process.env.JWT_SECRET = 'test_secret';
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://test:test@localhost/test';

const Permission = require('../models/permission');
const Policy = require('../models/policy');
const Relationship = require('../models/relationship');
const User = require('../models/user');
const Guild = require('../models/guild');

// Import app AFTER mocks are in place
const app = require('../server');

// ─── Token helpers ────────────────────────────────────────────────────────────
const makeToken = (payload) => jwt.sign(payload, 'test_secret', { expiresIn: '1h' });

const memberToken  = makeToken({ id: 2, username: 'member1',  role: 'member'  });
const officerToken = makeToken({ id: 3, username: 'officer1', role: 'officer' });
const leaderToken  = makeToken({ id: 1, username: 'admin',    role: 'leader'  });

// ─── Default mock behaviours ──────────────────────────────────────────────────
beforeEach(() => {
  jest.clearAllMocks();

  // authMiddleware: User.findById always returns a valid user matching the token
  User.findById.mockImplementation(async (id) => ({
    id: parseInt(id),
    username: 'testuser',
    role: id === 1 ? 'leader' : id === 3 ? 'officer' : 'member',
    email: 'test@example.com'
  }));

  // No ABAC policies by default (pure RBAC tests)
  Policy.getByResourceAction.mockResolvedValue([]);
  Policy.evaluate.mockReturnValue(false);
  Relationship.check.mockResolvedValue(false);
  Relationship.findCurrentGuild.mockResolvedValue({ object_id: 1 });
  Relationship.getGuildMemberIds.mockResolvedValue([1, 2, 3]);
  User.getAll.mockResolvedValue([]);
  User.findManyByIds.mockResolvedValue([]);
  User.updateRole.mockResolvedValue(true);
  User.delete.mockResolvedValue(true);
  Relationship.deleteAllForSubject.mockResolvedValue(undefined);
  Relationship.delete.mockResolvedValue(true);
  Guild.findAll.mockResolvedValue([{ id: 1, name: 'Default Guild', slug: 'default' }]);
  Guild.findById.mockImplementation(async (id) => ({ id: parseInt(id), name: `Guild ${id}`, slug: `guild-${id}` }));
  Guild.findBySlug.mockImplementation(async (slug) => slug === 'default'
    ? { id: 1, name: 'Default Guild', slug: 'default' }
    : null);
  Guild.create.mockResolvedValue(2);
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/members — requires member:read
// ─────────────────────────────────────────────────────────────────────────────
describe('GET /api/members', () => {
  it('returns 401 without an auth token', async () => {
    const res = await request(app).get('/api/members');
    expect(res.status).toBe(401);
  });

  it('returns 200 for a member with member:read permission (RBAC)', async () => {
    // member role has member:read
    Permission.roleHasPermission.mockResolvedValue(true);
    User.findManyByIds.mockResolvedValue([{ id: 2, username: 'member1', email: 'member1@example.com', role: 'member' }]);
    const res = await request(app)
      .get('/api/members')
      .set('Authorization', `Bearer ${memberToken}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('members');
  });

  it('returns 403 when permission check fails', async () => {
    Permission.roleHasPermission.mockResolvedValue(false);
    const res = await request(app)
      .get('/api/members')
      .set('Authorization', `Bearer ${memberToken}`);
    expect(res.status).toBe(403);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/guilds — requires guild:read
// ─────────────────────────────────────────────────────────────────────────────
describe('GET /api/guilds', () => {
  it('returns 401 without an auth token', async () => {
    const res = await request(app).get('/api/guilds');
    expect(res.status).toBe(401);
  });

  it('returns 200 with the guild list for an authorized user', async () => {
    Permission.roleHasPermission.mockResolvedValue(true);

    const res = await request(app)
      .get('/api/guilds')
      .set('Authorization', `Bearer ${memberToken}`);

    expect(res.status).toBe(200);
    expect(res.body.guilds).toEqual([{ id: 1, name: 'Default Guild', slug: 'default' }]);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/guilds/:id/join — join a guild from the same account
// ─────────────────────────────────────────────────────────────────────────────
describe('POST /api/guilds/:id/join', () => {
  it('returns 200 when the user is guildless and can join', async () => {
    Permission.roleHasPermission.mockResolvedValue(true);
    Relationship.findCurrentGuild.mockResolvedValue(null);

    const res = await request(app)
      .post('/api/guilds/2/join')
      .set('Authorization', `Bearer ${memberToken}`);

    expect(res.status).toBe(200);
    expect(Relationship.create).toHaveBeenCalledWith('user', 2, 'member_of', 'guild', 2);
  });

  it('returns 400 when the user is already in a guild', async () => {
    Permission.roleHasPermission.mockResolvedValue(true);
    Relationship.findCurrentGuild.mockResolvedValue({ object_id: 1 });

    const res = await request(app)
      .post('/api/guilds/2/join')
      .set('Authorization', `Bearer ${memberToken}`);

    expect(res.status).toBe(400);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/guilds/:id/leave — leave current guild but protect sole leaders
// ─────────────────────────────────────────────────────────────────────────────
describe('POST /api/guilds/:id/leave', () => {
  it('returns 400 when a sole leader tries to leave', async () => {
    Permission.roleHasPermission.mockResolvedValue(true);
    Relationship.findCurrentGuild.mockResolvedValue({ object_id: 1 });
    Relationship.getGuildMemberIds.mockResolvedValue([1, 2]);
    User.findById
      .mockResolvedValueOnce({ id: 1, username: 'admin', role: 'leader', email: 'admin@example.com' })
      .mockResolvedValueOnce({ id: 1, username: 'admin', role: 'leader', email: 'admin@example.com' })
      .mockResolvedValueOnce({ id: 2, username: 'member1', role: 'member', email: 'member@example.com' });

    const res = await request(app)
      .post('/api/guilds/1/leave')
      .set('Authorization', `Bearer ${leaderToken}`);

    expect(res.status).toBe(400);
  });

  it('returns 200 and resets role to member when another leader exists', async () => {
    Permission.roleHasPermission.mockResolvedValue(true);
    Relationship.findCurrentGuild.mockResolvedValue({ object_id: 1 });
    Relationship.getGuildMemberIds.mockResolvedValue([1, 4]);
    User.findById
      .mockResolvedValueOnce({ id: 1, username: 'admin', role: 'leader', email: 'admin@example.com' })
      .mockResolvedValueOnce({ id: 1, username: 'admin', role: 'leader', email: 'admin@example.com' })
      .mockResolvedValueOnce({ id: 4, username: 'leader2', role: 'leader', email: 'leader2@example.com' });

    const res = await request(app)
      .post('/api/guilds/1/leave')
      .set('Authorization', `Bearer ${leaderToken}`);

    expect(res.status).toBe(200);
    expect(User.updateRole).toHaveBeenCalledWith(1, 'member');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// PUT /api/members/:id/role — requires member:update_role (officer+)
// ─────────────────────────────────────────────────────────────────────────────
describe('PUT /api/members/:id/role', () => {
  it('returns 403 for a member (no update_role permission)', async () => {
    Permission.roleHasPermission.mockResolvedValue(false);
    User.findById.mockResolvedValue({
      id: 5, username: 'target', role: 'member', email: 'target@example.com'
    });
    const res = await request(app)
      .put('/api/members/5/role')
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ role: 'moderator' });
    expect(res.status).toBe(403);
  });

  it('returns 200 for an officer with update_role permission', async () => {
    Permission.roleHasPermission.mockResolvedValue(true);
    User.findById
      .mockResolvedValueOnce({ id: 3, username: 'officer1', role: 'officer', email: 'o@e.com' }) // authMiddleware
      .mockResolvedValueOnce({ id: 5, username: 'target',   role: 'member',  email: 't@e.com' }) // controller existence check
      .mockResolvedValueOnce({ id: 5, username: 'target',   role: 'moderator', email: 't@e.com' }); // after update

    const res = await request(app)
      .put('/api/members/5/role')
      .set('Authorization', `Bearer ${officerToken}`)
      .send({ role: 'moderator' });
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('message');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// DELETE /api/members/:id — requires member:delete (leader only by default RBAC)
// ─────────────────────────────────────────────────────────────────────────────
describe('DELETE /api/members/:id', () => {
  it('returns 403 for a non-leader (no member:delete permission)', async () => {
    Permission.roleHasPermission.mockResolvedValue(false);
    const res = await request(app)
      .delete('/api/members/5')
      .set('Authorization', `Bearer ${officerToken}`);
    expect(res.status).toBe(403);
  });

  it('returns 200 for a leader with member:delete permission', async () => {
    Permission.roleHasPermission.mockResolvedValue(true);
    User.findById
      .mockResolvedValueOnce({ id: 1, username: 'admin', role: 'leader', email: 'a@e.com' }) // authMiddleware
      .mockResolvedValueOnce({ id: 5, username: 'target', role: 'member', email: 't@e.com' }); // controller existence check

    const res = await request(app)
      .delete('/api/members/5')
      .set('Authorization', `Bearer ${leaderToken}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('message');
  });

  it('returns 404 when the target member does not exist', async () => {
    Permission.roleHasPermission.mockResolvedValue(true);
    User.findById
      .mockResolvedValueOnce({ id: 1, username: 'admin', role: 'leader', email: 'a@e.com' }) // authMiddleware
      .mockResolvedValueOnce(null); // member not found

    const res = await request(app)
      .delete('/api/members/999')
      .set('Authorization', `Bearer ${leaderToken}`);
    expect(res.status).toBe(404);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// ABAC: deny_self_demotion blocks self role-change
// ─────────────────────────────────────────────────────────────────────────────
describe('ABAC deny_self_demotion policy', () => {
  it('returns 403 when officer tries to change their own role (DENY policy fires)', async () => {
    // RBAC grants update_role
    Permission.roleHasPermission.mockResolvedValue(true);

    // ABAC deny_self_demotion policy matches (subject.id == resource.id)
    Policy.getByResourceAction.mockResolvedValue([
      { id: 1, name: 'deny_self_demotion', effect: 'deny', priority: 100,
        conditions: { 'subject.id': { $eq: 'resource.id' } },
        resource: 'member', action: 'update_role' }
    ]);
    Policy.evaluate.mockReturnValue(true); // condition matches

    // authMiddleware fetch + resource load (both return officer user id=3)
    User.findById.mockResolvedValue({ id: 3, username: 'officer1', role: 'officer', email: 'o@e.com' });

    const res = await request(app)
      .put('/api/members/3/role') // officer targeting themselves
      .set('Authorization', `Bearer ${officerToken}`)
      .send({ role: 'member' });

    expect(res.status).toBe(403);
  });
});
