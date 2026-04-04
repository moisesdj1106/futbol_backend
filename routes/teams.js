const express = require('express');
const router = express.Router();
const pool = require('../db');
const { verifyToken } = require('../middleware/auth');
const api = require('../services/footballApi');

// ── Rutas fijas primero (antes de las con parámetros) ──

// Cache simple en memoria (5 minutos)
const cache = new Map();
function getCache(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.ts > 5 * 60 * 1000) { cache.delete(key); return null; }
  return entry.data;
}
function setCache(key, data) { cache.set(key, { data, ts: Date.now() }); }

// Listar ligas disponibles
router.get('/competitions', verifyToken, async (req, res) => {
  try {
    const cached = getCache('competitions');
    if (cached) return res.json(cached);
    const data = await api.getCompetitions();
    setCache('competitions', data);
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Equipos de una liga
router.get('/competitions/:code/teams', verifyToken, async (req, res) => {
  const key = `teams_${req.params.code}`;
  try {
    const cached = getCache(key);
    if (cached) return res.json(cached);
    const teams = await api.getTeamsByCompetition(req.params.code);
    setCache(key, teams);
    res.json(teams);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Partidos en vivo globales
router.get('/live', verifyToken, async (req, res) => {
  try {
    const matches = await api.getLiveMatches();
    res.json(matches);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Detalle de un partido
router.get('/match/:matchId', verifyToken, async (req, res) => {
  try {
    const match = await api.getMatch(req.params.matchId);
    res.json(match);
  } catch (err) {
    // Si la API devuelve 403/429 por límite del plan gratuito, devolver estructura vacía
    console.error('Error match detail:', err.message);
    res.status(200).json({
      status: 'UNAVAILABLE',
      message: 'Detalle no disponible en el plan actual',
      goals: [], bookings: [], substitutions: [], lineups: [],
    });
  }
});

// Mis favoritos
router.get('/favorites', verifyToken, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM user_favorites WHERE user_id=$1 ORDER BY created_at DESC',
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Partidos de mis equipos favoritos (próximos + en vivo + recientes)
router.get('/favorites/matches', verifyToken, async (req, res) => {
  try {
    const favs = await pool.query(
      'SELECT team_id FROM user_favorites WHERE user_id=$1',
      [req.user.id]
    );
    if (favs.rows.length === 0) return res.json([]);

    const allMatches = [];
    for (const fav of favs.rows) {
      try {
        const scheduled = await api.getTeamMatches(fav.team_id, 'SCHEDULED');
        allMatches.push(...scheduled.slice(0, 5));
      } catch { /* sin partidos */ }

      try {
        const live = await api.getTeamMatches(fav.team_id, 'IN_PLAY');
        allMatches.push(...live);
      } catch { /* sin partidos */ }

      try {
        const finished = await api.getTeamMatches(fav.team_id, 'FINISHED');
        // Solo los 3 más recientes de los últimos 21 días (aprox 3 jornadas)
        const cutoff = new Date();
        cutoff.setDate(cutoff.getDate() - 21);
        const recent = finished
          .filter(m => new Date(m.utcDate) >= cutoff)
          .sort((a, b) => new Date(b.utcDate) - new Date(a.utcDate))
          .slice(0, 3);
        allMatches.push(...recent);
      } catch { /* sin partidos */ }
    }

    // Quitar duplicados
    const unique = allMatches.filter((m, i, arr) => arr.findIndex(x => x.id === m.id) === i);
    res.json(unique);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Agregar favorito
router.post('/favorites', verifyToken, async (req, res) => {
  const { team_id, team_name, team_short, team_crest } = req.body;
  try {
    const shortName = team_short ? team_short.substring(0, 50) : team_name?.substring(0, 50);
    const result = await pool.query(
      `INSERT INTO user_favorites (user_id, team_id, team_name, team_short, team_crest)
       VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (user_id, team_id) DO NOTHING
       RETURNING *`,
      [req.user.id, team_id, team_name, shortName, team_crest]
    );
    res.json({ message: 'Favorito agregado', favorite: result.rows[0] });
  } catch (err) {
    console.error('Error favorito:', err.message);
    res.status(500).json({ message: err.message });
  }
});

// Quitar favorito
router.delete('/favorites/:teamId', verifyToken, async (req, res) => {
  try {
    await pool.query(
      'DELETE FROM user_favorites WHERE user_id=$1 AND team_id=$2',
      [req.user.id, req.params.teamId]
    );
    res.json({ message: 'Favorito eliminado' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Guardar suscripcion push
router.post('/push/subscribe', verifyToken, async (req, res) => {
  const { subscription } = req.body;
  try {
    await pool.query(
      `INSERT INTO push_subscriptions (user_id, subscription) VALUES ($1,$2)
       ON CONFLICT DO NOTHING`,
      [req.user.id, JSON.stringify(subscription)]
    );
    res.json({ message: 'Suscripción guardada' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ── Rutas con parámetros al final ──

// Partidos de un equipo específico
router.get('/:teamId/matches', verifyToken, async (req, res) => {
  const { status = 'SCHEDULED' } = req.query;
  try {
    const matches = await api.getTeamMatches(req.params.teamId, status);
    res.json(matches);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
