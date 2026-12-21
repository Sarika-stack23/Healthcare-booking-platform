import { useEffect, useState, useCallback } from 'react';
import api from '../../api/axios';
import type { Appointment, User as UserType } from '../../types';
import { useAuthStore } from '../../store/authStore';
import { formatScheduledDate, getUserDisplayName } from '../../utils/date';
import { Calendar, Clock, User, XCircle, CheckCircle, Search, ChevronLeft, ChevronRight } from 'lucide-react';
import toast from 'react-hot-toast';

const statusColorMap: Record<string, string> = {
  scheduled:   'bg-blue-100 text-blue-700',
  confirmed:   'bg-indigo-100 text-indigo-700',
  completed:   'bg-green-100 text-green-700',
  cancelled:   'bg-red-100 text-red-700',
  no_show:     'bg-gray-100 text-gray-700',
};

const PAGE_SIZE = 8;

const Appointments = () => {
  const { user } = useAuthStore();
  const role = user?.role ?? 'patient';
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [cancelId, setCancelId] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [completingId, setCompletingId] = useState('');
  const [page, setPage] = useState(1);

  const fetchAppointments = useCallback(async () => {
    setLoading(true);
    try {
      const url = filter === 'all' ? '/appointments?limit=100' : `/appointments?status=${filter}&limit=100`;
      const res = await api.get(url);
      setAppointments((res.data.data as Appointment[]) || []);
      setPage(1);
    } catch {
      toast.error('Failed to load appointments');
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    void fetchAppointments();
  }, [fetchAppointments]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && cancelId) closeModal();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [cancelId]);

  const closeModal = () => {
    setCancelId('');
    setCancelReason('');
  };

  const handleCancel = async () => {
    if (cancelReason.trim().length < 5) {
      toast.error('Please provide a reason (at least 5 characters)');
      return;
    }
    setCancelling(true);
    try {
      await api.put(`/appointments/${cancelId}/cancel`, { reason: cancelReason.trim() });
      toast.success('Appointment cancelled');
      closeModal();
      void fetchAppointments();
    } catch (err: unknown) {
      const axiosMsg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(axiosMsg ?? 'Failed to cancel');
    } finally {
      setCancelling(false);
    }
  };

  const handleComplete = async (id: string) => {
    setCompletingId(id);
    try {
      await api.put(`/appointments/${id}/complete`, { notes: 'Consultation completed' });
      toast.success('Appointment marked as completed');
      void fetchAppointments();
    } catch (err: unknown) {
      const axiosMsg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(axiosMsg ?? 'Failed to complete');
    } finally {
      setCompletingId('');
    }
  };

  const filtered = appointments.filter(appt => {
    const doctor = appt.doctorId as UserType;
    const patient = appt.patientId as UserType;
    const q = search.toLowerCase();
    return (
      !q ||
      getUserDisplayName(doctor, '').toLowerCase().includes(q) ||
      getUserDisplayName(patient, '').toLowerCase().includes(q) ||
      doctor?.doctorProfile?.specialization?.toLowerCase().includes(q) ||
      appt.reasonForVisit?.toLowerCase().includes(q)
    );
  });

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const heading =
    role === 'admin' ? 'All Appointments' :
    role === 'doctor' ? 'Patient Appointments' :
    'My Appointments';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">{heading}</h1>
        <p className="text-gray-500 mt-1">
          {role === 'admin' ? 'View and manage platform appointments' : 'Manage all your appointments'}
        </p>
      </div>

      {/* Filter tabs + search */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="flex gap-2 flex-wrap">
          {['all', 'scheduled', 'completed', 'cancelled'].map(f => (
            <button
              key={f}
              onClick={() => { setFilter(f); setSearch(''); }}
              className={`px-4 py-2 rounded-lg text-sm font-medium capitalize transition ${
                filter === f
                  ? 'bg-blue-600 text-white'
                  : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
        <div className="relative flex-1 max-w-xs">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1); }}
            placeholder={role === 'doctor' ? 'Search patient, reason...' : 'Search doctor, patient, reason...'}
            className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
          />
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="bg-white rounded-xl border border-gray-100 p-5 animate-pulse">
              <div className="flex gap-4">
                <div className="w-12 h-12 bg-gray-200 rounded-full flex-shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 bg-gray-200 rounded w-40" />
                  <div className="h-3 bg-gray-100 rounded w-28" />
                  <div className="h-3 bg-gray-100 rounded w-48" />
                </div>
                <div className="h-6 w-24 bg-gray-100 rounded-full self-start" />
              </div>
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-xl border border-gray-100">
          <Calendar size={48} className="text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500">
            {search ? 'No appointments match your search' : 'No appointments found'}
          </p>
        </div>
      ) : (
        <>
          <div className="space-y-3">
            {paginated.map(appt => {
              const doctor = appt.doctorId as UserType;
              const patient = appt.patientId as UserType;
              const primaryLabel =
                role === 'doctor'
                  ? getUserDisplayName(patient, 'Patient')
                  : role === 'admin'
                  ? `${getUserDisplayName(patient, 'Patient')} → Dr. ${getUserDisplayName(doctor, 'Doctor')}`
                  : `Dr. ${getUserDisplayName(doctor, 'Doctor')}`;
              const subLabel =
                role === 'doctor'
                  ? patient?.email
                  : doctor?.doctorProfile?.specialization;

              return (
                <div
                  key={appt._id}
                  className="bg-white rounded-xl shadow-sm border border-gray-100 p-5"
                >
                  <div className="flex items-center justify-between gap-4 flex-wrap">
                    <div className="flex items-center gap-4 min-w-0">
                      <div className="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center flex-shrink-0">
                        <User size={20} className="text-blue-600" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-gray-900 truncate">{primaryLabel}</p>
                        {subLabel && <p className="text-sm text-blue-600 truncate">{subLabel}</p>}
                        <p className="text-xs text-gray-500 mt-0.5 truncate">{appt.reasonForVisit}</p>
                        {appt.status === 'cancelled' && appt.cancellationReason && (
                          <p className="text-xs text-red-500 mt-0.5 truncate">
                            Reason: {appt.cancellationReason}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="text-right flex-shrink-0">
                      <div className="flex items-center justify-end gap-2 text-sm text-gray-600 mb-1">
                        <Calendar size={14} />
                        {formatScheduledDate(appt.scheduledDate, 'MMM dd, yyyy')}
                      </div>
                      <div className="flex items-center justify-end gap-2 text-sm text-gray-600 mb-2">
                        <Clock size={14} />
                        {appt.scheduledTime}
                      </div>
                      <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${
                        statusColorMap[appt.status] ?? 'bg-gray-100 text-gray-700'
                      }`}>
                        {appt.status}
                      </span>
                    </div>

                    {(appt.status === 'scheduled' || appt.status === 'confirmed') && (
                      <div className="flex items-center gap-2 flex-shrink-0">
                        {role === 'doctor' && (
                          <button
                            onClick={() => handleComplete(appt._id)}
                            disabled={completingId === appt._id}
                            className="flex items-center gap-1.5 px-3 py-1.5 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 transition"
                          >
                            <CheckCircle size={14} /> {completingId === appt._id ? '...' : 'Complete'}
                          </button>
                        )}
                        <button
                          onClick={() => setCancelId(appt._id)}
                          className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-red-600 border border-red-200 rounded-lg hover:bg-red-50 transition"
                        >
                          <XCircle size={14} /> Cancel
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <p className="text-sm text-gray-500">
                Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, filtered.length)} of {filtered.length}
              </p>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="p-2 rounded-lg border border-gray-200 disabled:opacity-40 hover:bg-gray-50 transition"
                >
                  <ChevronLeft size={16} />
                </button>
                {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                  <button
                    key={p}
                    onClick={() => setPage(p)}
                    className={`w-9 h-9 rounded-lg text-sm font-medium transition ${
                      p === page
                        ? 'bg-blue-600 text-white'
                        : 'border border-gray-200 text-gray-600 hover:bg-gray-50'
                    }`}
                  >
                    {p}
                  </button>
                ))}
                <button
                  onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
                  className="p-2 rounded-lg border border-gray-200 disabled:opacity-40 hover:bg-gray-50 transition"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Cancel Modal */}
      {cancelId && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          onClick={(e) => { if (e.target === e.currentTarget) closeModal(); }}
        >
          <div className="bg-white rounded-xl p-6 w-full max-w-md shadow-2xl">
            <h3 className="font-semibold text-gray-900 mb-1">Cancel Appointment</h3>
            <p className="text-sm text-gray-500 mb-4">Please tell us why you&apos;re cancelling (min 5 characters).</p>
            <textarea
              value={cancelReason}
              onChange={e => setCancelReason(e.target.value)}
              placeholder="Reason for cancellation..."
              rows={3}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 resize-none text-sm mb-4"
            />
            <div className="flex gap-3">
              <button
                onClick={closeModal}
                className="flex-1 py-2 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50 transition"
              >
                Keep Appointment
              </button>
              <button
                onClick={handleCancel}
                disabled={cancelling}
                className="flex-1 py-2 bg-red-600 text-white rounded-lg text-sm hover:bg-red-700 disabled:opacity-50 transition"
              >
                {cancelling ? 'Cancelling...' : 'Cancel Appointment'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Appointments;
