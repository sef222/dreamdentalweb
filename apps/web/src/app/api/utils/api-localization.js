import enDict from "../../../locales/en.json";
import arDict from "../../../locales/ar.json";

/**
 * Standard machine-readable error codes for API integrity errors.
 */
export const ERROR_CODES = {
  UNAUTHORIZED: "UNAUTHORIZED",
  FORBIDDEN: "FORBIDDEN",
  NOT_FOUND: "NOT_FOUND",
  INVALID_INPUT: "INVALID_INPUT",
  CONFLICT: "CONFLICT",
  INVOICED_ORDER_MUTATION_PROHIBITED: "INVOICED_ORDER_MUTATION_PROHIBITED",
  ALREADY_INVOICED: "ALREADY_INVOICED",
  INVOICE_ZERO_LINE_ITEMS: "INVOICE_ZERO_LINE_ITEMS",
  INVOICE_CANCEL_NOT_ALLOWED: "INVOICE_CANCEL_NOT_ALLOWED",
  PAYMENT_CANCELLED_INVOICE: "PAYMENT_CANCELLED_INVOICE",
  PAYMENT_EXCEEDS_BALANCE: "PAYMENT_EXCEEDS_BALANCE",
  COMMISSION_DISBURSED_IMMUTABLE: "COMMISSION_DISBURSED_IMMUTABLE",
  APPOINTMENT_CONFLICT: "APPOINTMENT_CONFLICT",
  INVENTORY_RECONCILIATION_FAILED: "INVENTORY_RECONCILIATION_FAILED",
};

/**
 * Extracts client preferred locale from the request.
 * Inspects X-Language, Accept-Language, and dental_language cookie.
 * Defaults to "en".
 */
export function getRequestLocale(request) {
  if (!request || !request.headers) return "en";

  try {
    const xLang = request.headers.get("x-language") || request.headers.get("x-lang");
    if (xLang && xLang.toLowerCase().startsWith("ar")) return "ar";

    const acceptLang = request.headers.get("accept-language");
    if (acceptLang) {
      const primary = acceptLang.split(",")[0].trim().toLowerCase();
      if (primary.startsWith("ar")) return "ar";
    }

    const cookieHeader = request.headers.get("cookie");
    if (cookieHeader && /(?:^|;\s*)dental_language=ar(?:\b|;)/.test(cookieHeader)) {
      return "ar";
    }
  } catch (e) {
    // Fall back to en on any header read issues
  }

  return "en";
}

/**
 * Interpolates variables formatted as {paramName} in template string.
 */
export function interpolate(template, params = {}) {
  if (!template || typeof template !== "string") return template || "";
  if (!params || typeof params !== "object") return template;

  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, key) => {
    return params[key] !== undefined && params[key] !== null ? String(params[key]) : match;
  });
}

/**
 * Localizes a message key using the project dictionary.
 * Falls back to English dictionary and then the raw key.
 */
export function localizeMessage(key, lang = "en", params = {}) {
  if (!key) return "";

  const isAr = lang === "ar";
  const dict = isAr ? arDict : enDict;
  let template = dict[key];

  if (!template && isAr) {
    template = enDict[key] || key;
  } else if (!template) {
    template = key;
  }

  return interpolate(template, params);
}

/**
 * Creates a standardized JSON Response for an API error.
 * Preserves the stable contract: { error: string, code?: string, ...extra }
 * When Arabic is requested, returns the localized Arabic message in `error`
 * and provides the canonical English message in `error_en`.
 */
export function createApiErrorResponse(request, messageKey, status = 400, options = {}) {
  const { code, params = {}, ...extra } = options;
  const lang = getRequestLocale(request);

  const canonicalEn = localizeMessage(messageKey, "en", params);
  const localizedMessage = localizeMessage(messageKey, lang, params);

  const payload = {
    error: localizedMessage,
    ...(code ? { code } : {}),
    ...(lang === "ar" ? { error_en: canonicalEn } : {}),
    ...extra,
  };

  return Response.json(payload, { status });
}

export const apiError = createApiErrorResponse;
