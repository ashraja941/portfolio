import { test, expect, type Page } from '@playwright/test';

const HOME = '/portfolio/';
const wsCurrent = (page: Page) => page.locator('[data-ws-link][aria-current="true"]');

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (e) => {
    throw e;
  });
});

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

test('number keys switch workspaces; H/L cycle', async ({ page }) => {
  await page.goto(HOME);
  for (const [k, id] of [['2', 'about'], ['3', 'work'], ['4', 'projects'], ['5', 'education'], ['6', 'contact'], ['1', 'home']]) {
    await page.keyboard.press(k);
    await expect(wsCurrent(page)).toHaveAttribute('data-ws-link', id);
  }
  await page.keyboard.press('Shift+L');
  await expect(wsCurrent(page)).toHaveAttribute('data-ws-link', 'about');
  await expect(page).toHaveURL(/#about$/);
});

test('deep link opens the right workspace', async ({ page }) => {
  await page.goto(`${HOME}#work`);
  await expect(wsCurrent(page)).toHaveAttribute('data-ws-link', 'work');
  await expect(page.locator('#work')).toHaveClass(/is-active/);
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

test('leader: Space then p goes to projects', async ({ page }) => {
  await page.goto(HOME);
  await page.keyboard.press(' ');
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'LEADER');
  await page.keyboard.press('p');
  await expect(wsCurrent(page)).toHaveAttribute('data-ws-link', 'projects');
});

test('pane focus moves with h/j/k/l and Enter opens a project', async ({ page }) => {
  await page.goto(`${HOME}#projects`);
  await page.waitForTimeout(1500); // tiling animation
  await page.keyboard.press('l');
  await expect(page.locator('.project-tile.is-focused')).toHaveCount(1);
  const first = await page.locator('.project-tile.is-focused').getAttribute('data-title');
  await page.keyboard.press('l');
  const second = await page.locator('.project-tile.is-focused').getAttribute('data-title');
  expect(second).not.toBe(first);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(new RegExp(`projects/${second}/$`));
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
});

test('help sheet toggles with ?', async ({ page }) => {
  await page.goto(HOME);
  await page.keyboard.press('?');
  await expect(page.locator('[data-help]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-help]')).toBeHidden();
});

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

test('mobile: stacked layout, workspace links scroll', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await page.goto(HOME);
  await expect(page.locator('html')).not.toHaveClass(/\bwm\b/);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await page.locator('[data-ws-link="contact"]').click();
  await expect(page.locator('#contact')).toBeInViewport();
  await ctx.close();
});
