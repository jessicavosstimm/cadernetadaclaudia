require("dotenv").config();

const express = require("express");
const { createClient } = require("@supabase/supabase-js");

const url = process.env.SUPABASE_URL;
const chave = process.env.SUPABASE_KEY;

if (!url || !chave) {
  console.error("Defina SUPABASE_URL e SUPABASE_KEY no arquivo .env");
  process.exit(1);
}

const supabase = createClient(url, chave);
const app = express();

app.use(express.json());

app.get("/health", (req, res) => {
  res.status(200).json({
    servico: "financas-claudia",
    versao: "1.0.0",
  });
});

app.post("/lancamentos", async (req, res) => {
  const corpo = req.body || {};
  const valor = Number(corpo.valor);

  if (corpo.valor === undefined || corpo.valor === null || corpo.valor === "" || !(valor > 0)) {
    return res.status(400).json({ erro: "valor_invalido" });
  }

  try {
    const { data, error } = await supabase
      .from("lancamentos")
      .insert({
        usuario_id: corpo.usuario_id,
        conta_id: corpo.conta_id,
        categoria_id: corpo.categoria_id,
        tipo: corpo.tipo,
        valor,
        data_lancamento: corpo.data_lancamento,
        descricao: corpo.descricao,
      })
      .select("lancamento_id")
      .single();

    if (error || !data) {
      return res.status(500).json({ erro: error ? error.message : "falha_ao_gravar" });
    }

    return res.status(201).json({ lancamento_id: data.lancamento_id });
  } catch (erro) {
    return res.status(500).json({ erro: erro.message });
  }
});

function semAcento(texto) {
  return String(texto)
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function camposDoFormulario(fields) {
  if (!fields) return {};
  if (!Array.isArray(fields)) return fields;

  const mapa = {};
  for (const campo of fields) {
    const nome = semAcento(campo.label || "");
    if (nome === "e-mail" || nome === "email") mapa.email = campo.value;
    else if (nome === "valor") mapa.valor = campo.value;
    else if (nome === "data") mapa.data = campo.value;
    else if (nome === "descricao") mapa.descricao = campo.value;
    else if (nome === "categoria") mapa.categoria = campo.value;
  }
  return mapa;
}

function valorParaNumero(texto) {
  if (typeof texto === "number") return texto;

  const bruto = String(texto).trim();
  if (!bruto) return NaN;
  if (bruto.includes(",")) {
    return Number(bruto.replace(/\./g, "").replace(",", "."));
  }
  return Number(bruto);
}

function dataParaIso(texto) {
  const bruto = String(texto).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(bruto)) return bruto.slice(0, 10);

  const partes = bruto.split("/");
  if (partes.length !== 3) return "";

  const [dia, mes, ano] = partes;
  if (!dia || !mes || ano.length !== 4) return "";

  return ano + "-" + mes.padStart(2, "0") + "-" + dia.padStart(2, "0");
}

app.post("/webhooks/tally", async (req, res) => {
  if (req.get("x-tally-secret") !== process.env.TALLY_SECRET) {
    return res.status(401).json({ erro: "nao_autorizado" });
  }

  const corpo = req.body || {};
  const campos = camposDoFormulario(corpo.data && corpo.data.fields);
  const submissao = corpo.data && corpo.data.submissionId;
  const valor = valorParaNumero(campos.valor === undefined ? "" : campos.valor);
  const dataLancamento = dataParaIso(campos.data || "");

  if (!submissao || !(valor > 0) || !dataLancamento) {
    return res.status(400).json({ erro: "payload_invalido" });
  }

  try {
    const { data, error } = await supabase
      .from("lancamentos")
      .upsert(
        {
          submissao_tally: submissao,
          tipo: "saida",
          valor,
          data_lancamento: dataLancamento,
          descricao: campos.descricao,
        },
        { onConflict: "submissao_tally", ignoreDuplicates: true }
      )
      .select("submissao_tally");

    if (error) {
      return res.status(500).json({ erro: error.message });
    }

    return res.status(201).json({ duplicado: !data || data.length === 0 });
  } catch (erro) {
    return res.status(500).json({ erro: erro.message });
  }
});

const porta = Number(process.env.PORT) || 3000;

app.listen(porta, (erro) => {
  if (erro) {
    console.error("Nao consegui usar a porta " + porta + ".", erro.message);
    process.exit(1);
  }

  console.log("Servico rodando na porta " + porta);
});
