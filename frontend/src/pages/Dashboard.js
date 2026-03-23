import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import api from '../api';

const Dashboard = () => {
  const navigate = useNavigate();
  const { user, refreshUser } = useAuth();
  const [profiles, setProfiles] = useState([]);
  const [members, setMembers] = useState([]);
  const [currentGuild, setCurrentGuild] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchData = useCallback(async () => {
    try {
      const [profilesRes, membersRes, guildRes] = await Promise.all([
        api.get('/profiles/me').catch(() => ({ data: { profiles: [] } })),
        api.get('/members'),
        api.get('/guilds/me')
      ]);

      setProfiles(profilesRes.data.profiles || []);
      setMembers(membersRes.data.members);
      setCurrentGuild(guildRes.data.guild || null);
    } catch (error) {
      console.error('Error fetching data:', error);
      setError('Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleLeaveGuild = async () => {
    if (!currentGuild) {
      return;
    }

    const confirmed = window.confirm(`Leave ${currentGuild.name}? Your role will reset to member.`);
    if (!confirmed) {
      return;
    }

    try {
      await api.post(`/guilds/${currentGuild.id}/leave`);
      await refreshUser();
      setCurrentGuild(null);
      setMembers([]);
      navigate('/guilds');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to leave guild.');
    }
  };

  if (loading) {
    return <div className="loading">Loading...</div>;
  }

  return (
    <div className="container">
      <div className="card">
        <h2>Welcome, {user.username}!</h2>
        <p>Role: <span className={`role-badge role-${user.role}`}>{user.role}</span></p>
        {error && <div className="error-message">{error}</div>}
      </div>

      <div className="card">
        <h2>Guild Status</h2>
        {currentGuild ? (
          <div>
            <p><strong>Current Guild:</strong> {currentGuild.name}</p>
            <p>{currentGuild.description || 'No description provided.'}</p>
            <div className="btn-group">
              <Link to="/guilds">
                <button className="btn btn-secondary">Browse Guilds</button>
              </Link>
              <button className="btn btn-danger" onClick={handleLeaveGuild}>
                Leave Guild
              </button>
            </div>
          </div>
        ) : (
          <div>
            <p>You are not currently in a guild.</p>
            <Link to="/guilds">
              <button className="btn btn-primary">Browse Guilds</button>
            </Link>
          </div>
        )}
      </div>

      <div className="card">
        <h2>Your Identity Profiles</h2>
        {profiles.length > 0 ? (
          <div>
            <p><strong>Total Profiles:</strong> {profiles.length}</p>
            <p><strong>Recent Profiles:</strong></p>
            <ul style={{ marginLeft: '1.25rem', marginBottom: '1rem' }}>
              {profiles.slice(0, 3).map((profile) => (
                <li key={profile.id}>{profile.display_name}</li>
              ))}
            </ul>
            <Link to="/profiles">
              <button className="btn btn-primary">Manage Profiles</button>
            </Link>
          </div>
        ) : (
          <div>
            <p>You have not created any identity profile yet.</p>
            <Link to="/profiles">
              <button className="btn btn-primary">Create Profile</button>
            </Link>
          </div>
        )}
      </div>

      <div className="card">
        <h2>Guild Overview</h2>
        <p>Total Members: {members.length}</p>
        <p>Total Profiles: {members.reduce((sum, member) => sum + (member.profiles?.length || 0), 0)}</p>
        <p>Leaders: {members.filter(m => m.role === 'leader').length}</p>
        <p>Officers: {members.filter(m => m.role === 'officer').length}</p>
        <p>Members: {members.filter(m => m.role === 'member').length}</p>
        {currentGuild ? (
          <Link to="/members">
            <button className="btn btn-secondary">View All Members</button>
          </Link>
        ) : (
          <p>Join a guild to see member activity.</p>
        )}
      </div>
    </div>
  );
};

export default Dashboard;
