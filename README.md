# Dagritme

Nederlandstalige dagplanner voor medicatie, maaltijden en snacks. [Open de app](https://urbanninja1010.github.io/dagritme/).

## Gebruik

1. Controleer de voorbeeldmaaltijden. Stel per dagelijkse dosis een eigen tijdvenster en voorkeur in.
2. Voeg de regels toe die met de apotheker zijn afgesproken. Laat alle regels en vensters controleren voordat je de planning gebruikt.
3. Registreer wat er werkelijk is gebeurd. Gebruik Historie om eerder ingevoerde tijden te corrigeren. Wat als toont alleen een voorbeeld.

Een eetregel beperkt de afstand in één richting. ‘Na medicijn wachten met eten’ laat eten vóór dat medicijn toe. Stel de omgekeerde richting afzonderlijk in als die ook geldt. Leg verplichte volgorde vast met niet-overlappende vensters. Maaltijden en snacks zijn tijdstippen, geen periodes. De planner kent geen geneesmiddelen, doseringen of medische uitzonderingen.

## Grenzen

- Eén lokaal dagschema, maximaal 32 geplande activiteiten, vensters binnen één kalenderdag. Voorkeuren zijn zachte doelen. De eerste passende combinatie wordt getoond. Geen garantie op een optimale indeling.
- Tijdregels van 1 t/m 1440 minuten. Registraties van gisteren tellen mee. Er wordt niet vooruit gepland voor morgen. Op en direct na een klokverzetting pauzeert de planner. Controleer de tijdzone van je toestel.
- Geen automatische inhaaldoses. Bij ontbrekende registraties kan de planning onvolledig zijn. Controleer bij twijfel je afspraken met de apotheker.
- Browseropslag zonder account, synchronisatie of back-up. Sitegegevens wissen verwijdert alles. Andere sites onder dezelfde GitHub Pages-origin kunnen technisch bij dezelfde opslag. Gebruik alleen een vertrouwd apparaat en een vertrouwde origin. Publiceer nooit persoonlijke gegevens in de repository.
- Open online en wacht op ‘Offline beschikbaar’. Gebruik op de iPhone desgewenst Safari → Deel → Zet op beginscherm vóór je gegevens invoert. De geïnstalleerde app kan een eigen opslag hebben.

## Ontwikkeling

Geen buildstap. Publiceer main, map /docs via GitHub Pages. Verhoog bij wijzigingen de cacheversie in docs/sw.js. Lokaal testen met `python3 -m http.server 8755 --directory docs` en `node --test`.
