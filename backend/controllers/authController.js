const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const db = require('../config/database');
const User = require('../models/user');
const Guild = require('../models/guild');
const Relationship = require('../models/relationship');
const Permission = require('../models/permission');
const { RELATIONSHIP_TYPES } = require('../config/constants');
const { sendVerificationEmail } = require('../services/emailService');

const MAX_EMAIL_RETRIES = 3;
const EMAIL_RETRY_DELAY_MS = 1000;

const getDefaultGuild = async () => {
  const defaultGuild = await Guild.findBySlug('default');
  if (!defaultGuild) {
    throw new Error('Default guild is not initialized. Run the database seed first.');
  }

  return defaultGuild;
};

const createEmailVerificationToken = () => {
  const plainToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(plainToken).digest('hex');
  const expiresAt = new Date(Date.now() + 1000 * 60 * 30); // 30 minutes

  return { plainToken, tokenHash, expiresAt };
};

const sendVerificationEmailWithRetry = async (user, plainToken, retries = MAX_EMAIL_RETRIES) => {
  const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
  const verificationUrl = `${frontendUrl}/verify-email?token=${plainToken}`;
  
  let lastError;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      await sendVerificationEmail({
        email: user.email,
        username: user.username,
        verificationUrl
      });
      return { success: true };
    } catch (error) {
      lastError = error;
      console.error(`Email send attempt ${attempt}/${retries} failed:`, error.message);
      if (attempt < retries) {
        await new Promise(resolve => setTimeout(resolve, EMAIL_RETRY_DELAY_MS * attempt));
      }
    }
  }
  
  return { success: false, error: lastError };
};

// Generic error message to prevent user enumeration
const GENERIC_REGISTRATION_ERROR = 'Registration failed. Please check your information and try again.';

// Register new user
const register = async (req, res, next) => {
  try {
    const { username, email, password } = req.body;

    // Basic validation (detailed validation handled by middleware)
    if (!username || !email || !password) {
      return res.status(400).json({ error: 'All fields are required.' });
    }

    // Use transaction to prevent race conditions
    const result = await db.transaction(async (client) => {
      // Atomic check for existing user
      const exists = await User.existsByUsernameOrEmail(username.trim(), email.trim().toLowerCase(), client);
      
      if (exists.usernameExists || exists.emailExists) {
        // Return generic error to prevent enumeration
        return { success: false, reason: 'exists' };
      }

      // Create user within transaction
      const userId = await User.create(
        username.trim(),
        email.trim().toLowerCase(),
        password,
        'member',
        { emailVerified: false, client }
      );

      // Set email verification token within transaction
      const { plainToken, tokenHash, expiresAt } = createEmailVerificationToken();
      await User.setEmailVerification(userId, tokenHash, expiresAt, client);

      // Create ReBAC relationship: user is member_of the default guild
      const defaultGuild = await getDefaultGuild();
      await Relationship.create('user', userId, RELATIONSHIP_TYPES.MEMBER_OF, 'guild', defaultGuild.id, client);

      return { 
        success: true, 
        userId, 
        username: username.trim(), 
        email: email.trim().toLowerCase(), 
        plainToken 
      };
    });

    if (!result.success) {
      // Generic error prevents enumeration of existing usernames/emails
      return res.status(400).json({ error: GENERIC_REGISTRATION_ERROR });
    }

    // Send verification email (outside transaction, with retry logic)
    const emailResult = await sendVerificationEmailWithRetry(
      { id: result.userId, username: result.username, email: result.email },
      result.plainToken
    );

    if (!emailResult.success) {
      console.error('Failed to send verification email after all retries:', emailResult.error?.message);
      // User is created but email failed - they can request a resend
    }

    res.status(201).json({
      message: 'Registration successful. Please check your email for a verification link.',
      ...(process.env.NODE_ENV === 'development' && { verificationToken: result.plainToken })
    });
  } catch (error) {
    // Handle unique constraint violations
    if (error.code === '23505') {
      return res.status(400).json({ error: GENERIC_REGISTRATION_ERROR });
    }
    next(error);
  }
};

// Login user
const login = async (req, res, next) => {
  try {
    const { username, password } = req.body;

    // Basic validation
    if (!username || !password) {
      return res.status(400).json({ error: 'Username or email and password are required.' });
    }

    // Determine if input is email or username
    const isEmail = username.includes('@');
    
    // Find user (with password for verification)
    const user = isEmail 
      ? await User.findByEmailWithPassword(username.toLowerCase())
      : await User.findByUsernameWithPassword(username);
      
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    // Verify password
    const isValidPassword = await User.verifyPassword(password, user.password);
    if (!isValidPassword) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    if (!user.email_verified) {
      return res.status(403).json({
        error: 'Please verify your email before logging in.',
        code: 'EMAIL_NOT_VERIFIED'
      });
    }

    // Get permissions for the user's role
    const permissions = await Permission.getPermissionNamesForRole(user.role);

    // Generate JWT token for fast client displayer
    const token = jwt.sign(
      { id: user.id, username: user.username, role: user.role, permissions },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      message: 'Login successful',
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role,
        permissions
      }
    });
  } catch (error) {
    next(error);
  }
};

const verifyEmail = async (req, res, next) => {
  try {
    const token = req.body.token || req.query.token;

    if (!token || typeof token !== 'string') {
      return res.status(400).json({ error: 'Verification token is required.' });
    }

    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const user = await User.findByVerificationToken(tokenHash);

    if (!user) {
      return res.status(400).json({ error: 'Verification link is invalid or has expired.' });
    }

    await User.markEmailVerified(user.id);

    res.json({ message: 'Email verified successfully. You can now log in.' });
  } catch (error) {
    next(error);
  }
};

const resendVerificationEmail = async (req, res, next) => {
  try {
    const { identifier } = req.body;

    if (!identifier || !identifier.trim()) {
      return res.status(400).json({ error: 'Username or email is required.' });
    }

    const normalizedIdentifier = identifier.trim();
    const user = normalizedIdentifier.includes('@')
      ? await User.findByEmail(normalizedIdentifier)
      : await User.findByUsername(normalizedIdentifier);

    if (!user || user.email_verified) {
      return res.json({
        message: 'If the account exists and is not verified, a new verification email has been sent.'
      });
    }

    const { plainToken, tokenHash, expiresAt } = createEmailVerificationToken();
    await User.setEmailVerification(user.id, tokenHash, expiresAt);
    await sendVerificationEmailWithRetry(user, plainToken);

    res.json({
      message: 'If the account exists and is not verified, a new verification email has been sent.',
      ...(process.env.NODE_ENV === 'development' && { verificationToken: plainToken })
    });
  } catch (error) {
    next(error);
  }
};

// Get current user
const getCurrentUser = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    // MORE PERMISSIONS WOOHOO
    const permissions = await Permission.getPermissionNamesForRole(user.role);

    res.json({
      user: { ...user, permissions }
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  register,
  login,
  verifyEmail,
  resendVerificationEmail,
  getCurrentUser
};
