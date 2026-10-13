"use client";
import { useEffect, useState } from "react";
import { useLanguage } from "@/utils/useLanguage";

const copy = {
  en: {
    management: "Management System",
    localMode: "Dream Dental Management System - Local Offline Mode",
    initializing: "Initializing...",
    initialSetup: "Initial Setup",
    setupHelp: "Create the administrator account to get started",
    signIn: "Sign In",
    signInHelp: "Enter your credentials to access the system",
    firstName: "First Name",
    lastName: "Last Name",
    email: "Email Address",
    password: "Password",
    confirmPassword: "Confirm Password",
    minPassword: "Min. 8 characters",
    repeatPassword: "Repeat password",
    yourPassword: "Your password",
    createAccount: "Create Administrator Account",
    creatingAccount: "Creating Account...",
    signingIn: "Signing in...",
    signInButton: "Sign In to Dashboard",
    loginFailed: "Login failed",
    setupFailed: "Setup failed",
    passwordMismatch: "Passwords do not match",
    connectionError: "Connection error. Please try again.",
  },
  ar: {
    management: "نظام إدارة العيادة",
    localMode: "نظام Dream Dental - وضع محلي",
    initializing: "جار التجهيز...",
    initialSetup: "الإعداد الأول",
    setupHelp: "أنشئ حساب المدير للبدء",
    signIn: "تسجيل الدخول",
    signInHelp: "أدخل بياناتك للوصول إلى النظام",
    firstName: "الاسم الأول",
    lastName: "اسم العائلة",
    email: "البريد الإلكتروني",
    password: "كلمة المرور",
    confirmPassword: "تأكيد كلمة المرور",
    minPassword: "8 أحرف على الأقل",
    repeatPassword: "أعد كتابة كلمة المرور",
    yourPassword: "كلمة المرور",
    createAccount: "إنشاء حساب المدير",
    creatingAccount: "جار إنشاء الحساب...",
    signingIn: "جار تسجيل الدخول...",
    signInButton: "الدخول إلى لوحة التحكم",
    loginFailed: "فشل تسجيل الدخول",
    setupFailed: "فشل الإعداد",
    passwordMismatch: "كلمتا المرور غير متطابقتين",
    connectionError: "تعذر الاتصال. حاول مرة أخرى.",
  },
};

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [setupMode, setSetupMode] = useState(false);
  const [setupData, setSetupData] = useState({
    email: "",
    password: "",
    confirm: "",
    first_name: "",
    last_name: "",
  });
  const [setupLoading, setSetupLoading] = useState(false);
  const [checkingSetup, setCheckingSetup] = useState(true);
  const { language, isRTL } = useLanguage();
  const text = copy[language] || copy.en;

  useEffect(() => {
    (async () => {
      try {
        const meRes = await fetch("/api/auth/me");
        if (meRes.ok) {
          window.location.href = "/dashboard";
          return;
        }
      } catch (e) {}

      fetch("/api/auth/setup")
        .then((r) => r.json())
        .then((d) => {
          setSetupMode(d.setup_required);
          setCheckingSetup(false);
        })
        .catch(() => setCheckingSetup(false));
    })();
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || text.loginFailed);
        setLoading(false);
        return;
      }
      if (data.token) {
        sessionStorage.setItem("dental_token", data.token);
      }
      sessionStorage.setItem("dental_user", JSON.stringify(data.user));
      window.location.href = "/dashboard";
    } catch (e) {
      setError(text.connectionError);
      setLoading(false);
    }
  };

  const handleSetup = async (e) => {
    e.preventDefault();
    setError("");
    if (setupData.password !== setupData.confirm) {
      setError(text.passwordMismatch);
      return;
    }
    setSetupLoading(true);
    try {
      const res = await fetch("/api/auth/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(setupData),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || text.setupFailed);
        setSetupLoading(false);
        return;
      }
      setSetupMode(false);
      setEmail(setupData.email);
    } catch (e) {
      setError(text.setupFailed);
      setSetupLoading(false);
    }
  };

  if (checkingSetup) {
    return (
      <CenteredPage isRTL={isRTL}>
        <div style={{ textAlign: "center" }}>
          <img
            src="/dreamdental-wordmark-dark.svg"
            alt="Dream Dental"
            style={{ height: 38, width: "auto", margin: "0 auto", display: "block" }}
          />
          <div style={{ color: "#94A3B8", marginTop: 16, fontSize: 14 }}>
            {text.initializing}
          </div>
        </div>
      </CenteredPage>
    );
  }

  return (
    <CenteredPage isRTL={isRTL}>
      <div style={{ width: "100%", maxWidth: 420 }}>
        <div style={{ textAlign: "center", marginBottom: 40 }}>
          <img
            src="/dreamdental-wordmark-dark.svg"
            alt="Dream Dental"
            style={{ height: 44, width: "auto", margin: "0 auto 16px auto", display: "block" }}
          />
          <p style={{ color: "#94A3B8", fontSize: 14, margin: "0" }}>
            {text.management}
          </p>
        </div>

        <div style={cardStyle}>
          {setupMode ? (
            <>
              <FormHeader title={text.initialSetup} help={text.setupHelp} />
              <ErrorMessage error={error} />
              <form onSubmit={handleSetup}>
                <div style={twoColumnStyle}>
                  <Field
                    label={text.firstName}
                    value={setupData.first_name}
                    onChange={(value) =>
                      setSetupData((p) => ({ ...p, first_name: value }))
                    }
                    placeholder="Ahmed"
                    required
                  />
                  <Field
                    label={text.lastName}
                    value={setupData.last_name}
                    onChange={(value) =>
                      setSetupData((p) => ({ ...p, last_name: value }))
                    }
                    placeholder="Hassan"
                    required
                  />
                </div>
                <Field
                  label={text.email}
                  type="email"
                  value={setupData.email}
                  onChange={(value) =>
                    setSetupData((p) => ({ ...p, email: value }))
                  }
                  placeholder="admin@dreamdental.com"
                  required
                />
                <Field
                  label={text.password}
                  type="password"
                  value={setupData.password}
                  onChange={(value) =>
                    setSetupData((p) => ({ ...p, password: value }))
                  }
                  placeholder={text.minPassword}
                  minLength={8}
                  required
                />
                <Field
                  label={text.confirmPassword}
                  type="password"
                  value={setupData.confirm}
                  onChange={(value) =>
                    setSetupData((p) => ({ ...p, confirm: value }))
                  }
                  placeholder={text.repeatPassword}
                  required
                />
                <button type="submit" disabled={setupLoading} style={btnStyle}>
                  {setupLoading ? text.creatingAccount : text.createAccount}
                </button>
              </form>
            </>
          ) : (
            <>
              <FormHeader title={text.signIn} help={text.signInHelp} />
              <ErrorMessage error={error} />
              <form onSubmit={handleLogin}>
                <Field
                  label={text.email}
                  type="email"
                  value={email}
                  onChange={setEmail}
                  placeholder="you@dreamdental.com"
                  autoFocus
                  required
                />
                <Field
                  label={text.password}
                  type="password"
                  value={password}
                  onChange={setPassword}
                  placeholder={text.yourPassword}
                  required
                />
                <button type="submit" disabled={loading} style={btnStyle}>
                  {loading ? text.signingIn : text.signInButton}
                </button>
              </form>
            </>
          )}
        </div>

        <p style={footerStyle}>{text.localMode}</p>
      </div>
    </CenteredPage>
  );
}

function CenteredPage({ children, isRTL }) {
  return (
    <div
      style={{
        minHeight: "100vh",
        backgroundColor: "#18252B", // Dream Dental Deep Ink Dark
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: isRTL
          ? "'IBM Plex Sans Arabic', sans-serif"
          : "Inter, sans-serif",
        direction: isRTL ? "rtl" : "ltr",
        padding: "20px",
      }}
    >
      {children}
    </div>
  );
}

function FormHeader({ title, help }) {
  return (
    <div style={{ marginBottom: 24 }}>
      <h2 style={{ fontSize: 18, fontWeight: 600, color: "var(--text-main)", margin: 0 }}>
        {title}
      </h2>
      <p style={{ fontSize: 13, color: "var(--text-secondary)", margin: "4px 0 0" }}>
        {help}
      </p>
    </div>
  );
}

function ErrorMessage({ error }) {
  if (!error) return null;
  return <div style={errorStyle}>{error}</div>;
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  required,
  minLength,
  autoFocus,
}) {
  return (
    <div style={{ marginBottom: 12, textAlign: "start" }}>
      <label style={labelStyle}>{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        minLength={minLength}
        autoFocus={autoFocus}
        style={{
          ...inputStyle,
          textAlign: "start",
          direction: (type === "email" || type === "password") ? "ltr" : "inherit",
        }}
        placeholder={placeholder}
      />
    </div>
  );
}

const titleStyle = {
  fontSize: 24,
  fontWeight: 700,
  color: "var(--text-main)",
  margin: 0,
};

const cardStyle = {
  backgroundColor: "var(--bg-card)",
  border: "1px solid var(--border-color)",
  borderRadius: "var(--radius-lg)",
  padding: 32,
  boxShadow: "var(--shadow-md)",
};

const twoColumnStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
  gap: 12,
};

const labelStyle = {
  display: "block",
  fontSize: 13,
  fontWeight: 500,
  color: "var(--text-main)",
  marginBottom: 6,
};

const inputStyle = {
  width: "100%",
  padding: "9px 12px",
  border: "1px solid var(--border-color)",
  borderRadius: "var(--radius-md)",
  fontSize: 14,
  color: "var(--text-main)",
  backgroundColor: "var(--bg-app)",
  outline: "none",
  boxSizing: "border-box",
  fontFamily: "inherit",
  transition: "border-color 0.15s ease",
};

const btnStyle = {
  width: "100%",
  padding: "10px 16px",
  backgroundColor: "var(--primary)",
  color: "#FFFFFF",
  border: "none",
  borderRadius: "var(--radius-md)",
  fontSize: 14,
  fontWeight: 600,
  cursor: "pointer",
  fontFamily: "inherit",
  transition: "background-color 0.15s ease",
};

const errorStyle = {
  backgroundColor: "var(--danger-bg)",
  border: "1px solid var(--danger-border)",
  borderRadius: "var(--radius-md)",
  padding: "10px 14px",
  color: "var(--danger)",
  fontSize: 13,
  marginBottom: 16,
};

const footerStyle = {
  textAlign: "center",
  color: "var(--text-muted)",
  fontSize: 12,
  marginTop: 24,
};
