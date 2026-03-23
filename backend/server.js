const express = require('express');
const cors = require('cors');
require('dotenv').config();

const db = require('./config/database');
const logger = require('./middleware/logger');
const errorHandler = require('./middleware/errorHandler');
const { generalLimiter } = require('./middleware/rateLimit');

// Import routes
const authRoutes = require('./routes/auth');
const guildRoutes = require('./routes/guilds');
const profileRoutes = require('./routes/profiles');
const memberRoutes = require('./routes/members');
const gameRoutes = require('./routes/games');

const app = express();
let serverInstance = null;

// Validate required environment variables
const validateEnv = () => {
  // Skip validation in test environment
  if (process.env.NODE_ENV === 'test') {
    return parseInt(process.env.PORT || '5000', 10);
  }
  
  const required = ['JWT_SECRET', 'DATABASE_URL'];
  const missing = required.filter(key => !process.env[key]);
  
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }
  
  if (process.env.JWT_SECRET.length < 32) {
    console.warn('[SECURITY] JWT_SECRET should be at least 32 characters for production');
  }
  
  const port = parseInt(process.env.PORT || '5000', 10);
  if (isNaN(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be a valid number between 1 and 65535');
  }
  
  return port;
};

const PORT = validateEnv();

// Security headers middleware (lightweight helmet alternative)
const securityHeaders = (req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
};

// CORS configuration
const corsOptions = {
  origin: process.env.CORS_ORIGIN 
    ? process.env.CORS_ORIGIN.split(',').map(o => o.trim())
    : ['http://localhost:3000'],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
};

// Trust proxy for rate limiting behind reverse proxy
if (process.env.TRUST_PROXY === 'true') {
  app.set('trust proxy', 1);
}

// Middleware (order matters)
app.use(securityHeaders);
app.use(cors(corsOptions));
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true, limit: '10kb' }));
app.use(generalLimiter);
app.use(logger);

// Routes
app.get('/', (req, res) => {
  res.json({
    message: 'Guild Management Identity Profile API',
    version: '2.0.0',
    authorization: 'Hybrid RBAC-ABAC-ReBAC',
    endpoints: {
      auth: '/api/auth',
      guilds: '/api/guilds',
      profiles: '/api/profiles',
      members: '/api/members'
    }
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/guilds', guildRoutes);
app.use('/api/profiles', profileRoutes);
app.use('/api/members', memberRoutes);
app.use('/api/games', gameRoutes);

// Error handler (must be last)
app.use(errorHandler);

// Initialize database and start server
const startServer = async () => {
  try {
    await db.initialize();
    console.log('Database initialized successfully');

    serverInstance = app.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
      console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
    });

    return serverInstance;
  } catch (error) {
    console.error('Failed to start server:', error.message);
    process.exit(1);
  }
};

if (require.main === module) {
  startServer();

  // Shutdown handler
  const shutDown = async (signal) => {
    console.log(`\n${signal} received. Shutting down`);
    
    if (serverInstance) {
      // Stop accepting new connections
      serverInstance.close(() => {
        console.log('HTTP server closed');
      });
      
      // Force close after 30 seconds
      const forceShutdownTimer = setTimeout(() => {
        console.error('Forcing shutdown after timeout');
        process.exit(1);
      }, 30000);
      
      forceShutdownTimer.unref();
    }
    
    try {
      await db.close();
      console.log('Database connections closed');
    } catch (err) {
      console.error('Error closing database:', err.message);
    }
    
    process.exit(0);
  };

  process.on('SIGINT', () => shutDown('SIGINT'));
  process.on('SIGTERM', () => shutDown('SIGTERM'));
}

module.exports = app; // exported for supertest in tests
