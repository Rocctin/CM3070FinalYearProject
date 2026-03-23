import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';
import { useAuth } from '../AuthContext';

const Guilds = () => {
  const navigate = useNavigate();
  const { user, refreshUser } = useAuth();
  const [guilds, setGuilds] = useState([]);
  const [currentGuild, setCurrentGuild] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [formData, setFormData] = useState({
    name: '',
    slug: '',
    description: ''
  });
  const canCreateGuild = !!(user?.permissions?.includes('guild:create') || user?.role === 'leader');

  const fetchData = useCallback(async () => {
    try {
      const [guildsRes, currentGuildRes] = await Promise.all([
        api.get('/guilds'),
        api.get('/guilds/me')
      ]);
      setGuilds(guildsRes.data.guilds || []);
      setCurrentGuild(currentGuildRes.data.guild || null);
    } catch (err) {
      setError('Failed to load guilds.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleJoinGuild = async (guildId) => {
    setSubmitting(true);
    setError('');
    setSuccess('');

    try {
      await api.post(`/guilds/${guildId}/join`);
      await refreshUser();
      setSuccess('Guild joined successfully.');
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to join guild.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateGuild = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    setSuccess('');

    try {
      await api.post('/guilds', {
        name: formData.name.trim(),
        slug: formData.slug.trim(),
        description: formData.description.trim()
      });
      await refreshUser();
      setFormData({ name: '', slug: '', description: '' });
      setSuccess('Guild created successfully.');
      await fetchData();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create guild.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="loading">Loading...</div>;
  }

  return (
    <div className="container">
      <div className="card">
        <h2>Guild Directory</h2>
        {error && <div className="error-message">{error}</div>}
        {success && <div className="success-message">{success}</div>}

        {currentGuild ? (
          <p style={{ marginBottom: '1rem' }}>
            You are currently in <strong>{currentGuild.name}</strong>. Leave that guild from the dashboard before joining another.
          </p>
        ) : (
          <p style={{ marginBottom: '1rem' }}>
            You are currently guildless. Join an existing guild below.
          </p>
        )}

        {guilds.length === 0 ? (
          <div className="empty-state">
            <h3>No guilds found</h3>
            <p>Create one or seed the default guild first.</p>
          </div>
        ) : (
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Description</th>
                  <th>Members</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {guilds.map((guild) => (
                  <tr key={guild.id}>
                    <td>{guild.name}</td>
                    <td>{guild.description || '-'}</td>
                    <td>{guild.member_count ?? 0}</td>
                    <td>
                      <button
                        className="btn btn-primary btn-small"
                        disabled={submitting || !!currentGuild}
                        onClick={() => handleJoinGuild(guild.id)}
                        title={currentGuild ? 'Leave your current guild first.' : 'Join this guild'}
                      >
                        Join Guild
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {canCreateGuild && !currentGuild && (
        <div className="card">
          <h2>Create Guild</h2>
          <form onSubmit={handleCreateGuild}>
            <div className="form-group">
              <label>Guild Name *</label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                required
              />
            </div>

            <div className="form-group">
              <label>Slug (optional)</label>
              <input
                type="text"
                value={formData.slug}
                onChange={(e) => setFormData({ ...formData, slug: e.target.value })}
                placeholder="my-guild"
              />
            </div>

            <div className="form-group">
              <label>Description</label>
              <textarea
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="What is this guild about?"
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={submitting}>
              Create Guild
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

export default Guilds;
