(function() {
  const iinInput = document.getElementById('iin');
  const passwordInput = document.getElementById('password');
  const loginForm = document.getElementById('loginForm');
  const errorDiv = document.getElementById('errorMessage');
  const togglePasswordBtn = document.getElementById('togglePasswordIcon');

  iinInput.addEventListener('input', e => e.target.value = e.target.value.replace(/\D/g, ''));
  iinInput.addEventListener('keydown', e => {
    if (!/^[0-9]$/.test(e.key) && !['Backspace','Delete','ArrowLeft','ArrowRight','Tab','Enter'].includes(e.key))
      e.preventDefault();
  });
  iinInput.addEventListener('paste', e => {
    e.preventDefault();
    const paste = (e.clipboardData || window.clipboardData).getData('text');
    e.target.value += paste.replace(/\D/g, '');
  });

  togglePasswordBtn.addEventListener('click', function() {
    passwordInput.type = passwordInput.type === 'password' ? 'text' : 'password';
    this.querySelector('i').classList.toggle('fa-eye-slash');
  });

  function showError(msg) {
    errorDiv.textContent = '⚠️ ' + msg;
    errorDiv.classList.add('show');
    setTimeout(() => errorDiv.classList.remove('show'), 4000);
  }

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const iin = iinInput.value.trim();
    const password = passwordInput.value.trim();

    if (!iin || !password) return showError('Заполните все поля');
    if (iin.length !== 12) return showError('ИИН должен быть 12 цифр');

    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ iin, password })
      });
      const data = await res.json();
      if (res.ok) {
        localStorage.setItem('token', data.token);
        localStorage.setItem('currentUserIIN', data.iin);
        localStorage.setItem('currentUserRole', data.role);
        window.location.href = 'dashboard.html';
      } else {
        showError(data.error || 'Ошибка входа');
      }
    } catch (err) {
      showError('Ошибка соединения с сервером');
    }
  });
})();