-- NAFF LEAGUE · Temporada 1: datos iniciales. Ejecutar DESPUÉS de schema.sql.
-- Solo rellena lo que esté vacío: no pisa cambios hechos desde el panel.

update naff_settings set
  tournament = $naff${"name": "NAFF LEAGUE", "tagline": "#GoNaff", "game": "FREE FIRE", "year": "2026", "server": "RD", "platform": "Solo dispositivos móviles", "teams": 144, "groups": 12, "prizePool": "350 USD", "intro": "NAFF EVENTS nace en República Dominicana para llevar la escena gamer al siguiente nivel. Diseñamos, producimos y transmitimos competencias y eventos donde cada partida se vive como una gran final: escenario, luces, casters, overlays y comunidad.", "heroImage": "assets/logo.png", "state": "abierto", "teamsPerGroup": 12, "notice": "", "rulesText": "Todos los jugadores deberán contar con un nivel mínimo de cuenta 20.\nEl torneo se jugará exclusivamente desde dispositivos móviles. Queda prohibido el uso de emuladores.\nLos equipos deberán respetar las casillas asignadas por la organización.\nEs obligatorio activar la repetición de partida.\nVálido todo lo que proporciona el juego.\nLos equipos deberán contar con la cantidad de jugadores y TAG correspondiente en cada fase.", "prohibitedText": "Uso de hacks o bugs.\nUso de emuladores, incluso mediante bypass.\nHacer team para beneficiar a alguno de los equipos.\nOfensas, faltas de respeto o comportamientos tóxicos hacia el staff.\nEl uso de emuladores llevará el veto del jugador y del equipo.\nLas faltas de respeto podrán ocasionar descalificación y veto.", "rulesNote": "La organización no se hace responsable de los jugadores que no ingresen a la sala. Los equipos deben verificar que sus jugadores estén presentes antes del inicio de partida.", "season": "1", "tagText": "Fase de octavos y cuartos: libre TAG.\nEn semifinal será obligatorio contar con un mínimo de 2/4 TAG.\nEn la final será obligatorio contar con 3/4 TAG.\nTodo jugador deberá estar registrado correctamente en la ficha del equipo.\nSe permite la participación de un jugador FFWS siempre que esté registrado y juegue desde la fase de octavos.\nLos jugadores FFWS que no estén registrados no podrán participar en las siguientes fases; de lo contrario se descontarán puntos.", "sanctionsIntro": "Se descontarán 5 puntos por sala/jugador por cada una de las siguientes infracciones:", "sanctionsText": "Contar con tres o menos jugadores en Discord.\nUtilizar jugadores que no estén en la ficha oficial.\nIncumplir con los requisitos de TAG.\nPresentarse en una casilla con tres o menos jugadores.\nSpam en chat de sala.", "formatText": "Octavos de final: 144 equipos, 12 grupos. Clasifican 96 equipos por tabla general.\nCuartos de final: 96 equipos, 8 grupos. Clasifican 48 equipos por tabla general.\nSemifinal: 48 equipos, 4 grupos. Clasifican 12 equipos por tabla general.\nFinal: 12 equipos, 1 grupo. Esta etapa consta de una jornada, top 3 ganadores.", "pointsText": "12, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0, 0", "tiebreakText": "Mayor cantidad de Booyahs.\nMayor cantidad de kills.\nMejor posición en la última partida.", "welcomeImage": "", "sections": {"calendario": true, "resultados": true, "formato": true, "info": true, "bienvenida": true, "comunidad": true, "sponsors": true, "reglamento": true, "historial": true}}$naff$::jsonb,
  links      = $naff${"instagram": "https://www.instagram.com/eventos.naff/", "instagramHandle": "@eventos.naff", "infoGroup": "https://wa.me/18094459689", "infoGroupLabel": "WhatsApp NAFF", "discord": "", "registration": "https://wa.me/18094459689"}$naff$::jsonb,
  prizes     = $naff$[{"place": "1° Lugar", "amount": "TBD"}, {"place": "2° Lugar", "amount": "TBD"}, {"place": "3° Lugar", "amount": "TBD"}]$naff$::jsonb
where id = 1 and tournament = '{}'::jsonb;

-- Hora de República Dominicana (Colombia + 1).
insert into naff_schedule (phase, group_name, date, time, rooms, status, visible, position)
select v.phase, v.group_name, v.date::date, v.time, v.rooms, v.status, v.visible, v.position
from (values
  ('Octavos de final', 'Grupo 1', '2026-12-01', '18:00', 2, 'proximo', true, 0),
  ('Octavos de final', 'Grupo 2', '2026-12-01', '18:00', 2, 'proximo', true, 1),
  ('Octavos de final', 'Grupo 3', '2026-12-01', '19:00', 2, 'proximo', true, 2),
  ('Octavos de final', 'Grupo 4', '2026-12-01', '19:00', 2, 'proximo', true, 3),
  ('Octavos de final', 'Grupo 5', '2026-12-01', '20:00', 2, 'proximo', true, 4),
  ('Octavos de final', 'Grupo 6', '2026-12-01', '20:00', 2, 'proximo', true, 5),
  ('Octavos de final', 'Grupo 7', '2026-12-03', '18:00', 2, 'proximo', true, 6),
  ('Octavos de final', 'Grupo 8', '2026-12-03', '18:00', 2, 'proximo', true, 7),
  ('Octavos de final', 'Grupo 9', '2026-12-03', '19:00', 2, 'proximo', true, 8),
  ('Octavos de final', 'Grupo 10', '2026-12-03', '19:00', 2, 'proximo', true, 9),
  ('Octavos de final', 'Grupo 11', '2026-12-03', '20:00', 2, 'proximo', true, 10),
  ('Octavos de final', 'Grupo 12', '2026-12-03', '20:00', 2, 'proximo', true, 11),
  ('Cuartos de final', 'Grupo 1', '2026-12-08', '18:00', 3, 'proximo', true, 12),
  ('Cuartos de final', 'Grupo 2', '2026-12-08', '20:00', 3, 'proximo', true, 13),
  ('Cuartos de final', 'Grupo 3', '2026-12-08', '22:00', 3, 'proximo', true, 14),
  ('Cuartos de final', 'Grupo 4', '2026-12-09', '18:00', 3, 'proximo', true, 15),
  ('Cuartos de final', 'Grupo 5', '2026-12-09', '20:00', 3, 'proximo', true, 16),
  ('Cuartos de final', 'Grupo 6', '2026-12-09', '22:00', 3, 'proximo', true, 17),
  ('Cuartos de final', 'Grupo 7', '2026-12-11', '18:00', 3, 'proximo', true, 18),
  ('Cuartos de final', 'Grupo 8', '2026-12-11', '20:00', 3, 'proximo', true, 19),
  ('Semifinal', 'Grupo 1', '2026-12-15', '18:00', 4, 'proximo', true, 20),
  ('Semifinal', 'Grupo 2', '2026-12-15', '20:00', 4, 'proximo', true, 21),
  ('Semifinal', 'Grupo 3', '2026-12-15', '22:00', 4, 'proximo', true, 22),
  ('Final', 'Final', '2026-12-18', '18:00', 5, 'proximo', true, 23)
) as v(phase, group_name, date, time, rooms, status, visible, position)
where not exists (select 1 from naff_schedule);
