import {ALL} from './roster.js?v=20261120j';

export function validOrder(order) {
  return Array.isArray(order) && order.length === ALL.length
    && new Set(order).size === ALL.length && order.every(id => ALL.includes(id));
}

export function rankingPoints(order) {
  if (!validOrder(order)) throw new Error('Inclua os 13 congressistas no ranking.');
  return Object.fromEntries(order.map((id, index) => [id, order.length - 1 - index]));
}

export function collectiveRanking(sums) {
  const rows = ALL.map(id => ({id, points:sums[id]})).sort((a, b) => b.points - a.points);
  return rows.map(row => ({
    ...row,
    rank: rows.findIndex(other => other.points === row.points) + 1,
  }));
}
