require('dotenv').config();
const bcrypt = require('bcryptjs');
const pool = require('./pool');

async function seed() {
  const email = 'demo@netpulse.dev';
  const hash = await bcrypt.hash('DemoPass123!', 10);

  const userRes = await pool.query(
    `INSERT INTO users (name, email, password_hash)
     VALUES ($1, $2, $3)
     ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name
     RETURNING id`,
    ['Recruiter Demo', email, hash]
  );
  const userId = userRes.rows[0].id;

  const existing = await pool.query('SELECT COUNT(*)::int AS count FROM monitors WHERE user_id = $1', [userId]);
  if (existing.rows[0].count === 0) {
    const targets = [
      ['GitHub API', 'https://api.github.com'],
      ['Portfolio Site', 'https://adwaidhknambiar.github.io/portfolio/'],
      ['SkillKwiz Live', 'https://skillkwiz-tawny.vercel.app'],
    ];
    for (const [name, url] of targets) {
      await pool.query(
        'INSERT INTO monitors (user_id, name, url, interval_seconds) VALUES ($1, $2, $3, 60)',
        [userId, name, url]
      );
    }
  }

  console.log('Seeded demo@netpulse.dev and starter monitors.');
  process.exit(0);
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
