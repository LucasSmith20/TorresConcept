# Demanda: controle de prazos da expedição (Entrega Rápida 11h / Normal 15h), alertas no WhatsApp e sincronização de status com a Shopee

> **Para o assistente que vai implementar:** leia tudo antes de começar.
> - Entregue **por fases, uma de cada vez**, e só avance quando os critérios de aceite da fase forem conferidos pelo Lucas.
> - **Não crie pastas novas** no repositório: o Lucas sobe os arquivos pelo GitHub web. Use arquivos soltos nas pastas que já existem.
> - **Não reescreva** o fluxo de etiquetas que já está funcionando (`server/etiquetasLote.ts`, `client/src/lib/etiquetasLote.ts`, `EtiquetasLotePanel.tsx`). Só acrescente.
> - Horários sempre no fuso **America/Sao_Paulo**.

---

## 1. Objetivo

Garantir, todo dia, que **nenhum pedido fique para trás**:

| Tipo de entrega | Pedidos + NF no sistema até | Etiquetas ZPL importadas | Despacho (coleta) até |
|---|---|---|---|
| **Entrega Rápida** | **11:00** | logo após as 11:00 | **12:00** |
| **Normal** | **15:00** | logo após as 15:00 | **16:00** |

**Como o Lucas trabalha:**
1. Às 11:00 (rápida) e às 15:00 (normal), todos os pedidos já precisam estar no sistema com a NF gerada.
2. Aí ele entra na Shopee, gera as etiquetas ZPL e importa no sistema.
3. A equipe imprime, separa e despacha.

---

## 2. O que já existe (não refazer)

- **Pedidos:** tabela `pedidos`, com `numeroPedido`, `numeroRastreio`, `clienteNome`, `status`, `dadosExtras` e `etiquetaUrl`. O tipo de entrega fica em `dadosExtras.opcaoEnvio` (`"Entrega Rápida"` ou outro).
- **Status de pedido no banco:** `em_separacao`, `etiqueta_gerada`, `etiqueta_impressa`, `separado`, `embalado`, `despachado`, `cancelado`, `nao_pago`.
- **Etiquetas:** upload de ZPL na Expedição, vínculo pelo nº do pedido, impressão com trava (`etiqueta_impressoes`) e status automático **Etiqueta Gerada / Etiqueta Impressa**.
- **Integração Shopee (`server/shopee/sync.ts`):** existe, **mas a loja cadastrada está em `ambiente: sandbox`** e a última sincronização de pedidos foi em ago/2026. Hoje os pedidos entram por importação da planilha exportada da Shopee (`dadosExtras.origemImport = "shopee-export-..."`).
- **WhatsApp:** **não existe integração**. Os campos `whatsapp` que aparecem no código são só cadastro de fornecedor.
- **Agendamento:** **não existe** nenhum cron ou tarefa agendada. O backend roda no **Render plano Free, que "dorme"**: um `setInterval` dentro do servidor **não é confiável**.

---

## 3. Fases

### FASE 1 — Proteção contra pedido repetido (fazer primeiro)

Hoje o banco **não tem índice único** em `pedidos.numeroPedido`. No momento não há duplicados (conferido: 1.923 pedidos, 0 números repetidos), mas nada impede que apareçam.

1. **SQL no Supabase:** antes, confirmar que continua sem duplicados; depois criar o índice único.
   ```sql
   select "numeroPedido", count(*) from pedidos group by 1 having count(*) > 1;  -- tem que voltar vazio
   create unique index if not exists pedidos_numero_pedido_uniq on pedidos ("numeroPedido");
   ```
2. Toda criação de pedido (importação da planilha, sync Shopee, criação manual) passa a usar **upsert** pelo `numeroPedido` (`insert ... on conflict ("numeroPedido") do update`). Nunca usar insert puro.
3. **Etiquetas repetidas no upload.** O sistema tem que **avisar** na tela, num card vermelho com a lista, quando:
   - o mesmo nº do pedido aparece em 2 etiquetas do mesmo lote;
   - o mesmo rastreio aparece 2 vezes;
   - o pedido **já tinha etiqueta**. Hoje ela é substituída sem avisar. Deve mostrar "X etiquetas substituíram uma etiqueta anterior" com a lista;
   - a etiqueta é de um pedido **já impresso**. Hoje é pulada; deve aparecer em destaque.
4. **Na importação de pedidos**, mostrar um resumo: novos, atualizados, sem mudança, e **ignorados por duplicidade** com a lista.

**Critério de aceite:**
- Tentar criar um pedido com número que já existe **não** gera uma segunda linha.
- Subir o mesmo ZIP 2 vezes mostra o aviso de etiquetas repetidas.

### FASE 2 — Atualização dos pedidos a cada 1 hora

**O que roda:** importar/atualizar os pedidos e gerar as notas fiscais dos pedidos novos, **a cada 1 hora, das 07:00 às 18:00**, todos os dias que a loja opera.

**Como agendar:** usar o **Supabase `pg_cron` + `pg_net`**. Ele chama um endpoint do backend, e isso também "acorda" o Render.
- Exemplo de endpoint: `POST /api/cron/atualizar-pedidos`, protegido por um header `x-cron-secret` com segredo em variável de ambiente.
- Alternativa: um agendador externo gratuito chamando o mesmo endpoint.

**De onde vêm os pedidos e os status:**
- **(a) Ideal: API Shopee em produção.** Passar a integração de `sandbox` para **produção** (autorizar a loja no Shopee Open Platform). Com isso o sync busca pedidos novos e **status atualizados** sem ninguém subir planilha.
- **(b) Enquanto a API não está liberada:** botão **"Atualizar com planilha da Shopee"** na Expedição. O Lucas, ou quem ele indicar, sobe a planilha exportada de Meus Pedidos, e o sistema faz **upsert** pelo nº do pedido, atualizando status, rastreio, cliente e itens.
- Nos dois casos, a mesma função de upsert e o mesmo mapeamento de status (Fase 4).

**Nota fiscal:**
- Confirmar com o Lucas onde a NF é emitida hoje: na própria Shopee ou pelo módulo `server/nfe` do sistema.
- Se for pelo sistema, a rotina horária emite a NF dos pedidos pagos que ainda não têm NF.
- Se for na Shopee, a rotina só **confere** se o pedido já tem NF e marca os que estão faltando.

**Critério de aceite:**
- A tabela de log mostra uma execução por hora, com horário, quantidade de novos, atualizados e erros.
- Um pedido novo na Shopee aparece no sistema em até 1 hora.

### FASE 3 — Painel de prazos na Expedição (visual moderno, sem confundir a equipe)

**Onde:** no topo da Expedição, **antes** do upload de etiquetas, dois cards grandes lado a lado: **⚡ Entrega Rápida** e **📦 Entrega Normal**.

**Cada card mostra:**
- **Corte e despacho:** "NF até 11:00 · Despacho até 12:00" (ou 15:00 / 16:00).
- **Contagem regressiva** até o próximo corte, com cor:
  - verde: mais de 1h;
  - amarelo: menos de 1h;
  - vermelho: passou do horário e ainda tem pendência.
- **Barra de progresso do dia** por etapa, com o número de pedidos em cada uma: Sem etiqueta → Etiqueta gerada → Impressa → Separado → Embalado → Despachado.
- **Pendências em destaque:** "3 pedidos sem NF", "5 sem etiqueta", "2 impressos e não despachados". Clicar filtra a tabela abaixo.

**Embaixo dos cards, os botões da rotina em sequência numerada**, sempre na mesma ordem, cada um com contador:
1. **Subir etiquetas (ZPL)**
2. **Imprimir pendentes (N)**
3. **Marcar separados (N)**
4. **Marcar despachados (N)**

**Regras dos botões:**
- O botão da etapa que está "na vez" fica destacado. Os outros ficam discretos. Botão sem nada a fazer fica **desativado**, com o texto "Nada pendente".
- Nada de botões soltos ou duplicados. Cada ação existe em **um lugar só**.
- Filtro rápido **Rápida / Normal / Todas** como abas, junto dos cards. Hoje é um select.
- **Visual:** moderno e premium, na mesma paleta da Torres (dourado `#f6bd5c`/`#e8a93d`, fundo `#faf8f3`), cantos arredondados, ícones, contadores grandes. Funciona no celular.

**Critério de aceite:** um funcionário novo entende, só olhando o painel, quantos pedidos faltam e qual é o próximo botão.

### FASE 4 — Status sempre igual ao da Shopee (despachado / concluído / cancelado)

Quando a coleta passa e a Shopee muda o pedido para **Enviado / Concluído**, o sistema muda para **Despachado** automaticamente. Se a Shopee cancelar, muda para **Cancelado**.

**Mapeamento sugerido** (confirmar os nomes exatos na resposta real da API ou na planilha):

| Shopee (API) | Shopee (planilha) | Torres Concept |
|---|---|---|
| `UNPAID` | Não pago | `nao_pago` |
| `READY_TO_SHIP`, `PROCESSED` | A Enviar | mantém o status interno (em_separacao / etiqueta_* / separado / embalado) |
| `SHIPPED`, `TO_CONFIRM_RECEIVE`, `COMPLETED` | Enviado, Concluído | `despachado` |
| `IN_CANCEL`, `CANCELLED` | Cancelado | `cancelado` |
| `TO_RETURN` | Devolução | manter e sinalizar (alerta) |

**Regras:**
- O status **nunca volta para trás** por causa da sincronização. Exceção: cancelamento, que sempre vale.
- Toda mudança vinda da Shopee grava um histórico com data, de → para e origem (`sync`, `planilha` ou `manual`).

**Critério de aceite:** um pedido despachado na Shopee aparece como **Despachado** no sistema na próxima execução horária.

### FASE 5 — Alertas no WhatsApp

**Pré-requisito:** o Lucas escolhe o provedor de envio e o número que vai receber. Opções comuns:
- **WhatsApp Cloud API** (oficial da Meta);
- **Z-API** ou **Evolution API** (mais simples de configurar).

As credenciais vão em variáveis de ambiente no Render, **nunca no código**.

**Disparos** (via `pg_cron`, como na Fase 2):

| Horário | Mensagem |
|---|---|
| **10:30** | ⚡ Rápida: faltam 30 min para o corte. X pedidos no sistema, Y sem NF. |
| **11:00** | ⚡ Rápida: pedidos atualizados no sistema. **Total: X** (com NF: X). Pode gerar as etiquetas ZPL na Shopee e importar. Se faltar algo, listar os nº dos pedidos. |
| **12:00** | ⚡ Rápida: conferência do despacho. X despachados, **Y ainda não despachados** (lista). |
| **14:30** | 📦 Normal: faltam 30 min para o corte. X pedidos, Y sem NF. |
| **15:00** | 📦 Normal: pedidos atualizados no sistema. **Total: X**. Pode gerar as etiquetas e importar. |
| **16:00** | 📦 Normal: conferência do despacho. X despachados, Y pendentes (lista). |
| a qualquer hora | 🔴 Etiquetas repetidas importadas, pedido duplicado bloqueado, falha na atualização horária, sync parado há mais de 2h. |

**Regras dos alertas:**
- Cada alerta é registrado numa tabela de log (horário, tipo, mensagem, enviado/erro), para não mandar o mesmo alerta duas vezes no mesmo dia.
- Se o envio do WhatsApp falhar, o alerta aparece no painel da Expedição.

**Critério de aceite:** nos horários da tabela, o Lucas recebe a mensagem com os números certos, que batem com o painel.

---

## 4. Decisões que o Lucas precisa tomar antes (perguntar a ele, não presumir)

1. **Nota fiscal:** é emitida na Shopee ou pelo módulo de NF-e do sistema?
2. **API Shopee:** vai pedir a liberação de produção agora? Se não, a atualização horária usa a planilha (Fase 2b). Quem sobe a planilha?
3. **WhatsApp:** qual provedor e qual número recebe os alertas? Só o Lucas, ou também os meninos?
4. **Dias de operação:** todos os dias? E sábado, domingo e feriado?
5. **Horário das execuções horárias:** 07:00 às 18:00 está bom?

---

## 5. Ordem de entrega

1. Fase 1 (duplicidade)
2. Fase 3 (painel; dá para fazer com os dados que já existem)
3. Fase 2 (atualização horária)
4. Fase 4 (status da Shopee)
5. Fase 5 (WhatsApp)

Em cada fase, entregar:
- a lista de arquivos alterados, nos caminhos exatos;
- o SQL a rodar no Supabase, se houver;
- os passos de teste do critério de aceite.
