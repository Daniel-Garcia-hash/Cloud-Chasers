const $ = selector => document.querySelector(selector);
const pdok = 'https://api.pdok.nl/bzk/locatieserver/search/v3_1/';
const amsterdam = { name: 'Amsterdam', region: 'Noord-Holland', lat: 52.3734, lon: 4.9045 };
const clock = new Intl.DateTimeFormat('nl-NL', {
  timeZone: 'Europe/Amsterdam', hour: '2-digit', minute: '2-digit'
});
let place = amsterdam;
let requestId = 0;
let lastUpdate = 0;

async function json(url, signal = AbortSignal.timeout(9000)) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error('HTTP ' + response.status);
  return response.json();
}

// The KNMI HARMONIE model provides a local forecast, including between stations.
function forecast({ lat, lon }) {
  const variables = 'temperature_2m,weather_code,is_day,wind_speed_10m,precipitation';
  const params = new URLSearchParams({
    latitude: lat, longitude: lon, models: 'knmi_seamless', timeformat: 'unixtime',
    current: variables + ',apparent_temperature,wind_direction_10m',
    hourly: variables + ',precipitation_probability', forecast_hours: 25
  });
  return json('https://api.open-meteo.com/v1/forecast?' + params);
}

async function measurement({ lat, lon }) {
  if (location.protocol === 'file:') return null;
  const data = await json('./api/observations');
  if (!data || Date.now() / 1000 - data.time > 1800) return null;
  // Approximate distances in kilometres over the small area around the town.
  let nearest = null;
  let limit = 40;
  for (const station of data.stations) {
    const distance = Math.hypot((lat - station.lat) * 111, (lon - station.lon) * 111 * Math.cos(lat * Math.PI / 180));
    if (distance < limit) {
      nearest = { ...station, time: data.time };
      limit = distance;
    }
  }
  return nearest;
}

function condition(code, daylight, wet) {
  if (code >= 95) return ['Onweer', 'storm'];
  if ([71, 73, 75, 77, 85, 86].includes(code)) return ['Sneeuw', 'snow'];
  if (wet || (wet == null && code >= 51)) return ['Regen', 'wet'];
  if (code === 45 || code === 48) return ['Mistig', 'fog'];
  if (daylight == null && (code === 0 || code === 1 || code === 2)) return ['Droog', 'cloudy'];
  if (code === 0) return daylight ? ['Zonnig', 'clear'] : ['Helder', 'night'];
  if (code === 1 || code === 2) return ['Half bewolkt', daylight ? 'partly' : 'partly-night'];
  if (code === 3) return ['Bewolkt', 'cloudy'];
  return ['Droog', 'cloudy'];
}

function setTip(id, title, detail) {
  $('#' + id).textContent = title;
  $('#' + id + '-tip').textContent = detail;
}

function advice({ icon, rate, speed, direction, feels }, hourly) {
  const chance = hourly?.precipitation_probability.slice(1, 4) ?? [];
  const rain = hourly?.precipitation.slice(1, 4) ?? [];
  const likely = chance.some(p => p >= 50) || rain.some(mm => mm >= 0.1);
  const wet = icon === 'wet';
  if (icon === 'storm') setTip('rain', 'Onweer', 'Stel je rit even uit.');
  else if (icon === 'snow') setTip('rain', 'Sneeuw', 'Het kan glad zijn.');
  else if (wet) setTip('rain', rate >= 2.5 ? 'Flinke regen' : rate < 0.5 ? 'Lichte regen' : 'Het regent', 'Neem je regenjas mee.');
  else if (likely) setTip('rain', 'Nu nog droog', 'Neem een regenjas mee.');
  else if (chance.some(p => p >= 25)) setTip('rain', 'Kans op een bui', 'Een capuchon is handig.');
  else if (chance.length && chance.every(Number.isFinite)) setTip('rain', 'Voorlopig droog', 'Je paraplu kan thuisblijven.');
  else setTip('rain', 'Nu droog', 'Er valt nu geen regen.');

  const compass = ['noorden', 'noordoosten', 'oosten', 'zuidoosten', 'zuiden', 'zuidwesten', 'westen', 'noordwesten'];
  const from = Number.isFinite(direction) && speed > 1 ? ' uit het ' + compass[Math.round(direction / 45) % 8] : '';
  const wind = speed < 6 ? 'Bijna windstil' : speed < 20 ? 'Licht briesje' : speed < 39 ? 'Stevige wind' : 'Harde wind';
  if (Number.isFinite(speed)) setTip('wind', wind, Math.round(speed) + ' km/u' + from);
  else setTip('wind', 'Wind onbekend', 'Geen windmeting beschikbaar.');

  if (feels < 4) setTip('clothes', 'Winterjas aan', 'Pak ook je handschoenen.');
  else if (feels < 11) setTip('clothes', 'Warme jas aan', 'Een trui eronder is fijn.');
  else if (feels < 17) setTip('clothes', 'Lichte jas aan', 'Vooral lekker op de fiets.');
  else if (feels < 22) setTip('clothes', 'Een trui is genoeg', 'Of neem een vest mee.');
  else setTip('clothes', 'T-shirtweer', 'Kies iets luchtigs.');
}

const hours = $('#hours');
function updateArrows() {
  $('#prev').disabled = hours.scrollLeft < 2;
  $('#next').disabled = hours.scrollLeft + hours.clientWidth >= hours.scrollWidth - 2;
}
function scrollHours(sign) {
  const step = hours.children[1].offsetLeft - hours.children[0].offsetLeft;
  hours.scrollBy({ left: sign * step * Math.floor(hours.clientWidth / step + 0.1),
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
}
$('#prev').onclick = () => scrollHours(-1);
$('#next').onclick = () => scrollHours(1);
hours.addEventListener('scroll', updateArrows);
new ResizeObserver(updateArrows).observe(hours);

function renderHours(hourly, now, reset) {
  $('.forecast').hidden = !hourly;
  if (!hourly) return;
  const left = reset ? 0 : hours.scrollLeft;
  const items = [];
  for (let i = 0; i < 24; i++) {
    const node = $('#hour').content.firstElementChild.cloneNode(true);
    const date = new Date(hourly.time[i] * 1000);
    const time = node.querySelector('time');
    time.dateTime = date.toISOString();
    time.textContent = i === 0 ? 'Nu' : clock.format(date);
    // Rain totals and probabilities cover the preceding hour. Show the interval starting here.
    const [label, icon] = i === 0 ? [now.label, now.icon] :
      condition(hourly.weather_code[i + 1], hourly.is_day[i], hourly.precipitation[i + 1] > 0 || null);
    node.querySelector('use').setAttribute('href', '#' + icon);
    node.querySelector('.weather-icon').setAttribute('aria-label', label);
    const temperature = i === 0 ? now.temperature : hourly.temperature_2m[i];
    const wind = i === 0 ? now.speed : hourly.wind_speed_10m[i];
    const chance = hourly.precipitation_probability[i + 1];
    node.querySelector('strong').textContent = temperature == null ? '–' : Math.round(temperature) + '°';
    node.querySelector('.chance span').textContent = chance == null ? '–' : chance + '%';
    node.querySelector('small').textContent = wind == null ? '–' : Math.round(wind) + ' km/u';
    node.title = label + (chance == null ? '' : ' · ' + chance + '% kans op neerslag');
    items.push(node);
  }
  hours.replaceChildren(...items);
  hours.scrollLeft = left;
  updateArrows();
}

function render(model, station, reset) {
  const current = model?.current;
  const temperature = station?.temperature ?? current?.temperature_2m;
  if (!Number.isFinite(temperature)) throw new Error('Geen actuele temperatuur');
  const speed = station?.wind ?? current?.wind_speed_10m;
  const direction = station?.direction ?? current?.wind_direction_10m;
  const feels = current?.apparent_temperature;
  const rate = station?.rainRate ?? (current?.precipitation == null ? null : current.precipitation * 3600 / current.interval);
  let code = current?.weather_code;
  const cover = station?.cloudCover;
  if (Number.isFinite(cover) && cover <= 8 && (code == null || code <= 3 || (!rate && code >= 51 && code < 95))) {
    code = cover < 1 ? 0 : cover < 7 ? 2 : 3;
  }
  const [label, icon] = condition(code, current?.is_day, rate == null ? null : rate > 0);
  const now = { temperature, speed, direction, feels: feels ?? temperature, rate, label, icon };
  $('#degrees').textContent = Math.round(temperature) + '°';
  $('#symbol').setAttribute('href', '#' + icon);
  $('#summary').textContent = label;
  $('#feels').textContent = feels == null ? '' : 'Voelt als ' + Math.round(feels) + '°';
  $('#source').textContent = station
    ? 'KNMI · Meetstation ' + station.name + ' · ' + clock.format(station.time * 1000)
    : 'Modelverwachting · ' + clock.format(current.time * 1000);
  $('#conditions').hidden = $('.dashboard').hidden = false;
  $('#status').hidden = $('#retry').hidden = true;
  $('#no-forecast').hidden = !!model?.hourly;
  advice(now, model?.hourly);
  renderHours(model?.hourly, now, reset);
}

async function loadWeather(nextPlace, reset = true) {
  const id = ++requestId;
  lastUpdate = Date.now();
  place = nextPlace;
  $('#city').textContent = place.name;
  updateHeart();
  if (reset) {
    $('#conditions').hidden = $('.dashboard').hidden = $('#retry').hidden = true;
    $('#status').textContent = 'We halen het weer op…';
    $('#status').hidden = false;
  }
  const [model, station] = await Promise.allSettled([forecast(place), measurement(place)]);
  if (id !== requestId) return;
  try {
    render(model.value, station.value, reset);
  } catch (error) {
    console.warn(error.message);
    $('#conditions').hidden = $('.dashboard').hidden = true;
    $('#status').textContent = 'We kunnen het weer nu niet ophalen. Controleer je verbinding.';
    $('#status').hidden = $('#retry').hidden = false;
  }
}
$('#retry').onclick = () => loadWeather(place);
$('#refresh-forecast').onclick = () => loadWeather(place, false);
function refresh() {
  if (!document.hidden && Date.now() - lastUpdate > 9 * 60_000) loadWeather(place, false);
}
setInterval(refresh, 600_000);
document.addEventListener('visibilitychange', refresh);

// Place search and saved locations
const input = $('#query');
const results = $('#results');
const saved = $('#saved');
let favorites = [];
try {
  const stored = JSON.parse(localStorage.getItem('cloud-places'));
  if (Array.isArray(stored)) favorites = stored.filter(p => p?.name && Number.isFinite(p.lat) && Number.isFinite(p.lon));
} catch { /* Storage is optional. */ }

function sameLocation(p) {
  return p.lat === place.lat && p.lon === place.lon;
}
function updateHeart() {
  const active = favorites.some(sameLocation);
  $('#save').setAttribute('aria-pressed', active);
  $('#save').title = active ? 'Verwijder uit favorieten' : 'Bewaar als favoriet';
  $('#save').setAttribute('aria-label', $('#save').title);
}
$('#save').onclick = () => {
  favorites = favorites.some(sameLocation) ? favorites.filter(p => !sameLocation(p)) : [place, ...favorites];
  try { localStorage.setItem('cloud-places', JSON.stringify(favorites)); } catch { /* Session only. */ }
  updateHeart();
};

let timer, searchId = 0, selected = -1;
function closeMenus() {
  searchId++;
  clearTimeout(timer);
  saved.hidden = results.hidden = true;
  input.setAttribute('aria-expanded', false);
  input.removeAttribute('aria-activedescendant');
  $('#favorites').setAttribute('aria-expanded', false);
  selected = -1;
}

function choose(result) {
  closeMenus();
  input.value = '';
  input.blur();
  loadWeather(result);
}

function showMenu(menu, places, message) {
  menu.replaceChildren();
  selected = -1;
  input.removeAttribute('aria-activedescendant');
  if (!places.length) {
    const p = document.createElement('p');
    p.setAttribute('role', 'status');
    p.textContent = message;
    menu.append(p);
  }
  places.forEach((result, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = result.name;
    const region = document.createElement('small');
    region.textContent = result.region;
    button.append(region);
    button.onclick = () => choose(result);
    if (menu === results) {
      button.id = 'place-' + index;
      button.setAttribute('role', 'option');
      button.tabIndex = -1;
    }
    menu.append(button);
  });
  menu.hidden = false;
  (menu === results ? input : $('#favorites')).setAttribute('aria-expanded', true);
}
$('#favorites').onclick = () => {
  const opening = saved.hidden;
  closeMenus();
  if (opening) showMenu(saved, favorites, 'Tik op het hartje naast een plaats om die hier te bewaren.');
};
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (!saved.hidden) $('#favorites').focus();
    closeMenus();
  }
});
for (const event of ['pointerdown', 'focusin']) {
  document.addEventListener(event, e => {
    if (!e.target.closest('form, .favorites')) closeMenus();
    else if (e.target.closest('form') && !saved.hidden) closeMenus();
    else if (e.target.closest('.favorites') && !results.hidden) closeMenus();
  });
}

function townName(name) {
  return name === "'s-Gravenhage" ? 'Den Haag' : name;
}

async function search(submit) {
  closeMenus();
  const id = searchId;
  let q = input.value.trim();
  if (q.length < 2) {
    if (submit) showMenu(results, [], 'Vul minstens twee letters of een postcode in.');
    return;
  }
  const postcode = /^\d/.test(q);
  if (postcode) q = q.replaceAll(' ', '');
  const params = new URLSearchParams({
    q, fq: postcode ? 'type:postcode' : 'type:woonplaats', rows: 6,
    fl: 'woonplaatsnaam,provincienaam,centroide_ll,postcode,gemeentenaam'
  });
  showMenu(results, [], 'Plaatsen zoeken…');
  try {
    const { response } = await json(pdok + 'suggest?' + params);
    if (id !== searchId) return;
    const places = response.docs.map(doc => {
      const [lon, lat] = doc.centroide_ll.slice(6, -1).split(' ').map(Number);
      const region = doc.postcode || (doc.gemeentenaam !== doc.woonplaatsnaam ? doc.gemeentenaam : '');
      return { name: townName(doc.woonplaatsnaam), region: [region, doc.provincienaam].filter(Boolean).join(' · '), lat, lon };
    });
    if (submit && places.length) choose(places[0]);
    else showMenu(results, places, 'Geen plaats gevonden. Probeer een andere naam of postcode.');
  } catch {
    if (id === searchId) showMenu(results, [], 'Zoeken lukt nu even niet. Probeer het opnieuw.');
  }
}
input.onfocus = () => {
  if (input.value.trim().length >= 2 && results.hidden) search(false);
};
input.oninput = () => {
  closeMenus();
  timer = setTimeout(() => search(false), 250);
};
$('form').onsubmit = e => {
  e.preventDefault();
  const option = results.querySelectorAll('button')[Math.max(0, selected)];
  if (option && !results.hidden) option.click();
  else search(true);
};
input.onkeydown = e => {
  const options = results.querySelectorAll('button');
  if (results.hidden || !options.length || !['ArrowUp', 'ArrowDown'].includes(e.key)) return;
  e.preventDefault();
  selected = e.key === 'ArrowDown' ? (selected + 1) % options.length : selected <= 0 ? options.length - 1 : selected - 1;
  options.forEach((item, index) => item.setAttribute('aria-selected', index === selected));
  input.setAttribute('aria-activedescendant', options[selected].id);
  options[selected].scrollIntoView({ block: 'nearest' });
};

$('#locate').onclick = () => {
  closeMenus();
  const id = searchId;
  const fail = () => {
    if (id === searchId) showMenu(results, [], 'Je locatie is niet beschikbaar. Zoek op plaats of postcode.');
  };
  if (!navigator.geolocation) return fail();
  showMenu(results, [], 'Je locatie zoeken…');
  navigator.geolocation.getCurrentPosition(async ({ coords }) => {
    if (id !== searchId) return;
    const lat = Number(coords.latitude.toFixed(3)), lon = Number(coords.longitude.toFixed(3));
    try {
      const { response } = await json(pdok + 'reverse?' + new URLSearchParams({ lat, lon, type: 'woonplaats', rows: 1 }));
      if (id !== searchId) return;
      const town = response.docs[0];
      if (!town || town.afstand > 1000) return showMenu(results, [], 'Zoek een plaats in Nederland.');
      const parts = town.weergavenaam.split(', ');
      choose({ name: townName(parts[0]), region: parts.at(-1), lat, lon });
    } catch { fail(); }
  }, fail, { timeout: 10000, maximumAge: 300000 });
};

loadWeather(place);
