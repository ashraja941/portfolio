import { test, expect, devices, type Page } from '@playwright/test';

const HOME = '/portfolio/';
const ORDER = ['home', 'work', 'projects', 'about', 'education', 'contact'];
const wsCurrent = (page: Page) => page.locator('[data-ws-link][aria-current="true"]');

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (e) => {
    throw e;
  });
});

/* ---------------- Keyboard ---------------- */

test('finder: Ctrl+K → search → Enter opens the case study', async ({ page }) => {
  await page.goto(HOME);
  await page.keyboard.press('Control+k');
  await expect(page.locator('[data-finder]')).toBeVisible();
  await page.keyboard.type('snooze');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/projects\/personal-assistant\/$/);
  await expect(page.locator('h1')).toHaveText('Automated Personal Assistant');
});

test('finder: Escape closes and restores NORMAL mode', async ({ page }) => {
  await page.goto(HOME);
  await page.keyboard.press('/');
  await expect(page.locator('[data-finder]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-finder]')).toBeHidden();
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'NORMAL');
});

test('number keys jump to sections in recruiter order; H/L step', async ({ page }) => {
  await page.goto(HOME);
  for (const [i, id] of ORDER.entries()) {
    if (i === 0) continue;
    await page.keyboard.press(String(i + 1));
    await expect(wsCurrent(page)).toHaveAttribute('data-ws-link', id);
    await expect(page.locator(`#${id}`)).toBeInViewport();
  }
  await page.keyboard.press('1');
  await expect(wsCurrent(page)).toHaveAttribute('data-ws-link', 'home');
  await page.keyboard.press('Shift+L');
  await expect(wsCurrent(page)).toHaveAttribute('data-ws-link', 'work');
  await expect(page).toHaveURL(/#work$/);
});

test('deep link scrolls to the right section', async ({ page }) => {
  await page.goto(`${HOME}#education`);
  await expect(wsCurrent(page)).toHaveAttribute('data-ws-link', 'education');
  await expect(page.locator('#education')).toBeInViewport();
});

test('Space scrolls the page (it is not a shortcut)', async ({ page }) => {
  await page.goto(HOME);
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Space');
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'NORMAL');
});

test('leader: , then p goes to projects', async ({ page }) => {
  await page.goto(HOME);
  await page.keyboard.press(',');
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'LEADER');
  await page.keyboard.press('p');
  await expect(wsCurrent(page)).toHaveAttribute('data-ws-link', 'projects');
});

test('shell: completion, commands, and no shortcuts while typing', async ({ page }) => {
  await page.goto(HOME);
  await page.keyboard.press(':');
  const input = page.locator('[data-shell-input]');
  await expect(input).toBeFocused();
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'INSERT');

  await page.keyboard.type('4');
  await expect(wsCurrent(page)).toHaveAttribute('data-ws-link', 'home'); // "4" was typed, not a shortcut
  await input.fill('');

  await page.keyboard.type('ope');
  await page.keyboard.press('Tab');
  await expect(input).toHaveValue('open ');

  await input.fill('theme latte');
  await page.keyboard.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'catppuccin-latte');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'catppuccin-latte');

  await page.keyboard.press(':');
  await page.keyboard.type('nope');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-shell-out]')).toContainText('command not found: nope');

  await page.keyboard.type('open gemma');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/projects\/gemma-text-to-sql\/$/);
});

test('pane focus moves with h/j/k/l and Enter opens a project', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`${HOME}#projects`);
  await page.keyboard.press('3');
  await page.keyboard.press('l');
  const first = await page.locator('.project-tile.is-focused').getAttribute('data-title');
  await page.keyboard.press('l');
  const second = await page.locator('.project-tile.is-focused').getAttribute('data-title');
  expect(second).not.toBe(first);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(new RegExp(`projects/${second}/$`));
});

test('keys hide the mouse and its hover; moving the mouse focuses the tile under it', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`${HOME}#projects`);
  const tiles = page.locator('.project-tile');
  const box = (await tiles.nth(0).boundingBox())!;
  await page.mouse.move(box.x + 40, box.y + 60);
  await page.mouse.move(box.x + 60, box.y + 80);
  await expect(tiles.nth(0)).toHaveClass(/is-focused/);
  await page.keyboard.press('l');
  await expect(page.locator('html')).toHaveClass(/kb-nav/);
  await expect(page.locator('.project-tile.is-focused')).toHaveCount(1);
  await expect(tiles.nth(1)).toHaveClass(/is-focused/);
  // The tile under the parked mouse no longer looks hovered.
  const nameColor = (i: number) => tiles.nth(i).locator('.tile-name').evaluate((el) => getComputedStyle(el).color);
  await expect.poll(async () => (await nameColor(0)) !== (await nameColor(1))).toBe(true);
  expect(await page.evaluate(() => getComputedStyle(document.body).cursor)).toBe('none');
  // Moving the mouse brings it back and the selection follows it.
  await page.mouse.move(box.x + 120, box.y + 140, { steps: 3 });
  await expect(page.locator('html')).not.toHaveClass(/kb-nav/);
  await expect(tiles.nth(0)).toHaveClass(/is-focused/);
  await expect(page.locator('.project-tile.is-focused')).toHaveCount(1);
});

test('after scrolling or jumping, focus moves to the first pane on screen', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`${HOME}#projects`);
  await page.keyboard.press('3');
  await page.keyboard.press('l');
  await expect(page.locator('.project-tile.is-focused')).toHaveCount(1);
  await page.keyboard.press('G');
  await expect(page.locator('#contact [data-pane].is-focused').first()).toBeVisible();
  await page.keyboard.press('g');
  await page.keyboard.press('g');
  await expect(page.locator('#home [data-pane].is-focused')).toHaveAttribute('data-title', 'neofetch');
  await page.keyboard.press('3');
  await page.locator('.project-tile').nth(5).focus();
  await page.mouse.move(700, 400);
  await page.mouse.wheel(0, -1000);
  await expect.poll(() => page.evaluate(() => document.querySelector('[data-pane].is-focused')?.closest('section')?.id)).toBe('work');
});

test('closing a project returns focus to the tile it was opened from', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`${HOME}#projects`);
  await page.keyboard.press('3');
  for (const k of ['l', 'l', 'j']) await page.keyboard.press(k);
  const picked = await page.locator('.project-tile.is-focused').getAttribute('data-title');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(new RegExp(`projects/${picked}/$`));
  await page.keyboard.press('q');
  await expect(page).toHaveURL(/#projects$/);
  await expect(page.locator('.project-tile.is-focused')).toHaveAttribute('data-title', picked!);
  await expect(page.locator(`.project-tile[data-title="${picked}"]`)).toBeFocused();
});

test('case study: ] next, [ prev, q back to projects', async ({ page }) => {
  await page.goto(`${HOME}projects/personal-assistant/`);
  await page.keyboard.press(']');
  await expect(page).toHaveURL(/meal-planning-assistant\/$/);
  await page.keyboard.press('[');
  await expect(page).toHaveURL(/personal-assistant\/$/);
  await page.keyboard.press('q');
  await expect(page).toHaveURL(/portfolio\/#projects$/);
  await expect(wsCurrent(page)).toHaveAttribute('data-ws-link', 'projects');
  await expect(page.locator('#projects')).toBeInViewport();
});

test('help sheet toggles with ?', async ({ page }) => {
  await page.goto(HOME);
  await page.keyboard.press('?');
  await expect(page.locator('[data-help]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-help]')).toBeHidden();
});

/* ---------------- Recruiter-first content ---------------- */

test('experience and highlights are visible without clicking anything', async ({ page }) => {
  await page.goto(HOME);
  await expect(page.locator('[data-area="hl"] .hl')).toHaveCount(6);
  await expect(page.locator('[data-area="hl"]')).toBeInViewport();
  // Every job bullet is rendered expanded (no <details>).
  await expect(page.locator('#work details')).toHaveCount(0);
  await expect(page.getByText('real-world patient records from Texas Children')).toBeVisible();
  await expect(page.locator('#work .metric').first()).toHaveText('15%');
});

/* ---------------- Tiling ---------------- */

test('all projects tile on one screen, most important top-left', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(HOME + '#projects');
  await expect(page.locator('[data-tile-screen]')).toHaveCount(1);
  const tiles = page.locator('[data-tile-screen] > [data-tile]');
  await expect(tiles).toHaveCount(8);
  const boxes = await tiles.evaluateAll((els) =>
    (els as HTMLElement[]).map((e) => ({ x: e.offsetLeft, y: e.offsetTop, w: e.offsetWidth, h: e.offsetHeight })),
  );
  const screen = await page.locator('[data-tile-screen]').evaluate((e) => ({ w: e.clientWidth, h: e.clientHeight }));
  for (const b of boxes) {
    expect(b.x + b.w).toBeLessThanOrEqual(screen.w + 1);
    expect(b.y + b.h).toBeLessThanOrEqual(screen.h + 1);
  }
  expect(boxes[0]).toMatchObject({ x: 0, y: 0 });
  expect(new Set(boxes.map((b) => b.y)).size).toBe(2); // two rows
});

test('no start-up animation: project cards are simply there', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(HOME + '#projects');
  await page.waitForTimeout(150);
  const state = await page.evaluate(() => ({
    pending: document.querySelectorAll('[data-tile].is-pending').length,
    running: [...document.querySelectorAll('[data-tile]')].flatMap((t) => t.getAnimations()).length,
    opacity: Math.min(...[...document.querySelectorAll<HTMLElement>('[data-tile]')].map((t) => Number(getComputedStyle(t).opacity))),
  }));
  expect(state).toEqual({ pending: 0, running: 0, opacity: 1 });
});

test('a project card and its page share a transition name (the card expands)', async ({ page }) => {
  await page.goto(HOME + '#projects');
  const card = page.locator('[data-tile]').first();
  const name = await card.evaluate((el) => getComputedStyle(el).viewTransitionName);
  expect(name).not.toBe('none');
  await card.click();
  await expect(page).toHaveURL(/projects\/personal-assistant\/$/);
  const bufName = await page.locator('.case-buf').evaluate((el) => getComputedStyle(el).viewTransitionName);
  expect(bufName).toBe(name);
});

test('Ctrl+C closes a project page, but copies when text is selected', async ({ page }) => {
  await page.goto(HOME + 'projects/gemma-text-to-sql/');
  // With a selection, Ctrl+C is a normal copy.
  await page.locator('#case-title').selectText();
  await page.keyboard.press('Control+c');
  await page.waitForTimeout(300);
  await expect(page).toHaveURL(/gemma-text-to-sql\/$/);
  // Without one, it closes the page.
  await page.evaluate(() => window.getSelection()?.removeAllRanges());
  await page.keyboard.press('Control+c');
  await expect(page).toHaveURL(/portfolio\/#projects$/);
});

test('Ctrl+C closes the finder and the help sheet', async ({ page }) => {
  await page.goto(HOME);
  await page.keyboard.press('Control+k');
  await expect(page.locator('[data-finder]')).toBeVisible();
  await page.keyboard.press('Control+c');
  await expect(page.locator('[data-finder]')).toBeHidden();
  await page.keyboard.press('?');
  await expect(page.locator('[data-help]')).toBeVisible();
  await page.keyboard.press('Control+c');
  await expect(page.locator('[data-help]')).toBeHidden();
});

test('mouse: status bar links, Search, Résumé and theme buttons work', async ({ page }) => {
  await page.goto(HOME);
  await page.locator('.statusbar [data-ws-link="about"]').click();
  await expect(wsCurrent(page)).toHaveAttribute('data-ws-link', 'about');
  await expect(page.locator('#about')).toBeInViewport();

  await page.locator('.statusbar [data-action="finder"]').click();
  await expect(page.locator('[data-finder]')).toBeVisible();
  await page.locator('[data-finder-close]').click();
  await expect(page.locator('[data-finder]')).toBeHidden();

  await expect(page.locator('.statusbar a.sb-cta')).toHaveAttribute('href', /resume\.pdf$/);

  const before = await page.locator('html').getAttribute('data-theme');
  await page.locator('.statusbar [data-action="theme-cycle"]').click();
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', before!);
});

test('mouse: wheel scrolling updates the current section', async ({ page }) => {
  await page.goto(HOME);
  await page.mouse.move(700, 400);
  for (let i = 0; i < 6; i++) await page.mouse.wheel(0, 400);
  await expect(wsCurrent(page)).not.toHaveAttribute('data-ws-link', 'home');
});

/* ---------------- No-JS ---------------- */

test('works without JavaScript', async ({ browser }) => {
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  const page = await ctx.newPage();
  await page.goto(HOME);
  await expect(page.locator('h1')).toContainText('portfolio');
  await expect(page.getByText('Ashwin Raja Shanmuga Raja').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Gemma-3B Text-to-SQL' })).toBeVisible();
  await expect(page.getByText('Research Intern').first()).toBeVisible();
  await ctx.close();
});

/* ---------------- Touch / phone ---------------- */

test.describe('phone', () => {
  const { defaultBrowserType: _ignored, ...iphone } = devices['iPhone 13'];
  test.use({ ...iphone });

  test('no horizontal overflow on any page', async ({ page }) => {
    for (const path of ['', 'projects/personal-assistant/', '404']) {
      await page.goto(HOME + path);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, path || 'home').toBeLessThanOrEqual(0);
    }
  });

  test('tab bar taps scroll to sections; tabs are big enough to tap', async ({ page }) => {
    await page.goto(HOME);
    await expect(page.locator('html')).not.toHaveClass(/\bwm\b/);
    const tab = page.locator('.statusbar [data-ws-link="contact"]');
    const box = await tab.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(box!.width).toBeGreaterThanOrEqual(44);
    await tab.tap();
    await expect(page.locator('#contact')).toBeInViewport();
    await expect(wsCurrent(page)).toHaveAttribute('data-ws-link', 'contact');
  });

  test('top bar: search opens full-screen and closes; résumé link present', async ({ page }) => {
    await page.goto(HOME);
    await expect(page.locator('.topbar .tb-resume')).toBeVisible();
    await page.locator('.topbar [data-action="finder"]').tap();
    await expect(page.locator('[data-finder]')).toBeVisible();
    await page.locator('[data-finder-close]').tap();
    await expect(page.locator('[data-finder]')).toBeHidden();
  });

  test('keyboard hints are hidden on touch devices', async ({ page }) => {
    await page.goto(HOME);
    await expect(page.locator('.kb-only').first()).toBeHidden();
  });

  test('tapping a project opens its case study', async ({ page }) => {
    await page.goto(`${HOME}#projects`);
    await page.locator('[data-tile]').first().tap();
    await expect(page).toHaveURL(/projects\/personal-assistant\/$/);
  });
});

test('one wheel gesture pages to the next screen and back', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(HOME);
  const top = (id: string) =>
    page.evaluate((id) => {
      const pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
      return Math.round(document.getElementById(id)!.getBoundingClientRect().top + window.scrollY - pad);
    }, id);
  const y = () => page.evaluate(() => Math.round(window.scrollY));
  await page.mouse.move(700, 400);
  await page.mouse.wheel(0, 150);
  await expect.poll(y).toBe(await top('work'));
  await expect(wsCurrent(page)).toHaveAttribute('data-ws-link', 'work');
  await page.waitForTimeout(400);
  await page.mouse.wheel(0, -100);
  await expect.poll(y).toBe(0);
  await expect(wsCurrent(page)).toHaveAttribute('data-ws-link', 'home');
});

test('closing a project lands on the grid directly (no correction jump)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(HOME + 'projects/gemma-text-to-sql/');
  const positions = await page.evaluate(
    () =>
      new Promise<number[]>((res) => {
        const seen: number[] = [];
        const s = performance.now();
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', ctrlKey: true, bubbles: true }));
        const tick = () => {
          const y = Math.round(window.scrollY);
          if (y !== seen.at(-1)) seen.push(y);
          if (performance.now() - s < 1200) requestAnimationFrame(tick);
          else res(seen);
        };
        tick();
      }),
  );
  // From the top of the project page straight to the projects grid: one move, no second correction.
  expect(positions.filter((y) => y > 0)).toHaveLength(1);
});

test('a click during the close animation is not swallowed', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(HOME + '#projects');
  const box = (await page.locator('[data-tile]').nth(1).boundingBox())!;
  await page.locator('[data-tile]').nth(6).click();
  await expect(page).toHaveURL(/projects\/.+\/$/);
  await page.waitForTimeout(500);
  await page.keyboard.press('Control+c');
  await page.waitForTimeout(80); // mid-transition
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page).toHaveURL(/projects\/meal-planning-assistant\/$/, { timeout: 1500 });
});

/* ---------------- Ambient motion ---------------- */

const running = (page: Page, sel: string, pseudo?: string) =>
  page.locator(sel).first().evaluate(
    (el, ps) => el.getAnimations({ subtree: !!ps }).filter((a) => a.playState === 'running').length,
    pseudo,
  );

test('ambient touches: idle shell cursor, live dots, HEAD ripple, flowing diagram', async ({ page }) => {
  await page.goto(HOME);
  const idle = page.locator('.shell-idle');
  await expect(idle).toBeVisible();
  expect(await running(page, '.shell-idle')).toBeGreaterThan(0);
  await page.keyboard.press(':');
  await expect(idle).toBeHidden();
  await page.keyboard.type('ls');
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await expect(idle).toBeHidden(); // text in the box: no idle cursor
  await expect(page.locator('.nf-status')).toContainText('open to work');
  expect(await running(page, '.nf-status .pulse-dot', 'after')).toBeGreaterThan(0);
  expect(await running(page, '.commit .node.pulse-ring', 'after')).toBeGreaterThan(0);
  await expect(page.locator('.commit .node.pulse-ring')).toHaveCount(1);
  expect(await running(page, '.ping-prompt .cursor')).toBeGreaterThan(0);
  await expect(page.locator('[data-clock] .clock-colon')).toHaveCount(1);
  await page.goto(`${HOME}projects/personal-assistant/`);
  expect(await running(page, '.edge .flow')).toBeGreaterThan(0);
});

test('reduced motion: cursors are solid and dots still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(HOME);
  expect(await running(page, '.shell-idle')).toBe(0);
  await expect(page.locator('.shell-idle')).toHaveCSS('opacity', '1');
  expect(await running(page, '.nf-status .pulse-dot', 'after')).toBe(0);
  await page.goto(`${HOME}projects/personal-assistant/`);
  await expect(page.locator('.edge .flow').first()).toBeHidden();
});

test('opening a prefetched project never flashes the loading spinner', async ({ page }) => {
  await page.goto(`${HOME}#projects`);
  const tile = page.locator('.project-tile').first();
  await tile.hover();
  await page.waitForTimeout(400); // hover prefetch
  const seen = page.evaluate(
    () =>
      new Promise<boolean>((resolve) => {
        let spun = false;
        const obs = new MutationObserver(() => {
          if (/LOADING/.test(document.querySelector('.sb-mode')?.textContent ?? '')) spun = true;
        });
        obs.observe(document.body, { subtree: true, childList: true, characterData: true });
        document.addEventListener('astro:after-swap', () => resolve(spun), { once: true });
      }),
  );
  await tile.click();
  expect(await seen).toBe(false);
  await expect(page.locator('.sb-mode')).not.toContainText('LOADING');
});
