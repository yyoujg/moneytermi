// Build a small offline navigation index only. Word bodies are never bundled.
import { mkdirSync, writeFileSync } from 'node:fs';
try { process.loadEnvFile(); } catch { /* CI environment */ }
const url = process.env.VITE_SUPABASE_URL;
const key = process.env.VITE_SUPABASE_ANON_KEY;
if (!url || !key) throw new Error('VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY가 필요합니다');
const res = await fetch(url + '/rest/v1/rpc/get_learning_navigation_index', {
  headers: { apikey: key, Authorization: 'Bearer ' + key },
});
if (!res.ok) throw new Error('Learning index: ' + res.status);
const index = await res.json();
if (!index?.words?.length || !index?.courses?.length || !index?.courseWords?.length) throw new Error('빈 콘텐츠 응답');
mkdirSync(new URL('../src/content/', import.meta.url), { recursive: true });
writeFileSync(new URL('../src/content/content.json', import.meta.url), JSON.stringify(index));
console.log('Navigation index: ' + index.words.length + ' words / ' + index.courses.length + ' courses');
