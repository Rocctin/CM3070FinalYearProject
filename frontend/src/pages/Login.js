import React, { useState } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { useAuth } from '../AuthContext';

const Login = () => {
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [identifier, setIdentifier] = useState(location.state?.identifier || '');
  const [error, setError] = useState('');
  const [info, setInfo] = useState(location.state?.emailVerificationMessage || '');
  const [showResend, setShowResend] = useState(false);
  const [loading, setLoading] = useState(false);
  
  const { login, resendVerification } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setShowResend(false);
    setLoading(true);

    try {
      // Backend expects 'username' field, but accepts email or username
      await login(email, password);
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.error || 'Login failed. Please try again.');
      if (err.response?.data?.code === 'EMAIL_NOT_VERIFIED') {
        setShowResend(true);
        if (!identifier) {
          setIdentifier(email);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setError('');
    setInfo('');

    if (!identifier.trim()) {
      setError('Enter your username or email to resend verification.');
      return;
    }

    try {
      const response = await resendVerification(identifier);
      setInfo(response.message || 'Verification email sent.');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to resend verification email.');
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-card">
        <h2>Login to Guild</h2>
        
        {error && <div className="error-message">{error}</div>}
        {info && <div className="success-message">{info}</div>}
        
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>Email or Username</label>
            <input
              type="text"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoFocus
              autoComplete="username"
              placeholder="Enter your email or username"
            />
          </div>
          
          <div className="form-group">
            <label>Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? 'Logging in...' : 'Login'}
          </button>
        </form>
        
        <div className="auth-link">
          Don't have an account? <Link to="/register">Register</Link>
        </div>

        {showResend && (
          <div style={{ marginTop: '1rem', textAlign: 'left' }}>
            <h4>Resend verification email</h4>
            <div className="form-group">
              <label>Username or Email</label>
              <input
                type="text"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
              />
            </div>
            <button type="button" className="btn btn-secondary" onClick={handleResend}>
              Resend Verification Email
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default Login;
