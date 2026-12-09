import http from 'node:http';
import { readFile } from 'node:fs/promises';

const fixture = await readFile(new URL('./page.html', import.meta.url), 'utf8');
for (const port of [4173, 4174]) {
  const visits = new Map();
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', `http://localhost:${port}`);
    if (url.pathname === '/__stats') {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify(Object.fromEntries(visits)));
      return;
    }
    visits.set(
      `${req.method} ${url.pathname}`,
      (visits.get(`${req.method} ${url.pathname}`) ?? 0) + 1,
    );
    if (url.pathname === '/redirect') {
      res.writeHead(302, { location: 'http://localhost:4174/destination' });
      res.end();
      return;
    }
    if (url.pathname === '/slow') await new Promise((resolve) => setTimeout(resolve, 1500));
    if (url.pathname === '/slow-ticket')
      await new Promise((resolve) => setTimeout(resolve, 10_100));
    if (url.pathname === '/late-ready.js') {
      await new Promise((resolve) => setTimeout(resolve, 10_100));
      res.setHeader('content-type', 'text/javascript');
      res.end('void 0');
      return;
    }
    if (url.pathname === '/fail') {
      res.writeHead(503);
      res.end('Synthetic unavailable destination');
      return;
    }
    if (url.pathname === '/download') {
      res.writeHead(200, {
        'content-type': 'text/plain',
        'content-disposition': 'attachment; filename="fixture.txt"',
      });
      res.end('Synthetic fixture only');
      return;
    }
    if (url.pathname === '/favicon.ico') {
      res.writeHead(204);
      res.end();
      return;
    }
    if (url.pathname === '/submit' && req.method !== 'POST') {
      res.writeHead(405);
      res.end('POST required');
      return;
    }
    res.setHeader('content-type', 'text/html');
    res.setHeader(
      'content-security-policy',
      "default-src 'self'; script-src 'self'; style-src 'unsafe-inline'; frame-src http://localhost:4173 http://localhost:4174",
    );
    if (url.pathname === '/fixture.js') {
      res.setHeader('content-type', 'text/javascript');
      res.end(`
        document.querySelector('#spa').addEventListener('click', e => { e.preventDefault(); history.pushState({}, '', '/spa-route'); document.querySelector('h1').textContent='SPA route preserved'; });
        document.querySelector('#shadow').attachShadow({mode:'open'}).innerHTML='<a href="http://localhost:4174/destination">Shadow link (skip explicit mode)</a>';
        document.querySelector('#fullscreen').addEventListener('click',()=>document.documentElement.requestFullscreen());
      `);
      return;
    }
    const sensitive = {
      '/card-form': '<input autocomplete="cc-number" aria-label="Synthetic card" />',
      '/otp-form': '<input autocomplete="one-time-code" aria-label="Synthetic OTP" />',
      '/upload-form': '<input type="file" aria-label="Synthetic upload" />',
      '/embedded-pdf': '<object type="application/pdf" data="about:blank"></object>',
      '/dialog': '<dialog open><p>Synthetic dialog</p></dialog>',
    };
    const extra =
      sensitive[url.pathname] ??
      (url.pathname === '/framed'
        ? '<iframe title="Synthetic cross-origin frame" src="http://localhost:4174/frame-content"></iframe>'
        : url.pathname === '/sensitive-form'
          ? '<label>Synthetic password field <input type="password" autocomplete="current-password" /></label>'
          : '');
    res.end(
      fixture
        .replaceAll('{{ORIGIN}}', `http://localhost:${port}`)
        .replaceAll('{{PATH}}', url.pathname)
        .replace('{{EXTRA}}', extra)
        .replace(
          '</head>',
          url.pathname === '/late-ready'
            ? '<script defer src="/late-ready.js"></script></head>'
            : '</head>',
        ),
    );
  });
  server.listen(port, '0.0.0.0', () => console.log(`Synthetic fixture: http://localhost:${port}`));
}
