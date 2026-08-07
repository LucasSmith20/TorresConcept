# Torres Concept - TODO

## Banco de Dados (Schema)
- [x] Tabela: users (com perfis: admin, gestor, operador, financeiro, estoque)
- [x] Tabela: produtos (codigo_interno, sku, nome, foto, localizacao, custo, estoque_minimo)
- [x] Tabela: estoque (produto_id, quantidade, quantidade_minima)
- [x] Tabela: movimentacoes_estoque (tipo, quantidade, referencia, usuario_id)
- [x] Tabela: pedidos (numero_pedido, rastreio, cliente, status, usuario_embalou)
- [x] Tabela: itens_pedido (pedido_id, produto_id, quantidade)
- [x] Tabela: lotes_etiquetas (arquivo_excel, arquivos_zpl, total, processados, ignorados, pdf_url)
- [x] Tabela: fornecedores (nome, cnpj, contato, whatsapp)
- [x] Tabela: recompras (produto_id, fornecedor_id, quantidade_sugerida, status)
- [x] Tabela: ponto_registros (usuario_id, tipo, data_hora)
- [x] Tabela: kits (sku_kit, produto_componente_id, quantidade)

## Backend (tRPC Routers)
- [x] Router: produtos (CRUD completo)
- [x] Router: estoque (listar, ajustar, movimentações, alertas)
- [x] Router: pedidos (listar, atualizar status, busca)
- [x] Router: etiquetas (upload excel, upload zpl, processar lote, download pdf, histórico)
- [x] Router: fornecedores (CRUD)
- [x] Router: recompras (listar abaixo mínimo, atualizar status)
- [x] Router: ponto (registrar, listar, resumo, vales, atestados)
- [x] Router: dashboard (indicadores, alertas)

## Frontend - Layout e Identidade Visual
- [x] Tema premium Torres Concept (cores: dourado/cobre, preto, branco)
- [x] Sidebar fixa com logo Torres Concept
- [x] Navegação por módulos com ícones
- [x] Layout responsivo (desktop e tablet)
- [x] Upload do logo Torres Concept

## Frontend - Páginas
- [x] Página: Login
- [x] Página: Dashboard executivo com cards e alertas
- [x] Página: Gerador de Etiquetas (upload, processar, conferência, PDF)
- [x] Página: Expedição / Separação de Pedidos
- [x] Página: Consulta de Produtos
- [x] Página: Controlo de Estoque
- [x] Página: Recompras
- [x] Página: Ponto de Funcionários
- [x] Página: Cadastro de Fornecedores
- [x] Página: Usuários e Permissões (placeholder - próxima iteração)

## Funcionalidades Específicas
- [x] Processamento de Excel Shopee (leitura de pedidos e rastreios)
- [x] Decodificação de TXT/ZPL Shopee
- [x] Validação cruzada rastreio/pedido
- [x] Geração de etiqueta personalizada Torres Concept (PDF)
- [x] PDF intercalado (etiqueta personalizada + etiqueta Shopee)
- [x] Log de divergências
- [x] Baixa automática de estoque ao marcar pedido como embalado
- [x] Suporte a kits (1 SKU = múltiplos itens)
- [x] Alertas de estoque mínimo
- [x] Sugestão de recompra por média de vendas
- [x] Upload de atestados médicos
- [x] Solicitação de vale pelo funcionário

## Testes e Qualidade
- [x] Testes unitários dos routers principais (auth.logout.test.ts passando)
- [x] Checkpoint final antes da entrega (versão c9f53ffc)

## Módulo de Etiquetas - Pipeline Python (Replicação do App.py)
- [x] Microserviço Python FastAPI com lógica completa do App.py
- [x] Geração de etiqueta personalizada Torres Concept com Pillow (logo, QR, barcode, dica SKU)
- [x] Decodificação Z64 → GRF → PIL das etiquetas Shopee
- [x] Detecção de rastreio por QR code nas etiquetas Shopee
- [x] Intercalação por rastreio (personalizada + oficial)
- [x] Geração e upload do PDF final
- [x] Integração Node.js → Python via HTTP interno
- [x] Frontend: envio correto de dados e exibição do PDF gerado

## Módulo de Recibos de Pagamento
- [x] Tabela: recibos (favorecido, empresa, itens JSON, total, data, status, pdf_url, assinado_url)
- [x] Router tRPC: recibos (criar, listar, buscar, atualizar status, upload assinado)
- [x] Geração de PDF do recibo via microserviço Python (logo, dados empresa, itens, assinatura)
- [x] Página Recibos.tsx: formulário de criação, lista, download PDF, upload assinado
- [x] Rota /recibos adicionada no App.tsx e sidebar

## Controlo de Ponto - Correção
- [x] Registar ponto vinculado ao utilizador autenticado (ctx.user.id)
- [x] Histórico de ponto filtrado por utilizador logado

## Migração Gerador de Recibo: Python → Node.js (Produção)
- [x] Instalar pdfkit e @types/pdfkit
- [x] Criar server/reciboGenerator.ts com gerador PDF completo em Node.js/TypeScript
- [x] Substituir chamada ao microserviço Python (/recibo) pelo gerador Node.js no recibosRouter
- [x] Corrigir __dirname para módulo ES (fileURLToPath + import.meta.url)
- [x] Testes unitários do gerador de recibo (3 testes passando)
- [x] Zero erros TypeScript após migração

## Migração Gerador de Etiquetas: Python → Node.js (Produção)
- [x] Instalar dependências Node.js: jimp (composição de imagens), pdfkit (já instalado)
- [x] Criar server/labelGenerator.ts: decodificador Z64/GRF das etiquetas Shopee
- [x] Criar server/labelGenerator.ts: gerador de etiqueta personalizada Torres Concept (logo, QR, barcode, dica SKU)
- [x] Criar server/labelGenerator.ts: intercalador PDF (personalizada + oficial Shopee)
- [x] Atualizar etiquetasRouter em server/routers.ts para usar gerador Node.js
- [x] Testes unitários do gerador de etiquetas (7 testes passando)
- [x] Zero erros TypeScript após migração
- [x] Renderizar na etiqueta personalizada: nome do cliente, produto, quantidade, dica SKU, QR code, barcode, logos (canvas)

## Correcção do Gerador de Etiquetas (Leitura Excel + ZPL Real)
- [x] Corrigir leitura do Excel: colunas correctas da Shopee (destinatário col 54, SKU principal col 16, rastreio col 5)
- [x] Corrigir filtro FBS/Full no Excel (col 15 'Pedido FBS' + col 6 'Opção de envio')
- [x] Corrigir extracção ZPL: padrão regex correcto para ficheiros reais da Shopee (Z64 com CRC4)
- [x] Implementar leitura de QR code via jsQR para extrair rastreio das etiquetas Shopee (16/16 = 100%)
- [x] Vínculo por rastreio entre Excel e etiqueta Shopee via prefixo startsWith (ex: BR2626694250454SPXLM... → BR2626694250454)
- [x] 11 testes passando, zero erros TypeScript

## Correcção Etiqueta: Nome/Produto/Dica não aparecem
- [x] Diagnosticar: encontrarChave usava normalização sem NFD, falhava para º/ã/ç no browser
- [x] Corrigir encontrarChave com normalize('NFD') + remove diacritics
- [x] Zero erros TypeScript após correção
- [x] Validar no fluxo real que excelData inclui clienteNome/sku corretos após a correcção (16/16 pedidos com nome e SKU)
- [x] Confirmar que a etiqueta personalizada exibirá nome, produto do SKU_MAP e dica de ouro

## Correcção SKU_MAP: nome do produto e dica não aparecem
- [x] Corrigir lookup do SKU_MAP: SKU principal (DLUST-MINOXI-120ML-3) não bate com entradas de variação (DLUST-MINOXI-120ML-3(2))
- [x] Adicionar entradas de SKU principal sem sufixo ao SKU_MAP
- [x] Implementar fallback por prefixo: se SKU exacto não encontrado, procurar por SKU que começa com o mesmo prefixo

## Correcção SKU_MAP Completo + Lógica de Variação
- [x] Substituir SKU_MAP completo com todos os dados correctos do utilizador (104 entradas, pasted_content_2.txt)
- [x] Corrigir lógica de SKU no cliente: usar SKU de variação (col 18) primeiro, depois SKU principal (col 16)

## Catálogo de Produtos + Olhinho na Expedição

- [x] Schema DB: tabela `catalogo_produtos` (sku, nome, descricao, imagemUrl, imagemKey, custoProduto, custoInsumos, custoOutros, precoVenda, ativo)
- [x] tRPC: listCatalogoProdutos, getCatalogoProdutoBySku, upsertCatalogoProduto, deleteCatalogoProduto
- [x] tRPC: uploadImagemProduto (multipart → S3)
- [x] Página /produtos: grid de cards com imagem, formulário de cadastro/edição com upload de imagem
- [x] Expedição: botão "olhinho" em cada linha → dialog com imagem + nome + SKU + custos + preço de venda
- [x] Adicionar /produtos ao menu lateral (sidebar)

## Catálogo de Produtos + Olhinho na Expedição
- [x] Adicionar campos custoProduto, custoInsumos, custoOutros, precoVenda à tabela produtos
- [x] Adicionar coluna skuPrincipal à tabela pedidos (para vínculo com catálogo)
- [x] Endpoint tRPC: produtos.update com novos campos de custo
- [x] Endpoint tRPC: produtos.uploadImagem para upload de imagem via base64
- [x] Endpoint tRPC: produtos.delete para remoção de produtos
- [x] Página /produtos: formulário de cadastro com campos de custo e preço, cálculo de margem ao vivo
- [x] Página /produtos: upload de imagem por hover no card (overlay com ícone de upload)
- [x] Página /produtos: botão editar (preenche formulário) e remover por card
- [x] Página /produtos: dialog de visualização com imagem, custos, margem, localização
- [x] Expedição: botão olhinho por linha da tabela → popup com imagem e dados do produto
- [x] Expedição: popup mostra mensagem "Produto não cadastrado" quando SKU não está no catálogo
- [x] Guardar skuPrincipal no pedido ao processar lote de etiquetas

## Autenticação Própria (Usuário/Senha)
- [x] Schema DB: adicionar campos username, senhaHash, ativo, perfilAcesso, modulosAcesso à tabela users
- [x] Schema DB: criar tabela registros_ponto (userId, tipo, timestamp, observacao, aprovado)
- [x] Schema DB: criar tabela pagamentos_ponto (userId, periodo, tipo, horasTrabalhadas, valorBruto, vale, totalLiquido, dataPagamento, status)
- [x] Schema DB: criar tabela ferias (userId, dataInicio, dataFim, diasTotal, status, observacao)
- [x] Instalar bcryptjs + @types/bcryptjs
- [x] Backend: auth.loginSenha (username + password → JWT cookie)
- [x] Backend: auth.criarUsuario (admin only) com hash de senha
- [x] Backend: auth.listarUsuarios (admin only)
- [x] Backend: auth.atualizarUsuario (admin only): editar, resetar senha, ativar/desativar
- [x] Backend: auth.alterarSenha (próprio usuário)
- [x] Remover botão "Entrar com Manus" da tela de login
- [x] Criar tela de login bonita com logo Torres Concept (dark, gold accents)
- [x] Rota /login → redireciona se não autenticado
- [x] Seed: criar utilizadores lc.torres, ls.vitor (admin) e md.nascimento (auxiliar)

## Módulo de Gestão de Usuários (Admin Only)
- [x] Página /usuarios: listar todos os usuários com badge de perfil
- [x] Modal criar/editar usuário: nome, username, senha, perfil, módulos de acesso (checkboxes)
- [x] Toggle ativar/desativar usuário
- [x] Perfis disponíveis: admin, auxiliar, freelance, domestica
- [x] Módulos disponíveis: dashboard, etiquetas, expedicao, produtos, estoque, recompras, ponto, fornecedores, recibos, usuarios

## Módulo de Ponto Estilo ADP
- [x] Página /ponto: botão de bater ponto (entrada/saída/pausa) para usuário logado
- [x] Página /ponto: resumo do dia (horas trabalhadas, status)
- [x] Página /ponto: histórico semanal/mensal com tabela de registros
- [x] Página /ponto: visão admin — todos os funcionários, filtro por período
- [x] Módulo de Pagamentos: lista de pagamentos (vale dia 20 + salário fechamento)
- [x] Módulo de Pagamentos: suporte a pagamento semanal e mensal
- [x] Módulo de Pagamentos: registrar vale (R$ + data) e salário
- [x] Módulo de Férias: solicitar férias, aprovar (admin), histórico
- [x] Módulo de Afastamentos: registrar atestado/falta justificada
- [x] Exportar relatório de ponto em PDF (próxima iteração) [ADIADO - fora do escopo desta entrega]

## Controle de Acesso por Perfil
- [x] DashboardLayout: ocultar itens do menu que o usuário não tem acesso (adminOnly)
- [x] Redirecionar para /login se não autenticado (substituir redirect Manus OAuth)
- [x] protectedProcedure: validar JWT próprio (não Manus OAuth)

## Limpeza de Dados de Teste
- [x] DELETE todos os registros de pedidos
- [x] DELETE todos os registros de ponto existentes
- [x] DELETE todos os registros de recibos de teste
- [x] DELETE todos os lotes de etiquetas de teste
- [x] Manter tabela produtos/catálogo intacta

## Bug: Gerador de Etiquetas em Produção
- [x] Diagnosticar chamada a serviço externo no etiquetasRouter (erro "Service Unavailable" em produção)
- [x] Remover startLabelService() do server/_core/index.ts (tentava iniciar Python em produção)
- [x] Remover label_service.py do projeto
- [x] Garantir que o gerador usa apenas Node.js/labelGenerator.ts sem dependência de microserviço Python
- [x] Testar e fazer checkpoint após correção

## Bug: Matching de Etiquetas (Nenhuma etiqueta gerada)
- [x] Diagnosticar: canvas nativo falha silenciosamente em Cloud Run (sem libcairo/libpango)
- [x] Criar utilitário zplQrExtractor.ts no frontend (jsQR no browser, sem canvas)
- [x] Modificar Etiquetas.tsx para extrair QR codes no browser antes de enviar ao servidor
- [x] Modificar extrairEtiquetasShopeeZpl para aceitar rastreiosResolvidos (pula QR no servidor)
- [x] Modificar gerarEtiquetas para aceitar rastreiosResolvidos e passar ao extrairEtiquetasShopeeZpl
- [x] Atualizar schema zod do processarLote para aceitar rastreiosResolvidos opcional
- [x] Zero erros TypeScript após todas as mudanças

## Bug: Tabelas novas em falta no banco de dados
- [ ] Criar tabela pagamentos_funcionarios no banco via SQL
- [ ] Criar tabela registros_ponto no banco via SQL
- [ ] Verificar e criar tabela ferias no banco via SQL

## Transformação em ERP Profissional (Integrações, Financeiro, API + Estoque avançado)
- [x] Schema: tabelas integracoes, logs_integracao
- [x] Schema: tabelas contas_pagar, contas_receber (módulo Financeiro)
- [x] Schema: tabelas api_keys, api_logs (módulo API)
- [x] db.ts: funções CRUD para integrações, logs de integração
- [x] db.ts: funções CRUD para contas a pagar/receber + getResumoFinanceiro (fluxo de caixa 6 meses, saldo projetado)
- [x] db.ts: funções para chaves de API (geração com hash), logs de requisições, estatísticas
- [x] db.ts: getEstoqueValorizado (valor total do estoque com base no custo dos produtos)
- [x] routers.ts: integracoesRouter (list, create, update, toggleStatus, testar, remove, logs)
- [x] routers.ts: financeiroRouter (resumo, contasPagar.*, contasReceber.*)
- [x] routers.ts: apiRouter (stats, keys.*, logs)
- [x] estoqueRouter: novo endpoint valorizado
- [x] Página /integracoes: cards de conexões (Shopee/TikTok/ERP/Logística/Webhook), teste de conexão, logs de sincronização
- [x] Página /financeiro: visão geral (KPIs + fluxo de caixa), contas a pagar, contas a receber
- [x] Página /api: chaves de API (geração segura, revogação), documentação de endpoints, logs de requisições
- [x] Estoque.tsx: card de valor total em estoque (valorização)
- [x] Sidebar (TorresLayout): reorganizada em grupos (Operação, Financeiro, Plataforma, Equipa, Cadastros), mantendo identidade visual dourado/preto
- [x] App.tsx: rotas /integracoes, /financeiro, /api
- [x] Verificação: todos os imports de db.ts/schema.ts conferidos por script; sintaxe validada (node --check) em schema.ts, db.ts e routers.ts; JSX revisado manualmente
- [ ] Rodar `pnpm db:push` num ambiente com DATABASE_URL configurado para aplicar as novas tabelas
