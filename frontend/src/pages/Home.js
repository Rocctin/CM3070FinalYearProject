import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext';

const Home = () => {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  // If already logged in, redirect to dashboard
  React.useEffect(() => {
    if (isAuthenticated) {
      navigate('/dashboard');
    }
  }, [isAuthenticated, navigate]);

  return (
    <div style={{ 
      minHeight: '80vh', 
      display: 'flex', 
      alignItems: 'center', 
      justifyContent: 'center',
      textAlign: 'center',
      padding: '2rem'
    }}>
      <div style={{ maxWidth: '800px' }}>
        <h1 style={{ 
          fontSize: '3rem', 
          color: 'white', 
          marginBottom: '1rem',
          textShadow: '2px 2px 4px rgba(0,0,0,0.3)'
        }}>
          GamerZ Guild Alliance
        </h1>
        
        <p style={{ 
          fontSize: '1.5rem', 
          color: 'white', 
          marginBottom: '2rem',
          textShadow: '1px 1px 2px rgba(0,0,0,0.3)'
        }}>
          Manage profiles across multiple games in one guild platform
        </p>

        <div style={{ 
          background: 'rgba(255, 255, 255, 0.95)',
          borderRadius: '8px',
          padding: '2rem',
          marginBottom: '2rem',
          boxShadow: '0 8px 16px rgba(0,0,0,0.2)'
        }}>
          <h2 style={{ color: '#667eea', marginBottom: '1.5rem' }}>
            Features
          </h2>
          
          <div style={{ 
            display: 'grid', 
            gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))',
            gap: '1.5rem',
            textAlign: 'left'
          }}>
            <div>
              <h3 style={{ color: '#333', marginBottom: '0.5rem' }}>Multi-Game Profiles</h3>
              <p style={{ color: '#666' }}>Create and manage identity profiles for different games from one account</p>
            </div>
            
            <div>
              <h3 style={{ color: '#333', marginBottom: '0.5rem' }}>Member Management</h3>
              <p style={{ color: '#666' }}>View all guild members and their game identities in one place</p>
            </div>
            
            <div>
              <h3 style={{ color: '#333', marginBottom: '0.5rem' }}>Custom Games!</h3>
              <p style={{ color: '#666' }}>Idea for your own custom game? insert it here! </p>
            </div>
            
            <div>
              <h3 style={{ color: '#333', marginBottom: '0.5rem' }}>Leader only Roles</h3>
              <p style={{ color: '#666' }}>Leaders can register custom games for their own guild or even kick members out!</p>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center' }}>
          <Link to="/login">
            <button className="btn btn-primary" style={{ 
              fontSize: '1.2rem',
              padding: '1rem 2rem'
            }}>
              Login
            </button>
          </Link>
          
          <Link to="/register">
            <button className="btn btn-secondary" style={{ 
              fontSize: '1.2rem',
              padding: '1rem 2rem'
            }}>
              Register
            </button>
          </Link>
        </div>

        <p style={{ 
          marginTop: '2rem', 
          color: 'white',
          fontSize: '0.9rem',
          textShadow: '1px 1px 2px rgba(0,0,0,0.3)'
        }}>
          Manage profiles • Add games • Govern members
        </p>
      </div>
    </div>
  );
};

export default Home;
