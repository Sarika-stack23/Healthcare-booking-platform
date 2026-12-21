import { useEffect, useState, useCallback } from 'react';
import api from '../../api/axios';
import type { User } from '../../types/index';
import { useAuthStore } from '../../store/authStore';
import { Search, UserIcon, Stethoscope, ShieldCheck, ChevronLeft, ChevronRight } from 'lucide-react';
import { format } from 'date-fns';
import toast from 'react-hot-toast';

const PAGE_SIZE = 10;

const Users = () => {
  const { user: currentUser } = useAuthStore();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<'all' | 'patient' | 'doctor' | 'admin'>('all');
  const [page, setPage] = useState(1);
  const [togglingId, setTogglingId] = useState('');

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/admin/users?limit=50');
      setUsers((res.data.data as User[]) || []);
    } catch {
      toast.error('Failed to load users');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  const handleTabChange = (t: 'all' | 'patient' | 'doctor' | 'admin') => {
    setTab(t);
    setSearch('');
    setPage(1);
  };

  const handleToggleStatus = async (u: User) => {
    setTogglingId(u._id);
    try {
      const nextActive = !u.isActive;
      await api.patch(`/admin/users/${u._id}/toggle`, { isActive: nextActive });
      toast.success(`User ${nextActive ? 'activated' : 'deactivated'}`);
      setUsers((prev) =>
        prev.map((item) => (item._id === u._id ? { ...item, isActive: nextActive } : item))
      );
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(msg || 'Failed to update user status');
    } finally {
      setTogglingId('');
    }
  };

  const roleFiltered = tab === 'all' ? users : users.filter((u) => u.role === tab);
  const filtered = roleFiltered.filter((u) =>
    `${u.firstName ?? ''} ${u.lastName ?? ''} ${u.email ?? ''}`.toLowerCase().includes(search.toLowerCase())
  );
  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const roleIcon = (role?: string) => {
    if (role === 'doctor') return <Stethoscope size={14} className="text-purple-600" />;
    if (role === 'admin') return <ShieldCheck size={14} className="text-red-600" />;
    return <UserIcon size={14} className="text-blue-600" />;
  };

  const tabCounts = {
    all: users.length,
    patient: users.filter((u) => u.role === 'patient').length,
    doctor: users.filter((u) => u.role === 'doctor').length,
    admin: users.filter((u) => u.role === 'admin').length,
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Users</h1>
        <p className="text-gray-500 mt-1">Manage all registered users</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 flex-wrap">
        {(['all', 'patient', 'doctor', 'admin'] as const).map((t) => (
          <button
            key={t}
            onClick={() => handleTabChange(t)}
            className={`px-4 py-2 rounded-lg text-sm font-medium capitalize transition ${
              tab === t
                ? 'bg-blue-600 text-white'
                : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
            }`}
          >
            {t === 'all' ? 'All Users' : `${t}s`} ({tabCounts[t]})
          </button>
        ))}
      </div>

      {/* Search */}
      <div className="relative max-w-sm">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <input
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          placeholder="Search users..."
          className="w-full pl-9 pr-4 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
        />
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <table className="w-full">
          <thead className="bg-gray-50 border-b border-gray-100">
            <tr>
              {['User', 'Email', 'Role', 'Status', 'Joined', 'Action'].map((h) => (
                <th key={h} className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={i}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3 animate-pulse">
                      <div className="w-8 h-8 bg-gray-200 rounded-full" />
                      <div className="h-3.5 bg-gray-200 rounded w-32" />
                    </div>
                  </td>
                  <td className="px-4 py-3"><div className="h-3.5 bg-gray-100 rounded w-40 animate-pulse" /></td>
                  <td className="px-4 py-3"><div className="h-3.5 bg-gray-100 rounded w-16 animate-pulse" /></td>
                  <td className="px-4 py-3"><div className="h-5 bg-gray-100 rounded-full w-14 animate-pulse" /></td>
                  <td className="px-4 py-3"><div className="h-3.5 bg-gray-100 rounded w-24 animate-pulse" /></td>
                  <td className="px-4 py-3"><div className="h-6 bg-gray-100 rounded w-20 animate-pulse" /></td>
                </tr>
              ))
            ) : paginated.length === 0 ? (
              <tr>
                <td colSpan={6} className="text-center py-8 text-gray-400">
                  {search ? 'No users match your search' : 'No users found'}
                </td>
              </tr>
            ) : (
              paginated.map((u) => (
                <tr key={u._id} className="hover:bg-gray-50 transition">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center text-sm font-medium text-blue-600 flex-shrink-0">
                        {u.firstName?.[0]}{u.lastName?.[0]}
                      </div>
                      <span className="text-sm font-medium text-gray-900">
                        {u.firstName} {u.lastName}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-500">{u.email}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      {roleIcon(u.role)}
                      <span className="text-sm capitalize text-gray-700">{u.role}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                      u.isActive !== false ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                    }`}>
                      {u.isActive !== false ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-400">
                    {u.createdAt ? format(new Date(u.createdAt), 'MMM dd, yyyy') : '—'}
                  </td>
                  <td className="px-4 py-3">
                    {u._id !== currentUser?._id ? (
                      <button
                        onClick={() => handleToggleStatus(u)}
                        disabled={togglingId === u._id}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition disabled:opacity-50 ${
                          u.isActive
                            ? 'text-red-600 border-red-200 hover:bg-red-50'
                            : 'text-green-600 border-green-200 hover:bg-green-50'
                        }`}
                      >
                        {togglingId === u._id ? '...' : u.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    ) : (
                      <span className="text-xs text-gray-400">You</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        {/* Pagination */}
        {!loading && totalPages > 1 && (
          <div className="px-4 py-3 border-t border-gray-100 flex items-center justify-between">
            <p className="text-sm text-gray-500">
              Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, filtered.length)} of {filtered.length}
            </p>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="p-1.5 rounded-lg border border-gray-200 disabled:opacity-40 hover:bg-gray-50 transition"
              >
                <ChevronLeft size={15} />
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                <button
                  key={p}
                  onClick={() => setPage(p)}
                  className={`w-8 h-8 rounded-lg text-sm font-medium transition ${
                    p === page
                      ? 'bg-blue-600 text-white'
                      : 'border border-gray-200 text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  {p}
                </button>
              ))}
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="p-1.5 rounded-lg border border-gray-200 disabled:opacity-40 hover:bg-gray-50 transition"
              >
                <ChevronRight size={15} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Users;
