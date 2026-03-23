const Game = require('../models/game');

const toSlug = (name) => {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
};

// Get all active games
const getAllGames = async (req, res, next) => {
  try {
    const games = await Game.getAll();
    res.json({ games });
  } catch (error) {
    next(error);
  }
};

// Create custom game
// Authorization is handled by the authorize middleware (RBAC + ABAC + ReBAC)
const createCustomGame = async (req, res, next) => {
  try {
    const { name, slug, icon } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Game name is required.' });
    }

    // Validate icon if provided (should be a URL or null)
    if (icon && typeof icon !== 'string') {
      return res.status(400).json({ error: 'Invalid icon format.' });
    }
    if (icon && icon.length > 500) {
      return res.status(400).json({ error: 'Icon URL too long.' });
    }

    const normalizedSlug = (slug && slug.trim()) ? toSlug(slug) : toSlug(name);
    if (!normalizedSlug) {
      return res.status(400).json({ error: 'Invalid game slug.' });
    }

    const exists = await Game.slugExists(normalizedSlug);
    if (exists) {
      return res.status(400).json({ error: 'A game with this slug already exists.' });
    }

    const gameId = await Game.create({
      name: name.trim(),
      slug: normalizedSlug,
      icon: icon || null,
      is_custom: true,
      created_by: req.user.id
    });

    const game = await Game.findById(gameId);
    res.status(201).json({
      message: 'Custom game created successfully.',
      game
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getAllGames,
  createCustomGame
};
