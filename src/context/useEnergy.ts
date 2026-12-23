import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import type { supabase } from '../lib/supabase';
import { Storage } from '../lib/storage';
import { logClick } from '../lib/analytics';
import { ENERGY_AD_REWARD, ENERGY_MAX } from '../constants';
import { addEnergyState, fillEnergyState, nextEnergyAt as calcNextEnergyAt, normalizeEnergy, spendEnergyState, spendEnergyOnce, type EnergyState } from '../lib/energy';
import { runEnergyRefill } from '../lib/energyRefill';

const ENERGY_KEY = 'moneytermi_energy_v1';
const energyKeyFor = (profileId: string | null) => `${ENERGY_KEY}:${profileId ?? 'anonymous'}`;

// 이 기기에 저장하는 학습 에너지. 충전 결제만 서버를 거친다
export const useEnergy = (dbRef: MutableRefObject<typeof supabase>, applyPoints: (points: number) => void) => {
  const [energyState, setEnergyState] = useState<EnergyState>(() => ({ current: ENERGY_MAX, updatedAt: Date.now() }));
  const energyStateRef = useRef(energyState);
  const energyKeyRef = useRef(energyKeyFor(null));

  const normalizedEnergy = useMemo(() => normalizeEnergy(energyState), [energyState]);
  const energy = normalizedEnergy.current;
  const nextEnergyAt = calcNextEnergyAt(energyState);
  const saveEnergy = useCallback(async (state: EnergyState, key = energyKeyRef.current) => {
    try {
      await Storage.setItem(key, JSON.stringify(state));
      return true;
    } catch {
      return false;
    }
  }, []);
  const persistEnergy = useCallback(async (state: EnergyState) => {
    for (let i = 0; i < 3; i++) {
      if (await saveEnergy(state)) return true;
    }
    return false;
  }, [saveEnergy]);
  const loadEnergyForProfile = useCallback(async (profileId: string) => {
    const key = energyKeyFor(profileId);
    energyKeyRef.current = key;
    let raw = await Storage.getItem(key).catch(() => null);
    let usedLegacyKey = false;
    if (!raw) {
      raw = await Storage.getItem(ENERGY_KEY).catch(() => null);
      usedLegacyKey = raw !== null;
    }
    let next: EnergyState = { current: ENERGY_MAX, updatedAt: Date.now() };
    if (raw) {
      try {
        next = normalizeEnergy(JSON.parse(raw) as EnergyState);
      } catch {
        await Storage.removeItem(key).catch(() => {});
      }
    }
    energyStateRef.current = next;
    setEnergyState(next);
    void saveEnergy(next, key);
    if (usedLegacyKey) void Storage.removeItem(ENERGY_KEY).catch(() => {});
  }, [saveEnergy]);

  useEffect(() => {
    energyStateRef.current = energyState;
  }, [energyState]);

  const persistFilledEnergy = useCallback(async () => {
    const next = fillEnergyState(energyStateRef.current);
    energyStateRef.current = next;
    setEnergyState(next);
    return persistEnergy(next);
  }, [persistEnergy]);

  const recoverEnergyRefill = useCallback(async (profileId: string) => runEnergyRefill({
    profileId,
    pendingOnly: true,
    storage: Storage,
    rpc: async idempotencyKey => {
      const { data, error } = await dbRef.current.rpc('buy_energy_refill_once', { p_idempotency_key: idempotencyKey });
      return { data: data ?? null, error };
    },
    persistFilledEnergy,
    applyPoints,
  }), [applyPoints, dbRef, persistFilledEnergy]);

  useEffect(() => {
    const t = setInterval(() => {
      setEnergyState(prev => {
        const next = normalizeEnergy(prev);
        const changed = next.current !== prev.current || (next.current < ENERGY_MAX && next.updatedAt !== prev.updatedAt);
        if (changed) void persistEnergy(next);
        if (changed) energyStateRef.current = next;
        return changed ? next : prev;
      });
    }, 30_000);
    return () => clearInterval(t);
  }, [persistEnergy]);

  // ── earnEnergy — 연속 정답 같은 학습 보상으로 이 기기 에너지를 채운다(최대치까지) ──
  const earnEnergy = (amount: number, reason: string) => {
    const normalized = normalizeEnergy(energyStateRef.current);
    const next = addEnergyState(normalized, amount);
    if (next.current <= normalized.current) return;
    energyStateRef.current = next;
    setEnergyState(next);
    void persistEnergy(next);
    logClick('energy_earn', { reason, amount: next.current - normalized.current, energy: next.current });
  };

  // ── claimEnergyAd — 광고 보상으로 이 기기 에너지를 충전한다 ──
  const claimEnergyAd = async (amount = ENERGY_AD_REWARD) => {
    const normalized = normalizeEnergy(energyStateRef.current);
    const next = addEnergyState(normalized, amount);
    const credited = Math.max(0, next.current - normalized.current);
    energyStateRef.current = credited > 0 ? next : normalized;
    setEnergyState(energyStateRef.current);
    if (credited > 0) void persistEnergy(next);
    if (credited > 0) logClick('energy_ad_claim', { amount: credited });
    return credited > 0 ? credited : null;
  };

  // ── spendEnergy — 코스 단계를 하나 끝낼 때 에너지를 쓴다 ───────
  const spendEnergy = async (amount: number, reason: string, accessKey?: string) => {
    const prev = energyStateRef.current;
    if (accessKey && prev.startedNodeKeys?.includes(accessKey)) return true;
    const next = accessKey ? spendEnergyOnce(prev, amount, accessKey) : spendEnergyState(prev, amount);
    if (!next) {
      const normalized = normalizeEnergy(prev);
      energyStateRef.current = normalized;
      setEnergyState(normalized);
      if (normalized.current !== prev.current || normalized.updatedAt !== prev.updatedAt) void persistEnergy(normalized);
      return false;
    }
    energyStateRef.current = next;
    setEnergyState(next);
    void persistEnergy(next);
    logClick('energy_spend', { reason, amount, energy: next.current });
    return true;
  };

  return { energy, nextEnergyAt, loadEnergyForProfile, recoverEnergyRefill, earnEnergy, claimEnergyAd, spendEnergy };
};
