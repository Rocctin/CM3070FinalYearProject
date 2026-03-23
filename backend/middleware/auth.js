const jwt = require('jsonwebtoken');
const User = require('../models/user');
const { ROLE_HIERARCHY } = require('../config/constants');
const { authorize } = require('./authorize');


//  Authentication Middleware
//  Verifies JWT token and enriches req.user with fresh DB attributes.


const authMiddleware = async (req, res, next) => {
  try {
    const token = req.header('Authorization')?.replace('Bearer ', '');
    
    if (!token) {
      return res.status(401).json({ error: 'Access denied. No token provided.' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // Fetch fresh user data from DB (not just JWT claims)
    // This ensures ABAC policies work with live data
    const user = await User.findById(decoded.id);
    if (!user) {
      return res.status(401).json({ error: 'User no longer exists.' });
    }

    // Attach full user attributes to request
    req.user = {
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role
    };

    next();
  } catch (error) {
    res.status(401).json({ error: 'Invalid token.' });
  }
};

/**
 * requireRole — thin legacy wrapper that delegates to authorize().
 *FEW things to noteee:

 * Legacy role checks are translated into canonical permission checks so the
 * hybrid RBAC/ABAC/ReBAC pipeline remains the single enforcement path.
 */
const requireRole = (...allowedRoles) => {
  const roleToPermission = {
    member: 'member:read',
    moderator: 'profile:update:any',
    officer: 'member:update_role',
    leader: 'member:delete'
  };

  const rankedRoles = [...allowedRoles]
    .filter(role => ROLE_HIERARCHY[role])
    .sort((leftRole, rightRole) => ROLE_HIERARCHY[leftRole] - ROLE_HIERARCHY[rightRole]);

  const minimumRequiredRole = rankedRoles[0] || 'member';
  const permissionName = roleToPermission[minimumRequiredRole] || roleToPermission.member;
  const [resource, ...actionParts] = permissionName.split(':');
  const action = actionParts.join(':');

  return authorize({ resource, action });
};

module.exports = { authMiddleware, requireRole };
