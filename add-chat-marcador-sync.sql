-- Marcador da sonda incremental da sync de chat (patch v3): guarda, na linha
-- da conversa, o latest_message_id (de get_conversation_list) que vigorava
-- quando a conversa foi processada pela última vez. A sonda compara esse
-- marcador com o latest_message_id atual da lista e pula a conversa quando
-- bate — sem depender de a última mensagem estar na tabela de mensagens.
ALTER TABLE "conversas_shopee" ADD COLUMN IF NOT EXISTS "ultimaMensagemIdSincronizada" varchar(100);
