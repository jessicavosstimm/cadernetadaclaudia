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

const porta = Number(process.env.PORT) || 3000;

app.listen(porta, (erro) => {
  if (erro) {
    console.error("Nao consegui usar a porta " + porta + ".", erro.message);
    process.exit(1);
  }

  console.log("Servico rodando na porta " + porta);
});
