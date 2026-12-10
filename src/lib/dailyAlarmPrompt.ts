import type { NavigateFunction } from 'react-router-dom';
import { Storage } from './storage';

export const DAILY_ALARM_SEEN_KEY = 'daily_term_alarm_prompt_seen';

export const shouldPromptDailyAlarm = async () => {
  const [seen, agreement] = await Promise.all([
    Storage.getItem(DAILY_ALARM_SEEN_KEY).catch(() => null),
    Storage.getItem('setting_notification_agreement').catch(() => null),
  ]);
  return seen !== '1' && agreement !== 'agreed';
};

export const navigateAfterLearning = async (navigate: NavigateFunction, pathname: string, state?: unknown) => {
  if (await shouldPromptDailyAlarm()) {
    navigate('/daily-alarm', { replace: true, state: { nextPath: pathname, nextState: state } });
  } else {
    navigate(pathname, { replace: true, state });
  }
};
