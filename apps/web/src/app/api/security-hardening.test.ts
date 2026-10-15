import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UpdateManager } from '@/updater/updateManager';

const { getMockUser, setMockUser, getMockSqlHandler, setMockSqlHandler, mockSql } = vi.hoisted(() => {
  let mockUser: any = null;
  let mockSqlHandler: (...args: any[]) => any = () => [];
  const mockSql: any = vi.fn((stringsOrQuery: any, ...values: any[]) => {
    return mockSqlHandler(stringsOrQuery, ...values);
  });
  mockSql.transaction = vi.fn(async (cb: any) => {
    if (typeof cb === 'function') return cb(mockSql);
    return [];
  });
  return {
    getMockUser: () => mockUser,
    setMockUser: (u: any) => { mockUser = u; },
    getMockSqlHandler: () => mockSqlHandler,
    setMockSqlHandler: (h: any) => { mockSqlHandler = h; },
    mockSql,
  };
});

vi.mock('./utils/auth-helper.js', async (importOriginal) => {
  const actual = await importOriginal<Record<string, any>>();
  return {
    ...actual,
    getAuthUser: vi.fn(async () => getMockUser()),
  };
});

vi.mock('./utils/sql.js', () => ({
  default: mockSql,
}));

// Route imports
import { GET as getUpdateStatus, PATCH as patchUpdateStatus } from './updates/status/route';
import { POST as postUpdateCheck } from './updates/check/route';
import { POST as postUpdateChannel } from './updates/channel/route';
import {
  POST as postUpdateDownload,
  PATCH as patchUpdateDownload,
  DELETE as deleteUpdateDownload,
} from './updates/download/route';
import { POST as postUpdateInstall } from './updates/install/route';
import { POST as postUpdateSkip } from './updates/skip/route';

import { GET as getPatients } from './patients/route';
import { GET as getPatientById } from './patients/[id]/route';

import { GET as getAppointments, populateAppointmentData } from './appointments/route';
import { GET as getAppointmentById } from './appointments/[id]/route';

import { DELETE as deleteCommissionById } from './commissions/[id]/route';
import { POST as postCommissionsSync } from './commissions/sync/route';

describe('Phase 1 Security & Privacy Hardening Regression Suite', () => {
  beforeEach(() => {
    setMockUser(null);
    setMockSqlHandler(() => []);
    vi.restoreAllMocks();
  });

  describe('1. Software Updater Endpoints Authentication & Authorization', () => {
    describe('Unauthenticated callers', () => {
      it('GET /api/updates/status stays reachable when unauthenticated without exposing sensitive fields', async () => {
        setMockUser(null);
        const req = new Request('http://localhost/api/updates/status', { method: 'GET' });
        const res = await getUpdateStatus(req);
        expect(res.status).toBe(200);
        const data = await res.json();
        expect(data).toHaveProperty('state');
        expect(data.packagePath).toBeUndefined();
        expect(data.logs).toBeUndefined();
        expect(data.pendingInstall).toBeUndefined();
      });

      it('PATCH /api/updates/status returns 401 when unauthenticated', async () => {
        setMockUser(null);
        const req = new Request('http://localhost/api/updates/status', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ notificationVisible: false }),
        });
        const res = await patchUpdateStatus(req);
        expect(res.status).toBe(401);
        const data = await res.json();
        expect(data.error).toBe('Unauthorized');
      });

      it('POST /api/updates/check stays reachable when unauthenticated without exposing sensitive fields', async () => {
        setMockUser(null);
        vi.spyOn(UpdateManager.getInstance(), 'checkForUpdates').mockResolvedValueOnce(null as any);
        const req = new Request('http://localhost/api/updates/check', { method: 'POST' });
        const res = await postUpdateCheck(req);
        expect(res.status).toBe(200);
        const data = await res.json();
        expect(data.status).toHaveProperty('state');
        expect(data.status.packagePath).toBeUndefined();
      });

      it('POST /api/updates/channel returns 401 when unauthenticated', async () => {
        setMockUser(null);
        const req = new Request('http://localhost/api/updates/channel', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ channel: 'beta' }),
        });
        const res = await postUpdateChannel(req);
        expect(res.status).toBe(401);
        const data = await res.json();
        expect(data.error).toBe('Unauthorized');
      });

      it('POST, PATCH, DELETE /api/updates/download return 401 when unauthenticated', async () => {
        setMockUser(null);
        const postReq = new Request('http://localhost/api/updates/download', { method: 'POST' });
        const postRes = await postUpdateDownload(postReq);
        expect(postRes.status).toBe(401);

        const patchReq = new Request('http://localhost/api/updates/download', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'pause' }),
        });
        const patchRes = await patchUpdateDownload(patchReq);
        expect(patchRes.status).toBe(401);

        const delReq = new Request('http://localhost/api/updates/download', { method: 'DELETE' });
        const delRes = await deleteUpdateDownload(delReq);
        expect(delRes.status).toBe(401);
      });

      it('POST /api/updates/install returns 401 when unauthenticated', async () => {
        setMockUser(null);
        const req = new Request('http://localhost/api/updates/install', { method: 'POST' });
        const res = await postUpdateInstall(req);
        expect(res.status).toBe(401);
        const data = await res.json();
        expect(data.error).toBe('Unauthorized');
      });

      it('POST /api/updates/skip returns 401 when unauthenticated', async () => {
        setMockUser(null);
        const req = new Request('http://localhost/api/updates/skip', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ version: '1.2.0' }),
        });
        const res = await postUpdateSkip(req);
        expect(res.status).toBe(401);
        const data = await res.json();
        expect(data.error).toBe('Unauthorized');
      });
    });

    describe('Authenticated staff lacking settings_access (403 on mutations, 200 on status)', () => {
      const nonAdminStaff = {
        id: 10,
        role_name: 'Doctor',
        permissions: ['view_appointments', 'edit_appointments'],
      };

      it('GET /api/updates/status returns 200 for authenticated staff to preserve OTA alert banner', async () => {
        setMockUser(nonAdminStaff);
        const req = new Request('http://localhost/api/updates/status', { method: 'GET' });
        const res = await getUpdateStatus(req);
        expect(res.status).toBe(200);
        const data = await res.json();
        expect(data).toHaveProperty('state');
      });

      it('PATCH /api/updates/status returns 200 for authenticated staff to dismiss banner', async () => {
        setMockUser(nonAdminStaff);
        const req = new Request('http://localhost/api/updates/status', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ notificationVisible: false }),
        });
        const res = await patchUpdateStatus(req);
        expect(res.status).toBe(200);
      });

      it('POST /api/updates/check allows non-settings staff to check without force option', async () => {
        setMockUser(nonAdminStaff);
        vi.spyOn(UpdateManager.getInstance(), 'checkForUpdates').mockResolvedValueOnce(null as any);
        const req = new Request('http://localhost/api/updates/check', { method: 'POST' });
        const res = await postUpdateCheck(req);
        expect(res.status).toBe(200);
        const data = await res.json();
        expect(data.status).toHaveProperty('state');
        expect(data.status.packagePath).toBeUndefined();
      });

      it('POST /api/updates/channel returns 403 when user lacks settings_access', async () => {
        setMockUser(nonAdminStaff);
        const req = new Request('http://localhost/api/updates/channel', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ channel: 'beta' }),
        });
        const res = await postUpdateChannel(req);
        expect(res.status).toBe(403);
      });

      it('POST, PATCH, DELETE /api/updates/download return 403 when user lacks settings_access', async () => {
        setMockUser(nonAdminStaff);
        const postReq = new Request('http://localhost/api/updates/download', { method: 'POST' });
        const postRes = await postUpdateDownload(postReq);
        expect(postRes.status).toBe(403);

        const patchReq = new Request('http://localhost/api/updates/download', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'cancel' }),
        });
        const patchRes = await patchUpdateDownload(patchReq);
        expect(patchRes.status).toBe(403);

        const delReq = new Request('http://localhost/api/updates/download', { method: 'DELETE' });
        const delRes = await deleteUpdateDownload(delReq);
        expect(delRes.status).toBe(403);
      });

      it('POST /api/updates/install returns 403 when user lacks settings_access', async () => {
        setMockUser(nonAdminStaff);
        const req = new Request('http://localhost/api/updates/install', { method: 'POST' });
        const res = await postUpdateInstall(req);
        expect(res.status).toBe(403);
      });

      it('POST /api/updates/skip returns 403 when user lacks settings_access', async () => {
        setMockUser(nonAdminStaff);
        const req = new Request('http://localhost/api/updates/skip', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ version: '1.2.0' }),
        });
        const res = await postUpdateSkip(req);
        expect(res.status).toBe(403);
      });
    });

    describe('Authorized users with settings_access or Administrator role', () => {
      const authorizedUser = {
        id: 1,
        role_name: 'Receptionist',
        permissions: ['settings_access'],
      };

      const adminUser = {
        id: 2,
        role_name: 'Administrator',
        permissions: [],
      };

      it('allows settings_access user to change channel and validates inputs', async () => {
        setMockUser(authorizedUser);
        const validReq = new Request('http://localhost/api/updates/channel', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ channel: 'beta' }),
        });
        const validRes = await postUpdateChannel(validReq);
        expect(validRes.status).toBe(200);

        const invalidReq = new Request('http://localhost/api/updates/channel', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ channel: 'unsupported-channel' }),
        });
        const invalidRes = await postUpdateChannel(invalidReq);
        expect(invalidRes.status).toBe(400);
      });

      it('allows settings_access user to trigger update check', async () => {
        setMockUser(authorizedUser);
        vi.spyOn(UpdateManager.getInstance(), 'checkForUpdates').mockResolvedValue(null);

        const req = new Request('http://localhost/api/updates/check', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ force: true }),
        });
        const res = await postUpdateCheck(req);
        expect(res.status).toBe(200);
      });

      it('allows administrator to trigger download and install operations', async () => {
        setMockUser(adminUser);
        vi.spyOn(UpdateManager.getInstance(), 'startDownload').mockResolvedValue('C:\\staged\\pkg.zip');
        vi.spyOn(UpdateManager.getInstance(), 'applyUpdate').mockReturnValue({
          success: true,
          message: 'Updater launched',
        } as any);

        const dlReq = new Request('http://localhost/api/updates/download', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ wait: true }),
        });
        const dlRes = await postUpdateDownload(dlReq);
        expect(dlRes.status).toBe(200);

        const installReq = new Request('http://localhost/api/updates/install', { method: 'POST' });
        const installRes = await postUpdateInstall(installReq);
        expect(installRes.status).toBe(200);
        const installData = await installRes.json();
        expect(installData.success).toBe(true);
      });
    });
  });

  describe('2. Patient Financial Fields Redaction', () => {
    const syntheticPatient = {
      id: 42,
      first_name: 'Layla',
      last_name: 'Hassan',
      file_number: 'P-0042',
      national_id: '987654321',
      total_outstanding: 250.75,
      total_billed: 1200.0,
      total_paid: 949.25,
      is_active: true,
    };

    it('rejects unauthenticated GET /api/patients/:id with 401', async () => {
      setMockUser(null);
      const req = new Request('http://localhost/api/patients/42');
      const res = await getPatientById(req, { params: { id: '42' } });
      expect(res.status).toBe(401);
    });

    it('rejects caller without view_patients with 403', async () => {
      setMockUser({ id: 5, role_name: 'Assistant', permissions: ['view_appointments'] });
      const req = new Request('http://localhost/api/patients/42');
      const res = await getPatientById(req, { params: { id: '42' } });
      expect(res.status).toBe(403);
    });

    it('redacts total_outstanding, total_billed, and total_paid when caller lacks view_financial', async () => {
      setMockUser({ id: 5, role_name: 'Assistant', permissions: ['view_patients'] });
      setMockSqlHandler((strings: any) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);
        if (query.includes('FROM dental_patients')) {
          return [{ ...syntheticPatient }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/patients/42');
      const res = await getPatientById(req, { params: { id: '42' } });
      expect(res.status).toBe(200);
      const data = await res.json();

      expect(data.patient.id).toBe(42);
      expect(data.patient.first_name).toBe('Layla');
      expect(data.patient.total_outstanding).toBeUndefined();
      expect(data.patient.total_billed).toBeUndefined();
      expect(data.patient.total_paid).toBeUndefined();
    });

    it('preserves total_outstanding, total_billed, and total_paid when caller has view_financial', async () => {
      setMockUser({ id: 6, role_name: 'Accountant', permissions: ['view_patients', 'view_financial'] });
      setMockSqlHandler((strings: any) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);
        if (query.includes('FROM dental_patients')) {
          return [{ ...syntheticPatient }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/patients/42');
      const res = await getPatientById(req, { params: { id: '42' } });
      expect(res.status).toBe(200);
      const data = await res.json();

      expect(data.patient.total_outstanding).toBe(250.75);
      expect(data.patient.total_billed).toBe(1200.0);
      expect(data.patient.total_paid).toBe(949.25);
    });

    it('preserves patient financial fields for Administrator', async () => {
      setMockUser({ id: 1, role_name: 'Administrator', permissions: [] });
      setMockSqlHandler((strings: any) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);
        if (query.includes('FROM dental_patients')) {
          return [{ ...syntheticPatient }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/patients/42');
      const res = await getPatientById(req, { params: { id: '42' } });
      expect(res.status).toBe(200);
      const data = await res.json();

      expect(data.patient.total_outstanding).toBe(250.75);
      expect(data.patient.total_billed).toBe(1200.0);
      expect(data.patient.total_paid).toBe(949.25);
    });

    it('redacts total_outstanding in patient list GET /api/patients for callers lacking view_financial', async () => {
      setMockUser({ id: 5, role_name: 'Doctor', permissions: ['view_patients'] });
      setMockSqlHandler((strings: any) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);
        if (query.includes('SELECT COUNT(*) FROM dental_patients')) {
          return [{ count: '2' }];
        }
        if (query.includes('FROM dental_patients p')) {
          return [
            { id: 1, first_name: 'A', total_outstanding: 100 },
            { id: 2, first_name: 'B', total_outstanding: 250 },
          ];
        }
        return [];
      });

      const req = new Request('http://localhost/api/patients');
      const res = await getPatients(req);
      expect(res.status).toBe(200);
      const data = await res.json();

      expect(data.patients).toHaveLength(2);
      expect(data.patients[0].total_outstanding).toBeUndefined();
      expect(data.patients[1].total_outstanding).toBeUndefined();
    });

    it('preserves total_outstanding in patient list GET /api/patients for callers with view_financial', async () => {
      setMockUser({ id: 6, role_name: 'Accountant', permissions: ['view_patients', 'view_financial'] });
      setMockSqlHandler((strings: any) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);
        if (query.includes('SELECT COUNT(*) FROM dental_patients')) {
          return [{ count: '2' }];
        }
        if (query.includes('FROM dental_patients p')) {
          return [
            { id: 1, first_name: 'A', total_outstanding: 100 },
            { id: 2, first_name: 'B', total_outstanding: 250 },
          ];
        }
        return [];
      });

      const req = new Request('http://localhost/api/patients');
      const res = await getPatients(req);
      expect(res.status).toBe(200);
      const data = await res.json();

      expect(data.patients[0].total_outstanding).toBe(100);
      expect(data.patients[1].total_outstanding).toBe(250);
    });
  });

  describe('3. Appointment Procedure Cost & Lab Production Cost Redaction', () => {
    const syntheticLabOrder = {
      id: 101,
      item_name: 'Porcelain Crown',
      lab_name: 'Delta Dental Lab',
      status: 'in_progress',
      cost: 45.0, // Internal lab production cost (sensitive)
      patient_fee: 150.0, // Patient fee (sensitive)
    };

    const syntheticProcedure = {
      id: 201,
      template_name: 'Root Canal Therapy',
      cost: 300.0,
      default_cost: 350.0,
      cost_override: 300.0,
      original_unit_price: 350.0,
      discounted_unit_price: 300.0,
      status: 'completed',
    };

    it('rejects unauthenticated GET /api/appointments with 401', async () => {
      setMockUser(null);
      const req = new Request('http://localhost/api/appointments');
      const res = await getAppointments(req);
      expect(res.status).toBe(401);
    });

    it('rejects caller without view_appointments with 403', async () => {
      setMockUser({ id: 8, role_name: 'Lab Tech', permissions: ['view_labs'] });
      const req = new Request('http://localhost/api/appointments');
      const res = await getAppointments(req);
      expect(res.status).toBe(403);
    });

    it('redacts lab order cost, patient_fee, and procedure costs in GET /api/appointments when lacking view_financial', async () => {
      setMockUser({ id: 9, role_name: 'Doctor', permissions: ['view_appointments'] });
      setMockSqlHandler((stringsOrQuery: any) => {
        const query = typeof stringsOrQuery === 'string' ? stringsOrQuery : stringsOrQuery.join('');
        if (query.includes('FROM dental_appointments')) {
          return [
            {
              id: 77,
              patient_name: 'Omar Farooq',
              procedures: [{ ...syntheticProcedure }],
              lab_orders: [{ ...syntheticLabOrder }],
            },
          ];
        }
        return [];
      });

      const req = new Request('http://localhost/api/appointments');
      const res = await getAppointments(req);
      expect(res.status).toBe(200);
      const data = await res.json();

      const appt = data.appointments[0];
      expect(appt.patient_name).toBe('Omar Farooq');

      // Sensitive lab cost and procedure costs redacted; patient_fee visible with view_appointments
      expect(appt.lab_orders[0].cost).toBeUndefined();
      expect(appt.lab_orders[0].patient_fee).toBe(150.0);
      expect(appt.lab_orders[0].item_name).toBe('Porcelain Crown');

      // Sensitive procedure financials redacted
      expect(appt.procedures[0].cost).toBeUndefined();
      expect(appt.procedures[0].default_cost).toBeUndefined();
      expect(appt.procedures[0].template_name).toBe('Root Canal Therapy');
    });

    it('preserves lab order cost, patient_fee, and procedure costs in GET /api/appointments when user has view_financial', async () => {
      setMockUser({ id: 1, role_name: 'Finance Manager', permissions: ['view_appointments', 'view_financial'] });
      setMockSqlHandler((stringsOrQuery: any) => {
        const query = typeof stringsOrQuery === 'string' ? stringsOrQuery : stringsOrQuery.join('');
        if (query.includes('FROM dental_appointments')) {
          return [
            {
              id: 77,
              patient_name: 'Omar Farooq',
              procedures: [{ ...syntheticProcedure }],
              lab_orders: [{ ...syntheticLabOrder }],
            },
          ];
        }
        return [];
      });

      const req = new Request('http://localhost/api/appointments');
      const res = await getAppointments(req);
      expect(res.status).toBe(200);
      const data = await res.json();

      const appt = data.appointments[0];
      expect(appt.lab_orders[0].cost).toBe(45.0);
      expect(appt.lab_orders[0].patient_fee).toBe(150.0);
      expect(appt.procedures[0].cost).toBe(300.0);
    });

    it('redacts lab order and procedure costs in GET /api/appointments/:id when caller lacks view_financial', async () => {
      setMockUser({ id: 9, role_name: 'Assistant', permissions: ['view_appointments'] });
      setMockSqlHandler((strings: any) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);
        if (query.includes('FROM dental_appointments')) {
          return [{ id: 77, notes: 'Follow-up' }];
        }
        if (query.includes('FROM dental_appointment_procedures')) {
          return [{ ...syntheticProcedure }];
        }
        if (query.includes('FROM dental_lab_orders')) {
          return [{ ...syntheticLabOrder }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/appointments/77');
      const res = await getAppointmentById(req, { params: { id: '77' } });
      expect(res.status).toBe(200);
      const data = await res.json();

      expect(data.lab_orders[0].cost).toBeUndefined();
      expect(data.lab_orders[0].patient_fee).toBeUndefined();
      expect(data.procedures[0].default_cost).toBeUndefined();
      expect(data.procedures[0].cost_override).toBeUndefined();
      expect(data.procedures[0].original_unit_price).toBeUndefined();
      expect(data.procedures[0].discounted_unit_price).toBeUndefined();
    });

    it('preserves lab order and procedure costs in GET /api/appointments/:id for Administrator', async () => {
      setMockUser({ id: 1, role_name: 'Administrator', permissions: [] });
      setMockSqlHandler((strings: any) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);
        if (query.includes('FROM dental_appointments')) {
          return [{ id: 77, notes: 'Follow-up' }];
        }
        if (query.includes('FROM dental_appointment_procedures')) {
          return [{ ...syntheticProcedure }];
        }
        if (query.includes('FROM dental_lab_orders')) {
          return [{ ...syntheticLabOrder }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/appointments/77');
      const res = await getAppointmentById(req, { params: { id: '77' } });
      expect(res.status).toBe(200);
      const data = await res.json();

      expect(data.lab_orders[0].cost).toBe(45.0);
      expect(data.lab_orders[0].patient_fee).toBe(150.0);
      expect(data.procedures[0].default_cost).toBe(350.0);
      expect(data.procedures[0].discounted_unit_price).toBe(300.0);
    });

    it('sanitizes data via populateAppointmentData when userContext lacks view_financial', async () => {
      setMockSqlHandler(() => [
        {
          id: 77,
          procedures: [{ ...syntheticProcedure }],
          lab_orders: [{ ...syntheticLabOrder }],
        },
      ]);

      const staffContext = { id: 9, role_name: 'Doctor', permissions: ['view_appointments'] };
      const sanitized = await populateAppointmentData(77, staffContext);

      expect(sanitized.lab_orders[0].cost).toBeUndefined();
      expect(sanitized.lab_orders[0].patient_fee).toBe(150.0);
      expect(sanitized.procedures[0].cost).toBeUndefined();
      expect(sanitized.procedures[0].default_cost).toBeUndefined();

      const guestContext = { id: 99, role_name: 'Guest', permissions: [] };
      const guestSanitized = await populateAppointmentData(77, guestContext);
      expect(guestSanitized.lab_orders[0].cost).toBeUndefined();
      expect(guestSanitized.lab_orders[0].patient_fee).toBeUndefined();

      const adminContext = { id: 1, role_name: 'Administrator', permissions: [] };
      const preserved = await populateAppointmentData(77, adminContext);

      expect(preserved.lab_orders[0].cost).toBe(45.0);
      expect(preserved.lab_orders[0].patient_fee).toBe(150.0);
      expect(preserved.procedures[0].cost).toBe(300.0);
    });
  });

  describe('4. Commission Deletion & Sync Permission Hardening', () => {
    it('rejects unauthenticated DELETE /api/commissions/:id with 401', async () => {
      setMockUser(null);
      const req = new Request('http://localhost/api/commissions/10', { method: 'DELETE' });
      const res = await deleteCommissionById(req, { params: { id: '10' } });
      expect(res.status).toBe(401);
    });

    it('rejects user without edit_financial with 403 on DELETE /api/commissions/:id', async () => {
      setMockUser({ id: 12, role_name: 'Doctor', permissions: ['view_financial'] });
      const req = new Request('http://localhost/api/commissions/10', { method: 'DELETE' });
      const res = await deleteCommissionById(req, { params: { id: '10' } });
      expect(res.status).toBe(403);
      const data = await res.json();
      expect(data.error).toContain('Forbidden');
    });

    it('allows non-administrator with edit_financial to delete commission (proves financial_management bug resolved)', async () => {
      // In the audit, commission deletion previously checked for non-existent "financial_management" permission,
      // which blocked legitimate non-admin staff with edit_financial.
      setMockUser({
        id: 14,
        role_name: 'Billing Specialist',
        permissions: ['view_financial', 'edit_financial'],
      });
      setMockSqlHandler(() => []);

      const req = new Request('http://localhost/api/commissions/10', { method: 'DELETE' });
      const res = await deleteCommissionById(req, { params: { id: '10' } });
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.success).toBe(true);
    });

    it('allows Administrator to delete commission', async () => {
      setMockUser({ id: 1, role_name: 'Administrator', permissions: [] });
      setMockSqlHandler(() => []);

      const req = new Request('http://localhost/api/commissions/10', { method: 'DELETE' });
      const res = await deleteCommissionById(req, { params: { id: '10' } });
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.success).toBe(true);
    });

    it('rejects user without edit_financial with 403 on POST /api/commissions/sync', async () => {
      setMockUser({ id: 12, role_name: 'Doctor', permissions: ['view_financial'] });
      const req = new Request('http://localhost/api/commissions/sync', { method: 'POST' });
      const res = await postCommissionsSync(req);
      expect(res.status).toBe(403);
    });

    it('allows non-administrator with edit_financial to call POST /api/commissions/sync', async () => {
      setMockUser({
        id: 14,
        role_name: 'Billing Specialist',
        permissions: ['view_financial', 'edit_financial'],
      });
      // Mock empty invoices to process
      setMockSqlHandler(() => []);

      const req = new Request('http://localhost/api/commissions/sync', { method: 'POST' });
      const res = await postCommissionsSync(req);
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.success).toBe(true);
    });
  });
});
