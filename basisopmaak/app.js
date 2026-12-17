const API_URL = 'https://data.buienradar.nl/2.0/feed/json';

const stationSelect = document.getElementById('station-select');
const statusBadge = document.getElementById('status-badge');
const windSpeedEl = document.getElementById('wind-speed');
const windDirEl = document.getElementById('wind-dir');
const tempEl = document.getElementById('temp');
const hourlyListEl = document.getElementById('hourly-list');

// Haal data op bij het laden en bij wisselen van station
document.addEventListener('DOMContentLoaded', fetchWeatherData);
stationSelect.addEventListener('change', fetchWeatherData);

async function fetchWeatherData() {
    try {
        const response = await fetch(API_URL);
        if (!response.ok) throw new Error('Netwerkfout bij ophalen Buienradar data');
        
        const data = await response.json();
        updateCurrentWeather(data);
        updateRainForecast(data);
    } catch (error) {
        console.error(error);
        statusBadge.textContent = 'Fout bij laden data';
        hourlyListEl.innerHTML = '<p>Kon geen verbinding maken met Buienradar.</p>';
    }
}

function updateCurrentWeather(data) {
    const selectedStationId = parseInt(stationSelect.value);
    const stations = data.actual.stationmeasurements;
    
    // Zoek het gekozen meetstation (of pak de eerste als fallback)
    const station = stations.find(s => s.stationid === selectedStationId) || stations[0];

    // Buienradar geeft wind in m/s -> vermenigvuldig met 3.6 voor km/u
    const windKmh = station.windspeed ? Math.round(station.windspeed * 3.6) : 0;
    const windDir = station.winddirection || 'Onbekend';
    const temp = station.temperature !== undefined ? station.temperature : '--';
    const rainCurrent = station.precipitation || 0;

    windSpeedEl.textContent = `${windKmh} km/u`;
    windDirEl.textContent = `Uit het ${windDir}`;
    tempEl.textContent = `${temp} °C`;

    // Direct advies voor fietsers/sporters
    if (rainCurrent > 0) {
        statusBadge.textContent = `🌧️ Het regent nu (${rainCurrent} mm/u)`;
        statusBadge.className = 'badge wet';
    } else {
        statusBadge.textContent = '✅ Droog! Prima om te gaan';
        statusBadge.className = 'badge dry';
    }
}

function updateRainForecast(data) {
    // Haal de 5-daagse / korte termijn verwachting op uit de feed
    const forecast = data.forecast.fivedayforecast;
    hourlyListEl.innerHTML = '';

    // Toon de komende dagen/momenten overzichtelijk
    forecast.forEach(day => {
        const dateObj = new Date(day.day);
        const dayName = dateObj.toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short' });
        
        const row = document.createElement('div');
        row.className = 'hour-row';
        row.innerHTML = `
            <span class="hour-time">${dayName}</span>
            <span>💨 ${Math.round(day.wind * 3.6)} km/u (${day.windDirection})</span>
            <span class="hour-rain">💧 ${day.rainChance}% kans</span>
        `;
        hourlyListEl.appendChild(row);
    });
}