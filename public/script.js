const API_URL = '';

const body = document.body;
const loginModal = document.getElementById('loginModal');
const uploadModal = document.getElementById('uploadModal');
const teamModal = document.getElementById('teamModal');
const loginForm = document.getElementById('loginForm');
const registerForm = document.getElementById('registerForm');
const recoveryBox = document.getElementById('recoveryBox');
const authTabsBox = document.getElementById('authTabsBox');
const loginError = document.getElementById('loginError');
const openLoginBtn = document.getElementById('openLoginModal');
const logoutBtn = document.getElementById('logoutBtn');
const loggedUserLabel = document.getElementById('loggedUserLabel');
const themeToggleBtn = document.getElementById('themeToggleBtn');
const mobileMenuToggle = document.getElementById('mobileMenuToggle');
const navMenu = document.getElementById('navMenu');

let featuredVideoId = null;

// ============================================================================
// 0. MENU MOBILE RETRÁTIL E MODO ESCURO (DARK MODE)
// ============================================================================
function fecharMenuMobile() {
  if (!navMenu || !mobileMenuToggle) return;
  navMenu.classList.remove('open');
  mobileMenuToggle.textContent = '☰';
  mobileMenuToggle.setAttribute('aria-expanded', 'false');
}

if (mobileMenuToggle && navMenu) {
  mobileMenuToggle.addEventListener('click', () => {
    const aberto = navMenu.classList.toggle('open');
    mobileMenuToggle.textContent = aberto ? '✕' : '☰';
    mobileMenuToggle.setAttribute('aria-expanded', String(aberto));
  });

  navMenu.querySelectorAll('a, button').forEach(el => {
    if (el.id !== 'themeToggleBtn') {
      el.addEventListener('click', fecharMenuMobile);
    }
  });
}

function aplicarTema(tema) {
  if (tema === 'dark') {
    body.classList.add('dark-mode');
    themeToggleBtn.textContent = '☀️';
    themeToggleBtn.title = 'Mudar para Modo Claro';
  } else {
    body.classList.remove('dark-mode');
    themeToggleBtn.textContent = '🌙';
    themeToggleBtn.title = 'Mudar para Modo Escuro';
  }
}

const temaSalvo = localStorage.getItem('petSaudeTheme') || 'light';
aplicarTema(temaSalvo);

themeToggleBtn.addEventListener('click', () => {
  const proximoTema = body.classList.contains('dark-mode') ? 'light' : 'dark';
  localStorage.setItem('petSaudeTheme', proximoTema);
  aplicarTema(proximoTema);
});

// ============================================================================
// MÁSCARAS DE ENTRADA NO CADASTRO (CPF E TELEFONE/WHATSAPP)
// ============================================================================
function mascaraCPF(valor) {
  return valor
    .replace(/\D/g, '')
    .slice(0, 11)
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2');
}

function mascaraTelefone(valor) {
  const nums = valor.replace(/\D/g, '').slice(0, 11);
  if (nums.length <= 10) {
    return nums
      .replace(/(\d{2})(\d)/, '($1) $2')
      .replace(/(\d{4})(\d)/, '$1-$2');
  }
  return nums
    .replace(/(\d{2})(\d)/, '($1) $2')
    .replace(/(\d{5})(\d)/, '$1-$2');
}

const regCpfInput = document.getElementById('regCpf');
const regPhoneInput = document.getElementById('regPhone');

regCpfInput.addEventListener('input', (e) => {
  e.target.value = mascaraCPF(e.target.value);
});

regPhoneInput.addEventListener('input', (e) => {
  e.target.value = mascaraTelefone(e.target.value);
});

function getToken() {
  return localStorage.getItem('petSaudeToken');
}

function getUserData() {
  try {
    return JSON.parse(localStorage.getItem('petSaudeUserObj'));
  } catch {
    return null;
  }
}

function resolverUrlVideo(url) {
  if (!url) return '';
  return url.startsWith('http') ? url : `${API_URL}${url}`;
}

// ============================================================================
// 1. CONTROLE DE NÍVEIS DE ACESSO (Visitante vs. Editor vs. Admin)
// ============================================================================
function setAuthState(usuarioObj = null) {
  body.classList.remove('guest-mode', 'member-mode', 'admin-mode');

  if (usuarioObj && getToken()) {
    body.classList.add('member-mode');
    if (usuarioObj.nivel === 'admin') {
      body.classList.add('admin-mode');
      document.getElementById('roleBannerText').innerHTML =
        '👑 <strong>Modo Administrador:</strong> Você pode gerenciar vídeos, resumos e aprovar membros da equipe.';
      atualizarContadorPendentes();
    } else {
      document.getElementById('roleBannerText').innerHTML =
        '🛠️ <strong>Modo Editor Ativo:</strong> Você pode anexar novos vídeos e editar resumos.';
    }

    openLoginBtn.style.display = 'none';
    const tagNivel = usuarioObj.nivel === 'admin' ? 'Admin' : 'Editor';
    loggedUserLabel.textContent = `👤 ${usuarioObj.nome} (${tagNivel})`;
  } else {
    body.classList.add('guest-mode');
    openLoginBtn.style.display = 'inline-flex';
    localStorage.removeItem('petSaudeToken');
    localStorage.removeItem('petSaudeUserObj');
  }

  carregarConteudos();
}

const savedUserObj = getUserData();
if (getToken() && savedUserObj) {
  setAuthState(savedUserObj);
} else {
  setAuthState(null);
}

const tabLogin = document.getElementById('tabLogin');
const tabRegister = document.getElementById('tabRegister');

function mostrarAbaLogin() {
  authTabsBox.hidden = false;
  tabLogin.classList.add('active');
  tabRegister.classList.remove('active');
  loginForm.hidden = false;
  registerForm.hidden = true;
  recoveryBox.hidden = true;
  document.getElementById('authModalTitle').textContent = 'Entrar no Painel';
}

tabLogin.addEventListener('click', mostrarAbaLogin);

tabRegister.addEventListener('click', () => {
  authTabsBox.hidden = false;
  tabRegister.classList.add('active');
  tabLogin.classList.remove('active');
  loginForm.hidden = true;
  registerForm.hidden = false;
  recoveryBox.hidden = true;
  document.getElementById('authModalTitle').textContent = 'Solicitar Acesso à Equipe';
  document.getElementById('registerFeedback').hidden = true;
  document.getElementById('registerSuccess').hidden = true;
});

// ============================================================================
// FLUXO DE RECUPERAÇÃO DE SENHA
// ============================================================================
document.getElementById('openForgotPasswordBtn').addEventListener('click', () => {
  authTabsBox.hidden = true;
  loginForm.hidden = true;
  registerForm.hidden = true;
  recoveryBox.hidden = false;
  document.getElementById('authModalTitle').textContent = 'Recuperar Senha';

  document.getElementById('recoveryError').hidden = true;
  document.getElementById('recoveryCodeNotice').hidden = true;
  document.getElementById('confirmResetForm').hidden = true;
  document.getElementById('resetConfirmError').hidden = true;
  document.getElementById('resetConfirmSuccess').hidden = true;

  const emailDigitado = document.getElementById('loginEmail').value.trim();
  if (emailDigitado) {
    document.getElementById('recoveryEmail').value = emailDigitado;
  }
});

[document.getElementById('backToLoginBtn'), document.getElementById('backToLoginBtn2')].forEach(btn => {
  btn.addEventListener('click', mostrarAbaLogin);
});

document.getElementById('requestResetForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('recoveryEmail').value.trim();
  const errEl = document.getElementById('recoveryError');
  const noticeEl = document.getElementById('recoveryCodeNotice');

  errEl.hidden = true;
  noticeEl.hidden = true;

  try {
    const res = await fetch(`${API_URL}/api/esqueci-senha`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email })
    });

    const data = await res.json();
    if (!res.ok) {
      errEl.textContent = data.erro || 'Não foi possível gerar o código.';
      errEl.hidden = false;
      return;
    }

    noticeEl.innerHTML = `${data.mensagem}<br><strong>Seu código: ${data.codigo_temporario}</strong>`;
    noticeEl.hidden = false;
    document.getElementById('recoveryCodeInput').value = data.codigo_temporario;
    document.getElementById('confirmResetForm').hidden = false;
  } catch {
    errEl.textContent = 'Erro de conexão com o servidor.';
    errEl.hidden = false;
  }
});

document.getElementById('confirmResetForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('recoveryEmail').value.trim();
  const codigo = document.getElementById('recoveryCodeInput').value.trim();
  const novaSenha = document.getElementById('newRecoveryPassword').value;
  const errEl = document.getElementById('resetConfirmError');
  const okEl = document.getElementById('resetConfirmSuccess');

  errEl.hidden = true;
  okEl.hidden = true;

  try {
    const res = await fetch(`${API_URL}/api/redefinir-senha`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, codigo, novaSenha })
    });

    const data = await res.json();
    if (!res.ok) {
      errEl.textContent = data.erro || 'Erro ao redefinir senha.';
      errEl.hidden = false;
      return;
    }

    okEl.textContent = data.mensagem;
    okEl.hidden = false;
    document.getElementById('confirmResetForm').reset();
    document.getElementById('loginEmail').value = email;
  } catch {
    errEl.textContent = 'Erro de conexão com o servidor.';
    errEl.hidden = false;
  }
});

openLoginBtn.addEventListener('click', () => {
  loginError.hidden = true;
  mostrarAbaLogin();
  loginModal.hidden = false;
});

[
  document.getElementById('closeLoginModal'),
  document.getElementById('cancelLoginModal'),
  document.getElementById('cancelRegisterModal')
].forEach(btn => {
  btn.addEventListener('click', () => (loginModal.hidden = true));
});

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('loginEmail').value.trim();
  const senha = document.getElementById('loginPassword').value;

  try {
    const res = await fetch(`${API_URL}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, senha })
    });

    const data = await res.json();
    if (!res.ok) {
      loginError.textContent = data.erro || 'Credenciais inválidas.';
      loginError.hidden = false;
      return;
    }

    localStorage.setItem('petSaudeToken', data.token);
    localStorage.setItem('petSaudeUserObj', JSON.stringify(data.usuario));
    setAuthState(data.usuario);
    loginForm.reset();
    loginModal.hidden = true;
  } catch (err) {
    loginError.textContent = 'Erro de conexão com o servidor.';
    loginError.hidden = false;
  }
});

registerForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const nome = document.getElementById('regName').value.trim();
  const email = document.getElementById('regEmail').value.trim();
  const cpf = document.getElementById('regCpf').value.trim();
  const telefone = document.getElementById('regPhone').value.trim();
  const senha = document.getElementById('regPassword').value;
  const feedbackErr = document.getElementById('registerFeedback');
  const feedbackOk = document.getElementById('registerSuccess');

  feedbackErr.hidden = true;
  feedbackOk.hidden = true;

  try {
    const res = await fetch(`${API_URL}/api/solicitar-acesso`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nome, email, cpf, telefone, senha })
    });

    const data = await res.json();
    if (!res.ok) {
      feedbackErr.textContent = data.erro || 'Não foi possível enviar a solicitação.';
      feedbackErr.hidden = false;
      return;
    }

    feedbackOk.textContent = data.mensagem;
    feedbackOk.hidden = false;
    registerForm.reset();
  } catch (err) {
    feedbackErr.textContent = 'Erro de conexão com o servidor.';
    feedbackErr.hidden = false;
  }
});

logoutBtn.addEventListener('click', () => setAuthState(null));

// ============================================================================
// 2. PAINEL DO ADMINISTRADOR
// ============================================================================
async function atualizarContadorPendentes() {
  const token = getToken();
  if (!token) return;

  try {
    const res = await fetch(`${API_URL}/api/usuarios`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!res.ok) return;
    const usuarios = await res.json();
    const pendentes = usuarios.filter(u => u.status === 'pendente').length;
    const badge = document.getElementById('pendingCountBadge');

    if (pendentes > 0) {
      badge.textContent = pendentes;
      badge.hidden = false;
    } else {
      badge.hidden = true;
    }
  } catch (err) {
    console.error(err);
  }
}

document.getElementById('openTeamModal').addEventListener('click', () => {
  teamModal.hidden = false;
  carregarEquipe();
});

[document.getElementById('closeTeamModal'), document.getElementById('closeTeamModalBtn')].forEach(btn => {
  btn.addEventListener('click', () => (teamModal.hidden = true));
});

async function carregarEquipe() {
  const container = document.getElementById('teamListContainer');
  const token = getToken();
  if (!token) return;

  try {
    const res = await fetch(`${API_URL}/api/usuarios`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const usuarios = await res.json();
    const currentUser = getUserData();

    container.innerHTML = '';
    usuarios.forEach(u => {
      const isPendente = u.status === 'pendente';
      const isSelf = currentUser && currentUser.id === u.id;
      const detalhesContato = [u.email, u.cpf ? `CPF: ${u.cpf}` : '', u.telefone ? `WhatsApp: ${u.telefone}` : '']
        .filter(Boolean)
        .join(' • ');

      const row = document.createElement('div');
      row.className = `team-member-row ${isPendente ? 'pending-row' : ''}`;
      row.innerHTML = `
        <div class="member-info">
          <strong>${u.nome} ${isSelf ? '(Você)' : ''}</strong>
          <span>${detalhesContato}</span>
          <small class="status-pill ${isPendente ? 'status-pending' : 'status-approved'}">
            ${isPendente ? '⏳ Aguardando Aprovação' : '✅ Membro Ativo'}
          </small>
        </div>
        <div class="member-controls">
          <select id="nivelSelect_${u.id}" class="role-select" ${isSelf ? 'disabled' : ''} onchange="${!isPendente ? `atualizarMembro(${u.id}, this.value, 'aprovado')` : ''}">
            <option value="editor" ${u.nivel === 'editor' ? 'selected' : ''}>Editor (Posta Vídeos)</option>
            <option value="admin" ${u.nivel === 'admin' ? 'selected' : ''}>Administrador (Total)</option>
          </select>

          ${isPendente ? `
            <button type="button" class="btn-approve" onclick="aprovarPedido(${u.id})">✓ Aceitar</button>
            <button type="button" class="btn-reject" onclick="removerMembro(${u.id}, true)">✕ Recusar</button>
          ` : (!isSelf ? `
            <button type="button" class="btn-reject" onclick="removerMembro(${u.id}, false)" title="Remover acesso">🗑️</button>
          ` : '')}
        </div>
      `;
      container.appendChild(row);
    });

    atualizarContadorPendentes();
  } catch (err) {
    container.innerHTML = '<p>Erro ao carregar lista da equipe.</p>';
  }
}

async function aprovarPedido(id) {
  const nivelEscolhido = document.getElementById(`nivelSelect_${id}`).value;
  await atualizarMembro(id, nivelEscolhido, 'aprovado');
}

async function atualizarMembro(id, nivel, status) {
  const token = getToken();
  if (!token) return;

  const res = await fetch(`${API_URL}/api/usuarios/${id}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({ nivel, status })
  });

  if (res.ok) carregarEquipe();
}

async function removerMembro(id, isPedido) {
  const token = getToken();
  const msg = isPedido ? 'Recusar esta solicitação de acesso?' : 'Remover este membro da equipe?';
  if (!token || !confirm(msg)) return;

  const res = await fetch(`${API_URL}/api/usuarios/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` }
  });

  if (res.ok) carregarEquipe();
}

// ============================================================================
// 3. CARREGAR VÍDEOS DO BANCO TURSO / CLOUDINARY
// ============================================================================
async function carregarConteudos() {
  const grid = document.getElementById('videosGrid');
  const featuredPlayer = document.getElementById('featuredPlayer');
  const featuredPlaceholder = document.getElementById('featuredPlaceholder');
  const featuredSummary = document.getElementById('featuredSummary');

  try {
    const res = await fetch(`${API_URL}/api/conteudos`);
    const conteudos = await res.json();

    const destaque = conteudos.find(c => c.destaque === 1) || conteudos[0];
    if (destaque) {
      featuredVideoId = destaque.id;
      featuredPlayer.src = resolverUrlVideo(destaque.video_url);
      featuredPlayer.hidden = false;
      featuredPlaceholder.hidden = true;
      featuredSummary.textContent = destaque.resumo;
    } else {
      featuredVideoId = null;
      featuredPlayer.hidden = true;
      featuredPlaceholder.hidden = false;
    }

    const listaGaleria = destaque
      ? conteudos.filter(c => c.id !== destaque.id)
      : conteudos;

    if (listaGaleria.length === 0 && !destaque) {
      grid.innerHTML =
        '<p style="color: var(--text-muted); grid-column: 1 / -1;">Nenhum vídeo publicado ainda.</p>';
      return;
    }

    grid.innerHTML = '';
    listaGaleria.forEach(item => {
      const card = document.createElement('article');
      card.className = 'video-card';
      card.innerHTML = `
        <div class="card-media">
          <video controls src="${resolverUrlVideo(item.video_url)}"></video>
        </div>
        <div class="summary-box">
          <div class="summary-header">
            <h3 class="card-title" id="title_${item.id}" contenteditable="false">${item.titulo}</h3>
            <span class="tag-tema">${item.categoria}</span>
          </div>
          <p class="summary-text" id="resumo_${item.id}" contenteditable="false">${item.resumo}</p>
          <div class="card-admin-footer member-only" style="gap: 0.5rem;">
            <button type="button" class="btn-edit-text" onclick="editarCard(${item.id}, this)">✏️ Editar</button>
            <button type="button" class="btn-delete-card" onclick="excluirCard(${item.id})">🗑️ Excluir</button>
          </div>
        </div>
      `;
      grid.appendChild(card);
    });
  } catch (err) {
    console.error('Erro ao carregar conteúdos:', err);
    grid.innerHTML =
      '<p style="color: #DC2626; grid-column: 1 / -1;">Erro ao carregar vídeos do servidor.</p>';
  }
}

// ============================================================================
// 4. UPLOAD DE VÍDEO EM DESTAQUE E NOVO CARD
// ============================================================================
document.getElementById('featured-video-input').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  const token = getToken();
  if (!file || !token) return;

  const resumoAtual = document.getElementById('featuredSummary').textContent.trim();
  const formData = new FormData();
  formData.append('video', file);
  formData.append('titulo', 'Vídeo em Destaque PET-Saúde');
  formData.append('categoria', 'Destaque');
  formData.append('resumo', resumoAtual);
  formData.append('destaque', '1');

  const labelBtn = document.querySelector('label[for="featured-video-input"]');
  const textoOriginal = labelBtn.textContent;
  labelBtn.textContent = '⏳ Enviando vídeo para a nuvem...';

  try {
    const res = await fetch(`${API_URL}/api/conteudos`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData
    });

    const data = await res.json();
    if (!res.ok) {
      alert(data.erro || 'Erro ao enviar vídeo em destaque.');
    } else {
      await carregarConteudos();
    }
  } catch (err) {
    alert('Erro de conexão ao enviar o vídeo.');
  } finally {
    labelBtn.textContent = textoOriginal;
    e.target.value = '';
  }
});

[document.getElementById('openUploadModal'), document.getElementById('addCardBtn')].forEach(btn => {
  if (btn) btn.addEventListener('click', () => (uploadModal.hidden = false));
});

[document.getElementById('closeUploadModal'), document.getElementById('cancelModal')].forEach(btn => {
  if (btn) btn.addEventListener('click', () => (uploadModal.hidden = true));
});

document.getElementById('newVideoForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const token = getToken();
  if (!token) return;

  const titulo = document.getElementById('videoTitle').value.trim();
  const categoria = document.getElementById('videoCategory').value.trim();
  const resumo = document.getElementById('videoSummary').value.trim();
  const fileInput = document.getElementById('videoFile');
  const submitBtn = e.target.querySelector('button[type="submit"]');

  if (!fileInput.files[0]) return;

  const formData = new FormData();
  formData.append('titulo', titulo);
  formData.append('categoria', categoria);
  formData.append('resumo', resumo);
  formData.append('destaque', '0');
  formData.append('video', fileInput.files[0]);

  const textoBtn = submitBtn.textContent;
  submitBtn.disabled = true;
  submitBtn.textContent = '⏳ Enviando para a nuvem...';

  try {
    const res = await fetch(`${API_URL}/api/conteudos`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData
    });

    const data = await res.json();
    if (!res.ok) {
      alert(data.erro || 'Erro ao publicar conteúdo.');
      return;
    }

    e.target.reset();
    uploadModal.hidden = true;
    await carregarConteudos();
  } catch (err) {
    alert('Erro de conexão com o servidor.');
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = textoBtn;
  }
});

// ============================================================================
// 5. EDIÇÃO E EXCLUSÃO DE CONTEÚDOS
// ============================================================================
async function toggleEdit(elementId) {
  const el = document.getElementById(elementId);
  const btn = el.parentElement.querySelector('.btn-edit-text');
  const isEditing = el.getAttribute('contenteditable') === 'true';

  if (!isEditing) {
    el.setAttribute('contenteditable', 'true');
    el.focus();
    btn.textContent = '💾 Salvar';
  } else {
    el.setAttribute('contenteditable', 'false');
    btn.textContent = '✏️ Editar Resumo';

    const token = getToken();
    if (featuredVideoId && token) {
      await fetch(`${API_URL}/api/conteudos/${featuredVideoId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ resumo: el.textContent.trim() })
      });
    }
  }
}

async function editarCard(id, btn) {
  const titleEl = document.getElementById(`title_${id}`);
  const resumoEl = document.getElementById(`resumo_${id}`);
  const isEditing = resumoEl.getAttribute('contenteditable') === 'true';

  if (!isEditing) {
    titleEl.setAttribute('contenteditable', 'true');
    resumoEl.setAttribute('contenteditable', 'true');
    resumoEl.focus();
    btn.textContent = '💾 Salvar';
  } else {
    titleEl.setAttribute('contenteditable', 'false');
    resumoEl.setAttribute('contenteditable', 'false');
    btn.textContent = '✏️ Editar';

    const token = getToken();
    if (!token) return;

    await fetch(`${API_URL}/api/conteudos/${id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        titulo: titleEl.textContent.trim(),
        resumo: resumoEl.textContent.trim()
      })
    });
  }
}

async function excluirCard(id) {
  const token = getToken();
  if (!token || !confirm('Tem certeza que deseja excluir este vídeo permanentemente?')) return;

  const res = await fetch(`${API_URL}/api/conteudos/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` }
  });

  if (res.ok) carregarConteudos();
}
