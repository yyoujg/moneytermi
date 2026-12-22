import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import axe from 'axe-core';
import { chromium } from 'playwright';
import { build, preview } from 'vite';

// 실제 계정이나 기존 dist를 쓰지 않는다. 브라우저의 외부 요청도 모두 차단한다.
const outDir = await mkdtemp(join(tmpdir(), 'learning-a11y-'));
const output = process.env.A11Y_OUTPUT;
const config = { envFile: false, build: { outDir, emptyOutDir: true }, logLevel: 'error' };
process.env.VITE_SUPABASE_URL = 'https://fixture.invalid';
process.env.VITE_SUPABASE_ANON_KEY = 'fixture';
process.env.VITE_SENTRY_DSN = '';
let server, browser;
try {
  if (output) await mkdir(output, { recursive: true });
  await build(config);
  server = await preview({ ...config, preview: { host: '127.0.0.1', port: 0, open: false } });
  const base = server.resolvedUrls.local[0];
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2,
    isMobile: true, hasTouch: true, serviceWorkers: 'block', reducedMotion: 'reduce' });
  page.setDefaultTimeout(10000);
  await page.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
  await page.addInitScript(() => localStorage.setItem('moneytermi_auth', JSON.stringify({
    profileId: 'a11y', guestToken: 'fixture', nickname: '예시학습자', isGuest: true, leagueTier: 'bronze',
  })));
  const states = [];
  const focusErrors = [];
  const press = key => page.keyboard.press(key);
  const focused = target => target.evaluate(el => el === document.activeElement);
  async function tabTo(target) {
    await target.waitFor();
    for (let i = 0; i < 80; i++) {
      if (await focused(target)) return i;
      await press('Tab');
    }
    assert.fail(`탭 키로 도달하지 못함: ${target}`);
  }
  async function scan(name, expectedFocus) {
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(document.getAnimations().filter(a => a.effect.getTiming().iterations !== Infinity)
        .map(a => a.finished.catch(() => {})));
    });
    if (expectedFocus && !await focused(page.locator(expectedFocus))) focusErrors.push(name);
    const result = await page.evaluate(async () => {
      const { violations, incomplete, passes } = await window.axe.run(document);
      const details = rules => rules.map(({ id, impact, nodes }) => ({ id, impact,
        nodes: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })) }));
      const tab = document.querySelector('[role="tab"][aria-selected="false"]');
      const current = document.activeElement;
      return { violations: details(violations), incomplete: details(incomplete), passedRules: passes.length,
        focus: current.tagName + '.' + current.className, tabColor: tab && getComputedStyle(tab).color };
    });
    if (result.incomplete.length) console.warn(name, '추가 확인:', result.incomplete.map(r => r.id));
    if (result.incomplete.some(rule => rule.id === 'label-content-name-mismatch')) {
      const home = page.getByRole('button', { name: '홈', exact: true });
      result.home = { visible: await home.innerText(), accessible: await home.ariaSnapshot() };
    }
    if (name === 'expanded') {
      result.card = await page.locator('.course-node-current [data-learning-kind]').first().evaluate(el => ({
        text: getComputedStyle(el).color, background: getComputedStyle(el.closest('button')).backgroundColor,
      }));
    }
    states.push({ name, ...result });
    console.log(name, result.focus, result.violations.map(r => `${r.id}: ${r.nodes.length}`));
    if (output) await page.screenshot({ path: join(output, `${name}.png`), scale: 'css' });
  }

  await page.goto(base + 'course');
  await page.addScriptTag({ content: axe.source });
  const marker = page.locator('[data-step-state="current"] .course-step-marker').first();
  await marker.waitFor();
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  const tabsToMarker = await tabTo(marker);
  if (tabsToMarker !== 0) focusErrors.push('course-entry');
  console.log("현재 단계까지 탭 횟수:", tabsToMarker);
  assert.equal(await marker.getAttribute('aria-expanded'), 'false');
  await scan('course');
  await press('Enter');
  await page.locator('[aria-expanded="true"].course-step-marker').waitFor();
  await press('Tab');
  assert(await focused(page.locator('[data-step-state="current"] .course-node-card').first()));
  await scan('expanded');
  // 첫 단어의 보기 순서를 재현할 수 있도록 학습 진입 직전에만 난수열을 고정한다.
  await page.evaluate(() => {
    let seed = 42;
    Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  });
  await press('Enter');
  await page.locator('.step-explain-word').waitFor();
  assert.equal(new URL(page.url()).pathname, '/step-learning');
  const meaning = await page.locator('[data-step-section="meaning"] p').innerText();
  const next = page.getByRole('button', { name: '이해됐어요', exact: true });
  for (let i = 1; await next.isVisible(); i++) {
    assert(i <= 10, '설명 단계가 바뀌지 않음');
    await scan(`explain-${i}`, i === 1 ? '.step-explain-word' : undefined);
    await tabTo(next);
    await press('Enter');
  }
  await page.locator('[data-step-section="recap"]').waitFor();
  await scan('recap', '[data-step-section="recap"] h2');
  await tabTo(page.getByRole('button', { name: '이해 확인 문제 풀기' }));
  await press('Enter');
  const answers = page.locator('.step-check-options button');
  await answers.first().waitFor();
  await scan('quiz', '.step-check-question');
  const choices = await page.locator('.step-check-option-label').allInnerTexts();
  const correct = choices.indexOf(meaning);
  assert(correct >= 0, '첫 단어의 뜻과 일치하는 보기가 없음');
  await tabTo(answers.nth((correct + 1) % choices.length));
  await press('Space');
  await page.locator('[data-step-feedback="wrong"]').waitFor();
  await scan('wrong', '.step-check-feedback h2');
  await tabTo(page.getByRole('button', { name: '한 번 더 풀기' }));
  await press('Enter');
  await scan('retry', '.step-check-question');
  await tabTo(answers.nth(correct));
  await press('Enter');
  await page.locator('[data-step-feedback="correct"]').waitFor();
  await scan('correct', '.step-check-feedback h2');

  await page.goto(base + 'course/topics');
  await page.locator('.course-home-topic').first().waitFor();
  await page.addScriptTag({ content: axe.source });
  await scan('topics', '#course-catalog-title');
  await tabTo(page.getByRole('tab', { name: '전체' }));
  await press('ArrowRight');
  await page.getByRole('tab', { name: '입문', selected: true }).waitFor();
  await scan('intro', '[role="tab"][aria-selected="true"]');
  await press('Home');
  assert(await focused(page.getByRole('tab', { name: '전체', selected: true })));

  console.log('검사 상태:', states.length, '위반 합계:', states.flatMap(s => s.violations).reduce((sum, r) => sum + r.nodes.length, 0));
  const report = { chromium: browser.version(), axe: axe.version, states, focusErrors, tabsToMarker, choices };
  if (output) await writeFile(join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  if (focusErrors.length) console.error('포커스 오류:', focusErrors);
  if (states.some(s => s.violations.length) || focusErrors.length) process.exitCode = 1;
} finally {
  await browser?.close();
  await server?.close();
  await rm(outDir, { recursive: true, force: true });
}
