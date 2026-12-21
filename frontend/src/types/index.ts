export interface User {
  _id: string;
  firstName: string;
  lastName: string;
  fullName?: string;
  email: string;
  phone?: string;
  role: 'patient' | 'doctor' | 'admin';
  isActive: boolean;
  isEmailVerified: boolean;
  patientProfile?: {
    dateOfBirth?: string;
    bloodGroup?: string;
    allergies?: string[];
  };
  doctorProfile?: {
    specialization: string;
    consultationFee: number;
    qualifications?: string[];
    experienceYears?: number;
    bio?: string;
  };
  createdAt: string;
}

export interface AppointmentNote {
  _id?: string;
  content: string;
  addedBy: string;
  addedAt: string;
}

export interface Appointment {
  _id: string;
  patientId: User | string;
  doctorId: User | string;
  scheduledDate: string;
  scheduledTime: string;
  durationMinutes: number;
  status: 'scheduled' | 'confirmed' | 'completed' | 'cancelled' | 'no_show';
  reasonForVisit: string;
  consultationFee: number;
  cancellationReason?: string;
  completedAt?: string;
  notes?: AppointmentNote[];
  auditLog: Array<{
    action: string;
    performedBy: string;
    performedAt: string;
    details?: string;
  }>;
  createdAt: string;
}

export interface NotificationItem {
  _id: string;
  userId: string;
  type: 'email' | 'sms' | 'push';
  template: string;
  subject?: string;
  body: string;
  recipient: string;
  status: 'pending' | 'sent' | 'failed' | 'retrying';
  createdAt: string;
}

export interface MedicalRecord {
  _id: string;
  patientId: User | string;
  uploadedBy: User | string;
  title: string;
  description?: string;
  recordType: string;
  file: {
    originalName: string;
    mimeType: string;
    size: number;
  };
  tags: string[];
  createdAt: string;
}

export interface TimeSlot {
  date: string;
  slots: string[];
  slotDurationMinutes: number;
}

export interface Pagination {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}