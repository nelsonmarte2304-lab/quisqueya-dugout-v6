// Referencia de titulares reales y abridores LIDOM (PlayBall RD · Temporadas 2025-26 y 2026-27)
// Se usa únicamente como prioridad lógica para los managers de IA sin alterar el catálogo base.

function normName(name){
  return String(name ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function makeRankMap(names){
  const map = new Map();
  names.forEach((n, idx) => {
    const key = normName(n);
    if(key && !map.has(key)) map.set(key, idx + 1);
  });
  return map;
}

const REAL_BATTERS_BY_TEAM = Object.freeze({
  team_licey: makeRankMap([
    'Gustavo Nunez', 'Cristhian Adames', 'Francisco Mejia', 'Mel Rojas Jr.',
    'Ronny Mauricio', 'Yadiel Encarnacion', 'Estevan Florial', 'Ramón Hernandez',
    'Jesus Made', 'Kevin Alcantara', 'Emilio Bonifacio', 'Dawel Lugo',
    'Domingo Leyba', 'Armando Alvarez', 'Cal Stevenson', 'Sergio Alcantara',
    'Michael De La Cruz', 'Jorge Alfaro', 'Miguel Andujar', 'Jordan Lawlar'
  ]),
  team_aguilas: makeRankMap([
    'J.C. Escarra', 'Luis Liberato', 'Steward Berroa', 'Raynel Delgado',
    'Jasson Dominguez', 'Mason McCoy', 'Alberto Rodriguez', 'Adael Amador',
    'Christopher Morel', 'Jorge Bonifacio', 'Leody Taveras', 'Ezequiel Duran',
    'Angel Genao', 'Juan Lagares', 'Wilin Rosario', 'Aderlin Rodriguez',
    'Jerar Encarnacion', 'Yairo Munoz', 'Julio Rodriguez'
  ]),
  team_escogido: makeRankMap([
    'Jose Marmolejos', 'Erik Gonzalez', 'Junior Lake', 'Vidal Brujan',
    'Jeimer Candelario', 'Socrates Brito', 'Michael De La Cruz', 'Marco Hernandez',
    'Andy Ibanez', 'Yamaico Navarro', 'Franchy Cordero', 'Hector Rodriguez',
    'Alexander Canario', 'Pedro Severino', 'Gio Urshela', 'Jonathan Guzman',
    'franchy cordero', 'Luis De Los Santos', 'Yainer Diaz'
  ]),
  team_estrellas: makeRankMap([
    'Harold Ramirez', 'Raimel Tapia', 'Marco Luciano', 'Leonardo Bernal',
    'Cesar Prieto', 'Josh Lester', 'Oscar Gonzalez', 'Aaron Schunk',
    'Jose Tena', 'David Villar', 'Miguel Bleis', 'Ismael Munguia',
    'Robinson Cano', 'Rodolfo Castro', 'Euribiel Angeles', 'Eguy Rosario',
    'Magneuris Sierra', 'Rodolfo Duran', 'Miguel Sano', 'Fernando Tatis Jr.'
  ]),
  team_gigantes: makeRankMap([
    'Noelvi Marte', 'Marcell Ozuna', 'Deyvison De Los Santos', 'Agustin Ramirez',
    'Carlos Jorge', 'Pablo Reyes', 'Nomar Mazara', 'Kelvin Gutierrez',
    'Johan Rojas', 'Leury Garcia', 'Julio Carreras', 'Marco Hernandez',
    'Gary Sanchez', 'Hanser Alberto', 'Jose Siri', 'Henry Urrutia',
    'Carlos Peguero', 'Diego Castillo'
  ]),
  team_toros: makeRankMap([
    'Ronny Simon', 'Gilberto Celestino', 'Jesus Sanchez', 'Juan Brito',
    'Franmil Reyes', 'Rafael Lantigua', 'Bryan De La Cruz', 'Yairo Munoz',
    'Pedro Severino', 'George Valera', 'Eloy Jimenez', 'Jeimer Candelario',
    'Ronaldo Hernandez', 'Troy Johnston', 'Sandro Fabian', 'Cristhian Adames',
    'Pablo Reyes', 'Webster Rivas'
  ])
});

const REAL_STARTERS_BY_TEAM = Object.freeze({
  team_licey: makeRankMap([
    'Vladimir Gutierrez', 'Adonis Medina', 'Albert Abreu', 'Luis Gil',
    'Mike Clevinger', 'Cesar Valdez', 'Nico Tellache', 'Radhames Liz',
    'Shaun Anderson', 'Cameron Gann', 'Steve Moyers', 'Brooks Hall'
  ]),
  team_aguilas: makeRankMap([
    'Joan Adon', 'Jhordany Mezquita', 'Daniel File', 'Randy Vasquez',
    'Carl Edwards Jr.', 'Jhan Tavarez', 'Devin Smeltzer', 'Drew Parrish',
    'Charlie Barnes', 'Carlos Pena', 'Abdiel Mendoza', 'Yunesky Maya'
  ]),
  team_escogido: makeRankMap([
    'Aaron Sanchez', 'Sauryn Lao', 'Radhames Liz', 'Stephen Nogosek',
    'Lael Lockhart', 'Grant Gavin', 'Nivaldo Rodriguez', 'Travis Lakins',
    'Johnny Cueto', 'Enny Romero', 'Phillips Valdez'
  ]),
  team_estrellas: makeRankMap([
    'Oscar De La Cruz', 'Enny Romero', 'Trevor Bauer', 'Spencer Bivens',
    'Jaime Barria', 'Esmil Rogers', 'Jefry Yan', 'Robinson Pina',
    'Andy Otero', 'Carlos Hernandez'
  ]),
  team_gigantes: makeRankMap([
    'Wily Peralta', 'Antonio Santos', 'Jake Eder', 'Daniel Mengden',
    'Emilio Vargas', 'Shane Greene', 'Jake Faria', 'Steve Moyers',
    'Pedro Fernandez', 'Nabil Crismatt'
  ]),
  team_toros: makeRankMap([
    'Evan Grills', 'Aaron Brooks', 'Bryce Conley', 'Cristopher Rodriguez',
    'Daison Olivero', 'Spencer Turnbull', 'Jhonny Brito', 'Aaron Sanchez',
    'Justin Courtney', 'Matt Dermody', 'Jose Urena', 'Esmil Rogers'
  ])
});

export function realLidomBatterRank(teamUid, player){
  const map = REAL_BATTERS_BY_TEAM[teamUid];
  if(!map || !player?.name) return Infinity;
  const full = normName(player.name);
  if(map.has(full)) return map.get(full);
  // Coincidencia por apellido + inicial cuando el catálogo abrevia o varía segundo nombre
  const parts = full.split(' ').filter(Boolean);
  if(parts.length >= 2){
    const last = parts[parts.length - 1];
    const first = parts[0];
    for(const [k, rank] of map.entries()){
      const kp = k.split(' ');
      if(kp[kp.length - 1] === last && kp[0]?.[0] === first[0]) return rank + 0.5;
    }
  }
  return Infinity;
}

export function realLidomStarterRank(teamUid, player){
  const map = REAL_STARTERS_BY_TEAM[teamUid];
  if(!map || !player?.name) return Infinity;
  const full = normName(player.name);
  if(map.has(full)) return map.get(full);
  const parts = full.split(' ').filter(Boolean);
  if(parts.length >= 2){
    const last = parts[parts.length - 1];
    const first = parts[0];
    for(const [k, rank] of map.entries()){
      const kp = k.split(' ');
      if(kp[kp.length - 1] === last && kp[0]?.[0] === first[0]) return rank + 0.5;
    }
  }
  return Infinity;
}

export function realLidomBatterBonus(teamUid, player){
  const rank = realLidomBatterRank(teamUid, player);
  if(rank <= 10) return 7;
  if(rank <= 20) return 4;
  return 0;
}

export function realLidomStarterBonus(teamUid, player){
  const rank = realLidomStarterRank(teamUid, player);
  if(rank <= 6) return 6;
  if(rank <= 12) return 3;
  return 0;
}
