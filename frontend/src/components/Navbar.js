import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../AuthContext';

const Navbar = () => {
  const { user, logout, isAuthenticated } = useAuth();

  return (
    <div className="navbar">
      <div className="navbar-content">
        <Link to="/" style={{ textDecoration: 'none' }}>
          <h1>Guild Management</h1>
        </Link>
        {isAuthenticated ? (
          <nav>
            <Link to="/dashboard">Dashboard</Link>
            <Link to="/guilds">Guilds</Link>
            <Link to="/profiles">Profiles</Link>
            <Link to="/members">Members</Link>
            <span className="user-info">
              {user.username} ({user.role})
            </span>
            <button onClick={logout}>Logout</button>
          </nav>
        ) : (
          <nav>
            <Link to="/">Home</Link>
            <Link to="/login">Login</Link>
            <Link to="/register">Register</Link>
          </nav>
        )}
      </div>
    </div>
  );
};

export default Navbar;
