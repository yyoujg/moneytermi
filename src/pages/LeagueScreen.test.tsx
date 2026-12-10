import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LeagueScreen from './LeagueScreen';
import LeagueRulesScreen from './LeagueRulesScreen';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';

const state = vi.hoisted(() => ({
  guestToken: null as string | null,
  myEmoji: '',
  top: vi.fn(),
  mine: vi.fn(),
  guestClient: vi.fn(),
}));
const { rpc } = vi.hoisted(() => ({ rpc: (name: string) => name === 'leaderboard_top' ? state.top() : state.mine() }));
vi.mock('../context/AppContext', () => ({ useAppContext: () => ({ xp: 120, myEmoji: state.myEmoji }) }));
vi.mock('../hooks/useAuth', () => ({ useAuth: () => ({ user: { nickname: '나' }, guestToken: state.guestToken }) }));
vi.mock('../lib/supabase', () => ({ supabase: { rpc }, getGuestClient: (token: string) => state.guestClient(token) }));
vi.mock('../lib/analytics', () => ({ logClick: vi.fn() }));
vi.mock('../lib/share', () => ({ shareTossLink: vi.fn() }));
vi.mock('@toss/tds-mobile', () => ({
  BottomSheet: ({ open, header, children, onDimmerClick }: { open: boolean; header: React.ReactNode; children: React.ReactNode; onDimmerClick: () => void }) => open ? <section role="dialog" aria-label="리그 안내">{header}{children}<button onClick={onDimmerClick}>시트 닫기</button></section> : null,
  Spacing: () => null,
  TextButton: ({ children, ...props }: { children: React.ReactNode }) => <button type="button" {...props}>{children}</button>,
}));
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { value: true, configurable: true });

let cleanup = () => {};
afterEach(() => cleanup());
beforeEach(() => {
  state.guestToken = null;
  state.myEmoji = '';
  state.top.mockReset().mockResolvedValue({ data: [], error: null });
  state.mine.mockReset().mockResolvedValue({ data: { rank: 3, total: 13, points: 120 }, error: null });
  state.guestClient.mockReset().mockReturnValue({ rpc });
});

const RouteProbe = () => {
  const location = useLocation();
  const navigate = useNavigate();
  return <><output data-route>{JSON.stringify(location)}</output><button onClick={() => navigate(-1)}>테스트 뒤로</button></>;
};

const mount = async (entries = ['/league']) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => { root.render(<MemoryRouter initialEntries={entries}>
    <RouteProbe />
    <Routes>
      <Route path="/league" element={<LeagueScreen />} />
      <Route path="/league/rules" element={<LeagueRulesScreen />} />
      <Route path="/my" element={<div>마이페이지</div>} />
    </Routes>
  </MemoryRouter>); });
  cleanup = () => { act(() => root.unmount()); container.remove(); };
  return container;
};

describe('리그 화면 순위', () => {
  it('안내 버튼으로 현재 화면 위 바텀시트를 열고 닫는다', async () => {
    const container = await mount();
    const open = container.querySelector<HTMLButtonElement>('[aria-label="리그 안내"]')!;
    act(() => open.click());
    expect(container.querySelector('[role="dialog"]')).toHaveTextContent('주간 순위');
    expect(container.querySelector('[role="dialog"]')).toHaveTextContent('XP 획득');
    const close = [...container.querySelectorAll('button')].find(button => button.textContent === '시트 닫기')!;
    act(() => close.click());
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(JSON.parse(container.querySelector('[data-route]')!.textContent!).pathname).toBe('/league');
  });

  it('기존 안내 주소도 같은 시트를 열고, 닫은 뒤 뒤로 가면 이전 화면으로 돌아간다', async () => {
    const container = await mount(['/my', '/league/rules']);
    expect(container.querySelector('[role="dialog"]')).toHaveTextContent('리그 안내');
    const route = JSON.parse(container.querySelector('[data-route]')!.textContent!);
    expect(route.pathname).toBe('/league');
    expect(route.state).toBeNull();
    const close = [...container.querySelectorAll('button')].find(button => button.textContent === '시트 닫기')!;
    act(() => close.click());
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    const back = [...container.querySelectorAll('button')].find(button => button.textContent === '테스트 뒤로')!;
    await act(async () => back.click());
    expect(JSON.parse(container.querySelector('[data-route]')!.textContent!).pathname).toBe('/my');
  });

  it('남은 기간은 순위 머리에 두고, 내 순위 카드와 승급 문구는 두지 않는다', async () => {
    const container = await mount();
    expect(container.querySelector('.league-time-left')).toHaveTextContent(/^(D-\d+|\d+시간 남음)$/);
    expect(container.querySelector('[aria-labelledby="league-my-rank"]')).toBeNull();
    expect(container).not.toHaveTextContent('리그로 올라가요');
  });

  it.each([
    ['', 'basic', 'sage'],
    ['otter:unknown', 'basic', 'sage'],
    ['otter:confident:mint', 'confident', 'mint'],
  ])('10위 밖 내 순위도 %s 프로필을 수달로 표시한다', async (avatar, id, bg) => {
    state.myEmoji = avatar;
    state.top.mockResolvedValue({ data: [{ rank: 1, nickname: '다른사람', emoji: '', points: 300, is_me: false }], error: null });
    state.mine.mockResolvedValue({ data: { rank: 13, total: 13, points: 120 }, error: null });
    const container = await mount();
    const mineRow = container.querySelector('.is-own-separate');
    expect(mineRow).toHaveTextContent('13');
    expect(mineRow).toHaveTextContent('120');
    expect(mineRow?.querySelector('[data-avatar-otter]')).toHaveAttribute('data-avatar-otter', id);
    expect(mineRow?.querySelector('[data-avatar-otter]')).toHaveAttribute('data-avatar-bg', bg);
    expect(container.querySelector('[data-avatar-initial]')).toBeNull();
  });

  it('순위표의 빈 값과 알 수 없는 값은 기본 수달로 표시하고 선택한 캐릭터와 배경은 유지한다', async () => {
    state.myEmoji = 'otter:happy:pink';
    state.top.mockResolvedValue({ data: [
      { rank: 1, nickname: '첫째', emoji: '', points: 300, is_me: false },
      { rank: 2, nickname: '둘째', emoji: 'otter:unknown', points: 250, is_me: false },
      { rank: 3, nickname: '셋째', emoji: null, points: 200, is_me: false },
      { rank: 4, nickname: '넷째', emoji: '🐼', points: 150, is_me: false },
      { rank: 5, nickname: '다섯째', emoji: 'otter:sleepy:lavender', points: 130, is_me: false },
      { rank: 6, nickname: '이전 닉네임', emoji: '', points: 120, is_me: true },
    ], error: null });
    const container = await mount();
    const avatars = [...container.querySelectorAll('.league-ranking-row [data-avatar-otter]')];
    expect(avatars.map(avatar => avatar.getAttribute('data-avatar-otter'))).toEqual(['basic', 'basic', 'basic', 'happy', 'sleepy', 'happy']);
    expect(avatars[4]).toHaveAttribute('data-avatar-bg', 'lavender');
    expect(avatars[5]).toHaveAttribute('data-avatar-bg', 'pink');
    expect(container.querySelector('.is-me')).toHaveTextContent('나');
    expect(container.querySelector('[data-avatar-initial]')).toBeNull();
    expect(container.querySelector('.is-own-separate')).toBeNull();
  });

  it.each(['', 'otter:unknown'])('TOP 10 안에서도 내 프로필이 %s이면 기본 수달을 표시한다', async avatar => {
    state.myEmoji = avatar;
    state.top.mockResolvedValue({ data: [{ rank: 1, nickname: '나', emoji: 'otter:sleepy', points: 120, is_me: true }], error: null });
    const container = await mount();
    expect(container.querySelector('.is-me [data-avatar-otter]')).toHaveAttribute('data-avatar-otter', 'basic');
    expect(container.querySelector('[data-avatar-initial]')).toBeNull();
  });

  it('게스트는 인증 헤더가 있는 클라이언트로 조회하고 실패하면 다시 불러온다', async () => {
    state.guestToken = 'test-guest';
    state.mine.mockResolvedValueOnce({ data: null, error: { message: 'offline' } });
    const container = await mount();
    expect(state.guestClient).toHaveBeenCalledWith('test-guest');
    expect(container).toHaveTextContent('순위를 불러오지 못했어');
    const retry = [...container.querySelectorAll('button')].find(button => button.textContent === '다시 시도')!;
    await act(async () => { retry.click(); });
    expect(container).not.toHaveTextContent('순위를 불러오지 못했어');
  });
});
