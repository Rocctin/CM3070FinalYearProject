const { body, validationResult } = require('express-validator');

const PASSWORD_MIN_LENGTH = 8;
const USERNAME_MIN_LENGTH = 3;
const USERNAME_MAX_LENGTH = 20;

const passwordRequirements = {
  minLength: PASSWORD_MIN_LENGTH,
  hasUppercase: /[A-Z]/,
  hasLowercase: /[a-z]/,
  hasNumber: /[0-9]/
};

const usernamePattern = /^[a-zA-Z0-9_]+$/;

const validatePassword = (password) => {
  const errors = [];
  
  if (password.length < passwordRequirements.minLength) {
    errors.push(`Password must be at least ${passwordRequirements.minLength} characters`);
  }
  if (!passwordRequirements.hasUppercase.test(password)) {
    errors.push('Password must contain at least one uppercase letter');
  }
  if (!passwordRequirements.hasLowercase.test(password)) {
    errors.push('Password must contain at least one lowercase letter');
  }
  if (!passwordRequirements.hasNumber.test(password)) {
    errors.push('Password must contain at least one number');
  }
  
  return errors;
};

const validateUsername = (username) => {
  const errors = [];
  
  if (username.length < USERNAME_MIN_LENGTH) {
    errors.push(`Username must be at least ${USERNAME_MIN_LENGTH} characters`);
  }
  if (username.length > USERNAME_MAX_LENGTH) {
    errors.push(`Username must be at most ${USERNAME_MAX_LENGTH} characters`);
  }
  if (!usernamePattern.test(username)) {
    errors.push('Username can only contain letters, numbers, and underscores');
  }
  
  return errors;
};

const registrationValidation = [
  body('username')
    .trim()
    .notEmpty().withMessage('Username is required')
    .isLength({ min: USERNAME_MIN_LENGTH, max: USERNAME_MAX_LENGTH })
    .withMessage(`Username must be between ${USERNAME_MIN_LENGTH} and ${USERNAME_MAX_LENGTH} characters`)
    .matches(usernamePattern)
    .withMessage('Username can only contain letters, numbers, and underscores'),
  
  body('email')
    .trim()
    .notEmpty().withMessage('Email is required')
    .isEmail().withMessage('Please provide a valid email address')
    .normalizeEmail({ gmail_remove_dots: false }),
  
  body('password')
    .notEmpty().withMessage('Password is required')
    .isLength({ min: PASSWORD_MIN_LENGTH })
    .withMessage(`Password must be at least ${PASSWORD_MIN_LENGTH} characters`)
    .matches(/[A-Z]/).withMessage('Password must contain at least one uppercase letter')
    .matches(/[a-z]/).withMessage('Password must contain at least one lowercase letter')
    .matches(/[0-9]/).withMessage('Password must contain at least one number')
];

const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  
  if (!errors.isEmpty()) {
    const errorMessages = errors.array().map(err => err.msg);
    return res.status(400).json({
      error: 'Validation failed',
      details: errorMessages
    });
  }
  
  next();
};

module.exports = {
  registrationValidation,
  handleValidationErrors,
  validatePassword,
  validateUsername,
  passwordRequirements,
  PASSWORD_MIN_LENGTH,
  USERNAME_MIN_LENGTH,
  USERNAME_MAX_LENGTH
};
