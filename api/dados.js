import { createClient } from '@supabase/supabase-js';

const SCHEMA = process.env.SUPABASE_SCHEMA || 'public';

const TABELAS = [
  'departamentos',
  'categorias_competencia',
  'competencias',
  'funcoes',
  'requisitos_funcao',
  'colaboradores',
  'avaliacoes_colaborador',
  'topo',
  'sede',
  'delegacoes',
  'equipas',
  'formacoes_realizadas',
  'producao',
  'formacoes',
  'areas_formacao',
  'formacoes_funcoes'
];

const TABELAS_PERMITIDAS = new Set(TABELAS);

async function fetchAllRows(supabase, tabela, pageSize = 1000) {
  let allRows = [];
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .schema(SCHEMA)
      .from(tabela)
      .select('*')
      .range(from, from + pageSize - 1);

    if (error) {
      const err = new Error(`${tabela}: ${error.message}`);
      err.tabela = tabela;
      throw err;
    }

    if (!data || data.length === 0) {
      break;
    }

    allRows = allRows.concat(data);

    if (data.length < pageSize) {
      break;
    }

    from += pageSize;
  }

  return allRows;
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Método não permitido.' });
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return res.status(500).json({
      error: 'Variáveis SUPABASE_URL ou SUPABASE_KEY em falta na Vercel.'
    });
  }

  const supabase = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  try {
    const resultados = await Promise.all(
      TABELAS.map((tabela) => {
        if (!TABELAS_PERMITIDAS.has(tabela)) {
          throw new Error(`Tabela não permitida: ${tabela}`);
        }
        return fetchAllRows(supabase, tabela);
      })
    );

    const dados = {};
    TABELAS.forEach((tabela, idx) => {
      dados[tabela] = resultados[idx] || [];
    });

    return res.status(200).json(dados);
  } catch (err) {
    const detalheTabela = err.tabela ? ` na tabela "${err.tabela}"` : '';
    console.error(`Erro em /api/dados${detalheTabela}:`, err);
    return res.status(500).json({
      error: err.message || 'Erro ao carregar dados.',
      tabela: err.tabela || undefined
    });
  }
}
