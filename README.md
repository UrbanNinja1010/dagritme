# Dagritme

[Open Dagritme](https://urbanninja1010.github.io/dagritme/) · Nederlandse medicatie- en eettijdlijn voor je telefoon.

- Voeg bij **Medicatie** een medicijn toe. Kies een aantal per dag, een vast interval of eigen vensters. Vul de wachttijden vóór en na het eten apart in. Voor twee verschillende medicijnen kun je een minimale tussenpoos instellen.
- Tik bij **Vandaag** op een medicijn of **Gegeten**. Snacks tellen ook als eten. Via **Eerder** of **Historie** registreer je achteraf. Tik op een registratie om de tijd te corrigeren.
- Groene blokken tonen de tijdstippen waarop eten past bij de bekende innames en de projectie. **Wat als?** rekent eten of een inname op dit moment door zonder op te slaan.

## Verplicht eten na een inname

Vul bij **Medicatie → Eten** desgewenst ook **Na inname eten binnen** in. Beide termijnen beginnen bij de inname. Bij 08.00 uur, 30 minuten wachten en binnen 1 uur eten is het verplichte blok 08.30 t/m 09.00 uur. Zonder minimum geldt de eerste minuut ná de inname als begin. De app rekent in hele minuten.

Een registratie via **Gegeten** in het blok voldoet aan de regel. Ook snacks tellen mee. Eén registratie kan meerdere overlappende verplichtingen vervullen. Bij een verstreken termijn zonder registratie verschijnt een melding. Het tijdstip van een werkelijk geregistreerde inname blijft altijd staan. Flexibele innames kunnen binnen hun vensters opschuiven om ruimte te maken voor eten. Controleer bij een blok na middernacht de planning opnieuw op de nieuwe dag.

## Hoe de vooruitblik werkt

Een vast interval loopt vanaf de laatste geregistreerde inname, ook 's nachts. De app gebruikt vandaag en gisteren. Als het volgende moment voorbij is, stopt de projectie. Er wordt geen inhaaldosis voorgesteld. Bij een dagtotaal zonder tussenpoos toont de app alleen de resterende hoeveelheid en eventuele wachttijd na registraties. Met een minimale tussenpoos zoekt de planner een mogelijke verdeling vanaf nu. Dat zijn vroege mogelijkheden, geen voorgeschreven tijden. Bij vaste vensters blijft de ingestelde voorkeur leidend waar mogelijk.

Beide eetregels staan los van elkaar. Eten telt als één tijdstip, zonder maaltijdduur. Eetblokken gelden tot en met de getoonde minuut, voor de getoonde planning. Onbekende innames zijn niet meegerekend. Bij een conflict vervalt de vooruitblik. Laat alle afspraken vóór gebruik controleren door je apotheker.

Maximaal 24 uur per tijdregel en 64 berekende innames, inclusief de eerste vaste intervalmomenten van morgen. Op en direct na een klokverzetting pauzeert de planner. Controleer de tijdzone van je toestel.

## Opslag

Geen account, synchronisatie of back-up. Sitegegevens wissen verwijdert alles. Andere pagina's op dezelfde GitHub Pages-origin kunnen technisch bij dezelfde opslag. Gebruik alleen een vertrouwd apparaat en een vertrouwde origin. Publiceer nooit persoonlijke gegevens in de repository.

Open online en wacht op ‘Offline beschikbaar’. Gebruik op de iPhone desgewenst Safari → Deel → Zet op beginscherm vóór je gegevens invoert. De geïnstalleerde app kan een eigen opslag hebben.

## Ontwikkeling

Geen buildstap. Publiceer main, map /docs via GitHub Pages. Verhoog bij wijzigingen de cacheversie in docs/sw.js. Lokaal testen met `python3 -m http.server 8755 --directory docs` en `node --test`.
