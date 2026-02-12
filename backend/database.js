const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const bcrypt = require('bcrypt');

const dbPath = path.join(__dirname, 'database.sqlite');
const db = new sqlite3.Database(dbPath);

db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      iin TEXT PRIMARY KEY,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'citizen',
      points INTEGER DEFAULT 100,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      iin TEXT NOT NULL,
      category TEXT NOT NULL,
      location TEXT NOT NULL,
      description TEXT NOT NULL,
      photo TEXT,
      photo_before TEXT,
      photo_after TEXT,
      time_spent INTEGER,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
      status TEXT DEFAULT 'Принято',
      vip BOOLEAN DEFAULT 0,
      assigned_to TEXT,
      FOREIGN KEY (iin) REFERENCES users(iin),
      FOREIGN KEY (assigned_to) REFERENCES users(iin)
    )
  `);

  const saltRounds = 10;

  bcrypt.hash('111111', saltRounds, (err, hash) => {
    if (!err) {
      db.run(`INSERT OR IGNORE INTO users (iin, password_hash, role, points) VALUES (?, ?, ?, ?)`,
        ['111111111111', hash, 'citizen', 100]);
    }
  });
  bcrypt.hash('222222', saltRounds, (err, hash) => {
    if (!err) {
      db.run(`INSERT OR IGNORE INTO users (iin, password_hash, role, points) VALUES (?, ?, ?, ?)`,
        ['222222222222', hash, 'worker', 0]);
    }
  });
  bcrypt.hash('333333', saltRounds, (err, hash) => {
    if (!err) {
      db.run(`INSERT OR IGNORE INTO users (iin, password_hash, role, points) VALUES (?, ?, ?, ?)`,
        ['333333333333', hash, 'admin', 0]);
    }
  });
});

module.exports = db;