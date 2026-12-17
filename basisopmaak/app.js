const API_URL = 'https://data.buienradar.nl/2.0/feed/json';

const stationSelect = document.getElementById('station-select');
const rainFeelingEl = document.getElementById('rain-feeling');
const rainAdviceEl = document.getElementById('rain-advice');
const hourlyListEl = document.getElementById('hourly-list');

document.addEventListener('DOMContentLoaded', fetchWeatherData);
stationSelect.addEventListener('change', fetchWeatherData);

async function fetchWeatherData() {
    try {
        const response = await fetch(API_URL);
        if (!response.ok) throw new Error('Netwerkfout bij ophalen Buienradar data');

        const data = await response.json();
        updateRainNow(data);
        updateUpcomingRain(data);
    } catch (error) {
        console.error(error);
        rainFeelingEl.textContent = 'Even geen verbinding';
        rainAdviceEl.textContent = 'Kon de regen-check nu niet laden.';
        hourlyListEl.innerHTML = '<p>Probeer het zo nog eens.</p>';
    }
}

// Vertaalt echte neerslag (mm/u) naar een simpel gevoel + advies
function describeRainfall(mmPerHour) {
    if (mmPerHour <= 0) {
        return {
            title: '☀️ Kurkdroog nu',
            advice: 'Geen druppel te zien. Je kunt zo op de fiets of het veld op.'
        };
    }
    if (mmPerHour < 0.5) {
        return {
            title: '🌦️ Je gaat de regen amper merken',
            advice: 'Heel licht spul. Hooguit een paar spetters op je bril of jas.'
        };
    }
    if (mmPerHour < 2.5) {
        return {
            title: '🌧️ Gewoon regen',
            advice: 'Je merkt het duidelijk. Een capuchon of regenjas is geen slecht plan.'
        };
    }
    if (mmPerHour < 7) {
        return {
            title: '⛈️ Het regent flink door',
            advice: 'Je wordt goed nat onderweg. Even wachten of goede regenkleding aan.'
        };
    }
    return {
        title: '🌊 Regent super hard',
        advice: 'Bakken uit de lucht. Als het even kan: schuilen of later gaan.'
    };
}

// Vertaalt regenkans (%) naar simpele woorden voor de komende dagen/momenten
function describeRainChance(chance) {
    if (chance < 20) return 'Bijna geen kans op regen';
    if (chance < 50) return 'Kleine kans op een bui';
    if (chance < 75) return 'Best kans op regen';
    return 'Grote kans dat je nat wordt';
}

function updateRainNow(data) {
    const selectedStationId = parseInt(stationSelect.value);
    const stations = data.actual.stationmeasurements;
    const station = stations.find(s => s.stationid === selectedStationId) || stations[0];

    const mmPerHour = typeof station.precipitation === 'number' ? station.precipitation : 0;
    const description = describeRainfall(mmPerHour);

    rainFeelingEl.textContent = description.title;
    rainAdviceEl.textContent = description.advice;
}

function updateUpcomingRain(data) {
    const forecast = data.forecast.fivedayforecast;
    hourlyListEl.innerHTML = '';

    forecast.forEach(day => {
        const dateObj = new Date(day.day);
        const dayName = dateObj.toLocaleDateString('nl-NL', {
            weekday: 'short',
            day: 'numeric',
            month: 'short'
        });

        const chanceText = describeRainChance(day.rainChance ?? 0);

        const row = document.createElement('div');
        row.className = 'hour-row';
        row.innerHTML = `
            <span class="hour-time">${dayName}</span>
            <span class="hour-rain">${chanceText}</span>
        `;
        hourlyListEl.appendChild(row);
    });
}