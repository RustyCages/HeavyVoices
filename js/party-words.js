// Ordlistor för Mobilspel (medlem/party-spel.html): Ritleken och Mimleken.
// Lägg gärna till egna ord – en sträng per ord/uttryck, i rätt kategori.
// Värden väljer kategori före spelet. Blandat = rock + vardag (band och låtar är ett eget val).
(function () {
  // band och låtar inom hårdrock och metal (samma lista i båda spelen)
  const band = [
    'Iron Maiden', 'AC/DC', 'Kiss', 'Scorpions', 'Metallica', 'Black Sabbath', 'Judas Priest', "Guns N' Roses", 'Whitesnake', 'Twisted Sister',
    'Def Leppard', 'Alice Cooper', 'Motörhead', 'Europe', 'HammerFall', 'Sabaton', 'Ghost', 'Rainbow', 'Slipknot', 'Helloween', 'Queen', 'ZZ Top',
    'Megadeth', 'Anthrax', 'Poison', 'Deep Purple', 'Led Zeppelin', 'Rammstein', 'Volbeat', 'Nightwish', 'Highway to Hell', 'Back in Black',
    'Hells Bells', 'Thunderstruck', 'Enter Sandman', 'Master of Puppets', 'The Number of the Beast', 'Run to the Hills', 'Fear of the Dark',
    'Smoke on the Water', 'Stairway to Heaven', 'The Final Countdown', 'Crazy Train', 'Bark at the Moon', 'Breaking the Law',
    'Rock You Like a Hurricane', 'Eye of the Tiger', 'Welcome to the Jungle', 'Paradise City', 'November Rain', "Livin' on a Prayer", 'Holy Diver',
    'Iron Man', 'War Pigs', 'Ace of Spades', 'Cold as Ice', 'Jump', 'Hot for Teacher', 'Symphony of Destruction', 'Killed by Death',
  ];
  window.PARTY_WORDS = {
    // saker som går att rita
    draw: {
      rock: [
    'Elgitarr', 'Trumset', 'Mikrofon', 'Förstärkare', 'Högtalare', 'Trumstock', 'Plektrum', 'Basgitarr', 'Keyboard', 'Hörlurar', 'Kassettband',
    'Vinylskiva', 'Notblad', 'Taktpinne', 'Scen', 'Strålkastare', 'Rökmaskin', 'Turnébuss', 'Backstagepass', 'Biljett', 'Läderjacka', 'Nitarmband',
    'Solglasögon', 'Långt hår', 'Tatuering', 'Dödskalle', 'Blixt', 'Eld', 'Pyroteknik', 'Konfetti', 'Luftgitarr', 'Headbanging', 'Stagediving',
    'Moshpit', 'Crowdsurfing', 'Djävulshorn', 'Encore', 'Soundcheck', 'Kör', 'Dirigent', 'Stämgaffel', 'Metronom', 'Mikrofonstativ', 'Gitarrsolo',
    'Trumsolo', 'Rockstjärna', 'Groupie', 'Festival', 'Tält', 'Lerig åker', 'Öronproppar', 'Autograf', 'Guldskiva', 'Radio', 'Bergsprängare', 'Jukebox',
    'Grammofon', 'Hammare', 'Kedja', 'Spik', 'Dubbelhalsad gitarr', 'Flying V-gitarr', 'Gitarrsträng', 'Wah-wah-pedal', 'Gitarrkabel', 'Gitarrfodral',
    'Virveltrumma', 'Cymbal', 'Bastrumma', 'Gong', 'Cowbell', 'Mixerbord', 'Discokula', 'Eldsprutare', 'Jeansväst', 'Bandtröja', 'Läderbyxor',
    'Platåskor', 'Bandana', 'Piercing', 'Tuppkam', 'Ansiktssmink', 'Eldflammor', 'Motorcykel', 'Orm', 'Örn', 'Demon', 'Vargflock', 'Gravsten',
    'Elektriska stolen', 'Giljotin', 'Stridsyxa', 'Vikingaskepp', 'Vikingahjälm', 'Korpar', 'Pentagram', 'Kyrkorgel', 'Setlista', 'Publikhav',
    'Vägg av förstärkare', 'Trasig gitarr', 'Låtskrivare', 'Gitarrist', 'Trummis', 'Basist', 'Sångare', 'Tändare', 'Ölglas', 'Rockklubb',
      ],
      band,
      vardag: [
    'Katt', 'Hund', 'Kaffe', 'Pizza', 'Glass', 'Banan', 'Cykel', 'Bil', 'Flygplan', 'Båt', 'Sol', 'Regn', 'Snögubbe', 'Julgran', 'Midsommarstång',
    'Kräfta', 'Älg', 'Fyrtorn', 'Slott', 'Drake', 'Spöke', 'Robot', 'Raket', 'Måne', 'Regnbåge', 'Paraply', 'Glasögon', 'Klocka', 'Nyckel', 'Lampa',
    'Säng', 'Badkar', 'Toalett', 'Telefon', 'Dator', 'Kamera', 'Ballong', 'Tårta', 'Present', 'Krona', 'Svärd', 'Sköld', 'Pirat', 'Skattkista', 'Ö',
    'Vulkan', 'Berg', 'Skog', 'Bro', 'Tåg', 'Hjärta', 'Stjärna', 'Snigel', 'Fjäril', 'Spindel', 'Haj', 'Bläckfisk', 'Pingvin', 'Giraff', 'Elefant',
      ],
    },
    // saker att mima (charader) – gärna roligt att spela upp
    mime: {
      rock: [
    'Luftgitarr', 'Trumsolo', 'Headbanging', 'Stagediving', 'Crowdsurfing', 'Moshpit', 'Soundcheck', 'Krossa en gitarr', 'Stämma en gitarr',
    'Sjunga opera', 'Dirigera en kör', 'Sjunga i duschen', 'Karaoke', 'Ta en selfie med en rockstjärna', 'Skriva autografer', 'Glömma texten',
    'Vara backstage', 'Turnébuss på gropig väg', 'Roadie som bär förstärkare', 'Festival i regn', 'Sova i tält', 'Öronproppar',
    'Uppvärmning före konsert', 'Andningsövning', 'Falsk ton', 'Rockstjärna som kastar plektrum', 'Publiken tänder mobillampor',
    'Ringa in sig själv till encore', 'Pyroteknik som går fel', 'Elgitarr med för kort sladd', 'Spela dubbel bastrumma', 'Spela gitarr med tänderna',
    'Spela gitarr bakom nacken', 'Spela bas', 'Spela keytar', 'Spela cowbell', 'Snurra trumpinnarna', 'Tappa trumpinnen',
    'Byta gitarrsträng mitt i låten', 'Gitarrsträng som går av', 'Growla', 'Skrika i falsett', 'Svinga mikrofonen', 'Mikrofon som inte fungerar',
    'Rundgång i högtalaren', 'Göra djävulshornet', 'Väggen av död', 'Ragga upp publiken', 'Dela ut high five i publiken', 'Ramla av scenen',
    'Klättra i scenställningen', 'Sätta på sig läderbyxor', 'Sminka sig som Kiss', 'Knyta en bandana', 'Håret fastnar i gitarren', 'Spruta eld',
    'Headbanga tills man får nackspärr', 'Trummis som somnar', 'Basisten som ingen ser', 'Tjata om en låt till', 'Stå längst bak i publiken',
    'Se konsert bakom en lång person', 'Köa till konserten', 'Köpa för dyr öl på festival', 'Leta efter sitt tält', 'Bära en bandtröja som är för liten',
    'Sjunga fel text med självförtroende', 'Lägga på en LP-skiva', 'Viking', 'Åka motorcykel',
      ],
      band,
      vardag: [
    'DJ', 'Breakdance', 'Disco', 'Tango', 'Balett', 'Line dance', 'Robotdans', 'Fiska', 'Köra bil', 'Rida', 'Simma', 'Klättra', 'Bowling', 'Golf',
    'Tennis', 'Boxning', 'Yoga', 'Laga mat', 'Diska', 'Dammsuga', 'Byta blöja', 'Sova', 'Vakna av väckarklockan', 'Bära tung väska', 'Gå i högklackat',
    'Äta spaghetti', 'Äta stark chili', 'Blåsa upp en ballong', 'Öppna en present', 'Bygga en snögubbe', 'Kasta snöboll', 'Gå på lina', 'Trollkarl',
    'Mumie', 'Zombie', 'Vampyr', 'Superhjälte', 'Astronaut', 'Pirat', 'Cowboy', 'Ninja',
      ],
    },
  };
})();
