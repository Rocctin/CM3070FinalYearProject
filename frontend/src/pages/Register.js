import React, { useState, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../AuthContext';

const PASSWORD_MIN_LENGTH = 8;
const USERNAME_MIN_LENGTH = 3;
const USERNAME_MAX_LENGTH = 20;
const USERNAME_PATTERN = /^[a-zA-Z0-9_]+$/;

const validateUsername = (username) => {
  const errors = [];
  const trimmed = username.trim();
  
  if (!trimmed) {
    errors.push('Username is required');
  } else {
    if (trimmed.length < USERNAME_MIN_LENGTH) {
      errors.push(`Username must be at least ${USERNAME_MIN_LENGTH} characters`);
    }
    if (trimmed.length > USERNAME_MAX_LENGTH) {
      errors.push(`Username must be at most ${USERNAME_MAX_LENGTH} characters`);
    }
    if (!USERNAME_PATTERN.test(trimmed)) {
      errors.push('Username can only contain letters, numbers, and underscores');
    }
  }
  
  return errors;
};

const validateEmail = (email) => {
  const errors = [];
  const trimmed = email.trim();
  
  if (!trimmed) {
    errors.push('Email is required');
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    errors.push('Please enter a valid email address');
  }
  
  return errors;
};

const validatePassword = (password) => {
  const errors = [];
  
  if (!password) {
    errors.push('Password is required');
  } else {
    if (password.length < PASSWORD_MIN_LENGTH) {
      errors.push(`Password must be at least ${PASSWORD_MIN_LENGTH} characters`);
    }
    if (!/[A-Z]/.test(password)) {
      errors.push('Password must contain at least one uppercase letter');
    }
    if (!/[a-z]/.test(password)) {
      errors.push('Password must contain at least one lowercase letter');
    }
    if (!/[0-9]/.test(password)) {
      errors.push('Password must contain at least one number');
    }
  }
  
  return errors;
};

const getPasswordStrength = (password) => {
  if (!password) return { level: 0, label: '' };
  
  let score = 0;
  if (password.length >= PASSWORD_MIN_LENGTH) score++;
  if (password.length >= 12) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[a-z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;
  
  if (score <= 2) return { level: 1, label: 'Weak', color: '#ef4444' };
  if (score <= 4) return { level: 2, label: 'Medium', color: '#f59e0b' };
  return { level: 3, label: 'Strong', color: '#22c55e' };
};

const Register = () => {
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [touched, setTouched] = useState({});
  
  const { register } = useAuth();
  const navigate = useNavigate();

  const passwordStrength = getPasswordStrength(password);

  const validateField = useCallback((field, value) => {
    switch (field) {
      case 'username':
        return validateUsername(value);
      case 'email':
        return validateEmail(value);
      case 'password':
        return validatePassword(value);
      case 'confirmPassword':
        if (!value) return ['Please confirm your password'];
        if (value !== password) return ['Passwords do not match'];
        return [];
      default:
        return [];
    }
  }, [password]);

  const handleBlur = (field) => {
    setTouched(prev => ({ ...prev, [field]: true }));
    const value = { username, email, password, confirmPassword }[field];
    const errors = validateField(field, value);
    setFieldErrors(prev => ({ ...prev, [field]: errors }));
  };

  const handleChange = (field, value, setter) => {
    setter(value);
    if (touched[field]) {
      const errors = validateField(field, value);
      setFieldErrors(prev => ({ ...prev, [field]: errors }));
    }
    // Re-validate confirmPassword when password changes
    if (field === 'password' && touched.confirmPassword) {
      const confirmErrors = confirmPassword && value !== confirmPassword 
        ? ['Passwords do not match'] 
        : [];
      setFieldErrors(prev => ({ ...prev, confirmPassword: confirmErrors }));
    }
  };

  const validateAllFields = () => {
    const allErrors = {
      username: validateUsername(username),
      email: validateEmail(email),
      password: validatePassword(password),
      confirmPassword: confirmPassword !== password ? ['Passwords do not match'] : []
    };
    
    setFieldErrors(allErrors);
    setTouched({ username: true, email: true, password: true, confirmPassword: true });
    
    return Object.values(allErrors).every(errors => errors.length === 0);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSuccess('');
    setError('');

    if (!validateAllFields()) {
      setError('Please fix the errors above');
      return;
    }

    setLoading(true);

    try {
      await register(username.trim(), email.trim().toLowerCase(), password);
      setSuccess('Registration successful. Please check your email for a verification link.');
      navigate('/login', {
        state: {
          emailVerificationMessage: 'Registration successful. Please verify your email before logging in.',
          identifier: email.trim().toLowerCase()
        }
      });
    } catch (err) {
      if (!err.response) {
        setError('Network error. Please check your connection and try again.');
      } else if (err.response.status === 429) {
        setError('Too many attempts. Please try again later.');
      } else if (err.response?.data?.details) {
        setError(err.response.data.details.join('. '));
      } else {
        setError(err.response?.data?.error || 'Registration failed. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const renderFieldError = (field) => {
    if (!touched[field] || !fieldErrors[field]?.length) return null;
    return (
      <div className="field-error" style={{ color: '#ef4444', fontSize: '0.875rem', marginTop: '0.25rem' }}>
        {fieldErrors[field][0]}
      </div>
    );
  };

  return (
    <div className="auth-container">
      <div className="auth-card">
        <h2>Join the Guild</h2>
        
        {error && <div className="error-message">{error}</div>}
        {success && <div className="success-message">{success}</div>}
        
        <form onSubmit={handleSubmit} noValidate>
          <div className="form-group">
            <label>Username</label>
            <input
              type="text"
              value={username}
              onChange={(e) => handleChange('username', e.target.value, setUsername)}
              onBlur={() => handleBlur('username')}
              required
              autoFocus
              autoComplete="username"
              maxLength={USERNAME_MAX_LENGTH}
              className={touched.username && fieldErrors.username?.length ? 'input-error' : ''}
            />
            {renderFieldError('username')}
            <small style={{ color: '#6b7280', fontSize: '0.75rem' }}>
              {USERNAME_MIN_LENGTH}-{USERNAME_MAX_LENGTH} characters, letters, numbers, and underscores only
            </small>
          </div>
          
          <div className="form-group">
            <label>Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => handleChange('email', e.target.value, setEmail)}
              onBlur={() => handleBlur('email')}
              required
              autoComplete="email"
              className={touched.email && fieldErrors.email?.length ? 'input-error' : ''}
            />
            {renderFieldError('email')}
          </div>
          
          <div className="form-group">
            <label>Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => handleChange('password', e.target.value, setPassword)}
              onBlur={() => handleBlur('password')}
              required
              autoComplete="new-password"
              className={touched.password && fieldErrors.password?.length ? 'input-error' : ''}
            />
            {renderFieldError('password')}
            {password && (
              <div style={{ marginTop: '0.5rem' }}>
                <div style={{ display: 'flex', gap: '0.25rem', marginBottom: '0.25rem' }}>
                  {[1, 2, 3].map(level => (
                    <div
                      key={level}
                      style={{
                        height: '4px',
                        flex: 1,
                        borderRadius: '2px',
                        backgroundColor: level <= passwordStrength.level ? passwordStrength.color : '#e5e7eb'
                      }}
                    />
                  ))}
                </div>
                <small style={{ color: passwordStrength.color, fontSize: '0.75rem' }}>
                  {passwordStrength.label}
                </small>
              </div>
            )}
          </div>
          
          <div className="form-group">
            <label>Confirm Password</label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => handleChange('confirmPassword', e.target.value, setConfirmPassword)}
              onBlur={() => handleBlur('confirmPassword')}
              required
              autoComplete="new-password"
              className={touched.confirmPassword && fieldErrors.confirmPassword?.length ? 'input-error' : ''}
            />
            {renderFieldError('confirmPassword')}
          </div>
          
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? 'Registering...' : 'Register'}
          </button>
        </form>
        
        <div className="auth-link">
          Already have an account? <Link to="/login">Login</Link>
        </div>
      </div>
    </div>
  );
};

export default Register;
