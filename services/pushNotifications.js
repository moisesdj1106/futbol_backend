const webpush = require('web-push');
const pool = require('../db');

webpush.setVapidDetails(
  'mailto:admin@futbolstats.com',
  process.env.VAPID_PUBLIC_KEY,
  process.env.VAPID_PRIVATE_KEY
);

async function sendToUser(userId, payload) {
  try {
    const result = await pool.query(
      'SELECT subscription FROM push_subscriptions WHERE user_id = $1',
      [userId]
    );
    for (const row of result.rows) {
      try {
        await webpush.sendNotification(row.subscription, JSON.stringify(payload));
      } catch (err) {
        // Suscripción expirada, eliminarla
        if (err.statusCode === 410) {
          await pool.query(
            'DELETE FROM push_subscriptions WHERE user_id=$1 AND subscription=$2',
            [userId, row.subscription]
          );
        }
      }
    }
  } catch (err) {
    console.error('Error enviando push:', err.message);
  }
}

async function sendToAllFavoriteUsers(teamId, payload) {
  try {
    const result = await pool.query(
      `SELECT DISTINCT uf.user_id FROM user_favorites uf
       INNER JOIN push_subscriptions ps ON ps.user_id = uf.user_id
       WHERE uf.team_id = $1`,
      [teamId]
    );
    for (const row of result.rows) {
      await sendToUser(row.user_id, payload);
    }
  } catch (err) {
    console.error('Error enviando push masivo:', err.message);
  }
}

module.exports = { sendToUser, sendToAllFavoriteUsers };
