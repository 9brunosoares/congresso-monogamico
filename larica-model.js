import {PEOPLE} from './roster.js?v=20261120j';

export const ARCHIVE_IDS = ['ibrahim', 'sadano', 'felipe'];
export const NEW_PEOPLE = [{id:'thiaga', nick:'Thiaga'}, {id:'caio', nick:'Caio'}];
export const APP_PEOPLE = [...PEOPLE, ...NEW_PEOPLE];
export const PROFILES = Object.fromEntries(APP_PEOPLE.map(person => [person.id, person]));
export const CLUB_IDS = APP_PEOPLE.map(person => person.id).filter(id => !ARCHIVE_IDS.includes(id));
export const inClubMode = () => document.documentElement?.dataset?.larica === 'on';

export function clubScores(order) {
  if (!Array.isArray(order) || order.length !== CLUB_IDS.length
      || new Set(order).size !== CLUB_IDS.length || !order.every(id => CLUB_IDS.includes(id))) {
    throw Error('Ordene todas as pessoas do clube.');
  }
  return Object.fromEntries(order.map((id, index) => [id, order.length - 1 - index]));
}

export function clubResults(sums) {
  const rows = CLUB_IDS.map(id => ({id, points:sums[id]})).sort((a, b) => b.points - a.points);
  return rows.map(row => ({...row, rank:rows.findIndex(other => other.points === row.points) + 1}));
}
