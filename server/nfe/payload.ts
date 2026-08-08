import type { ConfiguracaoFiscal, ItemPedido, Pedido, Produto } from "../../drizzle/schema";

/**
 * Dados do comprador/entrega necessarios para a NF-e que a Shopee entrega
 * junto do pedido, mas que nao tem coluna propria em `pedidos` — guardados
 * em `pedidos.dadosExtras.nfe` pelo sincronizador (server/shopee/sync.ts).
 */
export type NfeDadosExtras = {
  cpfCnpjComprador?: string;
  emailComprador?: string;
  telefoneComprador?: string;
  cep?: string;
  logradouro?: string;
  numero?: string;
  bairro?: string;
  cidade?: string;
  uf?: string;
  // Valor efetivamente pago pelo comprador (ja liquido de qualquer desconto
  // do vendedor aplicado na propria Shopee) e frete cobrado, quando houver.
  valorTotalPago?: number;
  valorFrete?: number;
  valorDesconto?: number;
};

export function extractNfeDadosExtras(pedido: Pedido): NfeDadosExtras {
  const extras = (pedido.dadosExtras as { nfe?: NfeDadosExtras } | null) ?? null;
  return extras?.nfe ?? {};
}

export class NfePayloadError extends Error {}

/**
 * Monta o payload aceito por POST /v2/nfe da Focus NFe a partir de um
 * pedido interno. O valor da nota reflete sempre o que o comprador
 * realmente pagou (dado importado da Shopee) — nunca um percentual
 * arbitrario. Descontos so entram se corresponderem a um desconto real
 * concedido ao comprador.
 */
export function buildNfePayload(params: {
  pedido: Pedido;
  itens: ItemPedido[];
  produtosPorId: Map<number, Produto>;
  config: ConfiguracaoFiscal;
  overrideCpfCnpj?: string;
}): Record<string, unknown> {
  const { pedido, itens, produtosPorId, config } = params;
  const extras = extractNfeDadosExtras(pedido);

  if (!config.cnpj || !config.razaoSocial || !config.uf || !config.municipio) {
    throw new NfePayloadError(
      "Configuracao fiscal incompleta. Preencha CNPJ, razao social, municipio e UF do emitente antes de emitir notas."
    );
  }
  if (itens.length === 0) {
    throw new NfePayloadError("Este pedido nao tem itens cadastrados — nao e possivel emitir a nota.");
  }

  const cpfCnpjDestinatario = (params.overrideCpfCnpj || extras.cpfCnpjComprador || "").replace(/\D/g, "");
  if (!cpfCnpjDestinatario) {
    throw new NfePayloadError(
      "CPF/CNPJ do comprador nao informado para este pedido. Informe manualmente antes de emitir a nota."
    );
  }

  const ufDestino = (extras.uf || "").toUpperCase() || config.uf;
  const interestadual = ufDestino !== config.uf;
  const cfop = interestadual ? config.cfopInterestadual : config.cfopInterno;

  const itemsPayload = itens.map((item, idx) => {
    const produto = item.produtoId ? produtosPorId.get(item.produtoId) : undefined;
    const ncm = produto?.ncm || config.ncmPadrao;
    if (!ncm) {
      throw new NfePayloadError(
        `Produto "${item.nomeProduto ?? item.skuAnuncio ?? idx + 1}" sem NCM cadastrado e sem NCM padrao configurado. Cadastre o NCM do produto ou defina um NCM padrao na Configuracao Fiscal.`
      );
    }
    const quantidade = item.quantidade ?? 1;
    const valorUnitario = Number(item.precoUnitario ?? 0);
    return {
      numero_item: idx + 1,
      codigo_produto: item.skuAnuncio || String(item.produtoId ?? idx + 1),
      descricao: item.nomeProduto || "Produto",
      cfop,
      codigo_ncm: ncm,
      unidade_comercial: "UN",
      quantidade_comercial: quantidade,
      valor_unitario_comercial: valorUnitario,
      valor_bruto: Number((valorUnitario * quantidade).toFixed(2)),
      unidade_tributavel: "UN",
      quantidade_tributavel: quantidade,
      valor_unitario_tributavel: valorUnitario,
      icms_origem: 0,
      icms_situacao_tributaria: config.csosnPadrao,
      pis_situacao_tributaria: "07",
      cofins_situacao_tributaria: "07",
      indicador_total: 1,
    };
  });

  const valorProdutos = Number(
    itemsPayload.reduce((acc, it) => acc + it.valor_bruto, 0).toFixed(2)
  );
  const valorFrete = Number(extras.valorFrete ?? 0);
  const valorDesconto = Number(extras.valorDesconto ?? 0);
  // Valor total da nota = o que o comprador realmente pagou. Se a Shopee
  // nao informou o total explicitamente, calculamos produtos + frete - desconto.
  const valorTotal = Number(
    (extras.valorTotalPago ?? valorProdutos + valorFrete - valorDesconto).toFixed(2)
  );

  return {
    natureza_operacao: config.naturezaOperacaoPadrao,
    data_emissao: new Date().toISOString(),
    tipo_documento: 1, // saida
    local_destino: interestadual ? 2 : 1,
    finalidade_emissao: 1, // normal
    consumidor_final: 1,
    presenca_comprador: 2, // nao presencial, internet

    cnpj_emitente: config.cnpj,
    nome_emitente: config.razaoSocial,
    nome_fantasia_emitente: config.nomeFantasia || undefined,
    logradouro_emitente: config.logradouro || undefined,
    numero_emitente: config.numero || undefined,
    bairro_emitente: config.bairro || undefined,
    municipio_emitente: config.municipio,
    uf_emitente: config.uf,
    cep_emitente: config.cep || undefined,
    inscricao_estadual_emitente: config.inscricaoEstadual || undefined,
    regime_tributario_emitente: config.regimeTributario,

    nome_destinatario: pedido.clienteNome || "Consumidor",
    ...(cpfCnpjDestinatario.length > 11
      ? { cnpj_destinatario: cpfCnpjDestinatario }
      : { cpf_destinatario: cpfCnpjDestinatario }),
    indicador_inscricao_estadual_destinatario: 9, // nao contribuinte (consumidor final)
    logradouro_destinatario: extras.logradouro || undefined,
    numero_destinatario: extras.numero || undefined,
    bairro_destinatario: extras.bairro || undefined,
    municipio_destinatario: extras.cidade || undefined,
    uf_destinatario: ufDestino,
    cep_destinatario: extras.cep || undefined,
    pais_destinatario: "Brasil",
    telefone_destinatario: extras.telefoneComprador || undefined,

    valor_frete: valorFrete,
    valor_desconto: valorDesconto,
    valor_produtos: valorProdutos,
    valor_total: valorTotal,
    modalidade_frete: 9, // sem frete (frete embutido no valor do produto, salvo cobranca separada acima)

    items: itemsPayload,
  };
}
