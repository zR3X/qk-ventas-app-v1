const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const BASE = 'http://localhost:5174';
const CREDS = { email: 'admin@kao.com', password: 'admin123' };
const OUT = path.join(__dirname, 'pw-screenshots');

if (!fs.existsSync(OUT)) fs.mkdirSync(OUT);

const PAGES = [
  { name: '01-login',        path: '/login',        auth: false },
  { name: '02-dashboard',    path: '/dashboard',    auth: true  },
  { name: '03-precios',      path: '/precios',      auth: true  },
  { name: '04-materiales',   path: '/materiales',   auth: true  },
  { name: '05-archivos',     path: '/archivos',     auth: true  },
  { name: '06-tipos-cambio', path: '/tipos-cambio', auth: true  },
  { name: '07-usuarios',     path: '/usuarios',     auth: true  },
  { name: '08-auditoria',    path: '/auditoria',    auth: true  },
];

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  // Login
  console.log('Logging in...');
  await page.goto(BASE + '/login');
  await page.waitForLoadState('networkidle');
  await page.fill('input[type="email"]', CREDS.email);
  await page.fill('input[type="password"]', CREDS.password);
  await page.click('button[type="submit"]');
  await page.waitForURL('**/dashboard', { timeout: 8000 }).catch(() => {});
  await page.waitForLoadState('networkidle');
  console.log('Logged in, current URL:', page.url());

  for (const { name, path: p, auth } of PAGES) {
    console.log(`Capturing: ${name}`);
    await page.goto(BASE + p);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(600);

    // Dark mode
    const screenshotDark = path.join(OUT, `${name}-dark.png`);
    await page.screenshot({ path: screenshotDark, fullPage: false });
    console.log(`  -> ${name}-dark.png`);

    // Light mode — click the theme toggle
    const toggle = await page.$('button[title*="tema"], button[aria-label*="tema"], button[aria-label*="theme"]');
    if (toggle) {
      await toggle.click();
      await page.waitForTimeout(400);
      const screenshotLight = path.join(OUT, `${name}-light.png`);
      await page.screenshot({ path: screenshotLight, fullPage: false });
      console.log(`  -> ${name}-light.png`);
      // Revert back to dark
      await toggle.click();
      await page.waitForTimeout(300);
    }
  }

  await browser.close();
  console.log(`\nDone! Screenshots saved to: ${OUT}`);
})();
