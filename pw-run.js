const { chromium } = require('playwright');
const { spawn } = require('child_process');
const http = require('http');
const path = require('path');
const fs = require('fs');

const BASE = 'http://localhost:5174';
const CREDS = { email: 'admin@kao.com', password: 'admin123' };
const OUT = path.join(__dirname, 'pw-screenshots');
const ROOT = __dirname;

if (!fs.existsSync(OUT)) fs.mkdirSync(OUT);

const PAGES = [
  { name: '01-login',        path: '/login'        },
  { name: '02-dashboard',    path: '/dashboard'    },
  { name: '03-precios',      path: '/precios'      },
  { name: '04-materiales',   path: '/materiales'   },
  { name: '05-archivos',     path: '/archivos'     },
  { name: '06-tipos-cambio', path: '/tipos-cambio' },
  { name: '07-usuarios',     path: '/usuarios'     },
  { name: '08-auditoria',    path: '/auditoria'    },
];

function waitFor(port, timeout = 20000) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const check = () => {
      const req = http.get(`http://localhost:${port}`, res => { resolve(); req.destroy(); });
      req.on('error', () => {
        if (Date.now() - start > timeout) return reject(new Error(`port ${port} timeout`));
        setTimeout(check, 500);
      });
      req.end();
    };
    check();
  });
}

function startProc(cmd, args, cwd) {
  const proc = spawn(cmd, args, { cwd, stdio: 'pipe', shell: true, windowsHide: true });
  proc.stdout.on('data', d => process.stdout.write('[srv] ' + d));
  proc.stderr.on('data', d => process.stderr.write('[srv] ' + d));
  return proc;
}

(async () => {
  // Start backend
  console.log('Starting backend...');
  const backend = startProc('python', ['-m', 'uvicorn', 'main:app', '--host', '0.0.0.0', '--port', '8000'],
    path.join(ROOT, 'backend'));

  // Start frontend
  console.log('Starting frontend...');
  const frontend = startProc('npm', ['run', 'dev', '--', '--port', '5174'],
    path.join(ROOT, 'frontend'));

  const cleanup = () => { backend.kill(); frontend.kill(); };
  process.on('exit', cleanup);
  process.on('SIGINT', () => { cleanup(); process.exit(); });

  // Wait for both to be ready
  console.log('Waiting for servers...');
  await Promise.all([waitFor(8000), waitFor(5174)]);
  console.log('Both servers ready!\n');

  // Small extra wait for Vite to fully compile
  await new Promise(r => setTimeout(r, 2000));

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  // Login
  console.log('Logging in...');
  await page.goto(BASE + '/login');
  await page.waitForLoadState('networkidle');
  await page.screenshot({ path: path.join(OUT, '01-login-dark.png') });
  console.log('  -> 01-login-dark.png');

  await page.fill('input[type="email"]', CREDS.email);
  await page.fill('input[type="password"]', CREDS.password);
  await page.click('button[type="submit"]');
  await page.waitForURL('**/dashboard', { timeout: 10000 }).catch(() => {});
  await page.waitForLoadState('networkidle');
  console.log('Logged in:', page.url());

  // Capture all pages in dark + light
  for (const { name, path: p } of PAGES) {
    if (name === '01-login') continue; // already captured
    console.log(`Capturing: ${name}`);
    await page.goto(BASE + p);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(800);

    await page.screenshot({ path: path.join(OUT, `${name}-dark.png`) });
    console.log(`  -> ${name}-dark.png`);

    // Toggle to light
    const toggle = await page.$('button[title="Cambiar a modo claro"], button[title="Cambiar a modo oscuro"]');
    if (toggle) {
      await toggle.click();
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(OUT, `${name}-light.png`) });
      console.log(`  -> ${name}-light.png`);
      await toggle.click(); // back to dark
      await page.waitForTimeout(300);
    }
  }

  // Light mode login page too
  const toggle = await page.$('button[title="Cambiar a modo claro"], button[title="Cambiar a modo oscuro"]');
  if (toggle) {
    await toggle.click();
    await page.waitForTimeout(300);
    await page.goto(BASE + '/login');
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: path.join(OUT, '01-login-light.png') });
    console.log('  -> 01-login-light.png');
  }

  await browser.close();
  cleanup();
  console.log(`\nDone! ${fs.readdirSync(OUT).length} screenshots in: ${OUT}`);
  process.exit(0);
})().catch(err => {
  console.error(err);
  process.exit(1);
});
