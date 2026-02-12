(function() {
  const iinInput = document.getElementById('iin');
  const passwordInput = document.getElementById('password');
  const confirmInput = document.getElementById('confirmPassword');
  const registerForm = document.getElementById('registerForm');
  const errorDiv = document.getElementById('errorMessage');
  const togglePasswordBtn = document.getElementById('togglePasswordIcon');
  const toggleConfirmBtn = document.getElementById('toggleConfirmIcon');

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
  toggleConfirmBtn.addEventListener('click', function() {
    confirmInput.type = confirmInput.type === 'password' ? 'text' : 'password';
    this.querySelector('i').classList.toggle('fa-eye-slash');
  });

  function showError(msg) {
    errorDiv.textContent = '⚠️ ' + msg;
    errorDiv.classList.add('show');
    setTimeout(() => errorDiv.classList.remove('show'), 4000);
  }

  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const iin = iinInput.value.trim();
    const password = passwordInput.value.trim();
    const confirm = confirmInput.value.trim();

    if (!iin || !password || !confirm) return showError('Заполните все поля');
    if (iin.length !== 12 || !/^\d+$/.test(iin)) return showError('ИИН — 12 цифр');
    if (password.length < 6) return showError('Пароль минимум 6 символов');
    if (password !== confirm) return showError('Пароли не совпадают');

    try {
      const res = await fetch('/api/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ iin, password })
      });
      const data = await res.json();
      if (res.ok) {
        alert('Регистрация успешна! Теперь войдите.');
        window.location.href = 'index.html';
      } else {
        showError(data.error || 'Ошибка регистрации');
      }
    } catch (err) {
      showError('Ошибка соединения с сервером');
    }
  });
})();