import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ActionButton } from '../components/ui/ActionButton';
import { useNotificationAgreement } from '../hooks/useNotificationAgreement';
import { DAILY_ALARM_SEEN_KEY, shouldPromptDailyAlarm } from '../lib/dailyAlarmPrompt';
import { logClick } from '../lib/analytics';
import { Storage } from '../lib/storage';

const DailyAlarmPromptScreen = () => {
  const navigate = useNavigate();
  const state = useLocation().state as { nextPath?: string; nextState?: unknown } | null;
  const nextPath = state?.nextPath ?? '/course';
  const nextState = state?.nextState;
  const { requestAgreement } = useNotificationAgreement();
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState('');
  const headingRef = useRef<HTMLHeadingElement>(null);
  const finish = () => navigate(nextPath, { replace: true, state: nextState });

  useEffect(() => {
    let active = true;
    shouldPromptDailyAlarm().then(show => {
      if (!active) return;
      if (!show) {
        navigate(nextPath, { replace: true, state: nextState });
        return;
      }
      setReady(true);
      logClick('notification_prompt_view');
      void Storage.setItem(DAILY_ALARM_SEEN_KEY, '1').catch(() => {});
    });
    return () => { active = false; };
  }, [navigate, nextPath, nextState]);

  useEffect(() => {
    if (ready) headingRef.current?.focus({ preventScroll: true });
  }, [ready]);

  if (!ready) return null;

  const agree = async () => {
    setMessage('');
    logClick('notification_prompt_tap', { source: 'prompt_card' });
    const outcome = await requestAgreement('prompt_card');
    if (outcome === 'error') {
      setMessage('알림 설정을 완료하지 못했어. 다시 시도하거나 나중에 진행해 줘.');
    } else {
      finish();
    }
  };

  return (
    <div className="daily-alarm-screen app-soft-screen flex h-full flex-col justify-center-safe overflow-y-auto">
      <main className="flex shrink-0 flex-col items-center gap-5 px-5 py-6 text-center">
        <img src="/otter/poses/otter-streak.svg" alt="" aria-hidden="true" width={160} height={160} className="h-40 w-40 object-contain" />
        <div className="w-full max-w-sm">
          <h1 ref={headingRef} tabIndex={-1} className="type-page-title break-keep">꾸준함? 내일도 보여줄까?</h1>
          <p className="type-supporting mt-3! break-keep">매일 오전 9시, 자주 쓰는 경제 용어를 보내줄게.</p>
        </div>
        {message && <p role="alert" className="type-supporting w-full max-w-sm break-keep">{message}</p>}
      </main>
      <footer className="mx-auto flex w-full max-w-sm shrink-0 flex-col gap-2 px-5 pt-4 pb-8">
        <ActionButton fullWidth onClick={agree}>알림 받기</ActionButton>
        <ActionButton tone="soft" fullWidth onClick={() => { logClick('notification_prompt_later'); finish(); }}>나중에</ActionButton>
      </footer>
    </div>
  );
};

export default DailyAlarmPromptScreen;
