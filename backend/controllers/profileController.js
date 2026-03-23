const Profile = require('../models/profile');
const Relationship = require('../models/relationship');
const db = require('../config/database');
const { RELATIONSHIP_TYPES } = require('../config/constants');

// Get all profiles
const getAllProfiles = async (req, res, next) => {
  try {
    const currentGuild = await Relationship.findCurrentGuild(req.user.id);
    if (!currentGuild) {
      return res.json({ profiles: [] });
    }

    const memberIds = await Relationship.getGuildMemberIds(currentGuild.object_id);
    const profiles = await Profile.findByUserIds(memberIds);
    res.json({ profiles });
  } catch (error) {
    next(error);
  }
};

// Get profile by ID
const getProfileById = async (req, res, next) => {
  try {
    const profile = await Profile.findById(req.params.id);
    if (!profile) {
      return res.status(404).json({ error: 'Profile not found.' });
    }

    if (profile.user_id !== req.user.id) {
      const [requestGuild, ownerGuild] = await Promise.all([
        Relationship.findCurrentGuild(req.user.id),
        Relationship.findCurrentGuild(profile.user_id)
      ]);

      if (!requestGuild || !ownerGuild || requestGuild.object_id !== ownerGuild.object_id) {
        return res.status(403).json({ error: 'Access denied.' });
      }
    }

    res.json({ profile });
  } catch (error) {
    next(error);
  }
};

// Get current user's profiles
const getMyProfiles = async (req, res, next) => {
  try {
    const profiles = await Profile.findByUserId(req.user.id);
    res.json({ profiles });
  } catch (error) {
    next(error);
  }
};

// Create profile
const createProfile = async (req, res, next) => {
  try {
    const {
      game_id,
      display_name,
      notes
    } = req.body;

    // Basic validation
    if (!game_id || !display_name) {
      return res.status(400).json({
        error: 'Game ID and display name are required.'
      });
    }

    // Check if user already has a profile for this game
    const hasProfile = await Profile.userHasProfileForGame(req.user.id, game_id);
    if (hasProfile) {
      return res.status(400).json({
        error: 'You already have a profile for this game.'
      });
    }

    // Create profile
    const profileId = await Profile.create({
      user_id: req.user.id,
      game_id,
      display_name,
      notes
    });

    // Create ReBAC relationship: user owns this profile
    await Relationship.create(
      'user', req.user.id, RELATIONSHIP_TYPES.OWNS, 'profile', profileId
    );

    const profile = await Profile.findById(profileId);
    res.status(201).json({
      message: 'Profile created successfully',
      profile
    });
  } catch (error) {
    next(error);
  }
};

// Update profile
// Authorization is handled by the authorize middleware (RBAC + ABAC + ReBAC)
const updateProfile = async (req, res, next) => {
  try {
    const profileId = req.params.id;
    const profile = await Profile.findById(profileId);

    if (!profile) {
      return res.status(404).json({ error: 'Profile not found.' });
    }

    const { display_name, notes } = req.body;

    // Update profile
    const updated = await Profile.update(profileId, {
      display_name: display_name || profile.display_name,
      notes: notes !== undefined ? notes : profile.notes
    });

    if (!updated) {
      return res.status(500).json({ error: 'Failed to update profile.' });
    }

    const updatedProfile = await Profile.findById(profileId);
    res.json({
      message: 'Profile updated successfully',
      profile: updatedProfile
    });
  } catch (error) {
    next(error);
  }
};

// Delete profile
// Authorization is handled by the authorize middleware (RBAC + ABAC + ReBAC)
const deleteProfile = async (req, res, next) => {
  try {
    const profileId = parseInt(req.params.id, 10);
    if (isNaN(profileId)) {
      return res.status(400).json({ error: 'Invalid profile ID.' });
    }

    const profile = await Profile.findById(profileId);
    if (!profile) {
      return res.status(404).json({ error: 'Profile not found.' });
    }

    // Use transaction for atomic deletion
    await db.transaction(async (client) => {
      // Clean up ReBAC relationships for this profile
      await Relationship.deleteAllForObject('profile', profileId, client);

      const deleted = await Profile.delete(profileId, client);
      if (!deleted) {
        throw new Error('Failed to delete profile');
      }
    });

    res.json({ message: 'Profile deleted successfully' });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getAllProfiles,
  getProfileById,
  getMyProfiles,
  createProfile,
  updateProfile,
  deleteProfile
};
