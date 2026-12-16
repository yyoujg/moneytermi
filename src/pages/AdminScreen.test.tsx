import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AdminScreen from './AdminScreen';

const auth = vi.hoisted(() => ({
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  signInWithOtp: vi.fn(),
  verifyOtp: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock('../lib/supabase', () => ({ supabase: { auth } }));
vi.mock('sonner', () => ({ Toaster: () => null, toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock('../components/admin/WordAdminPanel', () => ({ default: () => <div>단어 패널</div> }));
vi.mock('../components/admin/CourseAdminPanel', () => ({ default: () => <div>코스 패널</div> }));
vi.mock('../components/admin/CourseWordPanel', () => ({ default: () => <div>매핑 패널</div> }));

Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { value: true, configurable: true });

let root: Root;
let container: HTMLDivElement;

const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
};

const mount = async () => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => { root.render(<AdminScreen />); });
  await flush();
};

const clickButton = async (label: string) => {
  const button = Array.from(container.querySelectorAll('button')).find(item => item.textContent?.trim() === label);
  if (!button) throw new Error(`버튼을 찾지 못했어요: ${label}`);
  await act(async () => { button.click(); });
  await flush();
};

const setEmail = (value: string) => {
  const input = container.querySelector<HTMLInputElement>('input[type="email"]');
  if (!input) throw new Error('이메일 입력칸을 찾지 못했어요');
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  act(() => {
    setter?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

const setToken = (value: string) => {
  const input = container.querySelector<HTMLInputElement>('input[autocomplete="one-time-code"]');
  if (!input) throw new Error('인증번호 입력칸을 찾지 못했어요');
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  act(() => {
    setter?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

const submitOtp = async () => {
  const form = container.querySelector<HTMLFormElement>('form.admin-login-otp-form');
  if (!form) throw new Error('인증번호 폼을 찾지 못했어요');
  await act(async () => {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  await flush();
};

const submitLogin = async () => {
  const form = container.querySelector('form');
  if (!form) throw new Error('로그인 폼을 찾지 못했어요');
  await act(async () => {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  await flush();
};

beforeEach(() => {
  vi.clearAllMocks();
  auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
  auth.signInWithOtp.mockResolvedValue({ error: null });
  auth.verifyOtp.mockResolvedValue({ error: null });
  auth.signOut.mockResolvedValue({ error: null });
});

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  document.body.replaceChildren();
});

describe('관리자 화면 접근 제어', () => {
  it('세션이 없으면 관리자 로그인 화면을 보여주고, 허용되지 않은 이메일은 링크를 보내지 않는다', async () => {
    auth.getSession.mockResolvedValue({ data: { session: null } });
    await mount();
    expect(container).toHaveTextContent('관리자 로그인');

    setEmail('other@example.com');
    await submitLogin();
    expect(container).toHaveTextContent('허용된 관리자 이메일이 아니에요.');
    expect(auth.signInWithOtp).not.toHaveBeenCalled();
  });

  it('관리자 이메일로 로그인 링크를 요청하고 발송 안내를 보여준다', async () => {
    auth.getSession.mockResolvedValue({ data: { session: null } });
    await mount();
    setEmail(' ANDN1026@gmail.com ');
    await submitLogin();
    expect(auth.signInWithOtp).toHaveBeenCalledWith({
      email: 'andn1026@gmail.com',
      options: { emailRedirectTo: `${window.location.origin}/admin` },
    });
    expect(container).toHaveTextContent('인증번호와 로그인 링크를 보냈어요');
    expect(container).toHaveTextContent('andn1026@gmail.com');
  });

  it('인증번호를 입력해 OTP로 로그인한다', async () => {
    auth.getSession.mockResolvedValue({ data: { session: null } });
    await mount();
    setEmail('andn1026@gmail.com');
    setToken('123456');
    await submitOtp();
    expect(auth.verifyOtp).toHaveBeenCalledWith({
      email: 'andn1026@gmail.com',
      token: '123456',
      type: 'email',
    });
    expect(auth.signInWithOtp).not.toHaveBeenCalled();
  });

  it('인증번호가 6자리가 아니면 요청하지 않고 안내한다', async () => {
    auth.getSession.mockResolvedValue({ data: { session: null } });
    await mount();
    setEmail('andn1026@gmail.com');
    setToken('1234');
    await submitOtp();
    expect(auth.verifyOtp).not.toHaveBeenCalled();
    expect(container).toHaveTextContent('인증번호 6자리를 입력해 주세요.');
  });

  it('만료된 인증번호면 오류를 보여주고 로그인하지 않는다', async () => {
    auth.getSession.mockResolvedValue({ data: { session: null } });
    auth.verifyOtp.mockResolvedValue({ error: { code: 'otp_expired', message: 'Token has expired or is invalid' } });
    await mount();
    setEmail('andn1026@gmail.com');
    setToken('000000');
    await submitOtp();
    expect(auth.verifyOtp).toHaveBeenCalledTimes(1);
    expect(container).toHaveTextContent('인증번호가 올바르지 않거나 만료됐어요');
    expect(container).toHaveTextContent('관리자 로그인');
  });

  it('인증번호를 받은 뒤 다시 보내기로 재전송한다', async () => {
    auth.getSession.mockResolvedValue({ data: { session: null } });
    await mount();
    setEmail('andn1026@gmail.com');
    await submitLogin();
    expect(auth.signInWithOtp).toHaveBeenCalledTimes(1);
    await clickButton('다시 보내기');
    expect(auth.signInWithOtp).toHaveBeenCalledTimes(2);
    expect(auth.signInWithOtp).toHaveBeenLastCalledWith({
      email: 'andn1026@gmail.com',
      options: { emailRedirectTo: `${window.location.origin}/admin` },
    });
  });

  it('OTP 인증으로 세션이 생기면 관리자 워크스페이스로 바뀌다', async () => {
    auth.getSession.mockResolvedValue({ data: { session: null } });
    type AuthCallback = (event: string, session: unknown) => void;
    const listeners: AuthCallback[] = [];
    auth.onAuthStateChange.mockImplementation((callback: AuthCallback) => {
      listeners.push(callback);
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });
    auth.verifyOtp.mockImplementation(async () => {
      listeners.forEach(callback => callback('SIGNED_IN', { user: { email: 'andn1026@gmail.com' } }));
      return { error: null };
    });
    await mount();
    setEmail('andn1026@gmail.com');
    setToken('123456');
    await submitOtp();
    expect(container).toHaveTextContent('단어 패널');
    expect(container).toHaveTextContent('로그아웃');
  });

  it('관리자가 아닌 계정 세션이면 권한 안내를 보여주고 로그아웃할 수 있다', async () => {
    auth.getSession.mockResolvedValue({ data: { session: { user: { email: 'other@example.com' } } } });
    await mount();
    expect(container).toHaveTextContent('관리자 권한이 없어요');
    await clickButton('다른 계정으로 로그인');
    expect(auth.signOut).toHaveBeenCalledTimes(1);
  });

  it('관리자 세션이면 워크스페이스와 탭을 보여준다', async () => {
    auth.getSession.mockResolvedValue({ data: { session: { user: { email: 'andn1026@gmail.com' } } } });
    await mount();
    expect(container).toHaveTextContent('단어 패널');
    expect(container).toHaveTextContent('andn1026@gmail.com');

    const tabs = Array.from(container.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    expect(tabs).toHaveLength(3);
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');

    await clickButton('코스 관리');
    expect(container).toHaveTextContent('코스 패널');
    await clickButton('코스-단어 매핑');
    expect(container).toHaveTextContent('매핑 패널');

    await clickButton('로그아웃');
    expect(auth.signOut).toHaveBeenCalledTimes(1);
  });
});
