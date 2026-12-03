import { createClient } from '@supabase/supabase-js';

const SCHEMA = process.env.SUPABASE_SCHEMA || 'public';

const TABELAS_PERMITIDAS = new Set([
  'colaboradores',
  'requisitos_funcao',
  'avaliacoes_colaborador',
  'formacoes_realizadas',
  'equipas',
  'formacoes',
  'formacoes_funcoes'
]);

const IDENTIFIER_RE = /^[a-z_][a-z0-9_]*$/;

function assertValidIdentifier(name) {
  if (!IDENTIFIER_RE.test(name)) {
    throw new Error(`Identificador SQL inválido: ${name}`);
  }
}

function normalizeId(id) {
  const raw = String(id).trim();
  return /^\d+$/.test(raw) ? Number(raw) : raw;
}

function sanitizePayload(payload) {
  const clean = {};
  for (const [k, v] of Object.entries(payload || {})) {
    if (v !== undefined) {
      assertValidIdentifier(k);
      clean[k] = v;
    }
  }
  return clean;
}

export default async function handler(req, res) {
  if (req.method === 'GET') {
    return res.status(200).json({
      ok: true,
      endpoint: '/api/mutacao',
      schema: SCHEMA,
      tabelasPermitidas: Array.from(TABELAS_PERMITIDAS)
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método não permitido.' });
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return res.status(500).json({
      error: 'Variáveis SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY / SUPABASE_KEY em falta.'
    });
  }

  const supabase = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  const { tabela, acao, payload, id } = req.body || {};

  if (!TABELAS_PERMITIDAS.has(tabela)) {
    return res.status(403).json({ error: `Tabela não permitida: ${tabela}` });
  }

  try {
    assertValidIdentifier(tabela);

    if (acao === 'insert') {
      const cleanPayload = sanitizePayload(payload);
      if (Object.keys(cleanPayload).length === 0) {
        return res.status(400).json({ error: 'Payload vazio para inserção.' });
      }

      const { data, error } = await supabase
        .schema(SCHEMA)
        .from(tabela)
        .insert(cleanPayload)
        .select();

      if (error) throw error;

      return res.status(200).json({
        ok: true,
        row: Array.isArray(data) && data.length > 0 ? data[0] : null
      });
    }

    if (acao === 'update') {
      if (id === undefined || id === null || String(id).trim() === '') {
        return res.status(400).json({ error: 'ID inválido para atualização.' });
      }

      const cleanPayload = sanitizePayload(payload);
      if (Object.keys(cleanPayload).length === 0) {
        return res.status(400).json({ error: 'Payload vazio para atualização.' });
      }

      const filterId = normalizeId(id);
      const { data, error } = await supabase
        .schema(SCHEMA)
        .from(tabela)
        .update(cleanPayload)
        .eq('id', filterId)
        .select();

      if (error) throw error;

      if (!data || data.length === 0) {
        return res.status(404).json({
          error: `Nenhum registo encontrado em "${tabela}" com id = ${String(id).trim()}.`
        });
      }

      return res.status(200).json({ ok: true, row: data[0] });
    }

    if (acao === 'delete') {
      if (id === undefined || id === null || String(id).trim() === '') {
        return res.status(400).json({ error: 'ID inválido para remoção.' });
      }

      const filterId = normalizeId(id);
      const { error } = await supabase
        .schema(SCHEMA)
        .from(tabela)
        .delete()
        .eq('id', filterId);

      if (error) throw error;

      return res.status(200).json({ ok: true });
    }

    return res.status(400).json({ error: `Ação inválida: ${acao}` });
  } catch (err) {
    console.error('Erro em /api/mutacao:', err);
    return res.status(500).json({
      error: err?.message || 'Erro ao guardar na base de dados.'
    });
  }
}
