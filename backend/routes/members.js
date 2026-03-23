const express = require('express');
const router = express.Router();
const {
  getAllMembers,
  getMemberById,
  updateMemberRole,
  deleteMember
} = require('../controllers/memberController');
const { authMiddleware } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');

// All member routes require authentication
router.use(authMiddleware);

// Read routes — any authenticated user with member:read permission
router.get('/', authorize({ resource: 'member', action: 'read' }), getAllMembers);
router.get('/:id', authorize({ resource: 'member', action: 'read' }), getMemberById);

// Update member role — requires member:update_role permission (officer+)
router.put('/:id/role',
  authorize({ resource: 'member', action: 'update_role', getResourceId: (req) => req.params.id }),
  updateMemberRole
);

// Delete member — requires member:delete permission (leader only by default)
router.delete('/:id',
  authorize({ resource: 'member', action: 'delete', getResourceId: (req) => req.params.id }),
  deleteMember
);

module.exports = router;
