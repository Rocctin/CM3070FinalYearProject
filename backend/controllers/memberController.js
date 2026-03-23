const User = require('../models/user');
const Profile = require('../models/profile');
const Relationship = require('../models/relationship');
const db = require('../config/database');
const { ROLES, RELATIONSHIP_TYPES } = require('../config/constants');

const getCurrentGuildId = async (userId) => {
  const currentGuild = await Relationship.findCurrentGuild(userId);
  return currentGuild ? currentGuild.object_id : null;
};

const ensureSameGuild = async (requestUserId, targetUserId) => {
  const [requestGuildId, targetGuildId] = await Promise.all([
    getCurrentGuildId(requestUserId),
    getCurrentGuildId(targetUserId)
  ]);

  return requestGuildId !== null && requestGuildId === targetGuildId;
};

// Get all members
const getAllMembers = async (req, res, next) => {
  try {
    const currentGuild = await Relationship.findCurrentGuild(req.user.id);
    if (!currentGuild) {
      return res.json({ members: [] });
    }

    const memberIds = await Relationship.getGuildMemberIds(currentGuild.object_id);
    
    // Always use findManyByIds - fail safely if empty
    if (!memberIds || memberIds.length === 0) {
      return res.json({ members: [] });
    }
    
    const users = await User.findManyByIds(memberIds);
    
    // Get profiles for each user
    const membersWithProfiles = await Promise.all(
      users.map(async (user) => {
        const profiles = await Profile.findByUserId(user.id);
        return {
          ...user,
          profiles: profiles || []
        };
      })
    );

    res.json({ members: membersWithProfiles });
  } catch (error) {
    next(error);
  }
};

// Get member by ID
const getMemberById = async (req, res, next) => {
  try {
    const memberId = parseInt(req.params.id, 10);
    if (isNaN(memberId)) {
      return res.status(400).json({ error: 'Invalid member ID.' });
    }

    const user = await User.findById(memberId);
    if (!user) {
      return res.status(404).json({ error: 'Member not found.' });
    }

    const sameGuild = await ensureSameGuild(req.user.id, user.id);
    if (!sameGuild) {
      return res.status(403).json({ error: 'Access denied.' });
    }

    const profiles = await Profile.findByUserId(user.id);
    res.json({
      member: {
        ...user,
        profiles: profiles || []
      }
    });
  } catch (error) {
    next(error);
  }
};

// Update member role
// Authorization is handled entirely by the authorize middleware and ABAC policies
const updateMemberRole = async (req, res, next) => {
  try {
    const memberId = parseInt(req.params.id, 10);
    if (isNaN(memberId)) {
      return res.status(400).json({ error: 'Invalid member ID.' });
    }

    const { role } = req.body;

    // Validate role
    if (!Object.values(ROLES).includes(role)) {
      return res.status(400).json({ error: 'Invalid role.' });
    }

    // Check if member exists
    const member = await User.findById(memberId);
    if (!member) {
      return res.status(404).json({ error: 'Member not found.' });
    }

    const sameGuild = await ensureSameGuild(req.user.id, member.id);
    if (!sameGuild) {
      return res.status(403).json({ error: 'Access denied.' });
    }

    const memberGuildId = await getCurrentGuildId(member.id);
    if (!memberGuildId) {
      return res.status(400).json({ error: 'Member is not currently in a guild.' });
    }

    // Use transaction for atomic role update
    await db.transaction(async (client) => {
      // Update role
      const updated = await User.updateRole(memberId, role, client);
      if (!updated) {
        throw new Error('Failed to update role');
      }

      // Ensure member_of relationship exists before leads
      const isMember = await Relationship.check('user', memberId, RELATIONSHIP_TYPES.MEMBER_OF, 'guild', memberGuildId);
      if (!isMember) {
        await Relationship.create('user', memberId, RELATIONSHIP_TYPES.MEMBER_OF, 'guild', memberGuildId, client);
      }

      if (role === ROLES.LEADER) {
        const alreadyLeads = await Relationship.check('user', memberId, RELATIONSHIP_TYPES.LEADS, 'guild', memberGuildId);
        if (!alreadyLeads) {
          await Relationship.create('user', memberId, RELATIONSHIP_TYPES.LEADS, 'guild', memberGuildId, client);
        }
      } else if (member.role === ROLES.LEADER && role !== ROLES.LEADER) {
        await Relationship.delete('user', memberId, RELATIONSHIP_TYPES.LEADS, 'guild', memberGuildId, client);
      }
    });

    const updatedMember = await User.findById(memberId);
    if (!updatedMember) {
      return res.status(500).json({ error: 'Failed to retrieve updated member.' });
    }

    res.json({
      message: 'Member role updated successfully',
      member: updatedMember
    });
  } catch (error) {
    next(error);
  }
};

// Delete member
// Authorization is handled entirely by the authorize middleware and ABAC policies
const deleteMember = async (req, res, next) => {
  try {
    const memberId = parseInt(req.params.id, 10);
    if (isNaN(memberId)) {
      return res.status(400).json({ error: 'Invalid member ID.' });
    }

    // Check if member exists
    const member = await User.findById(memberId);
    if (!member) {
      return res.status(404).json({ error: 'Member not found.' });
    }

    const sameGuild = await ensureSameGuild(req.user.id, member.id);
    if (!sameGuild) {
      return res.status(403).json({ error: 'Access denied.' });
    }

    // Use transaction for atomic deletion
    await db.transaction(async (client) => {
      const targetGuildId = await getCurrentGuildId(member.id);
      if (targetGuildId) {
        await Relationship.delete('user', memberId, RELATIONSHIP_TYPES.MEMBER_OF, 'guild', targetGuildId, client);
        await Relationship.delete('user', memberId, RELATIONSHIP_TYPES.LEADS, 'guild', targetGuildId, client);
      }

      // Clean up ReBAC relationships
      await Relationship.deleteAllForSubject('user', memberId, client);

      // Delete member (profiles deleted automatically by CASCADE)
      const deleted = await User.delete(memberId, client);
      if (!deleted) {
        throw new Error('Failed to delete member');
      }
    });

    res.json({ message: 'Member deleted successfully' });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getAllMembers,
  getMemberById,
  updateMemberRole,
  deleteMember
};
