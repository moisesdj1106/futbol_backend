const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middleware/auth');

// Simular partido entre dos equipos de 11 jugadores
router.post('/simulate', verifyToken, async (req, res) => {
  const { team1, team2 } = req.body; // arrays de jugadores completos

  if (!team1 || !team2 || team1.length !== 11 || team2.length !== 11) {
    return res.status(400).json({ message: 'Cada equipo debe tener exactamente 11 jugadores' });
  }

  // Calcular poder de cada equipo (promedio overall + factor random)
  const avgOverall = (team) => team.reduce((s, p) => s + p.overall_rating, 0) / team.length;
  const avg1 = avgOverall(team1);
  const avg2 = avgOverall(team2);

  // Factor de habilidad (0-1) basado en overall relativo
  const skillFactor1 = avg1 / (avg1 + avg2);

  // Generar eventos del partido (minutos)
  const events = [];
  let score1 = 0, score2 = 0;

  const attackers1 = team1.filter(p => p.position_type === 'FWD');
  const attackers2 = team2.filter(p => p.position_type === 'FWD');
  const mids1 = team1.filter(p => p.position_type === 'MID');
  const mids2 = team2.filter(p => p.position_type === 'MID');

  const scorers1 = [...attackers1, ...mids1].length > 0 ? [...attackers1, ...mids1] : team1;
  const scorers2 = [...attackers2, ...mids2].length > 0 ? [...attackers2, ...mids2] : team2;

  // Generar entre 1 y 6 goles totales
  const totalGoals = Math.floor(Math.random() * 6) + 1;
  const usedMinutes = new Set();

  for (let i = 0; i < totalGoals; i++) {
    let minute;
    do { minute = Math.floor(Math.random() * 90) + 1; } while (usedMinutes.has(minute));
    usedMinutes.add(minute);

    // Probabilidad de gol basada en skill + random
    const rand = Math.random();
    const threshold = skillFactor1 * 0.6 + 0.2; // entre 0.2 y 0.8

    if (rand < threshold) {
      score1++;
      const scorer = scorers1[Math.floor(Math.random() * scorers1.length)];
      events.push({ minute, team: 1, type: 'goal', player: scorer.name });
    } else {
      score2++;
      const scorer = scorers2[Math.floor(Math.random() * scorers2.length)];
      events.push({ minute, team: 2, type: 'goal', player: scorer.name });
    }
  }

  // Agregar tarjetas amarillas (2-4 random)
  const yellowCount = Math.floor(Math.random() * 3) + 2;
  const allPlayers = [...team1.map(p => ({ ...p, team: 1 })), ...team2.map(p => ({ ...p, team: 2 }))];
  for (let i = 0; i < yellowCount; i++) {
    let minute;
    do { minute = Math.floor(Math.random() * 90) + 1; } while (usedMinutes.has(minute));
    usedMinutes.add(minute);
    const p = allPlayers[Math.floor(Math.random() * allPlayers.length)];
    events.push({ minute, team: p.team, type: 'yellow', player: p.name });
  }

  events.sort((a, b) => a.minute - b.minute);

  const winner = score1 > score2 ? 1 : score2 > score1 ? 2 : 0;

  res.json({
    score1, score2, winner, events,
    stats: {
      team1: { avg: Math.round(avg1 * 10) / 10, possession: Math.round(skillFactor1 * 100) },
      team2: { avg: Math.round(avg2 * 10) / 10, possession: Math.round((1 - skillFactor1) * 100) },
    }
  });
});

module.exports = router;
