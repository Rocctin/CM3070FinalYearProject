/**
 * authorization.test.js
 * Unit tests for Permission, Policy, and Relationship models.
 * All DB calls are mocked — no live database required.
 */

// ─── Mock the database module ─────────────────────────────────────────────────
jest.mock('../config/database', () => ({
  get: jest.fn(),
  all: jest.fn(),
  run: jest.fn(),
  transaction: jest.fn(async (fn) => {
    const mockClient = {
      get: jest.fn(),
      all: jest.fn().mockResolvedValue([]),
      run: jest.fn().mockResolvedValue({ id: 1, changes: 1 })
    };
    return await fn(mockClient);
  })
}));

const db = require('../config/database');
const Permission = require('../models/permission');
const Policy = require('../models/policy');
const Relationship = require('../models/relationship');

// ─────────────────────────────────────────────────────────────────────────────
// Permission Model
// ─────────────────────────────────────────────────────────────────────────────
describe('Permission.roleHasPermission', () => {
  afterEach(() => jest.clearAllMocks());

  it('returns true when the role has the permission', async () => {
    db.get.mockResolvedValue({ id: 1, name: 'profile:read' });
    const result = await Permission.roleHasPermission('member', 'profile:read');
    expect(result).toBe(true);
  });

  it('returns false when the role does not have the permission', async () => {
    db.get.mockResolvedValue(null);
    const result = await Permission.roleHasPermission('member', 'member:delete');
    expect(result).toBe(false);
  });
});

describe('Permission.getPermissionNamesForRole', () => {
  afterEach(() => jest.clearAllMocks());

  it('returns an array of permission name strings', async () => {
    db.all.mockResolvedValue([
      { name: 'profile:create' },
      { name: 'profile:read' }
    ]);
    const names = await Permission.getPermissionNamesForRole('member');
    expect(names).toEqual(['profile:create', 'profile:read']);
  });

  it('returns an empty array when no permissions exist', async () => {
    db.all.mockResolvedValue([]);
    const names = await Permission.getPermissionNamesForRole('unknown');
    expect(names).toEqual([]);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Policy Model
// ─────────────────────────────────────────────────────────────────────────────
describe('Policy.evaluate', () => {
  const makePolicy = (conditions, effect = 'allow') => ({
    id: 1,
    name: 'test_policy',
    resource: 'profile',
    action: 'update',
    conditions,
    effect,
    priority: 10
  });

  it('$eq: matches when subject.id equals resource.user_id', () => {
    const policy = makePolicy({ 'subject.id': { $eq: 'resource.user_id' } });
    const subject = { id: 5 };
    const resource = { user_id: 5 };
    expect(Policy.evaluate(policy, subject, resource, {})).toBe(true);
  });

  it('$eq: does not match when values differ', () => {
    const policy = makePolicy({ 'subject.id': { $eq: 'resource.user_id' } });
    const subject = { id: 5 };
    const resource = { user_id: 99 };
    expect(Policy.evaluate(policy, subject, resource, {})).toBe(false);
  });

  it('$in: matches when value is in the array', () => {
    const policy = makePolicy({ 'subject.role': { $in: ['officer', 'leader'] } });
    const subject = { role: 'officer' };
    expect(Policy.evaluate(policy, subject, {}, {})).toBe(true);
  });

  it('$in: does not match when value is not in the array', () => {
    const policy = makePolicy({ 'subject.role': { $in: ['officer', 'leader'] } });
    const subject = { role: 'member' };
    expect(Policy.evaluate(policy, subject, {}, {})).toBe(false);
  });

  it('$gte: matches when value meets minimum', () => {
    const policy = makePolicy({ 'resource.level': { $gte: 3 } });
    expect(Policy.evaluate(policy, {}, { level: 5 }, {})).toBe(true);
  });

  it('$lte: matches when value is within maximum', () => {
    const policy = makePolicy({ 'resource.level': { $lte: 10 } });
    expect(Policy.evaluate(policy, {}, { level: 7 }, {})).toBe(true);
  });

  it('returns false when a condition key path cannot be resolved', () => {
    const policy = makePolicy({ 'subject.nonexistent': { $eq: 'resource.user_id' } });
    expect(Policy.evaluate(policy, { id: 1 }, { user_id: 1 }, {})).toBe(false);
  });
});

describe('Policy.getByResourceAction', () => {
  afterEach(() => jest.clearAllMocks());

  it('returns matching policies ordered by priority desc', async () => {
    const mockPolicies = [
      { id: 2, priority: 100, effect: 'deny' },
      { id: 1, priority: 10, effect: 'allow' }
    ];
    db.all.mockResolvedValue(mockPolicies);
    const result = await Policy.getByResourceAction('profile', 'update');
    expect(result).toHaveLength(2);
    expect(result[0].priority).toBe(100);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Relationship Model
// ─────────────────────────────────────────────────────────────────────────────
describe('Relationship.check', () => {
  afterEach(() => jest.clearAllMocks());

  it('returns true when the relationship exists', async () => {
    db.get.mockResolvedValue({ id: 1 });
    const result = await Relationship.check('user', 1, 'owns', 'profile', 42);
    expect(result).toBe(true);
  });

  it('returns false when the relationship does not exist', async () => {
    db.get.mockResolvedValue(null);
    const result = await Relationship.check('user', 99, 'owns', 'profile', 42);
    expect(result).toBe(false);
  });
});

describe('Relationship.create', () => {
  afterEach(() => jest.clearAllMocks());

  it('inserts the relationship record', async () => {
    db.run.mockResolvedValue({ rowCount: 1 });
    await expect(
      Relationship.create('user', 1, 'owns', 'profile', 5)
    ).resolves.not.toThrow();
    expect(db.run).toHaveBeenCalledTimes(1);
  });
});

describe('Relationship.findCurrentGuild', () => {
  afterEach(() => jest.clearAllMocks());

  it('returns the current guild membership row for a user', async () => {
    db.get.mockResolvedValue({ object_id: 7 });
    const result = await Relationship.findCurrentGuild(5);
    expect(result).toEqual({ object_id: 7 });
  });

  it('returns null when the user is not in a guild', async () => {
    db.get.mockResolvedValue(undefined);
    const result = await Relationship.findCurrentGuild(5);
    expect(result).toBeNull();
  });
});

describe('Relationship.getGuildMemberIds', () => {
  afterEach(() => jest.clearAllMocks());

  it('returns the list of user ids in the guild', async () => {
    db.all.mockResolvedValue([{ subject_id: 2 }, { subject_id: 4 }]);
    const result = await Relationship.getGuildMemberIds(9);
    expect(result).toEqual([2, 4]);
  });

  it('returns an empty array when the guild has no members', async () => {
    db.all.mockResolvedValue([]);
    const result = await Relationship.getGuildMemberIds(9);
    expect(result).toEqual([]);
  });
});
