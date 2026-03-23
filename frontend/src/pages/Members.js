import React, { useEffect, useState, useCallback } from 'react';
import { useAuth } from '../AuthContext';
import api from '../api';

// Escape HTML to prevent XSS
const escapeHtml = (text) => {
  if (typeof text !== 'string') return text;
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
};

const Members = () => {
  const { user, isLeader } = useAuth();
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const canManageRoles = !!(user?.permissions?.includes('member:update_role') || user?.role === 'officer' || user?.role === 'leader');
  const canRemoveMembers = !!(user?.permissions?.includes('member:delete') || isLeader);

  const fetchMembers = useCallback(async () => {
    try {
      setLoading(true);
      const response = await api.get('/members');
      setMembers(response.data.members || []);
    } catch (err) {
      setError('Failed to load members');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMembers();
  }, [fetchMembers]);

  const handleRoleChange = async (memberId, newRole) => {
    setError('');
    setSuccess('');
    setActionLoading(true);

    try {
      await api.put(`/members/${memberId}/role`, { role: newRole });
      setSuccess('Member role updated successfully!');
      await fetchMembers();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to update role');
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeleteMember = async (memberId, memberName) => {
    const safeName = escapeHtml(memberName);
    if (!window.confirm(`Are you sure you want to remove ${safeName} from the guild?`)) {
      return;
    }

    setError('');
    setSuccess('');
    setActionLoading(true);

    try {
      await api.delete(`/members/${memberId}`);
      setSuccess('Member removed successfully!');
      await fetchMembers();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to remove member');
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
        <h2>Guild Members</h2>
        
        {error && <div className="error-message">{error}</div>}
        {success && <div className="success-message">{success}</div>}

        <p style={{ marginBottom: '1rem' }}>Total Members: {members.length}</p>

        {members.length === 0 ? (
          <div className="empty-state">
            <h3>No members found</h3>
          </div>
        ) : (
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Username</th>
                  <th>Email</th>
                  <th>Profiles</th>
                  <th>Identity Names</th>
                  <th>Role</th>
                  {canRemoveMembers && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {members.map(member => (
                  <tr key={member.id}>
                    <td>{escapeHtml(member.username)}</td>
                    <td>{escapeHtml(member.email)}</td>
                    <td>{member.profiles?.length || 0}</td>
                    <td>
                      {(member.profiles && member.profiles.length > 0)
                        ? member.profiles.map((profile) => escapeHtml(profile.display_name)).join(', ')
                        : '-'}
                    </td>
                    <td>
                      {canManageRoles && member.id !== user.id ? (
                        <select
                          value={member.role}
                          onChange={(e) => handleRoleChange(member.id, e.target.value)}
                          className={`role-badge role-${member.role}`}
                          style={{ border: 'none', cursor: 'pointer' }}
                          disabled={actionLoading}
                        >
                          <option value="member">Member</option>
                          <option value="officer">Officer</option>
                          <option value="leader">Leader</option>
                        </select>
                      ) : (
                        <span className={`role-badge role-${member.role}`}>
                          {escapeHtml(member.role)}
                        </span>
                      )}
                    </td>
                    {canRemoveMembers && (
                      <td>
                        {member.id !== user.id && (
                          <button
                            className="btn btn-danger btn-small"
                            onClick={() => handleDeleteMember(member.id, member.username)}
                            disabled={actionLoading}
                          >
                            Remove
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {!canManageRoles && !canRemoveMembers && (
        <div className="card">
          <h3>Member Management</h3>
          <p>You currently have read-only access to the member list.</p>
        </div>
      )}
    </div>
  );
};

export default Members;
