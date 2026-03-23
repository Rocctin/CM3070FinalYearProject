const express = require('express');
const router = express.Router();
const { getAllGames, createCustomGame } = require('../controllers/gameController');
const { authMiddleware } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');

router.use(authMiddleware);

router.get('/', getAllGames);
router.post('/', authorize({ resource: 'game', action: 'create' }), createCustomGame);

module.exports = router;
