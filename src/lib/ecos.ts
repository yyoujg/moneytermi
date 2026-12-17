export type Point = { time: string; value: number };

// 한국은행 ECOS 통계. 키는 서버(ecos-series 함수)에만 있다.
// 'down'이면 인증키 문제 같은 서버 오류, 빈 배열이면 이 통계만 없음
export const fetchSeries = async (stat: string, item: string, cycle: string, months: number): Promise<Point[] | 'down'> => {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
  const r = await fetch(`${supabaseUrl}/functions/v1/ecos-series`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${anonKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ stat, item, cycle, months }),
  });
  const d = await r.json();
  return Array.isArray(d) ? d : 'down';
};
