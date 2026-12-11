import { Volume2, VolumeX, Bell, Vibrate, Music2 } from '../ui/OtterIcons';
import { Switch, BottomSheet } from '@toss/tds-mobile';
import { useSettings } from '../../hooks/useSettings';
import { useNotificationAgreement } from '../../hooks/useNotificationAgreement';
import { Card } from '../ui/Card';

export const SettingsSheet = ({ open, onClose }: { open: boolean; onClose: () => void }) => {
  const { soundOn, bgmOn, vibrationOn, toggleSound, toggleBgm, toggleVibration } = useSettings();
  const { agreed, requestAgreement } = useNotificationAgreement();

  return (
    <BottomSheet open={open} onDimmerClick={onClose} header={<span className="sheet-title">앱 설정</span>}>
      <div className="px-5 pb-6 flex flex-col divide-y divide-[var(--color-line)]">
        {/* 앱인토스 미니앱은 라이트 모드만 지원해 테마 선택은 두지 않는다 */}
        {/* 효과음 */}
        <Card pad="md" className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="flex w-6 shrink-0 justify-center">
              {soundOn
                ? <Volume2 size={20} className="text-[var(--color-ink-2)]" />
                : <VolumeX size={20} className="text-[var(--color-ink-4)]" />
              }
            </span>
            <div>
              <p className="text-sm font-semibold text-[var(--color-ink)]">효과음</p>
              <p className="text-xs text-[var(--color-ink-3)]">정답·오답, 소리로 티 좀 내볼까?</p>
            </div>
          </div>
          <Switch checked={soundOn} onChange={toggleSound} aria-label="효과음" />
        </Card>

        {/* 배경음악 */}
        <Card pad="md" className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="flex w-6 shrink-0 justify-center">
              <Music2 size={20} className={bgmOn ? 'text-[var(--color-ink-2)]' : 'text-[var(--color-ink-4)]'} />
            </span>
            <div>
              <p className="text-sm font-semibold text-[var(--color-ink)]">배경음악</p>
              <p className="text-xs text-[var(--color-ink-3)]">내 공부엔 배경음악도 있어야지.</p>
            </div>
          </div>
          <Switch checked={bgmOn} onChange={toggleBgm} aria-label="배경음악" />
        </Card>

        {/* 진동 */}
        <Card pad="md" className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="flex w-6 shrink-0 justify-center">
              <Vibrate size={20} className={vibrationOn ? 'text-[var(--color-ink-2)]' : 'text-[var(--color-ink-4)]'} />
            </span>
            <div>
              <p className="text-sm font-semibold text-[var(--color-ink)]">진동</p>
              <p className="text-xs text-[var(--color-ink-3)]">버튼 누를 때마다, 존재감 있게 톡.</p>
            </div>
          </div>
          <Switch checked={vibrationOn} onChange={toggleVibration} aria-label="진동" />
        </Card>

        {/* 학습 알림: 다른 설정과 같은 토글. 동의는 토스 약관 동의라 앱에서 되돌릴 수 없어 켜진 뒤에는 잠근다 */}
        <Card pad="md" className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="flex w-6 shrink-0 justify-center"><Bell size={20} className={agreed ? 'text-[var(--color-ink-2)]' : 'text-[var(--color-ink-4)]'} /></span>
            <div>
              <p className="text-sm font-semibold text-[var(--color-ink)]">학습 알림</p>
              <p className="text-xs text-[var(--color-ink-3)]">학습·복습 때, 내 차례를 알려줘.</p>
            </div>
          </div>
          <Switch checked={agreed} disabled={agreed} onChange={() => { if (!agreed) requestAgreement('settings'); }} aria-label="학습 알림" />
        </Card>
      </div>
    </BottomSheet>
  );
};
