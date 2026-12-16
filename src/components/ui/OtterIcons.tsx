import { forwardRef } from 'react';
import {
  BookOpen as BookSvg, BookOpenText as BookTextSvg, LibraryBig as BooksSvg, ListChecks as ListChecksSvg,
  ChartColumn as ChartSvg, ChartNoAxesColumnIncreasing as ChartIncreasingSvg, UserRound as UserSvg, Trophy as TrophySvg, CalendarDays as CalendarSvg,
  WalletCards as WalletSvg, Newspaper as NewspaperSvg, Settings as GearSvg, Bell as BellSvg, Moon as MoonSvg,
  Volume2 as SpeakerSvg, Music2 as MusicSvg, Vibrate as VibrateSvg, Lightbulb as BulbSvg,
  Target as TargetSvg, Flame as FlameSvg, Tv as TvSvg, VolumeX as MuteSvg,
  Pencil as PencilSvg, Lock as LockSvg, LockKeyhole as LockKeyholeSvg, ArrowRight as ArrowRightSvg, ArrowDown as ArrowDownSvg,
  ChevronRight as CaretRightSvg, ChevronLeft as CaretLeftSvg, ChevronDown as CaretDownSvg,
  ChevronsUp as CaretDoubleUpSvg, RotateCcw as RotateSvg, ExternalLink as ExternalSvg,
  Link2 as LinkSvg, Share2 as ShareSvg, Check as CheckSvg, X as CrossSvg, TrendingUp as TrendSvg,
  Sparkles as SparkleSvg, BadgeCheck as SealCheckSvg, Info as InfoSvg, CircleAlert as AlertSvg,
  CircleHelp as HelpSvg, Coins as CoinsSvg, Zap as LightningSvg, Search as SearchSvg, LoaderCircle as LoaderSvg,
  type LucideIcon, type LucideProps,
} from 'lucide-react';

export type LineIconProps = LucideProps;

// 일반 아이콘은 가는 선(1.75), 작은 조작 표시는 굵은 선(2.5)으로 위계를 나눈다. 호출부 strokeWidth가 이긴다.
const createIcon = (Icon: LucideIcon, name: string, defaultSize = 24, defaultStroke = 1.75) => {
  const Line = forwardRef<SVGSVGElement, LineIconProps>(({ size = defaultSize, strokeWidth = defaultStroke, ...props }, ref) =>
    <Icon aria-hidden="true" focusable="false" size={size} strokeWidth={strokeWidth} data-icon={name} {...props} ref={ref} />);
  Line.displayName = name;
  return Line;
};
// 작은 조작 표시는 크기 토큰 20px에서 굵은 선으로 그린다.
const createControl = (Icon: LucideIcon, name: string) => createIcon(Icon, name, 20, 2.5);

export const BookOpen = createIcon(BookSvg, 'BookOpen');
export const BookOpenText = createIcon(BookTextSvg, 'BookOpenText');
export const LibraryBig = createIcon(BooksSvg, 'LibraryBig');
export const ListChecks = createIcon(ListChecksSvg, 'ListChecks');
export const BarChart3 = createIcon(ChartSvg, 'BarChart3');
export const ChartNoAxesColumnIncreasing = createIcon(ChartIncreasingSvg, 'ChartNoAxesColumnIncreasing');
export const UserRound = createIcon(UserSvg, 'UserRound');
export const Trophy = createIcon(TrophySvg, 'Trophy');
export const CalendarDays = createIcon(CalendarSvg, 'CalendarDays');
export const WalletCards = createIcon(WalletSvg, 'WalletCards');
export const Newspaper = createIcon(NewspaperSvg, 'Newspaper');
export const Settings = createIcon(GearSvg, 'Settings');
export const Bell = createIcon(BellSvg, 'Bell');
export const Moon = createIcon(MoonSvg, 'Moon');
export const Volume2 = createIcon(SpeakerSvg, 'Volume2');
export const Music2 = createIcon(MusicSvg, 'Music2');
export const Vibrate = createIcon(VibrateSvg, 'Vibrate');
export const Lightbulb = createIcon(BulbSvg, 'Lightbulb');
export const Target = createIcon(TargetSvg, 'Target');
export const Flame = createIcon(FlameSvg, 'Flame');
export const Tv = createIcon(TvSvg, 'Tv');
export const VolumeX = createIcon(MuteSvg, 'VolumeX');
export const Coins = createIcon(CoinsSvg, 'Coins');
export const Lightning = createIcon(LightningSvg, 'Lightning');

export const Pencil = createControl(PencilSvg, 'Pencil');
export const Lock = createControl(LockSvg, 'Lock');
export const LockKeyhole = createControl(LockKeyholeSvg, 'LockKeyhole');
export const ArrowRight = createControl(ArrowRightSvg, 'ArrowRight');
export const ArrowDown = createControl(ArrowDownSvg, 'ArrowDown');
export const ChevronRight = createControl(CaretRightSvg, 'ChevronRight');
export const ChevronLeft = createControl(CaretLeftSvg, 'ChevronLeft');
export const ChevronDown = createControl(CaretDownSvg, 'ChevronDown');
export const ChevronsUp = createControl(CaretDoubleUpSvg, 'ChevronsUp');
export const RotateCcw = createControl(RotateSvg, 'RotateCcw');
export const ExternalLink = createControl(ExternalSvg, 'ExternalLink');
export const Link2 = createControl(LinkSvg, 'Link2');
export const Share2 = createControl(ShareSvg, 'Share2');
export const Check = createControl(CheckSvg, 'Check');
export const Search = createControl(SearchSvg, 'Search');
export const X = createControl(CrossSvg, 'X');
export const TrendingUp = createControl(TrendSvg, 'TrendingUp');
export const Sparkles = createControl(SparkleSvg, 'Sparkles');
export const BadgeCheck = createControl(SealCheckSvg, 'BadgeCheck');
export const Info = createControl(InfoSvg, 'Info');
export const AlertCircle = createControl(AlertSvg, 'AlertCircle');
export const CircleHelp = createControl(HelpSvg, 'CircleHelp');
export const LoaderCircle = createControl(LoaderSvg, 'LoaderCircle');
