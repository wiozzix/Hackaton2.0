require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const path = require('path');
const db = require('./database');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'supersecretkey123';

app.use(express.static(path.join(__dirname, '../frontend')));
app.use(cors());
app.use(bodyParser.json({ limit: '10mb' }));
app.use(bodyParser.urlencoded({ extended: true }));

function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Требуется авторизация' });
  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: 'Недействительный токен' });
    req.user = user;
    next();
  });
}

app.post('/api/register', async (req, res) => {
  const { iin, password } = req.body;
  if (!iin || !password) return res.status(400).json({ error: 'ИИН и пароль обязательны' });
  if (iin.length !== 12 || !/^\d+$/.test(iin)) return res.status(400).json({ error: 'ИИН должен быть 12 цифр' });
  if (password.length < 6) return res.status(400).json({ error: 'Пароль минимум 6 символов' });

  db.get('SELECT iin FROM users WHERE iin = ?', [iin], async (err, row) => {
    if (err) return res.status(500).json({ error: 'Ошибка БД' });
    if (row) return res.status(400).json({ error: 'Пользователь уже существует' });

    const hash = await bcrypt.hash(password, 10);
    db.run('INSERT INTO users (iin, password_hash, role, points) VALUES (?, ?, ?, ?)',
      [iin, hash, 'citizen', 100],
      function(err) {
        if (err) return res.status(500).json({ error: 'Ошибка регистрации' });
        res.json({ success: true, message: 'Регистрация успешна' });
      }
    );
  });
});

app.post('/api/login', (req, res) => {
  const { iin, password } = req.body;
  if (!iin || !password) return res.status(400).json({ error: 'ИИН и пароль обязательны' });

  db.get('SELECT * FROM users WHERE iin = ?', [iin], async (err, user) => {
    if (err) return res.status(500).json({ error: 'Ошибка БД' });
    if (!user) return res.status(401).json({ error: 'Неверный ИИН или пароль' });

    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) return res.status(401).json({ error: 'Неверный ИИН или пароль' });

    const token = jwt.sign({ iin: user.iin, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ success: true, token, iin: user.iin, role: user.role, points: user.points });
  });
});

app.get('/api/user', authenticateToken, (req, res) => {
  db.get('SELECT iin, role, points FROM users WHERE iin = ?', [req.user.iin], (err, row) => {
    if (err) return res.status(500).json({ error: 'Ошибка БД' });
    if (!row) return res.status(404).json({ error: 'Пользователь не найден' });
    res.json(row);
  });
});

app.get('/api/tickets', authenticateToken, (req, res) => {
  const { iin, role } = req.user;
  let query, params;
  if (role === 'citizen') {
    query = 'SELECT * FROM tickets WHERE iin = ? ORDER BY vip DESC, timestamp DESC';
    params = [iin];
  } else if (role === 'worker') {
    query = 'SELECT * FROM tickets WHERE assigned_to = ? ORDER BY timestamp DESC';
    params = [iin];
  } else {
    query = 'SELECT * FROM tickets ORDER BY timestamp DESC';
    params = [];
  }
  db.all(query, params, (err, rows) => {
    if (err) return res.status(500).json({ error: 'Ошибка БД' });
    res.json(rows);
  });
});

app.post('/api/tickets', authenticateToken, (req, res) => {
  if (req.user.role !== 'citizen') return res.status(403).json({ error: 'Только жители могут создавать заявки' });
  const { category, location, description, photo, vip } = req.body;
  if (!category || !description) return res.status(400).json({ error: 'Категория и описание обязательны' });

  db.run(
    `INSERT INTO tickets (iin, category, location, description, photo, vip, timestamp, status)
     VALUES (?, ?, ?, ?, ?, ?, datetime('now'), 'Принято')`,
    [req.user.iin, category, location || 'Не указано', description, photo || null, vip ? 1 : 0],
    function(err) {
      if (err) return res.status(500).json({ error: 'Ошибка создания заявки' });
      db.run('UPDATE users SET points = points + 15 WHERE iin = ?', [req.user.iin]);
      res.json({ success: true, ticketId: this.lastID });
    }
  );
});

app.put('/api/tickets/:id', authenticateToken, (req, res) => {
  const { id } = req.params;
  const { status, photo_before, photo_after, time_spent, assigned_to } = req.body;

  let fields = [];
  let params = [];

  if (status !== undefined) fields.push('status = ?') && params.push(status);
  if (photo_before !== undefined) fields.push('photo_before = ?') && params.push(photo_before);
  if (photo_after !== undefined) fields.push('photo_after = ?') && params.push(photo_after);
  if (time_spent !== undefined) fields.push('time_spent = ?') && params.push(time_spent);
  if (assigned_to !== undefined) fields.push('assigned_to = ?') && params.push(assigned_to);

  if (fields.length === 0) return res.status(400).json({ error: 'Нет полей для обновления' });

  params.push(id);
  const query = `UPDATE tickets SET ${fields.join(', ')} WHERE id = ?`;

  db.run(query, params, function(err) {
    if (err) {
      console.error('Ошибка БД:', err);
      return res.status(500).json({ error: 'Ошибка обновления' });
    }
    if (this.changes === 0) {
      return res.status(404).json({ error: 'Заявка не найдена' });
    }
    res.json({ success: true });
  });
});

app.post('/api/buy-vip', authenticateToken, (req, res) => {
  if (req.user.role !== 'citizen') return res.status(403).json({ error: 'Только для жителей' });
  db.get('SELECT points FROM users WHERE iin = ?', [req.user.iin], (err, user) => {
    if (err) return res.status(500).json({ error: 'Ошибка БД' });
    if (!user) return res.status(404).json({ error: 'Пользователь не найден' });
    if (user.points < 50) return res.status(400).json({ error: 'Недостаточно баллов' });

    db.run('UPDATE users SET points = points - 50 WHERE iin = ?', [req.user.iin], function(err) {
      if (err) return res.status(500).json({ error: 'Ошибка обновления' });
      res.json({ success: true, points: user.points - 50 });
    });
  });
});

app.get('/api/workers', authenticateToken, (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Доступ только администратору' });
  db.all('SELECT iin FROM users WHERE role = ?', ['worker'], (err, rows) => {
    if (err) return res.status(500).json({ error: 'Ошибка БД' });
    res.json(rows);
  });
});

function ensureTestTicket() {
  db.get(`SELECT id FROM tickets WHERE assigned_to = ?`, ['222222222222'], (err, row) => {
    if (err) {
      console.error('Ошибка при проверке тестовой заявки:', err);
      return;
    }
    if (!row) {
      db.run(
        `INSERT INTO tickets (iin, category, location, description, status, assigned_to, timestamp)
         VALUES (?, ?, ?, ?, ?, ?, datetime('now'))`,
        ['111111111111', '💡 Освещение', 'ул. Абая, 15 (тест)', 'Не горит фонарь', 'Назначен исполнитель', '222222222222'],
        function(err) {
          if (err) console.error('Ошибка создания тестовой заявки:', err);
          else console.log('✅ Тестовая заявка создана, ID:', this.lastID);
        }
      );
    }
  });
}

app.delete('/api/tickets/completed', authenticateToken, (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Доступ только администратору' });
  }
  db.run(
    `DELETE FROM tickets WHERE status = 'Выполнено' OR status = 'Подтверждено'`,
    function(err) {
      if (err) {
        console.error('Ошибка при удалении решенных заявок:', err);
        return res.status(500).json({ error: 'Ошибка удаления' });
      }
      res.json({ success: true, deleted: this.changes });
    }
  );
});

app.listen(PORT, () => {
  console.log(`🚀 Сервер запущен на http://localhost:${PORT}`);
  ensureTestTicket();
});