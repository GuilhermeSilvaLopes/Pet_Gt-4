require('dotenv').config();
const express = require('express');
const { createClient } = require('@libsql/client');
const multer = require('multer');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const path = require('path');
const crypto = require('crypto');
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

async function garantirColuna(tabela, definicao) {
  try {
    await db.execute(`ALTER TABLE ${tabela} ADD COLUMN ${definicao}`);
  } catch (err) {
    // Coluna já existe no banco
  }
}

async function inicializarBanco() {
  await db.execute(`
    CREATE TABLE IF NOT EXISTS usuarios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      senha_hash TEXT NOT NULL,
      nivel TEXT DEFAULT 'editor',
      status TEXT DEFAULT 'pendente',
      codigo_recuperacao TEXT,
      expira_recuperacao INTEGER,
      criado_em DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await garantirColuna('usuarios', 'codigo_recuperacao TEXT');
  await garantirColuna('usuarios', 'expira_recuperacao INTEGER');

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

// ============================================================================
// 4. ENVIO DE E-MAIL VIA API DA BREVO
// ============================================================================
async function enviarEmailBrevo({ paraEmail, paraNome, codigo }) {
  if (!process.env.BREVO_API_KEY || !process.env.BREVO_SENDER_EMAIL) {
    return { enviado: false, motivo: 'Variáveis da Brevo não configuradas.' };
  }

  // Personalize aqui as cores, textos e aparência do e-mail
  const estilo = {
    fundoPagina: '#eef3f8',
    fundoCartao: '#ffffff',
    bordaCartao: '#d9e2ec',
    corCabecalho: '#0b2545',
    corDestaque: '#f97316',
    corSubtituloDestaque: '#fb923c',
    corTextoPrincipal: '#1e293b',
    corTextoSecundario: '#475569',
    fundoCaixaCodigo: '#f8fafc',
    corCodigo: '#0b2545',
    tituloTopo: 'INFORMAÇÃO E SAÚDE DIGITAL',
    nomeProjeto: 'PET-Saúde Digital',
    subtituloHeader: 'Recuperação de Acesso ao Painel',
    assuntoEmail: 'Recuperação de Senha — PET-Saúde Digital',
    rodapeTexto: 'Equipe PET-Saúde: Informação e Saúde Digital'
  };

  const codigoFormatado = codigo.split('').join(' ');
  const nomeSeguro = (paraNome || 'membro')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const htmlEmail = `
    <!DOCTYPE html>
    <html lang="pt-BR">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
    </head>
    <body style="margin: 0; padding: 24px 12px; background-color: ${estilo.fundoPagina}; font-family: 'Segoe UI', Roboto, Arial, sans-serif; color: ${estilo.corTextoPrincipal};">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
        <tr>
          <td align="center">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width: 520px; background-color: ${estilo.fundoCartao}; border: 1px solid ${estilo.bordaCartao}; border-radius: 10px; overflow: hidden; box-shadow: 0 6px 20px rgba(15, 23, 42, 0.08);">
              <tr>
                <td style="background-color: ${estilo.corCabecalho}; padding: 26px 24px; text-align: center; border-bottom: 4px solid ${estilo.corDestaque};">
                  <div style="font-size: 11px; font-weight: 700; letter-spacing: 1.5px; text-transform: uppercase; color: ${estilo.corSubtituloDestaque}; margin-bottom: 6px;">
                    ${estilo.tituloTopo}
                  </div>
                  <div style="font-size: 24px; font-weight: 800; color: #ffffff; letter-spacing: 0.4px;">
                    ${estilo.nomeProjeto}
                  </div>
                  <div style="font-size: 13px; color: #cbd5e1; margin-top: 6px;">
                    ${estilo.subtituloHeader}
                  </div>
                </td>
              </tr>
              <tr>
                <td style="padding: 28px 28px 24px 28px; font-size: 15px; line-height: 1.6; color: ${estilo.corTextoSecundario};">
                  <p style="margin: 0 0 14px 0; color: ${estilo.corTextoPrincipal};">
                    Olá, <strong>${nomeSeguro}</strong>,
                  </p>
                  <p style="margin: 0 0 22px 0;">
                    Recebemos uma solicitação para redefinir a senha da sua conta na plataforma. Utilize o código de verificação abaixo para concluir:
                  </p>
                  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin: 0 0 22px 0;">
                    <tr>
                      <td align="center" style="background-color: ${estilo.fundoCaixaCodigo}; border: 1px solid #e2e8f0; border-left: 4px solid ${estilo.corDestaque}; border-radius: 6px; padding: 18px 16px;">
                        <span style="font-size: 28px; font-weight: 800; letter-spacing: 6px; color: ${estilo.corCodigo}; font-family: 'Courier New', Courier, monospace;">
                          ${codigoFormatado}
                        </span>
                      </td>
                    </tr>
                  </table>
                  <p style="margin: 0 0 10px 0; font-size: 13.5px; color: ${estilo.corTextoSecundario};">
                    Este código expira em <strong>15 minutos</strong>.
                  </p>
                  <p style="margin: 0; font-size: 12.5px; color: #64748b;">
                    Se você não solicitou esta alteração, pode ignorar este e-mail com segurança.
                  </p>
                </td>
              </tr>
              <tr>
                <td style="background-color: ${estilo.fundoCaixaCodigo}; padding: 14px 24px; text-align: center; border-top: 1px solid #e2e8f0; font-size: 12px; color: #64748b;">
                  ${estilo.rodapeTexto}
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </body>
    </html>
  `;

  const resposta = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'api-key': process.env.BREVO_API_KEY.trim(),
      'content-type': 'application/json'
    },
    body: JSON.stringify({
      sender: {
        name: (process.env.BREVO_SENDER_NAME || 'PET-Saúde Digital').trim(),
        email: process.env.BREVO_SENDER_EMAIL.trim()
      },
      to: [{ email: paraEmail, name: paraNome || paraEmail }],
      subject: estilo.assuntoEmail,
      htmlContent: htmlEmail
    })
  });

  if (!resposta.ok) {
    const erroTexto = await resposta.text();
    throw new Error(`Brevo ${resposta.status}: ${erroTexto}`);
  }

  return { enviado: true };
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
// ROTAS DE AUTENTICAÇÃO, RECUPERAÇÃO DE SENHA E GESTÃO DE MEMBROS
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

app.post('/api/esqueci-senha', async (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ erro: 'Informe o e-mail cadastrado.' });

  const emailLimpo = email.trim().toLowerCase();

  try {
    const result = await db.execute({
      sql: 'SELECT id, nome FROM usuarios WHERE email = ?',
      args: [emailLimpo]
    });

    const user = result.rows[0];
    if (!user) {
      return res.status(404).json({ erro: 'Nenhuma conta encontrada com este e-mail.' });
    }

    const codigo = crypto.randomInt(100000, 999999).toString();
    const expira = Date.now() + 15 * 60 * 1000;

    await db.execute({
      sql: 'UPDATE usuarios SET codigo_recuperacao = ?, expira_recuperacao = ? WHERE id = ?',
      args: [codigo, expira, Number(user.id)]
    });

    let emailEnviado = false;
    try {
      const statusEnvio = await enviarEmailBrevo({
        paraEmail: emailLimpo,
        paraNome: user.nome,
        codigo
      });
      emailEnviado = statusEnvio.enviado;
    } catch (mailErr) {
      console.error('Erro ao enviar e-mail pela Brevo:', mailErr.message);
    }

    res.json({
      mensagem: emailEnviado
        ? 'Código enviado para o seu e-mail. Confira sua caixa de entrada ou spam (válido por 15 minutos).'
        : 'Código gerado (válido por 15 minutos).',
      ...(emailEnviado ? {} : { codigo_temporario: codigo })
    });
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao gerar código de recuperação.' });
  }
});

app.post('/api/redefinir-senha', async (req, res) => {
  const { email, codigo, novaSenha } = req.body;
  if (!email || !codigo || !novaSenha) {
    return res.status(400).json({ erro: 'Preencha e-mail, código de verificação e nova senha.' });
  }
  if (novaSenha.length < 6) {
    return res.status(400).json({ erro: 'A nova senha deve ter no mínimo 6 caracteres.' });
  }

  try {
    const result = await db.execute({
      sql: 'SELECT id, codigo_recuperacao, expira_recuperacao FROM usuarios WHERE email = ?',
      args: [email.trim().toLowerCase()]
    });

    const user = result.rows[0];
    if (!user || !user.codigo_recuperacao || user.codigo_recuperacao !== codigo.trim()) {
      return res.status(400).json({ erro: 'Código de recuperação inválido.' });
    }

    if (Date.now() > Number(user.expira_recuperacao)) {
      return res.status(400).json({ erro: 'Este código expirou. Solicite um novo.' });
    }

    const novoHash = bcrypt.hashSync(novaSenha, 10);
    await db.execute({
      sql: 'UPDATE usuarios SET senha_hash = ?, codigo_recuperacao = NULL, expira_recuperacao = NULL WHERE id = ?',
      args: [novoHash, Number(user.id)]
    });

    res.json({ mensagem: 'Senha redefinida com sucesso! Você já pode entrar com a nova senha.' });
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao redefinir senha.' });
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
