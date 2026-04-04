const BASE = process.env.FOOTBALL_API_URL;
const KEY  = process.env.FOOTBALL_API_KEY;

const headers = { 'X-Auth-Token': KEY };

async function apiFetch(path) {
  const res = await fetch(`${BASE}${path}`, { headers });
  if (!res.ok) throw new Error(`Football API error ${res.status}: ${path}`);
  return res.json();
}

// Ligas disponibles en plan gratuito
const FREE_COMPETITIONS = ['PL','PD','BL1','SA','FL1','CL','EC','WC'];

async function getCompetitions() {
  const data = await apiFetch('/competitions');
  return data.competitions.filter(c => FREE_COMPETITIONS.includes(c.code));
}

async function getTeamsByCompetition(code) {
  const data = await apiFetch(`/competitions/${code}/teams`);
  return data.teams;
}

async function getTeamMatches(teamId, status = 'SCHEDULED') {
  // status: SCHEDULED | LIVE | IN_PLAY | PAUSED | FINISHED
  const data = await apiFetch(`/teams/${teamId}/matches?status=${status}&limit=10`);
  return data.matches;
}

async function getLiveMatches() {
  const data = await apiFetch('/matches?status=IN_PLAY,PAUSED');
  return data.matches;
}

async function getMatch(matchId) {
  return apiFetch(`/matches/${matchId}`);
}

async function getTeam(teamId) {
  return apiFetch(`/teams/${teamId}`);
}

module.exports = { apiFetch, getCompetitions, getTeamsByCompetition, getTeamMatches, getLiveMatches, getMatch, getTeam };
