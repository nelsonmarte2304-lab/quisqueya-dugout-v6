import {
  REPERTOIRE_PILOT_MODE,REPERTOIRE_PILOT_GAME,REPERTOIRE_PILOT_OFFENSE,REPERTOIRE_PILOT_PITCH,repertoirePilotSample,
} from './repertoire-pilot-b111.js';
import {repertoirePilotAdditions} from '../league/repertoire-pilot-b112-data.js';

import {repertoirePilotB113Additions} from '../league/repertoire-pilot-b113-data.js';

import {repertoireCountWeights} from './repertoire-count-b114.js';

const firstPilot={
  mode:REPERTOIRE_PILOT_MODE,game:REPERTOIRE_PILOT_GAME,offense:REPERTOIRE_PILOT_OFFENSE,
  source:REPERTOIRE_PILOT_PITCH,sample:repertoirePilotSample,
};

const secondPilot={
  mode:'B11.2',game:'CAREER_GAME_B112',offense:'CAREER_OFFENSE_B112',source:'B112_PLAYBALL',
  sample:{...repertoirePilotSample,...repertoirePilotAdditions},
};

const thirdPilot={
  mode:'B11.3',game:'CAREER_GAME_B113',offense:'CAREER_OFFENSE_B113',source:'B113_PLAYBALL',
  sample:{...secondPilot.sample,...repertoirePilotB113Additions},
};

export const activeRepertoirePilot={
  mode:'B11.4',game:'CAREER_GAME_B114',offense:'CAREER_OFFENSE_B114',source:'B114_PLAYBALL',
  sample:thirdPilot.sample,countWeights:repertoireCountWeights,
};

const versions=[firstPilot,secondPilot,thirdPilot,activeRepertoirePilot];
const byMode=new Map(versions.map(version=>[version.mode,version]));
const byGame=new Map(versions.map(version=>[version.game,version]));
const byOffense=new Map(versions.map(version=>[version.offense,version]));
const sources=new Set(versions.map(version=>version.source));

export const repertoirePilotForMode=mode=>byMode.get(mode);
export const repertoirePilotForGame=game=>byGame.get(game);
export const repertoirePilotForOffense=offense=>byOffense.get(offense);
export const isPilotPitchSource=source=>sources.has(source);
