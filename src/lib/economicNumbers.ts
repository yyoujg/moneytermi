import { useEffect, useState } from 'react';
import type { Word, WordVisual } from '../types';
import { fetchSeries } from './ecos';

export type Indicator = { key: string; name: string; stat: string; item: string; unit: string; scale: number; word: Word };
export type Fact = Extract<WordVisual, { type: 'fact' }> & { word: Word };
export type Latest = { value: number; time: string } | null;

// 단어 콘텐츠의 ecos 그래프와 fact 항목에서 지표 목록을 만든다. 같은 통계는 처음 나온 단어 하나만 쓴다
export const economicNumbers = (words: Word[]) => {
  const indicators: Indicator[] = [];
  const facts: Fact[] = [];
  const seen = new Set<string>();
  for (const word of words) {
    for (const v of word.visuals ?? []) {
      if (v.type === 'fact') facts.push({ ...v, word });
      if (v.type !== 'ecos') continue;
      const defs = v.series ?? [{ name: v.title.replace(/\s*최근 \d+년.*$/, ''), stat: v.stat, item: v.item }];
      for (const d of defs) {
        const key = `${d.stat}/${d.item}`;
        if (seen.has(key)) continue;
        seen.add(key);
        indicators.push({ key, name: d.name, stat: d.stat, item: d.item, unit: v.unit, scale: v.scale ?? 1, word });
      }
    }
  }
  return { indicators, facts };
};

export const formatIndicator = (indicator: Indicator, latest: NonNullable<Latest>) =>
  `${(latest.value * indicator.scale).toLocaleString('ko-KR', { maximumFractionDigits: Math.abs(latest.value * indicator.scale) >= 100 ? 1 : 3 })}${indicator.unit === '%' || indicator.unit === 'p' ? '' : ' '}${indicator.unit}`;

export const formatMonth = (time: string) => `${time.slice(0, 4)}.${time.slice(4, 6)}`;

// ponytail: 모듈 캐시. 홈과 수치 페이지를 오가도 같은 통계는 앱 실행 중 한 번만 받는다
const cache = new Map<string, Promise<Latest>>();
const fetchLatest = (indicator: Indicator) => {
  let hit = cache.get(indicator.key);
  if (!hit) {
    // 발표가 두세 달 늦는 통계도 있어 6개월치를 받아 마지막 값을 쓴다
    hit = fetchSeries(indicator.stat, indicator.item, 'M', 6)
      .then(points => points === 'down' || points.length === 0 ? null : points[points.length - 1])
      .catch(() => null);
    cache.set(indicator.key, hit);
  }
  return hit;
};

// 값이 오기 전에는 키가 없고, 못 받으면 null
export const useLatestValues = (indicators: Indicator[]) => {
  const [values, setValues] = useState<Record<string, Latest>>({});
  const keys = indicators.map(indicator => indicator.key).join(',');
  useEffect(() => {
    let cancelled = false;
    for (const indicator of indicators) {
      fetchLatest(indicator).then(latest => {
        if (!cancelled) setValues(prev => ({ ...prev, [indicator.key]: latest }));
      });
    }
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keys]);
  return values;
};

// 홈 카드와 수치 페이지 맨 위에 올리는 지표: 기준금리, 미국 기준금리, 원/달러 환율, 소비자물가지수
export const FEATURED_KEYS = ['722Y001/0101000', '902Y006/US', '731Y004/0000001/0000100', '901Y009/0'];
