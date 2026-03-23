/**
 * middleware.test.js
 * Integration tests for the authorize middleware pipeline (RBAC → ABAC → ReBAC).
 * All model calls are mocked via jest.mock — no live DB required.
 */

jest.mock('../models/permission');
jest.mock('../models/policy');
jest.mock('../models/relationship');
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

const Permission = require('../models/permission');
const Policy = require('../models/policy');
const Relationship = require('../models/relationship');
const { authorize } = require('../middleware/authorize');

// Helper: build a mock Express req/res/next triple
const mockReqResNext = (overrides = {}) => {
  const req = {
    user: { id: 1, username: 'testuser', role: 'member' },
    method: 'GET',
    ip: '127.0.0.1',
    ...overrides
  };
  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn()
  };
  const next = jest.fn();
  return { req, res, next };
};

beforeEach(() => {
  jest.clearAllMocks();
  // Default: no policies
  Policy.getByResourceAction.mockResolvedValue([]);
  Policy.evaluate.mockReturnValue(false);
  Relationship.check.mockResolvedValue(false);
});

// ─────────────────────────────────────────────────────────────────────────────
// Layer 1: RBAC
// ─────────────────────────────────────────────────────────────────────────────
describe('Layer 1 — RBAC', () => {
  it('grants access and calls next() when RBAC permission exists', async () => {
    Permission.roleHasPermission.mockResolvedValue(true);
    const { req, res, next } = mockReqResNext();
    await authorize({ resource: 'profile', action: 'read' })(req, res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(req.authorizationContext).toMatchObject({
      granted: true,
      layer: 'rbac'
    });
  });

  it('denies with 403 when no layer grants access', async () => {
    Permission.roleHasPermission.mockResolvedValue(false);
    const { req, res, next } = mockReqResNext();
    await authorize({ resource: 'profile', action: 'read' })(req, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
  });

  it('returns 401 when req.user is missing', async () => {
    const { req, res, next } = mockReqResNext({ user: null });
    await authorize({ resource: 'profile', action: 'read' })(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Layer 2: ABAC
// ─────────────────────────────────────────────────────────────────────────────
describe('Layer 2 — ABAC', () => {
  it('DENY policy blocks access even when RBAC would grant', async () => {
    Permission.roleHasPermission.mockResolvedValue(true);
    Policy.getByResourceAction.mockResolvedValue([
      { id: 1, name: 'deny_self_demotion', effect: 'deny', priority: 100 }
    ]);
    Policy.evaluate.mockReturnValue(true); // policy condition matches

    const { req, res, next } = mockReqResNext();
    await authorize({ resource: 'member', action: 'update_role' })(req, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
  });

  it('ALLOW policy grants access when RBAC does not match', async () => {
    Permission.roleHasPermission.mockResolvedValue(false);
    Policy.getByResourceAction.mockResolvedValue([
      { id: 1, name: 'own_resource_edit', effect: 'allow', priority: 10 }
    ]);
    Policy.evaluate.mockReturnValue(true);

    const { req, res, next } = mockReqResNext();
    await authorize({ resource: 'profile', action: 'update' })(req, res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(req.authorizationContext).toMatchObject({
      granted: true,
      layer: 'abac'
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Layer 3: ReBAC
// ─────────────────────────────────────────────────────────────────────────────
describe('Layer 3 — ReBAC', () => {
  it('grants access via ownership when RBAC/ABAC did not grant', async () => {
    Permission.roleHasPermission
      .mockResolvedValueOnce(false)  // first call: no direct permission
      .mockResolvedValueOnce(true);  // second call: has :own variant
    Policy.getByResourceAction.mockResolvedValue([]);
    Relationship.check.mockResolvedValueOnce(true); // user owns the resource

    const { req, res, next } = mockReqResNext();
    await authorize({
      resource: 'profile',
      action: 'update',
      getResourceId: () => '7'
    })(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(req.authorizationContext).toMatchObject({
      granted: true,
      layer: 'rebac'
    });
  });

  it('denies when user does not own or manage the resource', async () => {
    Permission.roleHasPermission.mockResolvedValue(false);
    Policy.getByResourceAction.mockResolvedValue([]);
    Relationship.check.mockResolvedValue(false);

    const { req, res, next } = mockReqResNext();
    await authorize({
      resource: 'profile',
      action: 'update',
      getResourceId: () => '7'
    })(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// authorizationContext shape
// ─────────────────────────────────────────────────────────────────────────────
describe('authorizationContext shape', () => {
  it('sets granted, layer, and reason on success', async () => {
    Permission.roleHasPermission.mockResolvedValue(true);
    const { req, res, next } = mockReqResNext();
    await authorize({ resource: 'member', action: 'read' })(req, res, next);
    expect(req.authorizationContext).toHaveProperty('granted', true);
    expect(req.authorizationContext).toHaveProperty('layer', 'rbac');
    expect(req.authorizationContext).toHaveProperty('reason');
    expect(typeof req.authorizationContext.reason).toBe('string');
  });
});
