import { useState, useRef, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { LogOut, User, Bell } from 'lucide-react';
import api from '../api/axios';
import toast from 'react-hot-toast';
import type { NotificationItem } from '../types';
import { getUserDisplayName } from '../utils/date';

const Navbar = () => {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const [showNotifs, setShowNotifs] = useState(false);
  const [notifs, setNotifs] = useState<NotificationItem[]>([]);
  const [loadingNotifs, setLoadingNotifs] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowNotifs(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleToggleNotifs = async () => {
    const next = !showNotifs;
    setShowNotifs(next);
    if (next) {
      setLoadingNotifs(true);
      try {
        const res = await api.get('/notifications?limit=10');
        setNotifs((res.data.data as NotificationItem[]) || []);
      } catch {
        toast.error('Failed to load notifications');
      } finally {
        setLoadingNotifs(false);
      }
    }
  };

  const handleLogout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Proceed with local logout even if server token already expired
    }
    logout();
    toast.success('Logged out successfully');
    navigate('/login');
  };

  const getDashboardLink = () => {
    if (user?.role === 'doctor') return '/doctor/dashboard';
    if (user?.role === 'admin') return '/admin/dashboard';
    return '/dashboard';
  };

  return (
    <nav className="bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between sticky top-0 z-50 shadow-sm">
      <Link to={getDashboardLink()} className="flex items-center gap-2">
        <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
          <span className="text-white font-bold text-sm">H</span>
        </div>
        <span className="font-bold text-gray-900 text-lg">HealthCare</span>
      </Link>

      <div className="flex items-center gap-4">
        <div className="relative" ref={dropdownRef}>
          <button
            onClick={handleToggleNotifs}
            aria-label="Notifications"
            className="p-2 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition"
          >
            <Bell size={20} />
          </button>

          {showNotifs && (
            <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl shadow-lg border border-gray-100 overflow-hidden z-50">
              <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
                <span className="text-sm font-semibold text-gray-900">Notifications</span>
                <span className="text-xs text-gray-400">{notifs.length}</span>
              </div>
              <div className="max-h-72 overflow-auto divide-y divide-gray-50">
                {loadingNotifs ? (
                  <p className="p-4 text-sm text-center text-gray-400">Loading...</p>
                ) : notifs.length === 0 ? (
                  <p className="p-4 text-sm text-center text-gray-400">No notifications yet</p>
                ) : (
                  notifs.map((n) => (
                    <div key={n._id} className="p-3 hover:bg-gray-50">
                      <p className="text-xs font-medium text-gray-900">
                        {n.subject || n.template.replace('_', ' ')}
                      </p>
                      <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">{n.body}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 px-3 py-1.5 bg-gray-50 rounded-lg">
          <div className="w-7 h-7 bg-blue-100 rounded-full flex items-center justify-center">
            <User size={14} className="text-blue-600" />
          </div>
          <div className="text-sm">
            <p className="font-medium text-gray-900">{getUserDisplayName(user, 'User')}</p>
            <p className="text-xs text-gray-500 capitalize">{user?.role}</p>
          </div>
        </div>

        <button
          onClick={handleLogout}
          className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-red-600 hover:bg-red-50 rounded-lg transition"
        >
          <LogOut size={16} />
          Logout
        </button>
      </div>
    </nav>
  );
};

export default Navbar;