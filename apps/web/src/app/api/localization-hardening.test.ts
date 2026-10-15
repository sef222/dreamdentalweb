import { describe, it, expect, vi, beforeEach } from 'vitest';
import enDict from '../../locales/en.json';
import arDict from '../../locales/ar.json';
import arMeta from '../../locales/ar.meta.json';
import crypto from 'node:crypto';
import {
  getRequestLocale,
  interpolate,
  localizeMessage,
  createApiErrorResponse,
  apiError,
  ERROR_CODES,
} from './utils/api-localization.js';
import { formatCurrency } from '../../utils/currency.js';
import { requireAuth, requirePermission } from './utils/auth-helper.js';

describe('Localization Hardening & Parity Verification (Phase 5)', () => {
  describe('1. Dictionary Parity & Metadata Integrity', () => {
    it('has exact matching keys in en.json and ar.json without missing keys', () => {
      const enKeys = Object.keys(enDict).sort();
      const arKeys = Object.keys(arDict).sort();

      expect(enKeys.length).toBe(arKeys.length);
      expect(enKeys.length).toBeGreaterThan(1200);

      const missingInAr = enKeys.filter((k) => !(k in arDict));
      const missingInEn = arKeys.filter((k) => !(k in enDict));

      expect(missingInAr).toEqual([]);
      expect(missingInEn).toEqual([]);
    });

    it('ensures all interpolation tokens match exactly across both locales', () => {
      const tokenRegex = /\{([a-zA-Z0-9_]+)\}/g;
      const mismatchedKeys: string[] = [];

      for (const [key, enText] of Object.entries(enDict)) {
        const arText = arDict[key as keyof typeof arDict];
        const enTokens = (enText.match(tokenRegex) || []).sort();
        const arTokens = (arText.match(tokenRegex) || []).sort();

        if (JSON.stringify(enTokens) !== JSON.stringify(arTokens)) {
          mismatchedKeys.push(key);
        }
      }

      expect(mismatchedKeys).toEqual([]);
    });

    it('validates SHA-256 metadata hashes in ar.meta.json for all canonical keys', () => {
      let mismatchCount = 0;
      for (const [key, enText] of Object.entries(enDict)) {
        const entry = arMeta.entries[key as keyof typeof arMeta.entries];
        expect(entry).toBeDefined();

        const expectedHash = crypto
          .createHash('sha256')
          .update(enText.trim(), 'utf8')
          .digest('hex');

        if (entry.sourceHash !== expectedHash) {
          mismatchCount++;
        }
      }

      expect(mismatchCount).toBe(0);
    });

    it('replaces machine translation "Created" with culturally natural Arabic "تم الإنشاء"', () => {
      expect(arDict['Created']).toBe('تم الإنشاء');
      expect(arDict['Created']).not.toBe('مخلوق');
    });
  });

  describe('2. Request Locale Detection', () => {
    it('extracts Arabic from x-language header', () => {
      const req = new Request('http://localhost/api/test', {
        headers: { 'x-language': 'ar' },
      });
      expect(getRequestLocale(req)).toBe('ar');
    });

    it('extracts Arabic from x-lang header with regional tag (ar-EG)', () => {
      const req = new Request('http://localhost/api/test', {
        headers: { 'x-lang': 'ar-EG' },
      });
      expect(getRequestLocale(req)).toBe('ar');
    });

    it('extracts Arabic from Accept-Language header', () => {
      const req = new Request('http://localhost/api/test', {
        headers: { 'Accept-Language': 'ar-SA,ar;q=0.9,en;q=0.8' },
      });
      expect(getRequestLocale(req)).toBe('ar');
    });

    it('extracts Arabic from dental_language cookie', () => {
      const req = new Request('http://localhost/api/test', {
        headers: { Cookie: 'auth_token=abc; dental_language=ar; theme=light' },
      });
      expect(getRequestLocale(req)).toBe('ar');
    });

    it('defaults to English when no Arabic indicator is present', () => {
      const req1 = new Request('http://localhost/api/test');
      expect(getRequestLocale(req1)).toBe('en');

      const req2 = new Request('http://localhost/api/test', {
        headers: { 'Accept-Language': 'en-US,en;q=0.9' },
      });
      expect(getRequestLocale(req2)).toBe('en');

      const req3 = new Request('http://localhost/api/test', {
        headers: { 'x-language': 'fr' },
      });
      expect(getRequestLocale(req3)).toBe('en');
    });
  });

  describe('3. Template Interpolation & Message Localization', () => {
    it('interpolates multiple named parameters correctly in English', () => {
      const template =
        'Cannot invoice lab order #{id} ("{item_name}"). It is already invoiced under Invoice #{invoice_number}.';
      const result = interpolate(template, {
        id: 42,
        item_name: 'Zirconia Crown',
        invoice_number: 'INV-2026-001',
      });
      expect(result).toBe(
        'Cannot invoice lab order #42 ("Zirconia Crown"). It is already invoiced under Invoice #INV-2026-001.'
      );
    });

    it('interpolates multiple named parameters correctly in Arabic', () => {
      const key =
        'Cannot invoice lab order #{id} ("{item_name}"). It is already invoiced under Invoice #{invoice_number}.';
      const localized = localizeMessage(key, 'ar', {
        id: 42,
        item_name: 'Zirconia Crown',
        invoice_number: 'INV-2026-001',
      });
      expect(localized).toBe(
        'لا يمكن فوترة طلب المعمل رقم #42 ("Zirconia Crown"). تمت فوترته بالفعل ضمن الفاتورة رقم #INV-2026-001.'
      );
    });

    it('safely handles missing parameters without inserting undefined', () => {
      const template = 'Procedure {name} on tooth {tooth}';
      const result = interpolate(template, { name: 'Filling' });
      expect(result).toBe('Procedure Filling on tooth {tooth}');
    });

    it('falls back to key string when translation key is unknown', () => {
      const unknownKey = 'A completely new system diagnostic error';
      expect(localizeMessage(unknownKey, 'ar')).toBe(unknownKey);
    });
  });

  describe('4. API Error Standardization Contract', () => {
    it('returns stable { error, code } JSON response in English by default', async () => {
      const req = new Request('http://localhost/api/financial/invoices');
      const res = apiError(
        req,
        'Cannot create an invoice with total greater than zero and no line items',
        400,
        { code: ERROR_CODES.INVOICE_ZERO_LINE_ITEMS }
      );

      expect(res.status).toBe(400);
      const data = await res.json();
      expect(data).toEqual({
        error:
          'Cannot create an invoice with total greater than zero and no line items',
        code: 'INVOICE_ZERO_LINE_ITEMS',
      });
      // In English default mode, error_en is omitted to preserve exact test compatibility
      expect(data.error_en).toBeUndefined();
    });

    it('returns localized Arabic message and preserves canonical English in error_en for Arabic requests', async () => {
      const req = new Request('http://localhost/api/financial/invoices', {
        headers: { 'Accept-Language': 'ar' },
      });
      const res = apiError(
        req,
        'Cannot create an invoice with total greater than zero and no line items',
        400,
        { code: ERROR_CODES.INVOICE_ZERO_LINE_ITEMS }
      );

      expect(res.status).toBe(400);
      const data = await res.json();
      expect(data.code).toBe('INVOICE_ZERO_LINE_ITEMS');
      expect(data.error).toBe('لا يمكن إنشاء فاتورة بإجمالي أكبر من صفر بدون بنود');
      expect(data.error_en).toBe(
        'Cannot create an invoice with total greater than zero and no line items'
      );
    });

    it('localizes auth errors (requireAuth and requirePermission) with stable machine codes', async () => {
      const reqEn = new Request('http://localhost/api/patients');
      const deniedEn = requirePermission(null, 'view_patients', reqEn);
      expect(deniedEn).not.toBeNull();
      const dataEn = await deniedEn.json();
      expect(deniedEn.status).toBe(401);
      expect(dataEn.code).toBe('UNAUTHORIZED');
      expect(dataEn.error).toBe('Unauthorized');

      const reqAr = new Request('http://localhost/api/patients', {
        headers: { 'x-language': 'ar' },
      });
      const deniedAr = requirePermission(null, 'view_patients', reqAr);
      expect(deniedAr).not.toBeNull();
      const dataAr = await deniedAr.json();
      expect(deniedAr.status).toBe(401);
      expect(dataAr.code).toBe('UNAUTHORIZED');
      expect(dataAr.error).toBe('غير مصرح');
      expect(dataAr.error_en).toBe('Unauthorized');

      const forbiddenUser = { id: 99, role_name: 'Guest', permissions: [] };
      const forbiddenAr = requirePermission(forbiddenUser, 'edit_financial', reqAr);
      expect(forbiddenAr).not.toBeNull();
      const dataForbiddenAr = await forbiddenAr.json();
      expect(forbiddenAr.status).toBe(403);
      expect(dataForbiddenAr.code).toBe('FORBIDDEN');
      expect(dataForbiddenAr.error).toBe('محظور: صلاحيات غير كافية');
      expect(dataForbiddenAr.error_en).toBe('Forbidden: insufficient permissions');
    });

    it('localizes invoiced lab order mutation errors with parameter interpolation', async () => {
      const req = new Request('http://localhost/api/treatment-plans/10', {
        headers: { 'Accept-Language': 'ar-EG,ar;q=0.9' },
      });
      const res = apiError(
        req,
        'Cannot delete procedure linked to invoiced lab order #{id} ("{item_name}"). Void or cancel Invoice #{invoice_number} first.',
        400,
        {
          code: ERROR_CODES.INVOICED_ORDER_MUTATION_PROHIBITED,
          params: {
            id: 88,
            item_name: 'Porcelain Veneer',
            invoice_number: 'INV-2026-999',
          },
        }
      );

      const data = await res.json();
      expect(res.status).toBe(400);
      expect(data.code).toBe('INVOICED_ORDER_MUTATION_PROHIBITED');
      expect(data.error).toBe(
        'لا يمكن حذف إجراء مرتبط بطلب معمل مفوتر رقم #88 ("Porcelain Veneer"). يرجى إلغاء الفاتورة رقم #INV-2026-999 أولاً.'
      );
      expect(data.error_en).toBe(
        'Cannot delete procedure linked to invoiced lab order #88 ("Porcelain Veneer"). Void or cancel Invoice #INV-2026-999 first.'
      );
    });
  });

  describe('5. RTL Currency & Financial Formatting', () => {
    it('formats currency in LTR with English standard ISO or symbol prefixes', () => {
      expect(formatCurrency(1500, 'EGP', { isRTL: false })).toBe('EGP 1,500.00');
      expect(formatCurrency(250.5, 'SAR', { isRTL: false })).toBe('SAR 250.50');
      expect(formatCurrency(100, 'USD', { isRTL: false })).toBe('USD 100.00');
    });

    it('formats currency in RTL with Arabic symbols placed after the number', () => {
      expect(formatCurrency(1500, 'EGP', { isRTL: true })).toBe('1,500.00 ج.م');
      expect(formatCurrency(250.5, 'SAR', { isRTL: true })).toBe('250.50 ر.س');
      expect(formatCurrency(450, 'AED', { isRTL: true })).toBe('450.00 د.إ');
      expect(formatCurrency(85, 'KWD', { isRTL: true })).toBe('85.00 د.ك');
      expect(formatCurrency(120, 'USD', { isRTL: true })).toBe('120.00 $');
      expect(formatCurrency(90, 'EUR', { isRTL: true })).toBe('90.00 €');
    });

    it('supports custom digits in RTL formatting', () => {
      expect(formatCurrency(1500, 'EGP', { isRTL: true, digits: 0 })).toBe('1,500 ج.م');
      expect(formatCurrency(1500.758, 'SAR', { isRTL: true, digits: 3 })).toBe('1,500.758 ر.س');
    });

    it('formats zero and negative currency amounts correctly in RTL', () => {
      expect(formatCurrency(0, 'EGP', { isRTL: true })).toBe('0.00 ج.م');
      expect(formatCurrency(-75.25, 'EGP', { isRTL: true })).toBe('-75.25 ج.م');
    });
  });
});
