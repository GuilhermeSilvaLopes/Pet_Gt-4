PRAGMA foreign_keys = ON;

-- Tabela de membros autorizados a fazer login e publicar vídeos
CREATE TABLE IF NOT EXISTS usuarios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    senha_hash TEXT NOT NULL,
    cargo TEXT DEFAULT 'Bolsista PET-Saúde',
    criado_em DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Tabela dos vídeos e resumos exibidos na landing page
CREATE TABLE IF NOT EXISTS conteudos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    titulo TEXT NOT NULL,
    categoria TEXT NOT NULL,
    resumo TEXT NOT NULL,
    video_url TEXT NOT NULL,
    destaque INTEGER DEFAULT 0, -- 1 = Vídeo principal do topo | 0 = Galeria
    usuario_id INTEGER,
    criado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE SET NULL
);
