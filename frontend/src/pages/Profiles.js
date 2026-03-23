import React, { useCallback, useEffect, useState } from 'react';
import api from '../api';
import { useAuth } from '../AuthContext';

// Escape HTML to prevent XSS
const escapeHtml = (text) => {
  if (typeof text !== 'string') return text;
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
};

const Profiles = () => {
  const { isLeader } = useAuth();
  const [profiles, setProfiles] = useState([]);
  const [myProfiles, setMyProfiles] = useState([]);
  const [games, setGames] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingProfile, setEditingProfile] = useState(null);
  const [formData, setFormData] = useState({
    game_id: '',
    display_name: '',
    notes: ''
  });
  const [customGameData, setCustomGameData] = useState({
    name: '',
    slug: '',
    icon: ''
  });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const fetchData = useCallback(async () => {
    try {
      const [allProfilesRes, myProfilesRes, gamesRes] = await Promise.all([
        api.get('/profiles'),
        api.get('/profiles/me').catch(() => ({ data: { profiles: [] } })),
        api.get('/games')
      ]);

      setProfiles(allProfilesRes.data.profiles);
      setMyProfiles(myProfilesRes.data.profiles || []);
      setGames(gamesRes.data.games || []);

      if ((gamesRes.data.games || []).length > 0) {
        setFormData((previousForm) => ({
          ...previousForm,
          game_id: previousForm.game_id || String(gamesRes.data.games[0].id)
        }));
      }
    } catch (error) {
      setError('Failed to load profiles and games.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const openCreateForm = () => {
    setEditingProfile(null);
    setFormData({
      game_id: games[0] ? String(games[0].id) : '',
      display_name: '',
      notes: ''
    });
    setShowForm(true);
    setError('');
    setSuccess('');
  };

  const openEditForm = (profile) => {
    setEditingProfile(profile);
    setFormData({
      game_id: String(profile.game_id),
      display_name: profile.display_name,
      notes: profile.notes || ''
    });
    setShowForm(true);
    setError('');
    setSuccess('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setActionLoading(true);

    try {
      const payload = {
        game_id: parseInt(formData.game_id),
        display_name: formData.display_name.trim(),
        notes: formData.notes
      };

      if (editingProfile) {
        await api.put(`/profiles/${editingProfile.id}`, payload);
        setSuccess('Profile updated successfully!');
      } else {
        await api.post('/profiles', payload);
        setSuccess('Profile created successfully!');
      }
      setEditingProfile(null);
      setShowForm(false);
      await fetchData();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save profile');
    } finally {
      setActionLoading(false);
    }
  };

  const handleDelete = async (profile) => {
    const safeName = escapeHtml(profile.display_name);
    if (!window.confirm(`Are you sure you want to delete "${safeName}"?`)) return;

    setActionLoading(true);
    try {
      await api.delete(`/profiles/${profile.id}`);
      setSuccess('Profile deleted successfully!');
      setEditingProfile(null);
      setShowForm(false);
      await fetchData();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to delete profile');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCreateCustomGame = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setActionLoading(true);

    try {
      await api.post('/games', {
        name: customGameData.name,
        slug: customGameData.slug,
        icon: customGameData.icon
      });

      setCustomGameData({ name: '', slug: '', icon: '' });
      setSuccess('Custom game created successfully!');
      await fetchData();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create custom game');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return <div className="loading">Loading...</div>;
  }

  return (
    <div className="container">
      <div className="card">
        <h2>Your Identity Profiles</h2>
        
        {error && <div className="error-message">{error}</div>}
        {success && <div className="success-message">{success}</div>}

        {!showForm && myProfiles.length > 0 && (
          <div>
            <p style={{ marginBottom: '1rem' }}>You have {myProfiles.length} profile(s).</p>
            <div className="table-container" style={{ marginBottom: '1rem' }}>
              <table>
                <thead>
                  <tr>
                    <th>Display Name</th>
                    <th>Game ID</th>
                    <th>Notes</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {myProfiles.map(profile => (
                    <tr key={profile.id}>
                      <td>{escapeHtml(profile.display_name)}</td>
                      <td>{profile.game_id}</td>
                      <td>{escapeHtml(profile.notes) || '-'}</td>
                      <td>
                        <div className="btn-group" style={{ marginTop: 0 }}>
                          <button 
                            className="btn btn-primary btn-small" 
                            onClick={() => openEditForm(profile)}
                            disabled={actionLoading}
                          >
                            Edit
                          </button>
                          <button 
                            className="btn btn-danger btn-small" 
                            onClick={() => handleDelete(profile)}
                            disabled={actionLoading}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="btn-group">
              <button className="btn btn-primary" onClick={openCreateForm}>
                Add Another Profile
              </button>
            </div>
          </div>
        )}

        {!showForm && myProfiles.length === 0 && (
          <div>
            <p>You have not created any identity profile yet.</p>
            <button className="btn btn-primary" onClick={openCreateForm}>
              Create Profile
            </button>
          </div>
        )}

        {showForm && (
          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label>Game *</label>
              <select
                value={formData.game_id}
                onChange={(e) => setFormData({ ...formData, game_id: e.target.value })}
                required
                disabled={!!editingProfile}
              >
                <option value="">Select a game</option>
                {games.map(game => (
                  <option key={game.id} value={game.id}>{game.name}</option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label>Display Name *</label>
              <input
                type="text"
                value={formData.display_name}
                onChange={(e) => setFormData({ ...formData, display_name: e.target.value })}
                required
                placeholder="e.g., Main identity / character / handle"
              />
            </div>

            <div className="form-group">
              <label>Notes</label>
              <textarea
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                placeholder="Any additional identity information"
              />
            </div>

            <div className="btn-group">
              <button type="submit" className="btn btn-primary" disabled={actionLoading}>
                {editingProfile ? 'Update Profile' : 'Create Profile'}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setShowForm(false);
                  setEditingProfile(null);
                }}
                disabled={actionLoading}
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>

      {isLeader && (
        <div className="card">
          <h2>Leader: Add Custom Game</h2>
          <p style={{ marginBottom: '1rem' }}>
            Leaders can add custom games for profile creation.
          </p>
          <form onSubmit={handleCreateCustomGame}>
            <div className="form-group">
              <label>Game Name *</label>
              <input
                type="text"
                value={customGameData.name}
                onChange={(e) => setCustomGameData({ ...customGameData, name: e.target.value })}
                required
                placeholder="e.g., Final Fantasy XIV"
              />
            </div>

            <div className="form-group">
              <label>Slug (optional)</label>
              <input
                type="text"
                value={customGameData.slug}
                onChange={(e) => setCustomGameData({ ...customGameData, slug: e.target.value })}
                placeholder="e.g., final-fantasy-xiv"
              />
            </div>

            <div className="form-group">
              <label>Icon URL (optional)</label>
              <input
                type="text"
                value={customGameData.icon}
                onChange={(e) => setCustomGameData({ ...customGameData, icon: e.target.value })}
                placeholder="https://..."
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={actionLoading}>Create Game</button>
          </form>
        </div>
      )}

      <div className="card">
        <h2>All Identity Profiles</h2>
        {profiles.length === 0 ? (
          <div className="empty-state">
            <h3>No profiles yet</h3>
            <p>Be the first to create an identity profile.</p>
          </div>
        ) : (
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Display Name</th>
                  <th>Game</th>
                  <th>Player</th>
                  <th>Role</th>
                  <th>Notes</th>
                </tr>
              </thead>
              <tbody>
                {profiles.map(profile => (
                  <tr key={profile.id}>
                    <td>{escapeHtml(profile.display_name)}</td>
                    <td>{escapeHtml(profile.game_name) || profile.game_id}</td>
                    <td>{escapeHtml(profile.username)}</td>
                    <td>
                      <span className={`role-badge role-${profile.role}`}>
                        {escapeHtml(profile.role)}
                      </span>
                    </td>
                    <td>{escapeHtml(profile.notes) || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default Profiles;
