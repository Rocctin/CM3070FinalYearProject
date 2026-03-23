const Permission = require('../models/permission');
const Policy = require('../models/policy');
const Relationship = require('../models/relationship');
const { POLICY_EFFECTS, RELATIONSHIP_TYPES } = require('../config/constants');

/**
 * Hybrid Authorization Middleware (RBAC + ABAC + ReBAC)
 * 
 * Evaluates access in a layered approach:
 * 1. RBAC — Does the user's role have the required permission?
 * 2. ABAC — Do attribute-based policies grant/deny access?
 * 3. ReBAC — Does a relationship in the graph grant access?
 * 
 * A DENY policy always overrides. Otherwise, if any layer grants access, 
 * the request proceeds.
 * 
 * Usage in routes:
 *   authorize({ resource: 'profile', action: 'update', getResourceId: req => req.params.id })
 * 
 * @param {Object} config
 * @param {string} config.resource - Resource type (e.g., 'profile', 'member')
 * @param {string} config.action - Action being performed (e.g., 'create', 'update', 'delete')
 * @param {Function} [config.getResourceId] - Optional function to extract resource ID from req
 */
const authorize = (config) => {
  const { resource, action, getResourceId } = config;

  return async (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({ error: 'Authentication required.' });
      }

      const user = req.user;
      const permissionName = `${resource}:${action}`;
      let granted = false;
      let layer = null;
      let denied = false;
      let denyReason = null;
      const currentGuild = await Relationship.findCurrentGuild(user.id);

      // ─── Layer 1: RBAC Check ───────────────────────────────────────
      const hasPermission = await Permission.roleHasPermission(user.role, permissionName);
      if (hasPermission) {
        granted = true;
        layer = 'rbac';
      }

      // ─── Layer 2: ABAC Check ───────────────────────────────────────
      // Get applicable policies for this resource/action
      const policies = await Policy.getByResourceAction(resource, action);

      if (policies.length > 0) {
        // Build context for policy evaluation
        let resourceData = {};
        if (getResourceId) {
          const resourceId = getResourceId(req);
          if (resourceId) {
            // Attempt to load resource data for policy evaluation
            resourceData = await _loadResourceData(resource, resourceId, user);
          }
        }

        const subject = {
          id: user.id,
          role: user.role,
          username: user.username,
          current_guild_id: currentGuild ? currentGuild.object_id : null
        };

        const context = {
          timestamp: new Date().toISOString(),
          method: req.method,
          ip: req.ip
        };

        // Evaluate each policy (sorted by priority, highest first)
        for (const policy of policies) {
          const matches = Policy.evaluate(policy, subject, resourceData, context);

          if (matches) {
            if (policy.effect === POLICY_EFFECTS.DENY) {
              // DENY policies override everything
              denied = true;
              denyReason = `Denied by policy: ${policy.name}`;
              break;
            } else if (policy.effect === POLICY_EFFECTS.ALLOW) {
              granted = true;
              layer = layer || 'abac';
            }
          }
        }
      }

      // ─── Layer 3: ReBAC Check ──────────────────────────────────────
      if (!denied && !granted && getResourceId) {
        const resourceId = getResourceId(req);
        if (resourceId) {
          // Check if user owns the resource
          const ownsResource = await Relationship.check(
            'user', user.id, RELATIONSHIP_TYPES.OWNS, resource, parseInt(resourceId)
          );

          if (ownsResource) {
            // Check if the user has the "own" variant of the permission
            const ownPermission = `${resource}:${action}:own`;
            const hasOwnPermission = await Permission.roleHasPermission(user.role, ownPermission);

            if (hasOwnPermission) {
              granted = true;
              layer = 'rebac';
            }
          }

          // Check if user manages the resource
          if (!granted) {
            const managesResource = await Relationship.check(
              'user', user.id, RELATIONSHIP_TYPES.MANAGES, resource, parseInt(resourceId)
            );

            if (managesResource) {
              // MANAGES relationship also requires permission check
              const managePermission = `${resource}:${action}:manage`;
              const hasManagePermission = await Permission.roleHasPermission(user.role, managePermission);
              
              if (hasManagePermission) {
                granted = true;
                layer = 'rebac';
              }
            }
          }
        }
      }

      // ─── Final Decision ────────────────────────────────────────────
      if (denied) {
        console.log(`[AUTH] DENIED: user=${user.id} role=${user.role} permission=${permissionName} reason="${denyReason}"`);
        return res.status(403).json({
          error: 'Access denied.',
          ...(process.env.NODE_ENV === 'development' && { reason: denyReason })
        });
      }

      if (!granted) {
        console.log(`[AUTH] DENIED: user=${user.id} role=${user.role} permission=${permissionName} reason="No authorization layer granted access"`);
        return res.status(403).json({
          error: 'Access denied. Insufficient permissions.'
        });
      }

      // Attach authorization context for downstream use (shape: layer/reason per plan)
      req.authorizationContext = {
        granted: true,
        layer,
        reason: `Granted by ${layer} layer for '${permissionName}'`,
        permission: permissionName,
        resource,
        action
      };

      console.log(`[AUTH] GRANTED: user=${user.id} role=${user.role} permission=${permissionName} via=${layer}`);
      next();
    } catch (error) {
      console.error('[AUTH] Authorization error:', error.message);
      next(error);
    }
  };
};

/**
 * Load resource data for ABAC policy evaluation.
 * Returns the resource record so policies can evaluate attributes.
 */
async function _loadResourceData(resourceType, resourceId, user = null) {
  const db = require('../config/database');

  try {
    switch (resourceType) {
      case 'profile':
        return await db.get(
          `SELECT p.*, r.object_id AS current_guild_id
           FROM profiles p
           LEFT JOIN relationships r
             ON r.subject_type = 'user'
            AND r.subject_id = p.user_id
            AND r.relation = $2
            AND r.object_type = 'guild'
           WHERE p.id = $1`,
          [resourceId, RELATIONSHIP_TYPES.MEMBER_OF]
        ) || {};
      case 'member':
        return await db.get(
          `SELECT u.id, u.username, u.email, u.role, u.created_at, r.object_id AS current_guild_id
           FROM users u
           LEFT JOIN relationships r
             ON r.subject_type = 'user'
            AND r.subject_id = u.id
            AND r.relation = $2
            AND r.object_type = 'guild'
           WHERE u.id = $1`,
          [resourceId, RELATIONSHIP_TYPES.MEMBER_OF]
        ) || {};
      case 'game':
        return await db.get('SELECT * FROM games WHERE id = $1', [resourceId]) || {};
      case 'guild': {
        const guild = await db.get('SELECT * FROM guilds WHERE id = $1', [resourceId]) || {};

        if (!guild.id || !user) {
          return guild;
        }

        const requesterMembership = await db.get(
          `SELECT 1 FROM relationships
           WHERE subject_type = 'user' AND subject_id = $1
             AND relation = $2 AND object_type = 'guild' AND object_id = $3`,
          [user.id, RELATIONSHIP_TYPES.MEMBER_OF, resourceId]
        );
        const leaderRows = await db.all(
          `SELECT subject_id FROM relationships
           WHERE relation = $1 AND object_type = 'guild' AND object_id = $2`,
          [RELATIONSHIP_TYPES.LEADS, resourceId]
        );
        const requesterIsLeader = leaderRows.some((row) => row.subject_id === user.id);

        return {
          ...guild,
          requester_is_member: !!requesterMembership,
          requester_is_sole_leader: requesterIsLeader && leaderRows.length === 1
        };
      }
      default:
        return {};
    }
  } catch (err) {
    console.error(`[AUTH] Failed to load resource ${resourceType}:${resourceId}:`, err.message);
    return {};
  }
}

module.exports = { authorize };
