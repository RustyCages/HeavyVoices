-- Uttalslista för programledarrösten (js/party-voice.js).
-- Ett namn/ord (term) byts mot hur det ska sägas med svensk stavning (say) innan rösten läser.
-- Läses av alla godkända medlemmar, ändras av admin/stämledare (medlem/party-uttal.html).
-- Kör om filen är säker.

create table if not exists public.party_pronunciations (
  id         uuid primary key default gen_random_uuid(),
  term       text not null,
  say        text not null,
  created_by uuid references public.members(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create unique index if not exists party_pronunciations_term_idx on public.party_pronunciations (lower(term));

alter table public.party_pronunciations enable row level security;

drop policy if exists party_pronunciations_read on public.party_pronunciations;
create policy party_pronunciations_read on public.party_pronunciations
  for select to authenticated using (public.is_approved_member());

drop policy if exists party_pronunciations_write on public.party_pronunciations;
create policy party_pronunciations_write on public.party_pronunciations
  for all to authenticated using (public.is_song_editor()) with check (public.is_song_editor());

-- Startlista: band ur artistlistorna som svenska röster ofta uttalar fel
insert into public.party_pronunciations (term, say) values
  ('AC/DC', 'ej si di si'),
  ('Guns N'' Roses', 'gans en råuses'),
  ('Mötley Crüe', 'måtli kru'),
  ('Def Leppard', 'deff läppard'),
  ('Iron Maiden', 'ajron mejden'),
  ('Judas Priest', 'jodas prist'),
  ('Black Sabbath', 'bläck sabbat'),
  ('Deep Purple', 'dip pörpl'),
  ('Led Zeppelin', 'läd zäpplin'),
  ('Pink Floyd', 'pink flojd'),
  ('The Rolling Stones', 'dö råulling ståuns'),
  ('Rolling Stones', 'råulling ståuns'),
  ('The Beatles', 'dö bitels'),
  ('Beatles', 'bitels'),
  ('Queen', 'kvin'),
  ('Bon Jovi', 'bån djåvi'),
  ('Van Halen', 'vän hejlen'),
  ('Whitesnake', 'wajtsnejk'),
  ('Scorpions', 'skårpjons'),
  ('Thin Lizzy', 'tinn lizzi'),
  ('Aerosmith', 'äråsmit'),
  ('Alice Cooper', 'älis kuper'),
  ('Ozzy Osbourne', 'åzzi åzbårn'),
  ('Motörhead', 'måtörhedd'),
  ('Slayer', 'slejer'),
  ('Megadeth', 'meggadäth'),
  ('Anthrax', 'änthräcks'),
  ('Slipknot', 'slippnått'),
  ('System of a Down', 'system åv a daun'),
  ('Korn', 'kårn'),
  ('Nightwish', 'najtwisch'),
  ('In Flames', 'in flejms'),
  ('Avenged Sevenfold', 'avendjd sevvenfåuld'),
  ('Bullet for My Valentine', 'bullet får maj välentajn'),
  ('Five Finger Death Punch', 'fajv finger däth pantsch'),
  ('Dream Theater', 'drim tiater'),
  ('Machine Head', 'maschin hedd'),
  ('Lamb of God', 'lämm åv gådd'),
  ('Within Temptation', 'widin temptejschen'),
  ('Ghost', 'gåust'),
  ('Green Day', 'grin dej'),
  ('The Offspring', 'di åffspring'),
  ('Sex Pistols', 'sex pistels'),
  ('The Clash', 'dö kläsch'),
  ('Ramones', 'rammåuns'),
  ('Bad Religion', 'bädd relidjen'),
  ('Blink-182', 'blink vann ejti tu'),
  ('Sum 41', 'samm fårti vann'),
  ('Dropkick Murphys', 'dråppkick mörfis'),
  ('Rise Against', 'rajs agejnst'),
  ('Queens of the Stone Age', 'kvins åv dö ståun ejdj'),
  ('Foo Fighters', 'fu fajters'),
  ('Red Hot Chili Peppers', 'redd hått tjilli peppers'),
  ('Bruce Springsteen', 'brus springstin'),
  ('Creedence Clearwater Revival', 'kridens klirwåter rivajval'),
  ('Lynyrd Skynyrd', 'lennerd skinnerd'),
  ('ZZ Top', 'zi zi tåpp'),
  ('Fleetwood Mac', 'flitwudd mäck'),
  ('Dire Straits', 'dajer strejts'),
  ('Jimi Hendrix', 'djimmi hendrix'),
  ('Eagles', 'igels'),
  ('The Who', 'dö hu'),
  ('Genesis', 'djenesis'),
  ('Journey', 'djörni'),
  ('Foreigner', 'fårriner'),
  ('Rainbow', 'rejnbåu'),
  ('Twisted Sister', 'tvisted sister'),
  ('Skid Row', 'skidd råu'),
  ('Poison', 'påjsen'),
  ('Europe', 'jurop'),
  ('H.E.A.T', 'hiit'),
  ('Highway to Hell', 'hajwej tu hell')
on conflict do nothing;
