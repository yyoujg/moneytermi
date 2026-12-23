import { useEffect, useState, type FormEvent } from 'react';
import { Toaster, toast } from 'sonner';
import { supabase } from '../lib/supabase';
import { OTP_CODE_LENGTH, adminErrorMessage, isAdminEmail, normalizeOtpToken } from '../lib/admin';
import WordAdminPanel from '../components/admin/WordAdminPanel';
import CourseAdminPanel from '../components/admin/CourseAdminPanel';
import CourseWordPanel from '../components/admin/CourseWordPanel';
import './AdminScreen.css';

type AdminSession = {
  user: {
    email?: string | null;
  };
} | null;

type AdminTab = 'words' | 'courses' | 'mapping';

const TABS: { id: AdminTab; label: string }[] = [
  { id: 'words', label: '단어 관리' },
  { id: 'courses', label: '코스 관리' },
  { id: 'mapping', label: '코스-단어 매핑' },
];

function AdminLogin({ signedInAs, onSignOut }: { signedInAs: string | null; onSignOut: () => Promise<void> }) {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sentEmail, setSentEmail] = useState<string | null>(null);
  const [token, setToken] = useState('');
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  const requestLoginEmail = async (targetEmail: string) => {
    setError(null);
    setSubmitting(true);
    try {
      const redirectTo = `${window.location.origin}/admin`;
      const { error: otpError } = await supabase.auth.signInWithOtp({
        email: targetEmail,
        options: { emailRedirectTo: redirectTo },
      });
      if (otpError) throw otpError;
      setSentEmail(targetEmail);
      setTokenError(null);
    } catch (sendError) {
      setError(adminErrorMessage(sendError));
    } finally {
      setSubmitting(false);
    }
  };

  const sendLoginLink = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    const trimmed = email.trim().toLowerCase();
    if (!isAdminEmail(trimmed)) {
      setError('허용된 관리자 이메일이 아니에요.');
      return;
    }
    await requestLoginEmail(trimmed);
  };

  const resendLoginLink = async () => {
    if (!sentEmail) return;
    await requestLoginEmail(sentEmail);
  };

  const verifyCode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setTokenError(null);
    setError(null);
    const trimmed = email.trim().toLowerCase();
    if (!isAdminEmail(trimmed)) {
      setTokenError('허용된 관리자 이메일이 아니에요.');
      return;
    }
    const normalized = normalizeOtpToken(token);
    if (!normalized) {
      setTokenError(`인증번호 ${OTP_CODE_LENGTH}자리를 입력해 주세요.`);
      return;
    }
    setVerifying(true);
    try {
      const { error: verifyError } = await supabase.auth.verifyOtp({
        email: trimmed,
        token: normalized,
        type: 'email',
      });
      if (verifyError) throw verifyError;
    } catch (verifyFailure) {
      setTokenError(adminErrorMessage(verifyFailure));
    } finally {
      setVerifying(false);
    }
  };

  if (signedInAs) {
    return (
      <div className="admin-login-root">
        <div className="admin-login-card">
          <span className="admin-login-eyebrow">머니터미 어드민</span>
          <h1 className="admin-login-title">관리자 권한이 없어요</h1>
          <p className="admin-login-desc">
            <strong>{signedInAs}</strong> 계정은 관리자 목록에 없어요.
            <br />
            관리자 이메일은 <code>VITE_ADMIN_EMAILS</code>와 Supabase SQL 정책에 설정된 주소예요.
          </p>
          <button type="button" className="admin-button admin-button-secondary admin-login-button" onClick={() => void onSignOut()}>
            다른 계정으로 로그인
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-login-root">
      <div className="admin-login-card">
        <span className="admin-login-eyebrow">머니터미 어드민</span>
        <h1 className="admin-login-title">관리자 로그인</h1>
        <p className="admin-login-desc">
          관리자 이메일로 6자리 인증번호나 로그인 링크를 받아 로그인해요.
        </p>

        <form className="admin-login-form" onSubmit={sendLoginLink}>
          <label className="admin-field">
            <span className="admin-label">관리자 이메일</span>
            <input
              type="email"
              className="admin-input"
              autoComplete="email"
              placeholder="name@example.com"
              value={email}
              onChange={event => setEmail(event.target.value)}
              required
            />
          </label>
          {error && <p className="admin-form-error" role="alert">{error}</p>}
          <button type="submit" className="admin-button admin-button-primary admin-login-button" disabled={submitting}>
            {submitting ? '보내는 중…' : '인증번호·로그인 링크 받기'}
          </button>
        </form>

        {sentEmail && (
          <div className="admin-login-sent" role="status">
            <p className="admin-login-sent-title">인증번호와 로그인 링크를 보냈어요</p>
            <p className="admin-login-sent-desc">
              <strong>{sentEmail}</strong> 메일함에서 6자리 인증번호를 확인하거나,
              <br />
              로그인 링크를 같은 브라우저에서 눌러 주세요.
            </p>
            <button
              type="button"
              className="admin-button admin-button-secondary admin-login-button"
              onClick={() => void resendLoginLink()}
              disabled={submitting}
            >
              {submitting ? '다시 보내는 중…' : '다시 보내기'}
            </button>
          </div>
        )}

        <form className="admin-login-form admin-login-otp-form" onSubmit={verifyCode}>
          <label className="admin-field">
            <span className="admin-label">인증번호 {OTP_CODE_LENGTH}자리</span>
            <input
              type="text"
              className="admin-input admin-input-otp"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="000000"
              maxLength={OTP_CODE_LENGTH}
              value={token}
              onChange={event => setToken(event.target.value.replace(/[^0-9]/g, '').slice(0, OTP_CODE_LENGTH))}
            />
          </label>
          {tokenError && <p className="admin-form-error" role="alert">{tokenError}</p>}
          <button type="submit" className="admin-button admin-button-primary admin-login-button" disabled={verifying}>
            {verifying ? '확인하는 중…' : '인증번호로 로그인'}
          </button>
        </form>

        <p className="admin-login-note">
          로그인이 안 되면 Supabase Auth의 이메일 로그인과 리다이렉트 URL에 이 주소가 허용되어 있는지 확인해 주세요.
        </p>
      </div>
    </div>
  );
}

function AdminWorkspace({ email, onSignOut }: { email: string; onSignOut: () => Promise<void> }) {
  const [tab, setTab] = useState<AdminTab>('words');
  const activeTab = TABS.find(item => item.id === tab) ?? TABS[0];

  return (
    <div className="admin-workspace">
      <header className="admin-header">
        <div className="admin-header-inner">
          <div className="admin-brand">
            <span className="admin-brand-mark" aria-hidden="true">M</span>
            <div>
              <p className="admin-brand-name">머니터미 어드민</p>
              <p className="admin-brand-sub">콘텐츠 관리</p>
            </div>
          </div>
          <div className="admin-account">
            <span className="admin-account-email" title={email}>{email}</span>
            <button type="button" className="admin-button admin-button-small admin-button-secondary" onClick={() => void onSignOut()}>
              로그아웃
            </button>
          </div>
        </div>
        <nav className="admin-tabs" role="tablist" aria-label="관리자 메뉴">
          {TABS.map(item => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className="admin-tab"
              data-active={tab === item.id}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="admin-main">
        <p className="admin-info-banner">
          여기서 저장한 내용은 Supabase에 바로 반영돼요. 앱 번들에는 콘텐츠 동기화와 재배포 후 적용돼요.
        </p>
        <div className="admin-tab-panel" role="tabpanel" aria-label={activeTab.label}>
          {tab === 'words' && <WordAdminPanel />}
          {tab === 'courses' && <CourseAdminPanel />}
          {tab === 'mapping' && <CourseWordPanel />}
        </div>
      </main>
    </div>
  );
}

export default function AdminScreen() {
  const [session, setSession] = useState<AdminSession>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession()
      .then(({ data }) => {
        if (!active) return;
        setSession(data.session);
        setReady(true);
      })
      .catch(() => {
        if (active) setReady(true);
      });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      setReady(true);
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const signOut = async () => {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
    } catch (signOutError) {
      toast.error(adminErrorMessage(signOutError));
    }
  };

  const adminEmail = session?.user.email ?? null;
  const allowed = isAdminEmail(adminEmail);

  return (
    <div className="admin-root">
      {!ready ? (
        <div className="admin-boot" role="status">
          <span className="admin-spinner" aria-hidden="true" />
          <p>관리자 세션을 확인하는 중…</p>
        </div>
      ) : !session || !allowed ? (
        <AdminLogin signedInAs={session ? (adminEmail || '이메일 없는 계정') : null} onSignOut={signOut} />
      ) : (
        <AdminWorkspace email={adminEmail ?? ''} onSignOut={signOut} />
      )}
      <Toaster position="top-center" theme="light" />
    </div>
  );
}
