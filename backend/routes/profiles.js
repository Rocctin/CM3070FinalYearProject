const express = require('express');
const router = express.Router();
const {
  getAllProfiles,
  getProfileById,
  getMyProfiles,
  createProfile,
  updateProfile,
  deleteProfile
} = require('../controllers/profileController');
const { authMiddleware } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');

// All profile routes require authentication
router.use(authMiddleware);

// Read routes — any authenticated user with profile:read permission
router.get('/', authorize({ resource: 'profile', action: 'read' }), getAllProfiles);
router.get('/me', authorize({ resource: 'profile', action: 'read' }), getMyProfiles);
router.get('/:id', authorize({ resource: 'profile', action: 'read' }), getProfileById);

// Create profile — requires profile:create permission
router.post('/', authorize({ resource: 'profile', action: 'create' }), createProfile);

// Update profile — authorize checks RBAC (profile:update:any) + ReBAC (owns → profile:update:own)
router.put('/:id',
  authorize({ resource: 'profile', action: 'update', getResourceId: (req) => req.params.id }),
  updateProfile
);

// Delete profile — authorize checks RBAC (profile:delete:any) + ReBAC (owns → profile:delete:own)
router.delete('/:id',
  authorize({ resource: 'profile', action: 'delete', getResourceId: (req) => req.params.id }),
  deleteProfile
);

module.exports = router;
