const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middleware/auth');
const api = require('../services/footballApi');

// Cache 10 minutos
const cache = new Map();
function getCache(key) {
  const e = cache.get(key);
  if (!e) return null;
  if (Date.now() - e.ts > 10 * 60 * 1000) { cache.delete(key); return null; }
  return e.data;
}
function setCache(key, data) { cache.set(key, { data, ts: Date.now() }); }

// Tabla de posiciones
router.get('/standings/:code', verifyToken, async (req, res) => {
  const key = `standings_${req.params.code}`;
  try {
    const cached = getCache(key);
    if (cached) return res.json(cached);
    const data = await api.apiFetch(`/competitions/${req.params.code}/standings`);
    setCache(key, data);
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Goleadores
router.get('/scorers/:code', verifyToken, async (req, res) => {
  const key = `scorers_${req.params.code}`;
  try {
    const cached = getCache(key);
    if (cached) return res.json(cached);
    const data = await api.apiFetch(`/competitions/${req.params.code}/scorers?limit=20`);
    setCache(key, data);
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Partidos de una jornada
router.get('/matchday/:code', verifyToken, async (req, res) => {
  const { matchday } = req.query;
  const key = `matchday_${req.params.code}_${matchday || 'current'}`;
  try {
    const cached = getCache(key);
    if (cached) return res.json(cached);

    let url;
    if (matchday) {
      url = `/competitions/${req.params.code}/matches?matchday=${matchday}`;
    } else {
      // Sin jornada: traer solo partidos de los próximos 14 días y últimos 7
      const from = new Date();
      from.setDate(from.getDate() - 7);
      const to = new Date();
      to.setDate(to.getDate() + 14);
      const fromStr = from.toISOString().slice(0, 10);
      const toStr = to.toISOString().slice(0, 10);
      url = `/competitions/${req.params.code}/matches?dateFrom=${fromStr}&dateTo=${toStr}`;
    }

    const data = await api.apiFetch(url);
    setCache(key, data);
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// H2H entre dos equipos
router.get('/h2h/:matchId', verifyToken, async (req, res) => {
  const key = `h2h_${req.params.matchId}`;
  try {
    const cached = getCache(key);
    if (cached) return res.json(cached);
    const data = await api.apiFetch(`/matches/${req.params.matchId}/head2head?limit=10`);
    setCache(key, data);
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Stats de equipo en temporada
router.get('/team/:teamId', verifyToken, async (req, res) => {
  const key = `team_${req.params.teamId}`;
  try {
    const cached = getCache(key);
    if (cached) return res.json(cached);
    const data = await api.apiFetch(`/teams/${req.params.teamId}/matches?status=FINISHED&limit=10`);
    setCache(key, data);
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
