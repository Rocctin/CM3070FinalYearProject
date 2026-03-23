const express = require('express');
const router = express.Router();
const {
  listGuilds,
  getMyGuild,
  createGuild,
  joinGuild,
  leaveGuild
} = require('../controllers/guildController');
const { authMiddleware } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');

router.use(authMiddleware);

router.get('/', authorize({ resource: 'guild', action: 'read' }), listGuilds);
router.get('/me', authorize({ resource: 'guild', action: 'read' }), getMyGuild);
router.post('/', authorize({ resource: 'guild', action: 'create' }), createGuild);
router.post('/:id/join', authorize({ resource: 'guild', action: 'join', getResourceId: (req) => req.params.id }), joinGuild);
router.post('/:id/leave', authorize({ resource: 'guild', action: 'leave', getResourceId: (req) => req.params.id }), leaveGuild);

module.exports = router;
