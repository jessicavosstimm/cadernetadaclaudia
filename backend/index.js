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

function valorBrasileiroParaNumero(texto) {
  const normalizado = String(texto).trim().replace(/\./g, "").replace(",", ".");
  return Number(normalizado);
}

function dataBrasileiraParaIso(texto) {
  const partes = String(texto).split("/");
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
  const campos = corpo.data && corpo.data.fields ? corpo.data.fields : {};
  const submissao = corpo.data && corpo.data.submissionId;
  const valor = valorBrasileiroParaNumero(campos.valor || "");
  const dataLancamento = dataBrasileiraParaIso(campos.data || "");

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
