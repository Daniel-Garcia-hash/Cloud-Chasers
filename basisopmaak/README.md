# Cloud Chasers

Cloud Chasers helpt je snel beslissen wat je aandoet voor een fietsrit of een training. Zoek een Nederlandse plaats of postcode, of gebruik de locatieknop. Met het hartje bewaar je een plaats in deze browser.

## Lokaal starten

Gebruik Node.js 20 of hoger. Open een terminal in de map `basisopmaak` en voer uit

```sh
npm ci
npm start
```

Open [Cloud Chasers](http://127.0.0.1:3000). Op Windows kun je `npm.cmd` gebruiken als PowerShell het uitvoeren van scripts blokkeert.

Je kunt ook `index.html` rechtstreeks openen. Dan zie je de modelverwachting zonder stationsmetingen. Voor beide versies is internet nodig.

## Waar komen de gegevens vandaan?

- **Meetstations** — `server.mjs` haalt via de [KNMI Open Data API](https://developer.dataplatform.knmi.nl/open-data-api) de laatste tienminutenmetingen op. De server leest het NetCDF-bestand met jsfive en bewaart de metingen tien minuten in het geheugen. Alle bezoekers delen die download.
- **Actueel weer** — De app kiest binnen 40 km het dichtstbijzijnde station met temperatuur en neerslagintensiteit. Wind en bewolking komen waar mogelijk ook van dat station. Onderaan staat het meetstation met de meettijd. Op jouw straat kan het weer anders zijn.
- **Verwachting** — Het [KNMI HARMONIE-model via Open-Meteo](https://open-meteo.com/en/docs/knmi-api) levert de uurverwachting. Open-Meteo levert ook de gevoelstemperatuur en neerslagkans. Als er geen geschikte meting van de laatste 30 minuten is, toont de app modelgegevens met het label ‘Modelverwachting’. De tijden zijn Nederlands.
- **Zoeken** — De [PDOK Locatieserver](https://www.pdok.nl/introductie/-/article/pdok-locatieserver) zoekt plaatsen en postcodes. De locatieknop vraagt toestemming voordat de app afgeronde coördinaten gebruikt.
- **Advies** — `app.js` vertaalt de huidige neerslag, de verwachting voor de komende drie uur, de wind en de gevoelstemperatuur naar korte tips. De cijfers onder de druppel geven de kans op neerslag in het komende uur aan.

## KNMI-sleutel

Voor een eerste test gebruikt de server de openbare, gedeelde KNMI-sleutel die geldig is tot 1 augustus 2027. Het gedeelde quotum raakt soms op. Voor een eigen quotum kun je een Open Data API-sleutel aanvragen via het [KNMI Developer Portal](https://developer.dataplatform.knmi.nl/). Stel dan vóór `npm start` de omgevingsvariabele `KNMI_API_KEY` in op de server. Zet een persoonlijke sleutel nooit in de broncode of in de browser.

## Vormgeving

De illustratie van het Nederlandse landschap is met AI gemaakt voor Cloud Chasers. Het lokale lettertype is Nunito Sans, zie [de licentie](assets/nunito-license.txt).
