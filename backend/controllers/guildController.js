const Guild = require('../models/guild');
const User = require('../models/user');
const Permission = require('../models/permission');
const Relationship = require('../models/relationship');
const db = require('../config/database');
const { RELATIONSHIP_TYPES, ROLES } = require('../config/constants');

const toSlug = (name) => {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
};

const buildUserPayload = async (userId) => {
  const user = await User.findById(userId);
  const permissions = await Permission.getPermissionNamesForRole(user.role);
  return {
    ...user,
    permissions
  };
};

const listGuilds = async (req, res, next) => {
  try {
    const guilds = await Guild.findAll();
    res.json({ guilds });
  } catch (error) {
    next(error);
  }
};

const getMyGuild = async (req, res, next) => {
  try {
    const currentGuild = await Relationship.findCurrentGuild(req.user.id);
    if (!currentGuild) {
      return res.json({ guild: null });
    }

    const guild = await Guild.findById(currentGuild.object_id);
    res.json({ guild: guild || null });
  } catch (error) {
    next(error);
  }
};

const createGuild = async (req, res, next) => {
  try {
    const { name, slug, description } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Guild name is required.' });
    }

    const currentGuild = await Relationship.findCurrentGuild(req.user.id);
    if (currentGuild) {
      return res.status(400).json({ error: 'Leave your current guild before creating a new one.' });
    }

    const normalizedSlug = (slug && slug.trim()) ? toSlug(slug) : toSlug(name);
    if (!normalizedSlug) {
      return res.status(400).json({ error: 'Invalid guild slug.' });
    }

    const existingGuild = await Guild.findBySlug(normalizedSlug);
    if (existingGuild) {
      return res.status(400).json({ error: 'A guild with this slug already exists.' });
    }

    // Use transaction for atomic guild creation
    const result = await db.transaction(async (client) => {
      const guildId = await Guild.create({
        name: name.trim(),
        slug: normalizedSlug,
        description: description || null,
        created_by: req.user.id
      }, client);

      if (!guildId) {
        throw new Error('Failed to create guild');
      }

      // Ensure member_of relationship exists before leads
      await Relationship.create('user', req.user.id, RELATIONSHIP_TYPES.MEMBER_OF, 'guild', guildId, client);
      await Relationship.create('user', req.user.id, RELATIONSHIP_TYPES.LEADS, 'guild', guildId, client);
      await User.updateRole(req.user.id, ROLES.LEADER, client);

      return guildId;
    });

    const [guild, user] = await Promise.all([
      Guild.findById(result),
      buildUserPayload(req.user.id)
    ]);

    res.status(201).json({
      message: 'Guild created successfully.',
      guild,
      user
    });
  } catch (error) {
    // Handle unique constraint violations
    if (error.code === '23505') {
      return res.status(400).json({ error: 'A guild with this name or slug already exists.' });
    }
    next(error);
  }
};

const joinGuild = async (req, res, next) => {
  try {
    const guildId = parseInt(req.params.id, 10);
    const guild = await Guild.findById(guildId);

    if (!guild) {
      return res.status(404).json({ error: 'Guild not found.' });
    }

    const currentGuild = await Relationship.findCurrentGuild(req.user.id);
    if (currentGuild) {
      return res.status(400).json({ error: 'Leave your current guild before joining another.' });
    }

    await Relationship.create('user', req.user.id, RELATIONSHIP_TYPES.MEMBER_OF, 'guild', guildId);

    res.json({
      message: 'Guild joined successfully.',
      guild
    });
  } catch (error) {
    next(error);
  }
};

const leaveGuild = async (req, res, next) => {
  try {
    const guildId = parseInt(req.params.id, 10);
    const guild = await Guild.findById(guildId);

    if (!guild) {
      return res.status(404).json({ error: 'Guild not found.' });
    }

    const currentGuild = await Relationship.findCurrentGuild(req.user.id);
    if (!currentGuild || currentGuild.object_id !== guildId) {
      return res.status(400).json({ error: 'You are not a member of this guild.' });
    }

    if (req.user.role === ROLES.LEADER) {
      const memberIds = await Relationship.getGuildMemberIds(guildId);
      const members = await Promise.all(memberIds.map((memberId) => User.findById(memberId)));
      const otherLeaders = members.filter((member) => member && member.id !== req.user.id && member.role === ROLES.LEADER);

      if (otherLeaders.length === 0) {
        return res.status(400).json({ error: 'Promote another member to leader before leaving the guild.' });
      }
    }

    await Relationship.delete('user', req.user.id, RELATIONSHIP_TYPES.MEMBER_OF, 'guild', guildId);
    await Relationship.delete('user', req.user.id, RELATIONSHIP_TYPES.LEADS, 'guild', guildId);
    await User.updateRole(req.user.id, ROLES.MEMBER);

    const user = await buildUserPayload(req.user.id);

    res.json({
      message: 'Guild left successfully.',
      user
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  listGuilds,
  getMyGuild,
  createGuild,
  joinGuild,
  leaveGuild
};
