const bcrypt = require('bcryptjs');
const pool = require('./db');

async function seed() {
  try {
    const password = 'admin123';
    const hash = await bcrypt.hash(password, 10);

    await pool.query(
      `UPDATE users SET password = $1 WHERE email = 'admin@futbol.com'`,
      [hash]
    );

    console.log('✅ Password del admin actualizado correctamente');
    console.log('   Email: admin@futbol.com');
    console.log('   Password: admin123');
  } catch (err) {
    console.error('Error:', err.message);
  } finally {
    process.exit();
  }
}

seed();
