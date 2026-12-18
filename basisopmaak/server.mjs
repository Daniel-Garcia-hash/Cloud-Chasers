import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { File } from 'jsfive';

// KNMI's published shared Open Data key, valid until 1 August 2027.
// https://developer.dataplatform.knmi.nl/open-data-api
const sharedKey = 'eyJvcmciOiI1ZTU1NGUxOTI3NGE5NjAwMDEyYTNlYjEiLCJpZCI6IjUzYTg1ZDBhMmQ5YzRkYzJiYWNlNzQ4NTQ2Zjk4ODExIiwiaCI6Im11cm11cjEyOCJ9';
const headers = { Authorization: process.env.KNMI_API_KEY || sharedKey };
const files = 'https://api.dataplatform.knmi.nl/open-data/v1/datasets/10-minute-in-situ-meteorological-observations/versions/1.0/files';

async function get(url, signal, headers) {
  const response = await fetch(url, { signal, headers });
  if (!response.ok) throw new Error('KNMI HTTP ' + response.status);
  return response;
}

async function observations() {
  const signal = AbortSignal.timeout(6500);
  const list = await get(files + '?maxKeys=1&orderBy=created&sorting=desc', signal, headers);
  const [{ filename }] = (await list.json()).files;
  const link = await get(files + '/' + encodeURIComponent(filename) + '/url', signal, headers);
  const { temporaryDownloadUrl } = await link.json();
  const response = await get(temporaryDownloadUrl, signal);
  const file = new File(await response.arrayBuffer());

  // Read each NetCDF column once. The UTC observation time is in the filename.
  const [, year, month, day, hour, minute] = filename.match(/(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)\.nc$/);
  const time = Date.UTC(year, month - 1, day, hour, minute) / 1000;
  const [names, lat, lon, ta, ff, dd, rg, n] =
    ['stationname', 'lat', 'lon', 'ta', 'ff', 'dd', 'rg', 'n'].map(key => file.get(key).value);
  const stations = names.map((name, i) => ({
    name, lat: lat[i], lon: lon[i], temperature: ta[i], wind: ff[i] * 3.6,
    direction: dd[i], rainRate: rg[i], cloudCover: n[i]
  })).filter(station => Number.isFinite(station.temperature) && Number.isFinite(station.rainRate));
  if (!stations.length) throw new Error('Geen complete KNMI-metingen');
  return { time, stations };
}

// Share one download across places and simultaneous visitors. Back off on quota errors.
let cache, pending, retryAt = 0;
async function latest() {
  if (Date.now() >= retryAt && !pending) {
    pending = observations().then(data => {
      cache = data;
      retryAt = Date.now() + 600_000;
    }).catch(error => {
      console.warn('KNMI:', error.message);
      retryAt = Date.now() + 60_000;
    }).finally(() => { pending = null; });
  }
  await pending;
  if (cache && Date.now() - cache.time * 1000 < 30 * 60_000) return cache;
}

const types = {
  '/index.html': 'text/html; charset=utf-8',
  '/app.js': 'text/javascript; charset=utf-8',
  '/style.css': 'text/css; charset=utf-8',
  '/assets/canal.webp': 'image/webp',
  '/assets/nunito-sans.woff2': 'font/woff2',
  '/assets/nunito-license.txt': 'text/plain',
  '/assets/logo.svg': 'image/svg+xml'
};

const server = createServer(async (req, res) => {
  const path = req.url.split('?')[0];
  if (path === '/api/observations') {
    const data = await latest();
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify(data || null));
  }
  const asset = path === '/' ? '/index.html' : path;
  if (!Object.hasOwn(types, asset)) return res.writeHead(404).end();
  try {
    const content = await readFile(new URL('.' + asset, import.meta.url));
    res.writeHead(200, { 'Content-Type': types[asset] }).end(content);
  } catch {
    res.writeHead(500).end('Bestand niet beschikbaar');
  }
});

server.listen(Number(process.env.PORT || 3000), '127.0.0.1', () => {
  console.log('Cloud Chasers op http://127.0.0.1:' + server.address().port);
});
