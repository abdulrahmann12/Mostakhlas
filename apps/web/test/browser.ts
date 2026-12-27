// Drives the built website in Chrome, on a new database for each test file.
import fs from 'node:fs';
import { after } from 'node:test';
import assert from 'node:assert/strict';
import puppeteer, { type ElementHandle, type HTTPRequest, type Page } from 'puppeteer-core';
import { PASSWORD, base, clock } from '../../api/test/setup.ts';

const chrome = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
after(() => chrome.close());
const shots = process.env.SHOTS;

export async function open(width = 1280, locale = 'ar') {
  const context = await chrome.createBrowserContext(), page: Page = await context.newPage(), problems: string[] = [];
  page.on('pageerror', (e) => problems.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/status of (401|403|409|422|429)/.test(m.text())) problems.push(m.text()); });
  page.setDefaultTimeout(6000);
  await page.setViewport({ width, height: width < 500 ? 844 : 900, isMobile: width < 500, hasTouch: width < 500 });
  await page.evaluateOnNewDocument((l) => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', l); }, locale);
  // The browser lives on the same day as the test database.
  await page.evaluateOnNewDocument((shift) => { const Real = Date; window.Date = class extends Real { constructor(...a: unknown[]) { if (a.length) super(...(a as [number])); else super(Real.now() + shift); } static override now() { return Real.now() + shift; } } as DateConstructor; }, Date.parse(`${clock.today}T10:00:00Z`) - Date.now());
  // puppeteer's own waitForNetworkIdle loses count when a reload interrupts a file, so requests are counted here. A new page starts from zero.
  const pending = new Set<HTTPRequest>();
  page.on('request', (r) => { if (r.isNavigationRequest()) pending.clear(); pending.add(r); }); page.on('requestfinished', (r) => pending.delete(r)); page.on('requestfailed', (r) => pending.delete(r));
  const idle = async () => {
    const end = Date.now() + 8000;
    for (let quiet = 0; quiet < 4; quiet = pending.size ? 0 : quiet + 1) { if (Date.now() > end) assert.fail('still loading: ' + [...pending].map((r) => r.url())); await new Promise((r) => setTimeout(r, 20)); }
  };
  /** Clicks a field after bringing it to the middle, like a person: the form's buttons cover its lower edge. */
  const clickField = async (selector: string, count = 1) => { await page.waitForSelector(selector); await page.$eval(selector, (e) => e.scrollIntoView({ block: 'center' })); await page.click(selector, { count }); };
  const ui = {
    page, problems, idle,
    goto: async (path: string) => { await page.goto(base + path); await idle(); },
    text: (selector = 'body') => page.$eval(selector, (e) => (e as HTMLElement).innerText),
    sees: async (pattern: RegExp, selector = 'body') => {
      try { await page.waitForFunction((s, p, f) => new RegExp(p, f).test((document.querySelector(s) as HTMLElement | null)?.innerText ?? ''), {}, selector, pattern.source, pattern.flags); } catch { assert.fail(`${pattern} not in: ${await ui.text(selector).catch(() => 'nothing')}`); }
    },
    click: async (label: string, scope = 'body') => {
      const h = (await page.waitForFunction((l, s) => [...document.querySelectorAll<HTMLElement>(`${s} button, ${s} a, ${s} summary, ${s} label`)].find((b) => b.checkVisibility() && (b.innerText.trim() === l || b.ariaLabel === l)), {}, label, scope).catch(() => assert.fail('no button ' + label))).asElement()!;
      await (h as ElementHandle<Element>).click(); await idle();
    },
    fill: async (name: string, value: string) => { const s = `[name="${name}"]`; await clickField(s, 3); await page.keyboard.press('Backspace'); await page.type(s, value); },
    date: async (name: string, value: string) => { await page.waitForSelector(`[name=${name}]`); await page.$eval(`[name=${name}]`, (e, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(e, v); e.dispatchEvent(new Event('input', { bubbles: true })); }, value); },
    choose: async (name: string, words: string) => { await clickField(`[name="${name}"]`); await page.type(`[name="${name}"]`, words); await page.waitForSelector('[role=option]'); await page.keyboard.press('Enter'); await page.waitForFunction(() => !document.querySelector('[role=listbox]')); },
    closed: () => page.waitForFunction(() => !document.querySelector('dialog')).catch(async () => assert.fail('dialog still open: ' + (await ui.text('dialog')))),
    signIn: async (email: string, password = PASSWORD) => { await ui.goto('/'); await ui.fill('email', email); await ui.fill('password', password); await page.keyboard.press('Enter'); await page.waitForFunction(() => !document.querySelector('[name=email]')).catch(async () => assert.fail(`not signed in: ${await page.$eval('[name=email]', (e) => (e as HTMLInputElement).value)} / ${await ui.text()} / waiting for ${[...pending].map((r) => r.url())}`)); await idle(); },
    shot: async (name: string, fullPage = false) => { if (shots) { fs.mkdirSync(shots, { recursive: true }); await page.screenshot({ path: `${shots}/${name}.png`, fullPage }); } },
    fits: async (name: string) => { const w = await page.evaluate(() => document.documentElement.scrollWidth); assert.ok(w <= width, `${name} is wider than the screen: ${w}`); },
  };
  return ui;
}
