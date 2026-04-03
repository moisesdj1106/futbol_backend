const express = require('express');
const router = express.Router();
const pool = require('../db');
const { verifyToken, verifyAdmin } = require('../middleware/auth');

// Listar todos los jugadores
router.get('/', verifyToken, async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM players ORDER BY overall_rating DESC');
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ message: 'Error del servidor', error: err.message });
  }
});

// Obtener un jugador
router.get('/:id', verifyToken, async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM players WHERE id = $1', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ message: 'Jugador no encontrado' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ message: 'Error del servidor', error: err.message });
  }
});

// Versus: comparar dos jugadores
router.get('/versus/:id1/:id2', verifyToken, async (req, res) => {
  try {
    const { id1, id2 } = req.params;
    const result = await pool.query('SELECT * FROM players WHERE id = ANY($1)', [[id1, id2]]);
    if (result.rows.length < 2) return res.status(404).json({ message: 'Uno o ambos jugadores no encontrados' });

    const [p1, p2] = result.rows;
    const stats = ['pace', 'shooting', 'passing', 'dribbling', 'defending', 'physical'];

    let p1Score = 0, p2Score = 0;
    const comparison = {};

    stats.forEach((stat) => {
      comparison[stat] = { player1: p1[stat], player2: p2[stat] };
      if (p1[stat] > p2[stat]) p1Score++;
      else if (p2[stat] > p1[stat]) p2Score++;
    });

    const winner =
      p1Score > p2Score ? p1 :
      p2Score > p1Score ? p2 :
      p1.overall_rating >= p2.overall_rating ? p1 : p2;

    res.json({
      player1: p1,
      player2: p2,
      comparison,
      scores: { player1: p1Score, player2: p2Score },
      winner,
      verdict: `${winner.name} es el mejor jugador basado en sus estadísticas generales (${winner.overall_rating} overall, ganando ${winner.id === p1.id ? p1Score : p2Score} de ${stats.length} categorías).`
    });
  } catch (err) {
    res.status(500).json({ message: 'Error del servidor', error: err.message });
  }
});

// Generar alineacion
router.post('/lineup', verifyToken, async (req, res) => {
  const { formation } = req.body; // ej: "4-3-3"
  try {
    const parts = formation.split('-').map(Number);
    const defenders = parts[0];
    const midfielders = parts[1];
    const forwards = parts[parts.length - 1];
    const extraMid = parts.length === 4 ? parts[2] : 0;

    const getTop = async (position, limit) => {
      const r = await pool.query(
        'SELECT * FROM players WHERE position_type = $1 ORDER BY overall_rating DESC LIMIT $2',
        [position, limit]
      );
      return r.rows;
    };

    const gk = await getTop('GK', 1);
    const def = await getTop('DEF', defenders);
    const mid = await getTop('MID', midfielders + extraMid);
    const fwd = await getTop('FWD', forwards);

    res.json({
      formation,
      lineup: { goalkeeper: gk, defenders: def, midfielders: mid, forwards: fwd }
    });
  } catch (err) {
    res.status(500).json({ message: 'Error del servidor', error: err.message });
  }
});

// Crear jugador (admin)
router.post('/', verifyToken, verifyAdmin, async (req, res) => {
  const { name, age, nationality, club, position, position_type, overall_rating, pace, shooting, passing, dribbling, defending, physical, image_url, era } = req.body;
  try {
    const result = await pool.query(
      `INSERT INTO players (name, age, nationality, club, position, position_type, overall_rating, pace, shooting, passing, dribbling, defending, physical, image_url, era)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *`,
      [name, age, nationality, club, position, position_type, overall_rating, pace, shooting, passing, dribbling, defending, physical, image_url, era]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ message: 'Error del servidor', error: err.message });
  }
});

// Editar jugador (admin)
router.put('/:id', verifyToken, verifyAdmin, async (req, res) => {
  const { name, age, nationality, club, position, position_type, overall_rating, pace, shooting, passing, dribbling, defending, physical, image_url, era } = req.body;
  try {
    const result = await pool.query(
      `UPDATE players SET name=$1, age=$2, nationality=$3, club=$4, position=$5, position_type=$6,
       overall_rating=$7, pace=$8, shooting=$9, passing=$10, dribbling=$11, defending=$12,
       physical=$13, image_url=$14, era=$15 WHERE id=$16 RETURNING *`,
      [name, age, nationality, club, position, position_type, overall_rating, pace, shooting, passing, dribbling, defending, physical, image_url, era, req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ message: 'Jugador no encontrado' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ message: 'Error del servidor', error: err.message });
  }
});

// Eliminar jugador (admin)
router.delete('/:id', verifyToken, verifyAdmin, async (req, res) => {
  try {
    await pool.query('DELETE FROM players WHERE id = $1', [req.params.id]);
    res.json({ message: 'Jugador eliminado' });
  } catch (err) {
    res.status(500).json({ message: 'Error del servidor', error: err.message });
  }
});

module.exports = router;
