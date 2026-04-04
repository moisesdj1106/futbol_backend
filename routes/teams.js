const express = require('express');
const router = express.Router();
const pool = require('../db');
const { verifyToken } = require('../middleware/auth');
const api = require('../services/footballApi');

// Listar ligas disponibles
router.get('/competitions', verifyToken, async (req, res) => {
  try {
    const data = await api.getCompetitions();
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Equipos de una liga
router.get('/competitions/:code/teams', verifyToken, async (req, res) => {
  try {
    const teams = await api.getTeamsByCompetition(req.params.code);
    res.json(teams);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Partidos de un equipo
router.get('/:teamId/matches', verifyToken, async (req, res) => {
  const { status = 'SCHEDULED' } = req.query;
  try {
    const matches = await api.getTeamMatches(req.params.teamId, status);
    res.json(matches);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Detalle completo de un partido (alineaciones + stats + eventos)
router.get('/match/:matchId', verifyToken, async (req, res) => {
  try {
    const match = await api.getMatch(req.params.matchId);
    res.json(match);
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

// Agregar favorito
router.post('/favorites', verifyToken, async (req, res) => {
  const { team_id, team_name, team_short, team_crest } = req.body;
  try {
    // Truncar team_short por si acaso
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

// Partidos de mis equipos favoritos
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
        const live = await api.getTeamMatches(fav.team_id, 'IN_PLAY,PAUSED');
        allMatches.push(...scheduled.slice(0, 3), ...live);
      } catch { /* equipo sin partidos */ }
    }

    // Ordenar por fecha
    allMatches.sort((a, b) => new Date(a.utcDate) - new Date(b.utcDate));
    // Quitar duplicados
    const unique = allMatches.filter((m, i, arr) => arr.findIndex(x => x.id === m.id) === i);
    res.json(unique.slice(0, 20));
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

module.exports = router;
