require('dotenv').config();
const bcrypt = require('bcryptjs');
const db = require('./config/db');

async function seed() {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [existing] = await connection.execute('SELECT id FROM users WHERE email=?', ['admin@school.com']);
    if (!existing.length) {
      const hash = await bcrypt.hash('Admin@123', 10);
      await connection.execute('INSERT INTO users (name,email,password,role) VALUES (?, ?, ?, ?)', ['System Administrator', 'admin@school.com', hash, 'admin']);

      const [c1] = await connection.execute("INSERT IGNORE INTO classes (name,section,academic_year) VALUES ('Grade 10','A','2026')");
      const [c2] = await connection.execute("INSERT IGNORE INTO classes (name,section,academic_year) VALUES ('Grade 11','A','2026')");
      await connection.execute("INSERT IGNORE INTO subjects (name,code) VALUES ('Mathematics','MATH'),('English','ENG'),('Science','SCI')");
    }
    await connection.commit();
    console.log('Seed completed. Login: admin@school.com / Admin@123');
  } catch (error) {
    await connection.rollback();
    console.error(error);
    process.exitCode = 1;
  } finally {
    connection.release();
    await db.end();
  }
}

seed();
