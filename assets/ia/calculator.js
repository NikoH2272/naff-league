/* Match player readings to lobby slots before calculating any tournament points.
   Cada sala devuelve, por equipo, una nota en `review` cuando algo no se pudo leer o no coincidió. */
window.FFCalculator = (() => {
  const playerKey = name => String(name || "").normalize("NFKD")
    .replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

  function distance(a, b) {
    let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const current = [i];
      for (let j = 1; j <= b.length; j++) {
        current[j] = Math.min(current[j - 1] + 1, previous[j] + 1,
          previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      previous = current;
    }
    return previous[b.length];
  }

  // Un nick dentro del otro con pocos caracteres de más: adornos que la IA a veces lee y a veces no
  // ("FOCOZDA" / "FOCOZDA¹³", "guzky7" / "guzky7 ᴺ", "S7N TUNTUN" / "S7N TUNTUN 求").
  function contains(a, b) {
    const [short, long] = a.length <= b.length ? [a, b] : [b, a];
    return short.length >= 5 && long.length - short.length <= 3 && long.includes(short);
  }
  // Mismo jugador leído distinto en dos capturas del mismo equipo.
  const similar = (a, b) => a === b || contains(a, b) || (Math.min(a.length, b.length) >= 4 &&
    distance(a, b) <= Math.max(1, Math.floor(Math.max(a.length, b.length) * .25)));

  function calculate(roster, lobby, rooms) {
    const registered = roster.filter(team => team.team);
    const players = [];
    lobby.forEach(team => {
      if (!Number.isInteger(team.slot) || !Array.isArray(team.players)) return;
      team.players.forEach(name => {
        const key = playerKey(name);
        if (key) players.push({ slot: team.slot, key, name });
      });
    });
    // Jugadores por casilla tal como se leyeron en el lobby (antes de aprender de las salas).
    const lobbyCount = new Map();
    players.forEach(player => lobbyCount.set(player.slot, (lobbyCount.get(player.slot) || 0) + 1));

    function identify(name) {
      const key = playerKey(name);
      if (!key) return null;
      const exact = players.filter(player => player.key === key);
      if (new Set(exact.map(player => player.slot)).size === 1) return { ...exact[0], exact: true };
      if (exact.length) return null;
      const candidates = players.map(player => ({ ...player, distance: distance(key, player.key) }))
        .filter(player => contains(key, player.key) || (Math.min(key.length, player.key.length) >= 6 &&
          player.distance <= Math.max(1, Math.floor(Math.max(key.length, player.key.length) * .15))))
        .sort((a, b) => a.distance - b.distance);
      if (!candidates.length || (candidates[1] && candidates[1].distance === candidates[0].distance &&
          candidates[1].slot !== candidates[0].slot)) return null;
      return { ...candidates[0], exact: false };
    }

    const totals = new Map(registered.map(team => [team.id, {
      team: team.team, rowId: team.id, slot: team.slot,
      kills: 0, placement: 0, penalty: 0, rooms: [],
    }]));

    // Une dos lecturas del mismo jugador: kills = la mayor; una kill ilegible la cubre la otra captura.
    function join(previous, player, review) {
      if (!previous) return { ...player, sources: new Set(player.sources) };
      if (previous.readable && player.readable && previous.kills !== player.kills) {
        review.add(`kills distintas de ${player.name} entre capturas (${previous.kills} / ${player.kills}); se usó ${Math.max(previous.kills, player.kills)}`);
      }
      return { ...previous, match: previous.match || player.match, kills: Math.max(previous.kills, player.kills),
        uncertain: previous.uncertain || player.uncertain ||
          (previous.readable && player.readable && previous.kills !== player.kills),
        readable: previous.readable || player.readable, sources: new Set([...previous.sources, ...player.sources]) };
    }

    // Empareja de uno en uno dentro de la misma escuadra, nunca por el total de kills.
    // Tres compañeros coincidentes en dos bloques completos dejan una sola línea por unir,
    // incluso cuando la IA solo leyó un tag ("SC") o cambió "JOS3" por "JO53".
    function alignBlock(group, block) {
      const before = [...group.players.entries()];
      const incoming = [...block.entries()];
      const paired = new Map();
      const used = new Set();
      const compatible = (a, b) => ![...a.sources].some(source => b.sources.has(source)) &&
        !(a.match?.exact && b.match?.exact && a.match.key !== b.match.key);
      for (const [id, player] of incoming) {
        const exact = before.find(([key]) => key === id);
        if (exact) { paired.set(id, id); used.add(id); }
      }
      for (const [id, player] of incoming.filter(([key]) => !paired.has(key))) {
        const candidates = before.filter(([key, old]) => !used.has(key) && compatible(player, old) &&
          !player.raw.startsWith('raw:') && !old.raw.startsWith('raw:') && similar(player.raw, old.raw));
        if (candidates.length !== 1) continue;
        const [key, old] = candidates[0];
        const reverse = incoming.filter(([otherId, other]) => !paired.has(otherId) && compatible(other, old) &&
          similar(other.raw, old.raw));
        if (reverse.length !== 1) continue;
        paired.set(id, key);
        used.add(key);
      }
      if (before.length === 4 && incoming.length === 4 && paired.size === 3) {
        const [id, player] = incoming.find(([key]) => !paired.has(key));
        const [key, old] = before.find(([key]) => !used.has(key));
        if (compatible(player, old) && player.readable && old.readable && player.kills === old.kills) {
          paired.set(id, key);
          group.review.add(`«${player.name}» y «${old.name}» unidos por los otros 3 jugadores y las mismas kills`);
        }
      }
      return new Map(incoming.map(([id, player]) => [paired.get(id) || id, player]));
    }

    rooms.forEach((readings, roomIndex) => {
      // 1) Cada fila leída entra en un grupo. Dos capturas de la misma sala repiten filas: se unen por
      //    puesto, salvo que sus jugadores sean de casillas distintas (puesto mal leído en una captura).
      const groups = [];
      readings.forEach((reading, readingIndex) => {
        if (!Array.isArray(reading.players)) throw new Error(`Sala ${roomIndex + 1}: faltan los jugadores de la captura.`);
        const parsed = Number(reading.position);
        const position = Number.isInteger(parsed) && parsed >= 1 && parsed <= 12 ? parsed : "X";
        const block = new Map();
        const review = new Set();
        reading.players.forEach(player => {
          if (typeof player?.name !== "string" || !player.name.trim()) return;
          // Un nick hecho solo de símbolos no deja clave: se usa el texto tal cual para no fusionarlo con otro.
          const raw = playerKey(player.name) || `raw:${player.name.trim()}`;
          const match = identify(player.name);
          let identity = match ? `${match.slot}:${match.key}` : raw;
          const readable = Number.isSafeInteger(player.kills) && player.kills >= 0;
          const twin = block.get(identity);
          if (twin && twin.raw !== raw) {
            // Dos líneas distintas de la misma captura parecidas al mismo jugador del lobby: son dos jugadores.
            identity = raw;
            review.add(`${player.name} y ${twin.name} se parecen; se contaron como dos jugadores`);
          }
          const repeated = block.get(identity);
          block.set(identity, { name: player.name, raw, match,
            kills: Math.max(repeated?.kills || 0, readable ? player.kills : 0),
            readable: readable || !!repeated?.readable, sources: new Set([reading.capture ?? readingIndex]) });
        });
        if (!block.size) return;

        const exact = new Set([...block.values()].filter(player => player.match?.exact).map(player => player.match.slot));
        const samePosition = position === "X" ? [] : groups.filter(group => group.position === position);
        let group = samePosition.find(candidate => new Set([...candidate.exact, ...exact]).size <= 1);
        if (!group) {
          group = { position, players: new Map(), review: new Set(), exact: new Set(), blocks: 0 };
          groups.push(group);
          if (samePosition.length) {
            [group, ...samePosition].forEach(item => item.review.add(`puesto ${position} leído en dos equipos distintos`));
          }
        }
        const aligned = alignBlock(group, block);
        group.blocks++;
        aligned.forEach((player, identity) => group.players.set(identity, join(group.players.get(identity), player, group.review)));
        exact.forEach(slot => group.exact.add(slot));
        review.forEach(note => group.review.add(note));
      });

      // 2) Cada grupo se asigna a una casilla solo con coincidencias seguras.
      const byTeam = new Map();
      groups.forEach((entry, groupIndex) => {
        const observed = [...entry.players.values()];
        const fuzzySlots = observed.filter(player => player.match && !player.match.exact).map(player => player.match.slot);
        let slot = null;
        if (entry.exact.size === 1) slot = [...entry.exact][0];
        else if (!entry.exact.size && fuzzySlots.length >= 2 && new Set(fuzzySlots).size === 1) {
          slot = fuzzySlots[0];
          // Solo se avisa si menos de la mitad del equipo se parece al lobby.
          if (fuzzySlots.length * 2 < observed.length) entry.review.add("identificado por pocos nombres parecidos al lobby; verifica el equipo");
        }
        if (entry.exact.size > 1) entry.review.add("jugadores de casillas distintas en la misma fila");
        const assigned = registered.find(team => team.slot === slot);
        const key = assigned?.id || `unassigned:${roomIndex}:${groupIndex}`;
        const team = byTeam.get(key) || {
          assigned, players: new Map(), positions: new Set(), review: new Set(), blocks: 0,
        };
        if (entry.position !== "X") team.positions.add(entry.position);
        team.blocks += entry.blocks;
        entry.players.forEach((player, identity) => team.players.set(identity, join(team.players.get(identity), player, team.review)));
        entry.review.forEach(note => team.review.add(note));
        if (!assigned) {
          team.review.add(slot ? `los jugadores son de la casilla ${slot}, que no tiene equipo en la lista`
            : "sin coincidencia con el lobby: elige el equipo en «Equipo real»");
        }
        byTeam.set(key, team);
      });

      // 3) Puesto, kills y notas de cada equipo en esta sala.
      const learned = [];
      byTeam.forEach((team, key) => {
        const observed = [...team.players.values()];
        // El mismo jugador leído distinto en cada captura no se cuenta dos veces. Solo se unen lecturas de
        // capturas distintas: dos nicks parecidos en la misma captura son dos jugadores.
        for (let i = 0; i < observed.length; i++) {
          for (let j = observed.length - 1; j > i; j--) {
            const a = observed[i], b = observed[j];
            if (a.raw.startsWith("raw:") || b.raw.startsWith("raw:") || !similar(a.raw, b.raw) ||
                [...b.sources].some(source => a.sources.has(source))) continue;
            observed[i] = join(a, b, team.review);
            observed.splice(j, 1);
          }
        }
        observed.filter(player => !player.readable).forEach(player => team.review.add(`kills ilegibles de ${player.name} (contadas como 0)`));
        const position = team.positions.size === 1 ? [...team.positions][0] : "X";
        const placement = position === "X" ? 0 : PYROCORE.placementPoints(position);
        const kills = observed.reduce((sum, player) => sum + player.kills, 0);
        const reviewFields = [];
        if (observed.some(player => player.uncertain || !player.readable) || observed.length > 4) reviewFields.push('kills');
        if (team.positions.size !== 1) reviewFields.push('position');
        if (team.positions.size > 1) team.review.add(`puestos contradictorios entre capturas (${[...team.positions].sort((a, b) => a - b).join(" y ")}); elige el correcto`);
        if (!team.positions.size) team.review.add("puesto no leído: se cuentan las kills pero 0 puntos de posición");
        if (observed.length > 4) team.review.add(`${observed.length} jugadores en el equipo; revisa duplicados`);
        const expected = team.assigned ? lobbyCount.get(team.assigned.slot) || 0 : 0;
        // Si el equipo salió en las dos capturas con menos jugadores, es que jugó así: no se avisa.
        if (team.blocks < 2 && observed.length < Math.min(expected, 4)) team.review.add(`solo se leyeron ${observed.length} de ${Math.min(expected, 4)} jugadores; pueden faltar kills`);
        const total = totals.get(key) || {
          team: observed.map(player => player.name).join(" / "), rowId: "", slot: null,
          kills: 0, placement: 0, penalty: 0, rooms: [],
        };
        total.kills += kills;
        total.placement += placement;
        total.rooms.push({ room: roomIndex + 1, position, kills, placement,
          players: observed.map(({ name, kills }) => ({ name, kills })), reviewFields,
          review: [...team.review].join("; ") });
        totals.set(key, total);
        // Un jugador nuevo de un equipo ya identificado (suplente, nick cambiado) sirve para las salas siguientes.
        if (team.assigned) observed.filter(player => !player.match && !player.raw.startsWith("raw:") && player.raw.length >= 3)
          .forEach(player => learned.push({ slot: team.assigned.slot, key: player.raw, name: player.name }));
      });
      registered.filter(team => !byTeam.has(team.id)).forEach(team => {
        totals.get(team.id).rooms.push({ room: roomIndex + 1, position: "X", kills: 0,
          placement: 0, absent: true, players: [],
          review: lobbyCount.has(team.slot)
            ? "sin coincidencia: ningún jugador de esta casilla apareció en la sala"
            : "sin coincidencia: el lobby no tiene jugadores leídos en esta casilla" });
      });
      learned.forEach(player => { if (!players.some(known => known.key === player.key)) players.push(player); });
    });
    return [...totals.values()];
  }
  return { calculate, playerKey };
})();
