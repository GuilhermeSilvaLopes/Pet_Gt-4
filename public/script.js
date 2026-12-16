const API_URL = '';

const body = document.body;
const loginModal = document.getElementById('loginModal');
const uploadModal = document.getElementById('uploadModal');
const teamModal = document.getElementById('teamModal');
const loginForm = document.getElementById('loginForm');
const registerForm = document.getElementById('registerForm');
const loginError = document.getElementById('loginError');
const openLoginBtn = document.getElementById('openLoginModal');
const logoutBtn = document.getElementById('logoutBtn');
const loggedUserLabel = document.getElementById('loggedUserLabel');

let featuredVideoId = null;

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

tabLogin.addEventListener('click', () => {
  tabLogin.classList.add('active');
  tabRegister.classList.remove('active');
  loginForm.hidden = false;
  registerForm.hidden = true;
  document.getElementById('authModalTitle').textContent = 'Entrar no Painel';
});

tabRegister.addEventListener('click', () => {
  tabRegister.classList.add('active');
  tabLogin.classList.remove('active');
  loginForm.hidden = true;
  registerForm.hidden = false;
  document.getElementById('authModalTitle').textContent = 'Solicitar Acesso à Equipe';
  document.getElementById('registerFeedback').hidden = true;
  document.getElementById('registerSuccess').hidden = true;
});

openLoginBtn.addEventListener('click', () => {
  loginError.hidden = true;
  tabLogin.click();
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
  const senha = document.getElementById('regPassword').value;
  const feedbackErr = document.getElementById('registerFeedback');
  const feedbackOk = document.getElementById('registerSuccess');

  feedbackErr.hidden = true;
  feedbackOk.hidden = true;

  try {
    const res = await fetch(`${API_URL}/api/solicitar-acesso`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nome, email, senha })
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

      const row = document.createElement('div');
      row.className = `team-member-row ${isPendente ? 'pending-row' : ''}`;
      row.innerHTML = `
        <div class="member-info">
          <strong>${u.nome} ${isSelf ? '(Você)' : ''}</strong>
          <span>${u.email}</span>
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
// 3. VÍDEOS E RESUMOS (Nuvem Cloudinary)
// ============================================================================
async function carregarConteudos() {
  const grid = document.getElementById('videosGrid');
  const isMember = body.classList.contains('member-mode');

  try {
    const res = await fetch(`${API_URL}/api/conteudos`);
    const lista = await res.json();

    const destaque = lista.find(item => item.destaque === 1);
    const comuns = lista.filter(item => item.destaque !== 1);

    if (destaque) {
      featuredVideoId = destaque.id;
      const player = document.getElementById('featuredPlayer');
      const placeholder = document.getElementById('featuredPlaceholder');
      player.src = resolverUrlVideo(destaque.video_url);
      player.hidden = false;
      placeholder.hidden = true;
      document.getElementById('featuredSummary').textContent = destaque.resumo;
    }

    if (comuns.length === 0) {
      grid.innerHTML = isMember
        ? `<p style="color: var(--text-muted); grid-column: 1 / -1;">Nenhum vídeo publicado ainda. Clique em <strong>+ Novo Card de Vídeo</strong> para adicionar.</p>`
        : `<p style="color: var(--text-muted); grid-column: 1 / -1;">Nenhum vídeo publicado no momento.</p>`;
      return;
    }

    grid.innerHTML = '';
    comuns.forEach(item => {
      const card = document.createElement('article');
      card.className = 'video-card';
      card.innerHTML = `
        <div class="card-media">
          <video src="${resolverUrlVideo(item.video_url)}" controls preload="metadata"></video>
        </div>
        <div class="summary-box">
          <div class="summary-header">
            <h3 class="card-title" ${isMember ? 'contenteditable="true"' : ''} onblur="salvarEdicao(${item.id}, this, 'titulo')">${item.titulo}</h3>
            <span class="tag-tema">${item.categoria}</span>
          </div>
          <p class="summary-text" ${isMember ? 'contenteditable="true"' : ''} onblur="salvarEdicao(${item.id}, this, 'resumo')">${item.resumo}</p>
          ${isMember ? `
            <div class="card-admin-footer">
              <button type="button" class="btn-delete-card" onclick="deletarConteudo(${item.id})">🗑️ Remover Vídeo</button>
            </div>
          ` : ''}
        </div>
      `;
      grid.appendChild(card);
    });
  } catch (err) {
    console.error('Erro ao carregar conteúdos:', err);
  }
}

[document.getElementById('openUploadModal'), document.getElementById('addCardBtn')].forEach(btn => {
  btn.addEventListener('click', () => {
    if (getToken()) uploadModal.hidden = false;
  });
});

[document.getElementById('closeUploadModal'), document.getElementById('cancelModal')].forEach(btn => {
  btn.addEventListener('click', () => (uploadModal.hidden = true));
});

document.getElementById('newVideoForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const token = getToken();
  if (!token) return;

  const submitBtn = e.target.querySelector('button[type="submit"]');
  const textoOriginal = submitBtn.textContent;
  submitBtn.disabled = true;
  submitBtn.textContent = '⏳ Enviando vídeo para a nuvem...';

  const formData = new FormData();
  formData.append('titulo', document.getElementById('videoTitle').value);
  formData.append('categoria', document.getElementById('videoCategory').value);
  formData.append('resumo', document.getElementById('videoSummary').value);
  formData.append('video', document.getElementById('videoFile').files[0]);
  formData.append('destaque', '0');

  try {
    const res = await fetch(`${API_URL}/api/conteudos`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData
    });

    if (res.ok) {
      e.target.reset();
      uploadModal.hidden = true;
      carregarConteudos();
    } else {
      const errData = await res.json();
      alert(errData.erro || 'Erro ao publicar o vídeo.');
    }
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = textoOriginal;
  }
});

document.getElementById('featured-video-input').addEventListener('change', async (e) => {
  const token = getToken();
  const file = e.target.files[0];
  if (!token || !file) return;

  const resumoAtual = document.getElementById('featuredSummary').textContent.trim();
  const formData = new FormData();
  formData.append('titulo', 'Vídeo em Destaque');
  formData.append('categoria', 'Destaque');
  formData.append('resumo', resumoAtual);
  formData.append('video', file);
  formData.append('destaque', '1');

  const res = await fetch(`${API_URL}/api/conteudos`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: formData
  });

  if (res.ok) carregarConteudos();
  else alert('Erro ao enviar o vídeo em destaque para o Cloudinary.');
});

function toggleEdit(elementId) {
  if (!getToken()) return;
  const el = document.getElementById(elementId);
  const isEditable = el.getAttribute('contenteditable') === 'true';
  el.setAttribute('contenteditable', !isEditable);

  if (!isEditable) {
    el.focus();
  } else if (featuredVideoId) {
    salvarEdicao(featuredVideoId, el, 'resumo');
  }
}

async function salvarEdicao(id, elemento, campo) {
  const token = getToken();
  if (!token) return;

  const payload = {};
  payload[campo] = elemento.textContent.trim();

  await fetch(`${API_URL}/api/conteudos/${id}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify(payload)
  });
}

async function deletarConteudo(id) {
  const token = getToken();
  if (!token || !confirm('Deseja realmente excluir este vídeo?')) return;

  const res = await fetch(`${API_URL}/api/conteudos/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` }
  });

  if (res.ok) carregarConteudos();
}
