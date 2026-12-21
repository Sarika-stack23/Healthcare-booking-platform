process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'test-access-secret-key-12345';
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'test-refresh-secret-key-12345';
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/medailockr-test';

import { Types } from 'mongoose';
import type { Request, Response, NextFunction } from 'express';
import { z } from 'zod';

jest.mock('../models/User');
jest.mock('../models/Appointment');
jest.mock('../models/Availability');
jest.mock('../models/MedicalRecord');
jest.mock('../models/Notification');
jest.mock('../utils/auditLog', () => ({
  createAuditLog: jest.fn().mockResolvedValue(undefined),
  AuditActions: {
    LOGIN: 'LOGIN',
    LOGOUT: 'LOGOUT',
    REGISTER: 'REGISTER',
    APPOINTMENT_BOOK: 'APPOINTMENT_BOOK',
    APPOINTMENT_CANCEL: 'APPOINTMENT_CANCEL',
    APPOINTMENT_COMPLETE: 'APPOINTMENT_COMPLETE',
    APPOINTMENT_RESCHEDULE: 'APPOINTMENT_RESCHEDULE',
    APPOINTMENT_VIEW: 'APPOINTMENT_VIEW',
    RECORD_UPLOAD: 'RECORD_UPLOAD',
    RECORD_DOWNLOAD: 'RECORD_DOWNLOAD',
    RECORD_DELETE: 'RECORD_DELETE',
    RECORD_VIEW: 'RECORD_VIEW',
    AVAILABILITY_SET: 'AVAILABILITY_SET',
    AVAILABILITY_UPDATE: 'AVAILABILITY_UPDATE',
    PROFILE_UPDATE: 'PROFILE_UPDATE',
    PROFILE_VIEW: 'PROFILE_VIEW',
  },
}));

import User from '../models/User';
import Appointment from '../models/Appointment';
import Availability from '../models/Availability';
import MedicalRecord from '../models/MedicalRecord';
import Notification from '../models/Notification';
import { generateAccessToken } from '../utils/jwt';
import { authenticate } from '../middleware/auth.middleware';
import { validateMultiple } from '../middleware/validate.middleware';
import { generateLocalSignedUrl, verifyLocalSignedUrl } from '../middleware/upload.middleware';
import { updateProfileSchema } from '../validators/user.validator';
import * as RecordService from '../services/record.service';
import * as AdminService from '../services/admin.service';
import * as DoctorService from '../services/doctor.service';
import * as AppointmentService from '../services/appointment.service';
import * as NotificationService from '../services/notification.service';

const mockUser = User as jest.Mocked<typeof User>;
const mockAppointment = Appointment as jest.Mocked<typeof Appointment>;
const mockAvailability = Availability as jest.Mocked<typeof Availability>;
const mockRecord = MedicalRecord as jest.Mocked<typeof MedicalRecord>;
const mockNotification = Notification as jest.Mocked<typeof Notification>;

const createMockReq = (overrides: Partial<Request> = {}): Request =>
  ({
    headers: {},
    params: {},
    query: {},
    body: {},
    protocol: 'http',
    get: jest.fn().mockReturnValue('localhost:5001'),
    ...overrides,
  } as unknown as Request);

describe('auth.middleware — role freshness & checks', () => {
  it('uses fresh role from database rather than stale JWT payload role', async () => {
    const token = generateAccessToken({
      userId: '507f1f77bcf86cd799439011',
      email: 'user@example.com',
      role: 'admin', // stale elevated role in token
    });

    (mockUser.findById as jest.Mock).mockReturnValue({
      select: jest.fn().mockResolvedValue({ isActive: true, role: 'patient' }),
    });

    const req = createMockReq({ headers: { authorization: `Bearer ${token}` } });
    const next = jest.fn() as NextFunction;

    await authenticate(req, {} as Response, next);

    expect(next).toHaveBeenCalledWith();
    expect(req.user?.role).toBe('patient');
  });

  it('rejects deactivated accounts', async () => {
    const token = generateAccessToken({
      userId: '507f1f77bcf86cd799439011',
      email: 'user@example.com',
      role: 'patient',
    });

    (mockUser.findById as jest.Mock).mockReturnValue({
      select: jest.fn().mockResolvedValue({ isActive: false, role: 'patient' }),
    });

    const req = createMockReq({ headers: { authorization: `Bearer ${token}` } });
    const next = jest.fn() as NextFunction;

    await authenticate(req, {} as Response, next);

    const err = (next as jest.Mock).mock.calls[0][0];
    expect(err.statusCode).toBe(401);
  });
});

describe('upload.middleware — signed download URLs', () => {
  it('generates and verifies a valid HMAC-signed download URL', () => {
    const req = createMockReq();
    const urlStr = generateLocalSignedUrl(req, 'uploads/report-123.pdf', 3600);
    const parsed = new URL(urlStr);
    const expires = parsed.searchParams.get('expires')!;
    const sig = parsed.searchParams.get('sig')!;

    expect(verifyLocalSignedUrl('report-123.pdf', expires, sig)).toBe(true);
    expect(verifyLocalSignedUrl('other-file.pdf', expires, sig)).toBe(false);
    expect(verifyLocalSignedUrl('report-123.pdf', String(Number(expires) + 1000), sig)).toBe(false);
    expect(verifyLocalSignedUrl('report-123.pdf', expires, 'tampered')).toBe(false);
  });
});

describe('validate.middleware — validateMultiple', () => {
  it('propagates non-ZodError exceptions instead of swallowing them', () => {
    const boomSchema = {
      parse: () => {
        throw new Error('Unexpected failure');
      },
    } as unknown as z.ZodSchema;

    const req = createMockReq();
    const next = jest.fn() as NextFunction;

    validateMultiple({ body: boomSchema })(req, {} as Response, next);

    expect(next).toHaveBeenCalledWith(expect.any(Error));
    expect((next as jest.Mock).mock.calls[0][0].message).toBe('Unexpected failure');
  });
});

describe('user.validator — profile updates', () => {
  it('transforms empty string phone to null so clearing/leaving blank succeeds', () => {
    const result = updateProfileSchema.safeParse({ firstName: 'Alice', phone: '' });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.phone).toBeNull();
    }
  });

  it('accepts YYYY-MM-DD dateOfBirth from HTML date inputs', () => {
    const result = updateProfileSchema.safeParse({
      patientProfile: { dateOfBirth: '1990-05-15' },
    });
    expect(result.success).toBe(true);
  });

  it('rejects invalid phone numbers', () => {
    const result = updateProfileSchema.safeParse({ phone: 'abc' });
    expect(result.success).toBe(false);
  });
});

describe('record.service — IDOR & signed URL security', () => {
  const patientId = new Types.ObjectId().toString();
  const doctorId = new Types.ObjectId().toString();
  const recordId = new Types.ObjectId().toString();

  it('rejects getLocalFilePath when signature is missing or invalid', async () => {
    const future = String(Date.now() + 60000);
    await expect(RecordService.getLocalFilePath('test.pdf', future)).rejects.toThrow(
      'Invalid download link signature'
    );
    await expect(RecordService.getLocalFilePath('test.pdf', future, 'bad-sig')).rejects.toThrow(
      'Invalid download link signature'
    );
  });

  it('rejects getLocalFilePath for expired URLs', async () => {
    const past = String(Date.now() - 1000);
    await expect(RecordService.getLocalFilePath('test.pdf', past, 'any-sig')).rejects.toThrow(
      'Download link has expired'
    );
  });

  it('blocks an unrelated doctor from viewing a patient record', async () => {
    const fakeRecord = {
      _id: recordId,
      patientId: { _id: new Types.ObjectId(patientId) },
      uploadedBy: { _id: new Types.ObjectId(patientId) },
    };
    (mockRecord.findById as jest.Mock).mockReturnValue({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockResolvedValue(fakeRecord),
      }),
    });
    (mockAppointment.exists as jest.Mock).mockResolvedValue(null);

    await expect(
      RecordService.getRecordById(recordId, doctorId, 'doctor')
    ).rejects.toThrow('You do not have access to this record');
  });

  it('allows an assigned doctor (with appointment) to view a patient record', async () => {
    const fakeRecord = {
      _id: recordId,
      patientId: { _id: new Types.ObjectId(patientId) },
      uploadedBy: { _id: new Types.ObjectId(patientId) },
    };
    (mockRecord.findById as jest.Mock).mockReturnValue({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockResolvedValue(fakeRecord),
      }),
    });
    (mockAppointment.exists as jest.Mock).mockResolvedValue({ _id: new Types.ObjectId() });

    const res = await RecordService.getRecordById(recordId, doctorId, 'doctor');
    expect(res).toBe(fakeRecord);
  });
});

describe('admin.service — analytics, self-deactivation, listUsers', () => {
  it('casts doctorId string to ObjectId in appointment analytics $match', async () => {
    const docId = new Types.ObjectId().toString();
    (mockAppointment.aggregate as jest.Mock).mockResolvedValue([]);
    (mockAppointment.countDocuments as jest.Mock).mockResolvedValue(0);

    await AdminService.adminAppointmentAnalytics({ doctorId: docId });

    const firstPipeline = (mockAppointment.aggregate as jest.Mock).mock.calls[0][0];
    expect(firstPipeline[0].$match.doctorId).toBeInstanceOf(Types.ObjectId);
    expect(firstPipeline[0].$match.doctorId.toString()).toBe(docId);
  });

  it('rejects invalid doctorId in appointment analytics', async () => {
    await expect(
      AdminService.adminAppointmentAnalytics({ doctorId: 'not-an-objectid' })
    ).rejects.toThrow('Invalid doctorId format');
  });

  it('prevents an admin from deactivating their own account', async () => {
    const adminId = new Types.ObjectId().toString();
    await expect(
      AdminService.adminToggleUser(adminId, false, adminId)
    ).rejects.toThrow('You cannot deactivate your own admin account');
  });

  it('strips __v and adds fullName in adminListUsers', async () => {
    (mockUser.find as jest.Mock).mockReturnValue({
      sort: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      lean: jest.fn().mockResolvedValue([
        { _id: '1', firstName: 'Jane', lastName: 'Doe', email: 'jane@e.com', role: 'patient', __v: 0 },
      ]),
    });
    (mockUser.countDocuments as jest.Mock).mockResolvedValue(1);

    const res = await AdminService.adminListUsers({ page: 1, limit: 10, sortOrder: 'desc' });
    expect((res.data[0] as unknown as Record<string, unknown>).fullName).toBe('Jane Doe');
    expect((res.data[0] as unknown as Record<string, unknown>).__v).toBeUndefined();
  });
});

describe('doctor.service — UTC slot calculation', () => {
  it('returns empty slots when a date override marks the doctor unavailable', async () => {
    const doctorId = new Types.ObjectId().toString();
    (mockUser.findOne as jest.Mock).mockResolvedValue({ _id: doctorId, role: 'doctor', isActive: true });
    (mockAvailability.findOne as jest.Mock).mockResolvedValue({
      doctorId,
      slotDurationMinutes: 30,
      weeklySchedule: [{ dayOfWeek: 'monday', isAvailable: true, slots: [{ start: '09:00', end: '12:00' }] }],
      dateOverrides: [{ date: new Date('2026-12-21T00:00:00.000Z'), isAvailable: false, slots: [] }],
      breakTimes: [],
    });

    const result = await DoctorService.getAvailableSlots(doctorId, '2026-12-21');
    expect(result.slots).toEqual([]);
  });

  it('excludes break times and booked slots accurately', async () => {
    const doctorId = new Types.ObjectId().toString();
    (mockUser.findOne as jest.Mock).mockResolvedValue({ _id: doctorId, role: 'doctor', isActive: true });
    (mockAvailability.findOne as jest.Mock).mockResolvedValue({
      doctorId,
      slotDurationMinutes: 30,
      weeklySchedule: [{ dayOfWeek: 'monday', isAvailable: true, slots: [{ start: '09:00', end: '11:00' }] }],
      dateOverrides: [],
      breakTimes: [{ dayOfWeek: 'monday', start: '10:00', end: '10:30', isRecurring: true }],
    });
    (mockAppointment.find as jest.Mock).mockReturnValue({
      select: jest.fn().mockResolvedValue([{ scheduledTime: '09:30' }]),
    });

    // 2026-12-21 is a Monday in UTC
    const result = await DoctorService.getAvailableSlots(doctorId, '2026-12-21');
    expect(result.slots).toEqual(['09:00', '10:30']);
  });
});

describe('appointment.service — booking & completion', () => {
  it('prevents a doctor from booking an appointment with themselves', async () => {
    const id = new Types.ObjectId().toString();
    (mockUser.findOne as jest.Mock).mockResolvedValue({
      _id: id,
      role: 'doctor',
      isActive: true,
      doctorProfile: { consultationFee: 500 },
    });

    await expect(
      AppointmentService.bookAppointment(id, {
        doctorId: id,
        scheduledDate: '2099-12-31',
        scheduledTime: '09:00',
        reasonForVisit: 'Checkup visit',
      })
    ).rejects.toThrow('You cannot book an appointment with yourself');
  });

  it('saves optional consultation notes when completing an appointment', async () => {
    const apptId = new Types.ObjectId().toString();
    const doctorId = new Types.ObjectId().toString();
    const fakeAppt = {
      _id: apptId,
      doctorId: new Types.ObjectId(doctorId),
      status: 'scheduled',
      notes: [] as unknown[],
      auditLog: [] as unknown[],
      save: jest.fn().mockResolvedValue(undefined),
    };
    (mockAppointment.findById as jest.Mock).mockResolvedValue(fakeAppt);

    await AppointmentService.completeAppointment(apptId, doctorId, '127.0.0.1', 'Patient doing well');
    expect(fakeAppt.status).toBe('completed');
    expect(fakeAppt.notes).toHaveLength(1);
    expect((fakeAppt.notes[0] as { content: string }).content).toBe('Patient doing well');
  });
});

describe('notification.service — retryNotification', () => {
  it('rejects manual retry for non-failed notifications', async () => {
    (mockNotification.findOne as jest.Mock).mockResolvedValue({
      _id: 'n1',
      status: 'sent',
    });

    await expect(
      NotificationService.retryNotification('n1', 'u1')
    ).rejects.toThrow('Only failed notifications can be manually retried');
  });
});
