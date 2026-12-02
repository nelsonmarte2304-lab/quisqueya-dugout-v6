import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { reportedRepertoireSummary, reportedRepertoires } from '../js/league/reported-repertoires.js';
import { repertoirePilotB113Additions } from '../js/league/repertoire-pilot-b113-data.js';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const catalog = JSON.parse(readFileSync(join(root, 'data/catalogo_v6_base.json'), 'utf8'));
const newPitchers = catalog.players.slice(381).filter(p => p.type === 'P');
const byName = new Map(newPitchers.map(p => [p.name, p]));

const PLAYBALL_NEW = [
  {
    name: 'Dane Dunning', mlbamId: 641540, total: 33, availableSeasons: ['2026'], averageMph: 88.4, peakMph: 88.5,
    rows: [
      { code: 'CH', name: 'Cambio', count: 15, usagePct: 45.5, meanMph: 84.4, peakMph: 88.1, whiffPct: 57.1 },
      { code: 'CU', name: 'Curva', count: 6, usagePct: 18.2, meanMph: 76.9, peakMph: 79.7, whiffPct: null },
      { code: 'FC', name: 'Cutter', count: 5, usagePct: 15.2, meanMph: 85.9, peakMph: 86.5, whiffPct: 0 },
      { code: 'SL', name: 'Slider', count: 4, usagePct: 12.1, meanMph: 81.4, peakMph: 83.9, whiffPct: 0 },
      { code: 'SI', name: 'Sinker', count: 3, usagePct: 9.1, meanMph: 88.4, peakMph: 88.5, whiffPct: 50 }
    ]
  },
  {
    name: 'A.J. Puckett', mlbamId: 643494, total: 147, availableSeasons: ['2026', '2025', '2024'], averageMph: 93.7, peakMph: 96.2,
    rows: [
      { code: 'FC', name: 'Cutter', count: 53, usagePct: 36.1, meanMph: 89.8, peakMph: 93.2, whiffPct: 15 },
      { code: 'SI', name: 'Sinker', count: 47, usagePct: 32.0, meanMph: 94.0, peakMph: 96.2, whiffPct: 29.4 },
      { code: 'SL', name: 'Slider', count: 30, usagePct: 20.4, meanMph: 85.4, peakMph: 87.1, whiffPct: 41.7 },
      { code: 'FF', name: 'Recta 4 costuras', count: 17, usagePct: 11.6, meanMph: 92.9, peakMph: 94.2, whiffPct: 14.3 }
    ]
  },
  {
    name: 'Eury Ramos', mlbamId: 660756, total: 45, availableSeasons: ['2024'], averageMph: 95.6, peakMph: 98.4,
    rows: [
      { code: 'FF', name: 'Recta 4 costuras', count: 21, usagePct: 46.7, meanMph: 95.3, peakMph: 98.4, whiffPct: 30 },
      { code: 'CH', name: 'Cambio', count: 14, usagePct: 31.1, meanMph: 86.1, peakMph: 87.5, whiffPct: 33.3 },
      { code: 'SI', name: 'Sinker', count: 9, usagePct: 20.0, meanMph: 96.3, peakMph: 98.1, whiffPct: 20 },
      { code: 'SL', name: 'Slider', count: 1, usagePct: 2.2, meanMph: 83.7, peakMph: 83.7, whiffPct: null }
    ]
  },
  {
    name: 'Francisco Pérez', mlbamId: 660906, total: 84, availableSeasons: ['2023'], averageMph: 92.9, peakMph: 94.7,
    rows: [
      { code: 'FF', name: 'Recta 4 costuras', count: 35, usagePct: 41.7, meanMph: 93.1, peakMph: 94.7, whiffPct: 17.6 },
      { code: 'SL', name: 'Slider', count: 17, usagePct: 20.2, meanMph: 84.9, peakMph: 87.4, whiffPct: 25 },
      { code: 'CH', name: 'Cambio', count: 12, usagePct: 14.3, meanMph: 86.6, peakMph: 88.4, whiffPct: 66.7 },
      { code: 'SI', name: 'Sinker', count: 9, usagePct: 10.7, meanMph: 92.3, peakMph: 94.0, whiffPct: 16.7 },
      { code: 'FC', name: 'Cutter', count: 7, usagePct: 8.3, meanMph: 92.3, peakMph: 93.5, whiffPct: 25 },
      { code: 'CU', name: 'Curva', count: 4, usagePct: 4.8, meanMph: 77.4, peakMph: 78.4, whiffPct: 0 }
    ]
  },
  {
    name: 'Lisalverto Bonilla', mlbamId: 570810, total: 741, availableSeasons: ['2025', '2024', '2023'], averageMph: 89.1, peakMph: 92.4,
    rows: [
      { code: 'CH', name: 'Cambio', count: 236, usagePct: 31.8, meanMph: 84.4, peakMph: 88.9, whiffPct: 24.6 },
      { code: 'SI', name: 'Sinker', count: 192, usagePct: 25.9, meanMph: 89.2, peakMph: 91.8, whiffPct: 6.6 },
      { code: 'FF', name: 'Recta 4 costuras', count: 140, usagePct: 18.9, meanMph: 88.9, peakMph: 92.4, whiffPct: 14.9 },
      { code: 'CU', name: 'Curva', count: 138, usagePct: 18.6, meanMph: 76.7, peakMph: 79.7, whiffPct: 23.6 },
      { code: 'SL', name: 'Slider', count: 28, usagePct: 3.8, meanMph: 82.5, peakMph: 90.5, whiffPct: 28.6 },
      { code: 'FC', name: 'Cutter', count: 7, usagePct: 0.9, meanMph: 88.0, peakMph: 89.5, whiffPct: 0 }
    ]
  },
  {
    name: 'Tyler Owens', mlbamId: 687074, total: 30, availableSeasons: ['2026'], averageMph: 93.8, peakMph: 96.3,
    rows: [
      { code: 'FF', name: 'Recta 4 costuras', count: 13, usagePct: 43.3, meanMph: 94.1, peakMph: 96.3, whiffPct: 16.7 },
      { code: 'SL', name: 'Slider', count: 10, usagePct: 33.3, meanMph: 84.2, peakMph: 85.8, whiffPct: 0 },
      { code: 'CH', name: 'Cambio', count: 3, usagePct: 10.0, meanMph: 87.7, peakMph: 88.7, whiffPct: null },
      { code: 'FC', name: 'Cutter', count: 2, usagePct: 6.7, meanMph: 89.5, peakMph: 90.7, whiffPct: 0 },
      { code: 'CU', name: 'Curva', count: 1, usagePct: 3.3, meanMph: 82.2, peakMph: 82.2, whiffPct: null },
      { code: 'SI', name: 'Sinker', count: 1, usagePct: 3.3, meanMph: 89.2, peakMph: 89.2, whiffPct: null }
    ]
  },
  {
    name: 'A.J. Candelario', mlbamId: 668826, total: 46, availableSeasons: ['2026'], averageMph: 93.8, peakMph: 95.8,
    rows: [
      { code: 'FF', name: 'Recta 4 costuras', count: 26, usagePct: 56.5, meanMph: 94.0, peakMph: 95.8, whiffPct: 0 },
      { code: 'FC', name: 'Cutter', count: 7, usagePct: 15.2, meanMph: 87.2, peakMph: 93.8, whiffPct: 0 },
      { code: 'SL', name: 'Slider', count: 5, usagePct: 10.9, meanMph: 82.9, peakMph: 85.5, whiffPct: 33.3 },
      { code: 'CU', name: 'Curva', count: 5, usagePct: 10.9, meanMph: 79.4, peakMph: 81.1, whiffPct: 0 },
      { code: 'CH', name: 'Cambio', count: 2, usagePct: 4.3, meanMph: 86.2, peakMph: 87.5, whiffPct: null },
      { code: 'SI', name: 'Sinker', count: 1, usagePct: 2.2, meanMph: 88.8, peakMph: 88.8, whiffPct: null }
    ]
  },
  {
    name: 'Conner Greene', mlbamId: 641632, total: 190, availableSeasons: ['2026', '2025'], averageMph: 93.8, peakMph: 97.2,
    rows: [
      { code: 'SI', name: 'Sinker', count: 77, usagePct: 40.5, meanMph: 93.9, peakMph: 97.2, whiffPct: 4.9 },
      { code: 'FC', name: 'Cutter', count: 37, usagePct: 19.5, meanMph: 87.6, peakMph: 90.6, whiffPct: 31.3 },
      { code: 'FF', name: 'Recta 4 costuras', count: 28, usagePct: 14.7, meanMph: 93.6, peakMph: 96.4, whiffPct: 10 },
      { code: 'CH', name: 'Cambio', count: 20, usagePct: 10.5, meanMph: 82.6, peakMph: 84.6, whiffPct: 42.9 },
      { code: 'CU', name: 'Curva', count: 20, usagePct: 10.5, meanMph: 77.9, peakMph: 80.0, whiffPct: 22.2 },
      { code: 'SL', name: 'Slider', count: 8, usagePct: 4.2, meanMph: 85.0, peakMph: 85.8, whiffPct: 66.7 }
    ]
  },
  {
    name: 'Nick Vespi', mlbamId: 663989, total: 21, availableSeasons: ['2026'], averageMph: 89.2, peakMph: 89.9,
    rows: [
      { code: 'SL', name: 'Slider', count: 12, usagePct: 57.1, meanMph: 82.5, peakMph: 85.4, whiffPct: 0 },
      { code: 'FF', name: 'Recta 4 costuras', count: 3, usagePct: 14.3, meanMph: 89.2, peakMph: 89.9, whiffPct: 0 },
      { code: 'CH', name: 'Cambio', count: 3, usagePct: 14.3, meanMph: 88.4, peakMph: 88.9, whiffPct: 0 },
      { code: 'FC', name: 'Cutter', count: 2, usagePct: 9.5, meanMph: 89.7, peakMph: 89.7, whiffPct: 0 },
      { code: 'CU', name: 'Curva', count: 1, usagePct: 4.8, meanMph: 79.8, peakMph: 79.8, whiffPct: null }
    ]
  },
  {
    name: 'Yosver Zulueta', mlbamId: 691172, total: 113, availableSeasons: ['2023'], averageMph: 96.3, peakMph: 98.9,
    rows: [
      { code: 'SI', name: 'Sinker', count: 61, usagePct: 54.0, meanMph: 96.2, peakMph: 98.9, whiffPct: 10 },
      { code: 'SL', name: 'Slider', count: 38, usagePct: 33.6, meanMph: 85.3, peakMph: 88.0, whiffPct: 66.7 },
      { code: 'FF', name: 'Recta 4 costuras', count: 10, usagePct: 8.8, meanMph: 96.6, peakMph: 98.9, whiffPct: 50 },
      { code: 'CH', name: 'Cambio', count: 4, usagePct: 3.5, meanMph: 86.6, peakMph: 87.1, whiffPct: 0 }
    ]
  },
  {
    name: 'Edwin Núñez', mlbamId: 695835, total: 66, availableSeasons: ['2024'], averageMph: 96.3, peakMph: 98.6,
    rows: [
      { code: 'SI', name: 'Sinker', count: 46, usagePct: 69.7, meanMph: 96.3, peakMph: 98.6, whiffPct: 20 },
      { code: 'CU', name: 'Curva', count: 9, usagePct: 13.6, meanMph: 79.4, peakMph: 80.4, whiffPct: 33.3 },
      { code: 'FF', name: 'Recta 4 costuras', count: 5, usagePct: 7.6, meanMph: 96.4, peakMph: 97.6, whiffPct: 50 },
      { code: 'CH', name: 'Cambio', count: 4, usagePct: 6.1, meanMph: 85.8, peakMph: 87.6, whiffPct: 0 },
      { code: 'SL', name: 'Slider', count: 2, usagePct: 3.0, meanMph: 81.8, peakMph: 81.9, whiffPct: null }
    ]
  },
  {
    name: 'Jerming Rosario', mlbamId: 682645, total: 15, availableSeasons: ['2026'], averageMph: 94.2, peakMph: 95.1,
    rows: [
      { code: 'FF', name: 'Recta 4 costuras', count: 7, usagePct: 46.7, meanMph: 94.1, peakMph: 95.1, whiffPct: 0 },
      { code: 'FC', name: 'Cutter', count: 3, usagePct: 20.0, meanMph: 86.7, peakMph: 86.8, whiffPct: null },
      { code: 'SI', name: 'Sinker', count: 3, usagePct: 20.0, meanMph: 94.3, peakMph: 94.6, whiffPct: 0 },
      { code: 'SL', name: 'Slider', count: 2, usagePct: 13.3, meanMph: 85.3, peakMph: 85.9, whiffPct: 0 }
    ]
  },
  {
    name: 'Luis Mey', mlbamId: 682825, total: 47, availableSeasons: ['2026', '2025', '2024'], averageMph: 99.4, peakMph: 102.4,
    rows: [
      { code: 'SI', name: 'Sinker', count: 28, usagePct: 59.6, meanMph: 99.3, peakMph: 102.4, whiffPct: 14.3 },
      { code: 'SL', name: 'Slider', count: 11, usagePct: 23.4, meanMph: 86.7, peakMph: 89.9, whiffPct: 0 },
      { code: 'FC', name: 'Cutter', count: 5, usagePct: 10.6, meanMph: 86.4, peakMph: 86.8, whiffPct: 100 },
      { code: 'FF', name: 'Recta 4 costuras', count: 3, usagePct: 6.4, meanMph: 100.3, peakMph: 102.0, whiffPct: 100 }
    ]
  },
  {
    name: 'Railin Perez', mlbamId: 683988, total: 21, availableSeasons: ['2026'], averageMph: 92.8, peakMph: 94.2,
    rows: [
      { code: 'SI', name: 'Sinker', count: 10, usagePct: 47.6, meanMph: 92.8, peakMph: 94.2, whiffPct: 28.6 },
      { code: 'CU', name: 'Curva', count: 4, usagePct: 19.0, meanMph: 82.0, peakMph: 82.9, whiffPct: 50 },
      { code: 'CH', name: 'Cambio', count: 4, usagePct: 19.0, meanMph: 85.9, peakMph: 87.4, whiffPct: 66.7 },
      { code: 'SL', name: 'Slider', count: 2, usagePct: 9.5, meanMph: 82.4, peakMph: 82.7, whiffPct: 100 },
      { code: 'FC', name: 'Cutter', count: 1, usagePct: 4.8, meanMph: 89.3, peakMph: 89.3, whiffPct: null }
    ]
  },
  {
    name: 'Robinson Piña', mlbamId: 673820, total: 690, availableSeasons: ['2024', '2023'], averageMph: 91.4, peakMph: 95.0,
    rows: [
      { code: 'SI', name: 'Sinker', count: 325, usagePct: 47.1, meanMph: 91.4, peakMph: 95.0, whiffPct: 15.1 },
      { code: 'SL', name: 'Slider', count: 177, usagePct: 25.7, meanMph: 83.5, peakMph: 86.7, whiffPct: 41.3 },
      { code: 'CH', name: 'Cambio', count: 166, usagePct: 24.1, meanMph: 83.3, peakMph: 89.0, whiffPct: 46.8 },
      { code: 'FC', name: 'Cutter', count: 10, usagePct: 1.4, meanMph: 86.9, peakMph: 87.7, whiffPct: 25 },
      { code: 'CU', name: 'Curva', count: 7, usagePct: 1.0, meanMph: 80.3, peakMph: 81.6, whiffPct: 0 },
      { code: 'FF', name: 'Recta 4 costuras', count: 5, usagePct: 0.7, meanMph: 91.0, peakMph: 92.3, whiffPct: 50 }
    ]
  },
  {
    name: 'Thyago Vieira', mlbamId: 600986, total: 54, availableSeasons: ['2024'], averageMph: 95.2, peakMph: 97.8,
    rows: [
      { code: 'FF', name: 'Recta 4 costuras', count: 40, usagePct: 74.1, meanMph: 95.2, peakMph: 97.8, whiffPct: 13.6 },
      { code: 'SL', name: 'Slider', count: 14, usagePct: 25.9, meanMph: 87.7, peakMph: 96.0, whiffPct: 50 }
    ]
  },
  {
    name: 'Quinton Martinez', mlbamId: 689703, total: 82, availableSeasons: ['2026'], averageMph: 91.7, peakMph: 94.1,
    rows: [
      { code: 'SI', name: 'Sinker', count: 36, usagePct: 43.9, meanMph: 91.7, peakMph: 94.1, whiffPct: 30 },
      { code: 'CH', name: 'Cambio', count: 24, usagePct: 29.3, meanMph: 84.6, peakMph: 91.2, whiffPct: 14.3 },
      { code: 'SL', name: 'Slider', count: 22, usagePct: 26.8, meanMph: 83.3, peakMph: 87.1, whiffPct: 30 }
    ]
  },
  {
    name: 'Williams Jerez', mlbamId: 605301, total: 435, availableSeasons: ['2026', '2024', '2023'], averageMph: 92.2, peakMph: 94.4,
    rows: [
      { code: 'SI', name: 'Sinker', count: 154, usagePct: 35.4, meanMph: 92.4, peakMph: 94.4, whiffPct: 13.8 },
      { code: 'SL', name: 'Slider', count: 121, usagePct: 27.8, meanMph: 85.9, peakMph: 90.1, whiffPct: 32.8 },
      { code: 'CH', name: 'Cambio', count: 83, usagePct: 19.1, meanMph: 87.0, peakMph: 92.2, whiffPct: 37.5 },
      { code: 'FC', name: 'Cutter', count: 42, usagePct: 9.7, meanMph: 90.1, peakMph: 93.8, whiffPct: 21.1 },
      { code: 'FF', name: 'Recta 4 costuras', count: 35, usagePct: 8.0, meanMph: 91.2, peakMph: 93.5, whiffPct: 21.4 }
    ]
  },
  {
    name: 'Aidan Anderson', mlbamId: 689379, total: 81, availableSeasons: ['2025'], averageMph: 91.3, peakMph: 93.2,
    rows: [
      { code: 'SI', name: 'Sinker', count: 30, usagePct: 37.0, meanMph: 91.3, peakMph: 93.2, whiffPct: 31.3 },
      { code: 'SL', name: 'Slider', count: 20, usagePct: 24.7, meanMph: 83.5, peakMph: 90.7, whiffPct: 55.6 },
      { code: 'CU', name: 'Curva', count: 20, usagePct: 24.7, meanMph: 80.1, peakMph: 82.5, whiffPct: 60 },
      { code: 'CH', name: 'Cambio', count: 9, usagePct: 11.1, meanMph: 84.9, peakMph: 88.6, whiffPct: 0 },
      { code: 'FC', name: 'Cutter', count: 2, usagePct: 2.5, meanMph: 88.8, peakMph: 89.1, whiffPct: 100 }
    ]
  },
  {
    name: 'Carlos Contreras', mlbamId: 542266, total: 225, availableSeasons: ['2025', '2024', '2023'], averageMph: 92.7, peakMph: 95.5,
    rows: [
      { code: 'SI', name: 'Sinker', count: 105, usagePct: 46.7, meanMph: 92.6, peakMph: 94.6, whiffPct: 11.3 },
      { code: 'CU', name: 'Curva', count: 38, usagePct: 16.9, meanMph: 81.1, peakMph: 84.5, whiffPct: 23.5 },
      { code: 'CH', name: 'Cambio', count: 34, usagePct: 15.1, meanMph: 84.8, peakMph: 88.0, whiffPct: 33.3 },
      { code: 'FF', name: 'Recta 4 costuras', count: 33, usagePct: 14.7, meanMph: 93.1, peakMph: 95.5, whiffPct: 25 },
      { code: 'SL', name: 'Slider', count: 15, usagePct: 6.7, meanMph: 83.6, peakMph: 84.8, whiffPct: 33.3 }
    ]
  },
  {
    name: 'Roansy Contreras', mlbamId: 672710, total: 79, availableSeasons: ['2026'], averageMph: 92.9, peakMph: 94.6,
    rows: [
      { code: 'FF', name: 'Recta 4 costuras', count: 27, usagePct: 34.2, meanMph: 93.3, peakMph: 94.6, whiffPct: 15.8 },
      { code: 'CU', name: 'Curva', count: 23, usagePct: 29.1, meanMph: 78.9, peakMph: 81.7, whiffPct: 36.4 },
      { code: 'SL', name: 'Slider', count: 18, usagePct: 22.8, meanMph: 82.0, peakMph: 84.4, whiffPct: 33.3 },
      { code: 'CH', name: 'Cambio', count: 6, usagePct: 7.6, meanMph: 86.9, peakMph: 87.7, whiffPct: 50 },
      { code: 'SI', name: 'Sinker', count: 5, usagePct: 6.3, meanMph: 90.5, peakMph: 92.4, whiffPct: 0 }
    ]
  },
  {
    name: 'Dan Kubiuk', mlbamId: 703655, total: 44, availableSeasons: ['2026'], averageMph: 94.0, peakMph: 95.4,
    rows: [
      { code: 'SL', name: 'Slider', count: 22, usagePct: 50.0, meanMph: 85.6, peakMph: 87.7, whiffPct: 41.7 },
      { code: 'SI', name: 'Sinker', count: 13, usagePct: 29.5, meanMph: 94.1, peakMph: 95.4, whiffPct: 0 },
      { code: 'FC', name: 'Cutter', count: 5, usagePct: 11.4, meanMph: 86.7, peakMph: 87.4, whiffPct: 0 },
      { code: 'CU', name: 'Curva', count: 3, usagePct: 6.8, meanMph: 82.8, peakMph: 83.0, whiffPct: 0 },
      { code: 'FF', name: 'Recta 4 costuras', count: 1, usagePct: 2.3, meanMph: 93.2, peakMph: 93.2, whiffPct: null }
    ]
  },
  {
    name: 'Rodrigo Benoit', mlbamId: 646081, total: 314, availableSeasons: ['2026', '2025', '2024', '2023'], averageMph: 94.1, peakMph: 97.0,
    rows: [
      { code: 'FF', name: 'Recta 4 costuras', count: 128, usagePct: 40.8, meanMph: 94.3, peakMph: 97.0, whiffPct: 20 },
      { code: 'FC', name: 'Cutter', count: 97, usagePct: 30.9, meanMph: 87.7, peakMph: 89.8, whiffPct: 32.1 },
      { code: 'SL', name: 'Slider', count: 66, usagePct: 21.0, meanMph: 85.5, peakMph: 87.3, whiffPct: 15.6 },
      { code: 'SI', name: 'Sinker', count: 23, usagePct: 7.3, meanMph: 93.2, peakMph: 95.5, whiffPct: 7.1 }
    ]
  },
  {
    name: 'Sal Romano', mlbamId: 607219, total: 23, availableSeasons: ['2026'], averageMph: 92.8, peakMph: 93.6,
    rows: [
      { code: 'FC', name: 'Cutter', count: 17, usagePct: 73.9, meanMph: 89.5, peakMph: 91.5, whiffPct: 42.9 },
      { code: 'SI', name: 'Sinker', count: 5, usagePct: 21.7, meanMph: 92.8, peakMph: 93.6, whiffPct: 0 },
      { code: 'CU', name: 'Curva', count: 1, usagePct: 4.3, meanMph: 78.4, peakMph: 78.4, whiffPct: null }
    ]
  },
  {
    name: 'Yohan Ramírez', mlbamId: 670990, total: 425, availableSeasons: ['2026', '2025', '2024', '2023'], averageMph: 95.4, peakMph: 98.2,
    rows: [
      { code: 'SI', name: 'Sinker', count: 255, usagePct: 60.0, meanMph: 95.4, peakMph: 98.2, whiffPct: 20.8 },
      { code: 'SL', name: 'Slider', count: 90, usagePct: 21.2, meanMph: 83.6, peakMph: 94.9, whiffPct: 46.7 },
      { code: 'CU', name: 'Curva', count: 62, usagePct: 14.6, meanMph: 83.2, peakMph: 86.3, whiffPct: 75 },
      { code: 'FC', name: 'Cutter', count: 14, usagePct: 3.3, meanMph: 87.9, peakMph: 90.7, whiffPct: 33.3 },
      { code: 'FF', name: 'Recta 4 costuras', count: 3, usagePct: 0.7, meanMph: 96.4, peakMph: 97.3, whiffPct: 100 },
      { code: 'CH', name: 'Cambio', count: 1, usagePct: 0.2, meanMph: 88.8, peakMph: 88.8, whiffPct: null }
    ]
  }
];

const MLB_NEW = [
  {
    name: 'Thomas Szapucki', mlbamId: 663378, availableSeasons: ['2022'], averageMph: 95.2,
    rows: [
      { code: 'FF', name: 'Recta 4 costuras', count: null, usagePct: 60.0, meanMph: 95.2, peakMph: null, whiffPct: null },
      { code: 'CU', name: 'Curva', count: null, usagePct: 35.5, meanMph: 80.0, peakMph: null, whiffPct: null },
      { code: 'CH', name: 'Cambio', count: null, usagePct: 4.5, meanMph: 87.0, peakMph: null, whiffPct: null }
    ]
  },
  {
    name: 'Chris Vallimont', mlbamId: 681808, availableSeasons: ['2023'], averageMph: 94.1,
    rows: [
      { code: 'ST', name: 'Sweeper', count: null, usagePct: 64.0, meanMph: 82.2, peakMph: null, whiffPct: null },
      { code: 'FF', name: 'Recta 4 costuras', count: null, usagePct: 27.0, meanMph: 94.1, peakMph: null, whiffPct: null },
      { code: 'CH', name: 'Cambio', count: null, usagePct: 9.0, meanMph: 86.8, peakMph: null, whiffPct: null }
    ]
  }
];

const ESTIMATED_NEW = [
  'Bryan Magdaleno',
  'Jorge Gonzalez',
  'Deivy Cruz',
  'Gabe Mosser',
  'Edgar Portes',
  'Robinson Ortiz',
  'Juan Hillman'
];

const nextReported = { ...reportedRepertoires };
const supported = new Set(['FF', 'SI', 'FT', 'FC', 'SL', 'ST', 'CU', 'KC', 'CH', 'FS']);
const nextPilotAdditions = { ...repertoirePilotB113Additions };
const addedPilotNames = [];

for (const item of PLAYBALL_NEW) {
  const player = byName.get(item.name);
  if (!player) throw new Error(`PlayBall pitcher missing in catalog: ${item.name}`);
  nextReported[player.playerUid] = {
    source: 'playball',
    protectedReference: false,
    mlbamId: item.mlbamId,
    total: item.total,
    availableSeasons: item.availableSeasons,
    averageMph: item.averageMph,
    peakMph: item.peakMph,
    rows: item.rows
  };
  const pitches = item.rows.filter(r => r.count >= 10 && supported.has(r.code) && Number.isFinite(r.meanMph));
  const retained = pitches.reduce((sum, r) => sum + r.count, 0);
  if (item.total >= 120 && pitches.length >= 3 && retained >= item.total * 0.95) {
    nextPilotAdditions[player.playerUid] = {
      name: player.name,
      team: player.sourceTeamId,
      total: item.total,
      pitches: pitches.map(({ code, name, count, meanMph }) => ({ code, name, count, meanMph }))
    };
    addedPilotNames.push(player.name);
  }
}

for (const item of MLB_NEW) {
  const player = byName.get(item.name);
  if (!player) throw new Error(`MLB pitcher missing in catalog: ${item.name}`);
  nextReported[player.playerUid] = {
    source: 'mlb',
    protectedReference: false,
    mlbamId: item.mlbamId,
    total: null,
    availableSeasons: item.availableSeasons,
    averageMph: item.averageMph,
    peakMph: null,
    rows: item.rows
  };
}

for (const name of ESTIMATED_NEW) {
  const player = byName.get(name);
  if (!player) throw new Error(`Estimated pitcher missing in catalog: ${name}`);
  nextReported[player.playerUid] = { source: 'estimated' };
}

const sortedReported = Object.fromEntries(Object.entries(nextReported).sort(([a], [b]) => a.localeCompare(b)));
const vals = Object.values(sortedReported);
const nextSummary = {
  ...reportedRepertoireSummary,
  omitted: [],
  counts: {
    playball: vals.filter(r => r.source === 'playball').length,
    mlb: vals.filter(r => r.source === 'mlb').length,
    estimated: vals.filter(r => r.source === 'estimated').length,
    protected: vals.filter(r => r.protectedReference).length,
    suppressedPeaks: vals.flatMap(r => r.rows ?? []).filter(r => r.peakMph === null).length
  }
};

const reportedLines = Object.entries(sortedReported).map(([uid, row]) => `  ${JSON.stringify(uid)}: ${JSON.stringify(row)}`);
const reportedOut = `// Referencias externas para la ficha. El motor de partidos no consume este módulo.\n` +
  `export const reportedRepertoireSummary = ${JSON.stringify(nextSummary, null, 2)};\n\n` +
  `export const reportedRepertoires = {\n${reportedLines.join(',\n')}\n};\n`;
writeFileSync(join(root, 'js/league/reported-repertoires.js'), reportedOut);

const sortedPilot = Object.fromEntries(Object.entries(nextPilotAdditions).sort(([a], [b]) => a.localeCompare(b)));
const pilotLines = Object.entries(sortedPilot).map(([uid, row]) => `  ${JSON.stringify(uid)}: ${JSON.stringify(row)}`);
const pilotOut = `// Repertorios adicionales de PlayBall RD revisados en B10.14 y congelados para B11.3.\n` +
  `export const repertoirePilotB113Additions = {\n${pilotLines.join(',\n')}\n};\n`;
writeFileSync(join(root, 'js/league/repertoire-pilot-b113-data.js'), pilotOut);

console.log('UPDATED_REPORTED_TOTAL:', vals.length);
console.log('SUMMARY_COUNTS:', JSON.stringify(nextSummary.counts));
console.log('PILOT_ADDITIONS_COUNT:', Object.keys(sortedPilot).length);
console.log('NEW_PILOT_PITCHERS:', addedPilotNames.join(', '));
