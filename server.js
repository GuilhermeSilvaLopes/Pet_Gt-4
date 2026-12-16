require('dotenv').config();
const express = require('express');
const { createClient } = require('@libsql/client');
const multer = require('multer');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const path = require('path');
const cloudinary = require('cloudinary').v2;

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'chave_secreta_pet_saude_digital_2026';

// ============================================================================
// 1. CONFIGURAÇÃO DO CLOUDINARY (Vídeos permanentes na nuvem)
// ============================================================================
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

// ============================================================================
// 2. CONFIGURAÇÃO DO TURSO (Banco de dados SQLite na nuvem)
// ============================================================================
const db = createClient({
  url: process.env.TURSO_DATABASE_URL,
  authToken: process.env.TURSO_AUTH_TOKEN
});

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ============================================================================
// 3. ADMINISTRADOR PRINCIPAL (Já entra aprovado como 'admin')
// ============================================================================
const ADMIN_PRINCIPAL = {
  nome: 'Guilherme Silva Lopes',
  email: 'guilherme.lopes.estudante@gmail.com',
  senha: 'pet2026_admin'
};

async function inicializarBanco() {
  await db.execute(`
    CREATE TABLE IF NOT EXISTS usuarios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      senha_hash TEXT NOT NULL,
      nivel TEXT DEFAULT 'editor',
      status TEXT DEFAULT 'pendente',
      criado_em DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS conteudos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      titulo TEXT NOT NULL,
      categoria TEXT NOT NULL,
      resumo TEXT NOT NULL,
      video_url TEXT NOT NULL,
      cloudinary_id TEXT,
      destaque INTEGER DEFAULT 0,
      usuario_id INTEGER,
      criado_em DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  const existente = await db.execute({
    sql: 'SELECT id FROM usuarios WHERE email = ?',
    args: [ADMIN_PRINCIPAL.email]
  });

  const hash = bcrypt.hashSync(ADMIN_PRINCIPAL.senha, 10);

  if (existente.rows.length === 0) {
    await db.execute({
      sql: 'INSERT INTO usuarios (nome, email, senha_hash, nivel, status) VALUES (?, ?, ?, ?, ?)',
      args: [ADMIN_PRINCIPAL.nome, ADMIN_PRINCIPAL.email, hash, 'admin', 'aprovado']
    });
  } else {
    await db.execute({
      sql: 'UPDATE usuarios SET nome = ?, nivel = ?, status = ? WHERE email = ?',
      args: [ADMIN_PRINCIPAL.nome, 'admin', 'aprovado', ADMIN_PRINCIPAL.email]
    });
  }
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 100 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('video/')) cb(null, true);
    else cb(new Error('Apenas arquivos de vídeo são permitidos.'));
  }
});

function uploadVideoParaCloudinary(fileBuffer) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        resource_type: 'video',
        folder: 'pet-saude-digital'
      },
      (error, result) => {
        if (error) reject(error);
        else resolve(result);
      }
    );
    stream.end(fileBuffer);
  });
}

function autenticarMembro(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ erro: 'Acesso negado. Faça login primeiro.' });

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ erro: 'Sessão inválida ou expirada.' });
    req.user = user;
    next();
  });
}

function autenticarAdmin(req, res, next) {
  autenticarMembro(req, res, () => {
    if (req.user.nivel !== 'admin') {
      return res.status(403).json({ erro: 'Ação restrita a administradores.' });
    }
    next();
  });
}

// ============================================================================
// ROTAS DE AUTENTICAÇÃO E GESTÃO DE MEMBROS
// ============================================================================

app.post('/api/solicitar-acesso', async (req, res) => {
  const { nome, email, senha } = req.body;
  if (!nome || !email || !senha) {
    return res.status(400).json({ erro: 'Preencha nome, e-mail e senha.' });
  }

  try {
    const hash = bcrypt.hashSync(senha, 10);
    await db.execute({
      sql: 'INSERT INTO usuarios (nome, email, senha_hash, nivel, status) VALUES (?, ?, ?, ?, ?)',
      args: [nome.trim(), email.trim().toLowerCase(), hash, 'editor', 'pendente']
    });

    res.status(201).json({
      mensagem: 'Solicitação enviada com sucesso! Aguarde a aprovação do administrador.'
    });
  } catch (err) {
    if (err.message && err.message.includes('UNIQUE')) {
      return res.status(400).json({ erro: 'Este e-mail já possui cadastro ou solicitação pendente.' });
    }
    res.status(500).json({ erro: 'Erro ao registrar solicitação.' });
  }
});

app.post('/api/login', async (req, res) => {
  const { email, senha } = req.body;

  try {
    const result = await db.execute({
      sql: 'SELECT * FROM usuarios WHERE email = ?',
      args: [email.trim().toLowerCase()]
    });

    const user = result.rows[0];
    if (!user || !bcrypt.compareSync(senha, user.senha_hash)) {
      return res.status(401).json({ erro: 'E-mail ou senha incorretos.' });
    }

    if (user.status !== 'aprovado') {
      return res.status(403).json({
        erro: 'Seu acesso ainda está pendente de aprovação pelo administrador.'
      });
    }

    const token = jwt.sign(
      { id: Number(user.id), nome: user.nome, email: user.email, nivel: user.nivel },
      JWT_SECRET,
      { expiresIn: '8h' }
    );

    res.json({
      token,
      usuario: { id: Number(user.id), nome: user.nome, email: user.email, nivel: user.nivel }
    });
  } catch (err) {
    res.status(500).json({ erro: 'Erro interno no banco de dados.' });
  }
});

app.get('/api/usuarios', autenticarAdmin, async (req, res) => {
  try {
    const result = await db.execute(
      'SELECT id, nome, email, nivel, status, criado_em FROM usuarios ORDER BY status DESC, criado_em DESC'
    );
    res.json(result.rows.map(r => ({ ...r, id: Number(r.id) })));
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao listar usuários.' });
  }
});

app.put('/api/usuarios/:id', autenticarAdmin, async (req, res) => {
  const { nivel, status } = req.body;
  try {
    await db.execute({
      sql: 'UPDATE usuarios SET nivel = COALESCE(?, nivel), status = COALESCE(?, status) WHERE id = ?',
      args: [nivel ?? null, status ?? null, req.params.id]
    });
    res.json({ mensagem: 'Permissões atualizadas com sucesso.' });
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao atualizar permissões do usuário.' });
  }
});

app.delete('/api/usuarios/:id', autenticarAdmin, async (req, res) => {
  if (Number(req.params.id) === req.user.id) {
    return res.status(400).json({ erro: 'Você não pode remover sua própria conta de administrador.' });
  }
  try {
    await db.execute({
      sql: 'DELETE FROM usuarios WHERE id = ?',
      args: [req.params.id]
    });
    res.json({ mensagem: 'Usuário removido.' });
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao remover usuário.' });
  }
});

// ============================================================================
// ROTAS DE VÍDEOS E RESUMOS
// ============================================================================

app.get('/api/conteudos', async (req, res) => {
  try {
    const result = await db.execute(
      'SELECT * FROM conteudos ORDER BY destaque DESC, criado_em DESC'
    );
    res.json(
      result.rows.map(r => ({
        ...r,
        id: Number(r.id),
        destaque: Number(r.destaque)
      }))
    );
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao buscar conteúdos.' });
  }
});

app.post('/api/conteudos', autenticarMembro, upload.single('video'), async (req, res) => {
  const { titulo, categoria, resumo, destaque } = req.body;
  if (!req.file) return res.status(400).json({ erro: 'Nenhum arquivo de vídeo enviado.' });

  try {
    const resultadoNuvem = await uploadVideoParaCloudinary(req.file.buffer);
    const videoUrl = resultadoNuvem.secure_url;
    const cloudinaryId = resultadoNuvem.public_id;
    const isDestaque = destaque === '1' ? 1 : 0;

    if (isDestaque === 1) {
      await db.execute('UPDATE conteudos SET destaque = 0 WHERE destaque = 1');
    }

    const insertResult = await db.execute({
      sql: 'INSERT INTO conteudos (titulo, categoria, resumo, video_url, cloudinary_id, destaque, usuario_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
      args: [titulo, categoria || 'Saúde Digital', resumo, videoUrl, cloudinaryId, isDestaque, req.user.id]
    });

    res.status(201).json({
      id: Number(insertResult.lastInsertRowid),
      titulo,
      categoria,
      resumo,
      video_url: videoUrl,
      destaque: isDestaque
    });
  } catch (error) {
    console.error('Erro ao publicar conteúdo:', error);
    res.status(500).json({ erro: 'Falha ao enviar o vídeo. Verifique as chaves do Cloudinary/Turso.' });
  }
});

app.put('/api/conteudos/:id', autenticarMembro, async (req, res) => {
  const { titulo, resumo } = req.body;
  try {
    await db.execute({
      sql: 'UPDATE conteudos SET titulo = COALESCE(?, titulo), resumo = COALESCE(?, resumo) WHERE id = ?',
      args: [titulo ?? null, resumo ?? null, req.params.id]
    });
    res.json({ mensagem: 'Conteúdo atualizado com sucesso.' });
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao atualizar conteúdo.' });
  }
});

app.delete('/api/conteudos/:id', autenticarMembro, async (req, res) => {
  try {
    const result = await db.execute({
      sql: 'SELECT cloudinary_id FROM conteudos WHERE id = ?',
      args: [req.params.id]
    });

    const row = result.rows[0];
    if (row && row.cloudinary_id) {
      try {
        await cloudinary.uploader.destroy(row.cloudinary_id, { resource_type: 'video' });
      } catch (cloudErr) {
        console.error('Erro ao remover vídeo do Cloudinary:', cloudErr);
      }
    }

    await db.execute({
      sql: 'DELETE FROM conteudos WHERE id = ?',
      args: [req.params.id]
    });

    res.json({ mensagem: 'Vídeo removido com sucesso.' });
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao remover vídeo.' });
  }
});

inicializarBanco()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Servidor PET-Saúde Digital rodando em http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Erro ao conectar no banco Turso:', err);
  });
