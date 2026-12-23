// src/components/TeamView.tsx
import { useEffect, useState, type FormEvent } from 'react';
import { Loader2, Shield, Save } from 'lucide-react';
import type { AppUser } from '../types.ts';
import { authFetch } from '../lib/firebase.ts';

interface TeamViewProps {
  user: AppUser;
  onUserUpdated: (user: AppUser) => void;
}

interface TeamMember {
  id: number;
  email: string;
  fullName: string;
  role: 'admin' | 'project_manager';
  department: string;
}

export default function TeamView({ user, onUserUpdated }: TeamViewProps) {
  const [fullName, setFullName] = useState(user.fullName);
  const [department, setDepartment] = useState(user.department);
  const [phone, setPhone] = useState(user.phone ?? '');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [team, setTeam] = useState<TeamMember[]>([]);

  const loadTeam = async () => {
    if (user.role !== 'admin') return;
    try {
      const res = await authFetch('/api/users');
      const json = await res.json();
      if (res.ok) setTeam(json.users ?? []);
    } catch (err) {
      console.error('Failed to load team:', err);
    }
  };

  useEffect(() => {
    void loadTeam();
  }, [user.role]);

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    setError(null);
    try {
      const res = await authFetch('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({ fullName, department, phone }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Profile update failed.');
      onUserUpdated(json.user);
      setNotice('Profile saved successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const changeRole = async (memberId: number, role: 'admin' | 'project_manager') => {
    try {
      const res = await authFetch(`/api/users/${memberId}/role`, {
        method: 'PUT',
        body: JSON.stringify({ role }),
      });
      if (res.ok) await loadTeam();
    } catch (err) {
      console.error('Role update failed:', err);
    }
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={saveProfile}
        className="bg-white border border-slate-200/90 rounded-xl p-6 max-w-2xl space-y-5"
      >
        <div>
          <h3 className="text-base font-semibold text-slate-900">Your Profile &amp; Access Level</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {user.email} · {user.role === 'admin' ? 'Administrator' : 'Project Manager'}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
            <input
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Department</label>
            <input
              required
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Phone Number</label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}
        {notice && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-700">
            {notice}
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium cursor-pointer disabled:opacity-60"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Save Profile
        </button>
      </form>

      {user.role === 'admin' && (
        <div className="bg-white border border-slate-200/90 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center gap-2">
            <Shield className="w-4 h-4 text-blue-600" />
            <h3 className="text-base font-semibold text-slate-900">Team Roles &amp; Permissions</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-[11.5px] font-medium text-slate-500">
                  <th className="py-2.5 px-6">Member</th>
                  <th className="py-2.5 px-3">Department</th>
                  <th className="py-2.5 px-6 text-right">Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {team.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-6">
                      <div className="font-medium text-slate-900">{m.fullName}</div>
                      <div className="text-xs text-slate-500">{m.email}</div>
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-600">{m.department}</td>
                    <td className="py-3 px-6 text-right">
                      <select
                        value={m.role}
                        onChange={(e) =>
                          void changeRole(m.id, e.target.value as 'admin' | 'project_manager')
                        }
                        className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white"
                      >
                        <option value="project_manager">Project Manager</option>
                        <option value="admin">Administrator</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
