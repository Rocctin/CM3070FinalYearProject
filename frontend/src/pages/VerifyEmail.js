import React, { useEffect, useState, useRef, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../AuthContext';

const VerifyEmail = () => {
  const { verifyEmail } = useAuth();
  const [searchParams] = useSearchParams();
  const [status, setStatus] = useState('loading');
  const [message, setMessage] = useState('Verifying your email...');
  const hasVerifiedRef = useRef(false);

  // Memoize verifyEmail wrapper to prevent infinite loops
  const runVerification = useCallback(async (token) => {
    if (hasVerifiedRef.current) return;
    hasVerifiedRef.current = true;

    try {
      const response = await verifyEmail(token);
      setStatus('success');
      setMessage(response.message || 'Email verified successfully.');
    } catch (err) {
      setStatus('error');
      setMessage(err.response?.data?.error || 'Failed to verify email.');
    }
  }, [verifyEmail]);

  useEffect(() => {
    const token = searchParams.get('token');

    if (!token) {
      setStatus('error');
      setMessage('Verification token is missing.');
      return;
    }

    runVerification(token);
  }, [searchParams, runVerification]);

  return (
    <div className="auth-container">
      <div className="auth-card">
        <h2>Email Verification</h2>
        {status === 'loading' && <div className="loading">Verifying...</div>}
        {status === 'success' && <div className="success-message">{message}</div>}
        {status === 'error' && <div className="error-message">{message}</div>}

        <div className="auth-link" style={{ marginTop: '1rem' }}>
          <Link to="/login">Go to Login</Link>
        </div>
      </div>
    </div>
  );
};

export default VerifyEmail;
