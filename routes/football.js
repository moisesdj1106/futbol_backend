const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middleware/auth');
const pool = require('../db');
const api = require('../services/footballApi');

// Ligas disponibles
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
    const data = await api.getTeams(req.params.code);
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Partidos próximos de una liga
router.get('/competitions/:code/upcoming', verifyToken, async (req, res) => {
  try {
    const data = await api.getUpcomingMatches(req.params.code);
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Partidos en vivo de una liga
router.get('/competitions/:code/live', verifyToken, async (req, res) => {
  try {
    const data = await api.getLiveMatches(req.params.code);
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Partidos de un equipo específico
router.get('/teams/:id/matches', verifyToken, async (req, res) => {
  try {
    const data = await api.getTeamMatches(req.params.id);
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Partido en vivo por ID
router.get('/matches/:id', verifyToken, async (req, res) => {
  try {
    const data = await api.getLiveMatch(req.params.id);
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Partidos de todos los equipos favoritos del usuario
router.get('/favorites/matches', verifyToken, async (req, res) => {
  try {
    const favs = await pool.query(
      'SELECT team_id FROM user_favorites WHERE user_id = $1',
      [req.user.id]
    );
    if (favs.rows.length === 0) return res.json({ matches: [] });

    const allMatches = [];
    for (const fav of favs.rows) {
      try {
        const data = await api.getTeamMatches(fav.team_id);
        if (data.matches) allMatches.push(...data.matches);
      } catch { /* ignorar equipos con error */ }
    }

    // Ordenar por fecha
    allMatches.sort((a, b) => new Date(a.utcDate) - new Date(b.utcDate));
    res.json({ matches: allMatches });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Obtener favoritos del usuario
router.get('/favorites', verifyToken, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM user_favorites WHERE user_id = $1 ORDER BY created_at DESC',
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Agregar favorito
router.post('/favorites', verifyToken, async (req, res) => {
  const { team_id, team_name, team_crest, competition } = req.body;
  try {
    await pool.query(
      `INSERT INTO user_favorites (user_id, team_id, team_name, team_crest, competition)
       VALUES ($1, $2, $3, $4, $5) ON CONFLICT (user_id, team_id) DO NOTHING`,
      [req.user.id, team_id, team_name, team_crest, competition]
    );
    res.json({ message: 'Agregado a favoritos' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Quitar favorito
router.delete('/favorites/:teamId', verifyToken, async (req, res) => {
  try {
    await pool.query(
      'DELETE FROM user_favorites WHERE user_id = $1 AND team_id = $2',
      [req.user.id, req.params.teamId]
    );
    res.json({ message: 'Eliminado de favoritos' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Guardar suscripción push
router.post('/push/subscribe', verifyToken, async (req, res) => {
  const { subscription } = req.body;
  try {
    await pool.query(
      `INSERT INTO push_subscriptions (user_id, subscription)
       VALUES ($1, $2)
       ON CONFLICT DO NOTHING`,
      [req.user.id, JSON.stringify(subscription)]
    );
    res.json({ message: 'Suscripción guardada' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
