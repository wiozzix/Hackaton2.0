(function() {
  const token = localStorage.getItem('token');
  const currentIIN = localStorage.getItem('currentUserIIN');
  const currentRole = localStorage.getItem('currentUserRole');

  if (!token || !currentIIN || !currentRole) {
    window.location.href = 'index.html';
    return;
  }

  const logoutBtn = document.getElementById('logoutBtn');
  const contentDiv = document.getElementById('dashboardContent');
  const pointsSpan = document.getElementById('userPoints');
  const pointsDisplay = document.getElementById('pointsDisplay');
  const egovIinDisplay = document.getElementById('egovIinDisplay');
  const shopModal = document.getElementById('shopModal');
  const closeModal = document.querySelector('.close-modal');
  const shopPointsSpan = document.getElementById('shopPoints');

  logoutBtn.addEventListener('click', function() {
    localStorage.removeItem('token');
    localStorage.removeItem('currentUserIIN');
    localStorage.removeItem('currentUserRole');
    window.location.href = 'index.html';
  });

  async function loadUserData() {
    try {
      const res = await fetch('/api/user', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) {
        pointsSpan.textContent = data.points || 0;
        if (shopPointsSpan) shopPointsSpan.textContent = data.points || 0;
        egovIinDisplay.textContent = '•••• ' + data.iin.slice(-4);
      } else {
        localStorage.removeItem('token');
        window.location.href = 'index.html';
      }
    } catch (err) {
      console.error(err);
    }
  }

  async function loadTickets() {
    try {
      const res = await fetch('/api/tickets', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) return await res.json();
      return [];
    } catch {
      return [];
    }
  }

  async function loadWorkers() {
    try {
      const res = await fetch('/api/workers', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) return await res.json();
      return [];
    } catch {
      return [];
    }
  }

  if (currentRole === 'citizen' && pointsDisplay) {
    pointsDisplay.addEventListener('click', () => shopModal.classList.add('show'));
  }
  if (closeModal) {
    closeModal.addEventListener('click', () => shopModal.classList.remove('show'));
    window.addEventListener('click', (e) => {
      if (e.target === shopModal) shopModal.classList.remove('show');
    });
  }

  if (document.getElementById('buyPriorityBtn')) {
    document.getElementById('buyPriorityBtn').addEventListener('click', async function() {
      try {
        const res = await fetch('/api/buy-vip', {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (res.ok) {
          pointsSpan.textContent = data.points;
          if (shopPointsSpan) shopPointsSpan.textContent = data.points;
          localStorage.setItem('nextTicketVIP', 'true');
          alert('✅ VIP-статус куплен! Следующая заявка будет с приоритетом.');
          shopModal.classList.remove('show');
        } else {
          alert('❌ ' + (data.error || 'Недостаточно баллов'));
        }
      } catch {
        alert('Ошибка соединения');
      }
    });
  }

  function initMap(containerId, tickets, role, clickable = false) {
    if (!document.getElementById(containerId)) return;
    const semeyCenter = [50.411, 80.250];
    const map = L.map(containerId).setView(semeyCenter, 12);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap'
    }).addTo(map);

    tickets.forEach(t => {
      let coords = null;
      const match = t.location.match(/(\d+\.\d+),\s*(\d+\.\d+)/);
      if (match) {
        coords = [parseFloat(match[1]), parseFloat(match[2])];
      }
      if (coords) {
        let marker = L.marker(coords).addTo(map);
        marker.bindPopup(`
          <b>${t.category}</b><br>
          ${t.description.substring(0, 50)}...<br>
          Статус: ${t.status}<br>
          ${t.assigned_to ? 'Исполнитель: ' + t.assigned_to.slice(-4) : ''}
        `);
      }
    });

    if (clickable) {
      let marker;
      map.on('click', async function(e) {
        const { lat, lng } = e.latlng;
        if (marker) map.removeLayer(marker);
        marker = L.marker([lat, lng]).addTo(map);
        const locationInput = document.getElementById('ticketLocation');
        if (locationInput) {
          locationInput.value = `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
          try {
            const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&accept-language=ru`);
            const data = await res.json();
            if (data.display_name) locationInput.value = data.display_name;
          } catch {}
        }
      });
    }
  }

  async function renderDashboard() {
    await loadUserData();
    const tickets = await loadTickets();

    if (currentRole === 'citizen') {
      renderCitizenDashboard(tickets);
    } else if (currentRole === 'worker') {
      renderWorkerDashboard(tickets);
    } else if (currentRole === 'admin') {
      const workers = await loadWorkers();
      renderAdminDashboard(tickets, workers);
    }
  }

  // ========== ЖИТЕЛЬ ==========
  function renderCitizenDashboard(tickets) {
    const activeTickets = tickets.filter(t => t.status !== 'Подтверждено' && t.status !== 'Выполнено');
    const completedTickets = tickets.filter(t => t.status === 'Подтверждено' || t.status === 'Выполнено');

    let html = `
      <div class="module-card">
        <div class="module-title"><i class="fas fa-hand-paper"></i> Подача заявки</div>
        <div class="ticket-form">
          <div class="form-group">
            <label>Категория</label>
            <select id="ticketCategorySelect" class="form-control">
              <option value="">-- Выберите категорию --</option>
              <option value="💡 Освещение">💡 Освещение</option>
              <option value="🗑️ Мусор">🗑️ Мусор</option>
              <option value="🕳️ Дорожная яма">🕳️ Дорожная яма</option>
              <option value="💧 Вода">💧 Вода</option>
              <option value="🔥 Отопление">🔥 Отопление</option>
              <option value="other">✏️ Другое...</option>
            </select>
            <input type="text" id="ticketCategoryOther" class="form-control" style="margin-top:0.8rem; display:none;" placeholder="Введите категорию">
          </div>
          <div class="form-group">
            <label>Геолокация</label>
            <div style="display:flex; gap:0.5rem;">
              <input type="text" id="ticketLocation" class="form-control" placeholder="Адрес или координаты">
              <button id="detectLocationBtn" class="photo-btn"><i class="fas fa-location-dot"></i></button>
            </div>
          </div>
          <div class="form-group" style="grid-column: span 2;">
            <label>Отметьте проблему на карте</label>
            <div id="citizenMap" style="height: 300px; border-radius: 32px;"></div>
          </div>
          <div class="form-group" style="grid-column: span 2;">
            <label>Описание проблемы</label>
            <textarea id="ticketDesc" class="form-control" rows="3" placeholder="Опишите проблему..."></textarea>
          </div>
          <div class="form-group" style="grid-column: span 2;">
            <label>Фотофиксация</label>
            <div class="photo-upload">
              <input type="file" id="ticketPhotoInput" accept="image/*" style="display:none;">
              <button id="uploadPhotoBtn" class="photo-btn"><i class="fas fa-camera"></i> Добавить фото</button>
              <span id="photoName">Файл не выбран</span>
            </div>
            <img id="photoPreview" class="ticket-photo" style="display:none; max-width:200px; margin-top:1rem;">
          </div>
          <div style="grid-column: span 2;">
            <button id="submitTicketBtn" class="login-btn"><i class="fas fa-paper-plane"></i> Отправить заявку</button>
          </div>
        </div>
      </div>
      <div class="module-card">
        <div class="module-title"><i class="fas fa-clipboard-list"></i> Активные заявки</div>
        <div id="activeTicketsList">${renderCitizenTickets(activeTickets)}</div>
      </div>
      <div class="module-card">
        <div class="module-title"><i class="fas fa-check-circle"></i> Решенные заявки</div>
        <div id="completedTicketsList">${renderCitizenTickets(completedTickets, true)}</div>
      </div>
    `;
    contentDiv.innerHTML = html;
    initMap('citizenMap', tickets, 'citizen', true);
    attachCitizenEvents();
  }

  function renderCitizenTickets(tickets, showAccept = false) {
    if (!tickets.length) return '<p style="color:#1a4a1a; text-align:center; font-weight:600;">Нет заявок.</p>';
    tickets.sort((a,b) => (a.vip === b.vip ? 0 : a.vip ? -1 : 1));
    return tickets.map(t => `
      <div class="ticket-item ${t.vip ? 'vip' : ''}">
        <div class="ticket-header" style="display:flex; justify-content:space-between; align-items:center;">
          <span class="ticket-category"><i class="fas fa-tag"></i> ${t.category}</span>
          <span class="ticket-status">${t.status}</span>
        </div>
        ${t.vip ? '<span class="vip-badge"><i class="fas fa-crown"></i> VIP приоритет</span>' : ''}
        <div class="ticket-meta" style="margin:0.8rem 0;">
          <span><i class="fas fa-map-pin"></i> ${t.location}</span>
          <span style="margin-left:1rem;"><i class="fas fa-calendar"></i> ${new Date(t.timestamp).toLocaleString('ru-RU')}</span>
        </div>
        <div class="ticket-desc" style="margin-bottom:0.8rem;">${t.description}</div>
        ${t.photo ? `<img src="${t.photo}" style="max-width:200px; border-radius:16px; margin-top:0.5rem;">` : ''}
        ${t.photo_before ? `<div style="margin-top:0.8rem;"><strong>Фото до:</strong> <img src="${t.photo_before}" style="max-width:100px; border-radius:12px;"></div>` : ''}
        ${t.photo_after ? `<div><strong>Фото после:</strong> <img src="${t.photo_after}" style="max-width:100px; border-radius:12px;"></div>` : ''}
        ${t.status === 'Выполнено' && showAccept ? `
          <div style="margin-top:1.5rem; display:flex; gap:1rem;">
            <button class="photo-btn accept-btn" data-id="${t.id}" style="background:#2e7d32;">✅ Подтвердить</button>
            <button class="photo-btn rework-btn" data-id="${t.id}" style="background:#e68a2e;">🔄 Доработка</button>
          </div>
        ` : ''}
      </div>
    `).join('');
  }

  function attachCitizenEvents() {
    const catSelect = document.getElementById('ticketCategorySelect');
    const catOther = document.getElementById('ticketCategoryOther');
    catSelect.addEventListener('change', function() {
      catOther.style.display = this.value === 'other' ? 'block' : 'none';
    });

    document.getElementById('detectLocationBtn').addEventListener('click', function() {
      document.getElementById('ticketLocation').value = '50.411, 80.250 (Семей)';
    });

    const photoInput = document.getElementById('ticketPhotoInput');
    const uploadBtn = document.getElementById('uploadPhotoBtn');
    const photoName = document.getElementById('photoName');
    const photoPreview = document.getElementById('photoPreview');
    uploadBtn.addEventListener('click', () => photoInput.click());
    photoInput.addEventListener('change', function(e) {
      const file = e.target.files[0];
      if (file) {
        photoName.textContent = file.name;
        const reader = new FileReader();
        reader.onload = e => {
          photoPreview.src = e.target.result;
          photoPreview.style.display = 'block';
        };
        reader.readAsDataURL(file);
      }
    });

    document.getElementById('submitTicketBtn').addEventListener('click', async function() {
      let category = catSelect.value;
      if (category === 'other') {
        category = catOther.value.trim();
        if (!category) return alert('Введите категорию!');
      } else if (!category) return alert('Выберите категорию!');
      const location = document.getElementById('ticketLocation').value.trim() || 'Не указано';
      const desc = document.getElementById('ticketDesc').value.trim();
      if (!desc) return alert('Опишите проблему!');
      const vip = localStorage.getItem('nextTicketVIP') === 'true';
      localStorage.removeItem('nextTicketVIP');
      let photo = null;
      if (photoPreview.src) photo = photoPreview.src;

      try {
        const res = await fetch('/api/tickets', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({ category, location, description: desc, photo, vip })
        });
        if (res.ok) {
          alert('✅ Заявка отправлена! +15 баллов.');
          await loadUserData();
          const newTickets = await loadTickets();
          renderCitizenDashboard(newTickets);
        } else {
          const data = await res.json();
          alert('Ошибка: ' + data.error);
        }
      } catch {
        alert('Ошибка соединения');
      }
    });

    document.querySelectorAll('.accept-btn').forEach(btn => {
      btn.addEventListener('click', async function() {
        const id = this.dataset.id;
        try {
          const res = await fetch(`/api/tickets/${id}`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ status: 'Подтверждено' })
          });
          if (res.ok) {
            alert('✅ Вы подтвердили выполнение. +10 баллов.');
            await loadUserData();
            const newTickets = await loadTickets();
            renderCitizenDashboard(newTickets);
          }
        } catch {}
      });
    });
    document.querySelectorAll('.rework-btn').forEach(btn => {
      btn.addEventListener('click', async function() {
        const id = this.dataset.id;
        try {
          const res = await fetch(`/api/tickets/${id}`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ status: 'На доработке' })
          });
          if (res.ok) {
            alert('🔄 Заявка отправлена на доработку.');
            const newTickets = await loadTickets();
            renderCitizenDashboard(newTickets);
          }
        } catch {}
      });
    });
  }

  // ========== СОТРУДНИК ==========
  function renderWorkerDashboard(tickets) {
    const activeTasks = tickets.filter(t => t.status !== 'Выполнено' && t.status !== 'Подтверждено');
    const completedTasks = tickets.filter(t => t.status === 'Выполнено' || t.status === 'Подтверждено');

    let html = `
      <div class="module-card">
        <div class="module-title"><i class="fas fa-map-marked-alt"></i> Карта назначенных задач</div>
        <div id="workerMap" style="height: 350px; border-radius: 32px; margin-bottom: 1rem;"></div>
      </div>
      <div class="module-card">
        <div class="module-title"><i class="fas fa-briefcase"></i> Активные задачи</div>
        <div id="workerTaskList" class="task-list">
          ${renderWorkerTasks(activeTasks)}
        </div>
      </div>
      <div class="module-card">
        <div class="module-title"><i class="fas fa-check-circle"></i> Решенные заявки</div>
        <div id="workerCompletedList">
          ${renderWorkerCompleted(completedTasks)}
        </div>
      </div>
    `;
    contentDiv.innerHTML = html;
    initMap('workerMap', tickets, 'worker', false);
    attachWorkerEvents();
  }

  function renderWorkerTasks(tasks) {
    if (!tasks.length) return '<p style="color:#1a4a1a; font-weight:600;">Нет активных задач.</p>';
    return tasks.map(t => `
      <div class="task-card ${t.vip ? 'high-priority' : 'medium-priority'}">
        <div class="task-title">${t.category}</div>
        <div class="task-meta" style="display:flex; justify-content:space-between; margin:0.5rem 0;">
          <span><i class="fas fa-map-pin"></i> ${t.location}</span>
          <span style="font-weight:700;">Приоритет: ${t.vip ? 'Высокий' : 'Средний'}</span>
        </div>
        <div style="margin-bottom:1rem; color:#0a2a1a;">${t.description}</div>
        ${t.photo ? `<div style="margin-bottom:0.8rem;"><strong>Фото жителя:</strong><br><img src="${t.photo}" style="max-width:150px; border-radius:16px;"></div>` : ''}
        <div class="report-photos" style="display:flex; gap:1rem; margin-bottom:1rem;">
          <div class="report-photo-box" id="photoBeforeBox-${t.id}" style="flex:1;">
            ${t.photo_before ? `<img src="${t.photo_before}" style="max-width:100%; border-radius:12px;">` : '<i class="fas fa-image"></i> Фото До'}
          </div>
          <div class="report-photo-box" id="photoAfterBox-${t.id}" style="flex:1;">
            ${t.photo_after ? `<img src="${t.photo_after}" style="max-width:100%; border-radius:12px;">` : '<i class="fas fa-image"></i> Фото После'}
          </div>
        </div>
        <div style="display:flex; gap:0.8rem; margin-top:1rem;">
          <input type="file" id="uploadBefore-${t.id}" accept="image/*" style="display:none;">
          <button class="photo-btn upload-before-btn" data-id="${t.id}" style="flex:1;"><i class="fas fa-upload"></i> Загрузить До</button>
          <input type="file" id="uploadAfter-${t.id}" accept="image/*" style="display:none;">
          <button class="photo-btn upload-after-btn" data-id="${t.id}" style="flex:1;"><i class="fas fa-upload"></i> Загрузить После</button>
        </div>
        <div style="margin-top:1.2rem;">
          <button class="photo-btn complete-btn" data-id="${t.id}" style="width:100%; background:#2e7d32;">✅ Выполнено</button>
        </div>
      </div>
    `).join('');
  }

  function renderWorkerCompleted(tasks) {
    if (!tasks.length) return '<p style="color:#1a4a1a; font-weight:600;">Нет решенных заявок.</p>';
    return tasks.map(t => `
      <div class="ticket-item">
        <div class="ticket-header" style="display:flex; justify-content:space-between;">
          <span class="ticket-category">${t.category}</span>
          <span class="ticket-status">${t.status}</span>
        </div>
        <div class="ticket-meta" style="margin:0.8rem 0;">
          <span><i class="fas fa-map-pin"></i> ${t.location}</span>
          <span style="margin-left:1rem;"><i class="fas fa-calendar"></i> ${new Date(t.timestamp).toLocaleString('ru-RU')}</span>
        </div>
        <div class="ticket-desc">${t.description}</div>
        ${t.photo ? `<div><strong>Фото жителя:</strong> <img src="${t.photo}" style="max-width:100px; border-radius:12px;"></div>` : ''}
        ${t.photo_before ? `<div><strong>Фото до:</strong> <img src="${t.photo_before}" style="max-width:100px; border-radius:12px;"></div>` : ''}
        ${t.photo_after ? `<div><strong>Фото после:</strong> <img src="${t.photo_after}" style="max-width:100px; border-radius:12px;"></div>` : ''}
      </div>
    `).join('');
  }

  function attachWorkerEvents() {
    document.querySelectorAll('.upload-before-btn').forEach(btn => {
      const id = btn.dataset.id;
      const fileInput = document.getElementById(`uploadBefore-${id}`);
      btn.addEventListener('click', () => fileInput.click());
      fileInput.addEventListener('change', async function(e) {
        const file = e.target.files[0];
        if (file) {
          const reader = new FileReader();
          reader.onload = async (ev) => {
            try {
              await fetch(`/api/tickets/${id}`, {
                method: 'PUT',
                headers: {
                  'Content-Type': 'application/json',
                  'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ photo_before: ev.target.result })
              });
              document.getElementById(`photoBeforeBox-${id}`).innerHTML = `<img src="${ev.target.result}" style="max-width:100%; border-radius:12px;">`;
            } catch {}
          };
          reader.readAsDataURL(file);
        }
      });
    });

    document.querySelectorAll('.upload-after-btn').forEach(btn => {
      const id = btn.dataset.id;
      const fileInput = document.getElementById(`uploadAfter-${id}`);
      btn.addEventListener('click', () => fileInput.click());
      fileInput.addEventListener('change', async function(e) {
        const file = e.target.files[0];
        if (file) {
          const reader = new FileReader();
          reader.onload = async (ev) => {
            try {
              await fetch(`/api/tickets/${id}`, {
                method: 'PUT',
                headers: {
                  'Content-Type': 'application/json',
                  'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ photo_after: ev.target.result })
              });
              document.getElementById(`photoAfterBox-${id}`).innerHTML = `<img src="${ev.target.result}" style="max-width:100%; border-radius:12px;">`;
            } catch {}
          };
          reader.readAsDataURL(file);
        }
      });
    });

    document.querySelectorAll('.complete-btn').forEach(btn => {
      btn.removeEventListener('click', null);
      btn.addEventListener('click', async function(e) {
        e.preventDefault();
        const id = this.dataset.id;
        try {
          const res = await fetch(`/api/tickets/${id}`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ status: 'Выполнено' })
          });
          const data = await res.json();
          if (res.ok) {
            alert('✅ Задача выполнена!');
            const newTickets = await loadTickets();
            renderWorkerDashboard(newTickets);
          } else {
            alert('Ошибка: ' + (data.error || 'Не удалось обновить статус'));
          }
        } catch (err) {
          alert('Ошибка соединения с сервером');
        }
      });
    });
  }

  // ========== АДМИНИСТРАТОР ==========
  async function renderAdminDashboard(tickets, workers) {
    const total = tickets.length;
    const avgTime = tickets.filter(t => t.time_spent).reduce((acc, t) => acc + t.time_spent, 0) / (tickets.filter(t => t.time_spent).length || 1);
    const completed = tickets.filter(t => t.status === 'Выполнено' || t.status === 'Подтверждено').length;
    const completionRate = total ? ((completed / total) * 100).toFixed(1) : 0;
    const activeTickets = tickets.filter(t => t.status !== 'Выполнено' && t.status !== 'Подтверждено');
    const completedTickets = tickets.filter(t => t.status === 'Выполнено' || t.status === 'Подтверждено');

    let html = `
      <div class="module-card">
        <div class="module-title"><i class="fas fa-chart-pie"></i> Аналитика</div>
        <div class="stats-grid" style="display:grid; grid-template-columns:repeat(4,1fr); gap:1.5rem;">
          <div class="stat-card" style="background:#e8f5e9; padding:1.2rem; border-radius:24px; text-align:center;">
            <div style="font-size:2.2rem; font-weight:800; color:#0a4a1a;">${total}</div>
            <div style="font-weight:600; color:#1a4a1a;">Всего заявок</div>
          </div>
          <div class="stat-card" style="background:#e8f5e9; padding:1.2rem; border-radius:24px; text-align:center;">
            <div style="font-size:2.2rem; font-weight:800; color:#0a4a1a;">${avgTime.toFixed(1)} мин</div>
            <div style="font-weight:600; color:#1a4a1a;">Среднее время</div>
          </div>
          <div class="stat-card" style="background:#e8f5e9; padding:1.2rem; border-radius:24px; text-align:center;">
            <div style="font-size:2.2rem; font-weight:800; color:#0a4a1a;">${completionRate}%</div>
            <div style="font-weight:600; color:#1a4a1a;">Выполнено</div>
          </div>
          <div class="stat-card" style="background:#e8f5e9; padding:1.2rem; border-radius:24px; text-align:center;">
            <div style="font-size:2.2rem; font-weight:800; color:#0a4a1a;">${workers.length}</div>
            <div style="font-weight:600; color:#1a4a1a;">Сотрудников</div>
          </div>
        </div>
      </div>
      <div class="module-card">
        <div class="module-title"><i class="fas fa-map-marked-alt"></i> Карта горячих точек</div>
        <div id="adminMap" style="height: 400px; border-radius: 32px;"></div>
      </div>
      <div class="module-card">
        <div class="module-title"><i class="fas fa-tasks"></i> Активные заявки</div>
        <table class="dispatch-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Адрес</th>
              <th>Категория</th>
              <th>Заявитель</th>
              <th>Фото</th>
              <th>Назначить</th>
              <th>Статус</th>
            </tr>
          </thead>
          <tbody>
            ${activeTickets.map(t => `
              <tr>
                <td>#${t.id}</td>
                <td>${t.location}</td>
                <td>${t.category}</td>
                <td>${t.iin.slice(0,4)}...${t.iin.slice(-4)}</td>
                <td>${t.photo ? `<img src="${t.photo}" style="max-width:50px; border-radius:8px;">` : '—'}</td>
                <td>
                  <select class="form-control assign-select" data-id="${t.id}" style="padding:0.3rem; background:white;">
                    <option value="">— не назначен —</option>
                    ${workers.map(w => `<option value="${w.iin}" ${t.assigned_to === w.iin ? 'selected' : ''}>${w.iin.slice(0,4)}...${w.iin.slice(-4)}</option>`).join('')}
                  </select>
                </td>
                <td style="font-weight:600;">${t.status}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      <div class="module-card">
        <div class="module-title" style="display: flex; justify-content: space-between; align-items: center;">
          <span><i class="fas fa-check-circle"></i> Решенные заявки</span>
          ${completedTickets.length > 0 ? `
            <button id="clearCompletedBtn" class="photo-btn" style="background: #b33f3f; margin-left: 1rem; padding: 0.5rem 1.2rem; font-size: 0.9rem;">
              <i class="fas fa-trash-alt"></i> Очистить все
            </button>
          ` : ''}
        </div>
        <table class="dispatch-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Адрес</th>
              <th>Категория</th>
              <th>Фото жителя</th>
              <th>Фото до</th>
              <th>Фото после</th>
              <th>Время</th>
            </tr>
          </thead>
          <tbody>
            ${completedTickets.map(t => `
              <tr>
                <td>#${t.id}</td>
                <td>${t.location}</td>
                <td>${t.category}</td>
                <td>${t.photo ? `<img src="${t.photo}" style="max-width:50px; border-radius:8px;">` : '—'}</td>
                <td>${t.photo_before ? `<img src="${t.photo_before}" style="max-width:50px; border-radius:8px;">` : '—'}</td>
                <td>${t.photo_after ? `<img src="${t.photo_after}" style="max-width:50px; border-radius:8px;">` : '—'}</td>
                <td>${t.time_spent || '—'} мин</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
    contentDiv.innerHTML = html;
    initMap('adminMap', tickets, 'admin', false);
    attachAdminEvents();
  }

  function attachAdminEvents() {
    document.querySelectorAll('.assign-select').forEach(select => {
      select.addEventListener('change', async function() {
        const ticketId = this.dataset.id;
        const assignedTo = this.value || null;
        try {
          await fetch(`/api/tickets/${ticketId}`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ 
              assigned_to: assignedTo, 
              status: assignedTo ? 'Назначен исполнитель' : 'Принято' 
            })
          });
          alert('✅ Заявка назначена!');
          const newTickets = await loadTickets();
          const workers = await loadWorkers();
          renderAdminDashboard(newTickets, workers);
        } catch {}
      });
    });

    const clearBtn = document.getElementById('clearCompletedBtn');
    if (clearBtn) {
      clearBtn.addEventListener('click', async function() {
        if (!confirm('⚠️ Вы уверены, что хотите безвозвратно удалить все решенные заявки?')) {
          return;
        }
        try {
          const res = await fetch('/api/tickets/completed', {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
          });
          const data = await res.json();
          if (res.ok) {
            alert(`✅ Удалено заявок: ${data.deleted}`);
            const newTickets = await loadTickets();
            const workers = await loadWorkers();
            renderAdminDashboard(newTickets, workers);
          } else {
            alert('❌ Ошибка: ' + (data.error || 'Не удалось удалить'));
          }
        } catch (err) {
          alert('Ошибка соединения с сервером');
        }
      });
    }
  }

  renderDashboard();
})();