const pool = require('../db');
const api = require('./footballApi');
const { sendToAllFavoriteUsers } = require('./pushNotifications');

// Guarda eventos ya notificados para no repetir
async function isNotified(matchId, eventKey) {
  const r = await pool.query(
    'SELECT id FROM notified_events WHERE match_id=$1 AND event_key=$2',
    [matchId, eventKey]
  );
  return r.rows.length > 0;
}

async function markNotified(matchId, eventKey) {
  await pool.query(
    'INSERT INTO notified_events (match_id, event_key) VALUES ($1,$2) ON CONFLICT DO NOTHING',
    [matchId, eventKey]
  );
}

async function pollLiveMatches() {
  try {
    // Obtener equipos que alguien sigue
    const favs = await pool.query('SELECT DISTINCT team_id FROM user_favorites');
    if (favs.rows.length === 0) return;

    const teamIds = favs.rows.map(r => r.team_id);

    // Buscar partidos en vivo de esos equipos
    const liveData = await api.getLiveMatches();
    const relevantMatches = liveData.filter(m =>
      teamIds.includes(m.homeTeam?.id) || teamIds.includes(m.awayTeam?.id)
    );

    for (const match of relevantMatches) {
      const detail = await api.getMatch(match.id);
      const goals = detail.goals || [];
      const bookings = detail.bookings || [];

      // Notificar goles
      for (const goal of goals) {
        const key = `goal_${goal.minute}_${goal.scorer?.id || goal.scorer?.name}`;
        if (await isNotified(match.id, key)) continue;

        const teamId = goal.team?.id;
        const homeScore = detail.score?.fullTime?.home ?? detail.score?.halfTime?.home ?? 0;
        const awayScore = detail.score?.fullTime?.away ?? detail.score?.halfTime?.away ?? 0;

        await sendToAllFavoriteUsers(teamId, {
          title: `⚽ GOL! ${goal.team?.name}`,
          body: `${goal.scorer?.name} · ${detail.homeTeam?.shortName} ${homeScore} - ${awayScore} ${detail.awayTeam?.shortName} (${goal.minute}')`,
          icon: goal.team?.crest || '/favicon.ico',
          data: { matchId: match.id, url: '/live' },
        });

        await markNotified(match.id, key);
      }

      // Notificar tarjetas rojas
      for (const booking of bookings) {
        if (booking.card !== 'RED') continue;
        const key = `red_${booking.minute}_${booking.player?.id || booking.player?.name}`;
        if (await isNotified(match.id, key)) continue;

        await sendToAllFavoriteUsers(booking.team?.id, {
          title: `🟥 Tarjeta roja · ${booking.team?.name}`,
          body: `${booking.player?.name} expulsado (${booking.minute}') · ${detail.homeTeam?.shortName} vs ${detail.awayTeam?.shortName}`,
          icon: '/favicon.ico',
          data: { matchId: match.id, url: '/live' },
        });

        await markNotified(match.id, key);
      }
    }
  } catch (err) {
    console.error('Error en poller:', err.message);
  }
}

function startPoller() {
  console.log('Match poller iniciado (cada 60s)');
  setInterval(pollLiveMatches, 60000);
}

module.exports = { startPoller };
