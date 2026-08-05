// Test script to run gerarEtiquetas with real files
import { readFileSync } from "fs";
import * as XLSX from "xlsx";
import { gerarEtiquetas, normalizarRastreio } from "./server/labelGenerator";

function normKey(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/gi, "")
    .toLowerCase();
}
function encontrarChave(keys: string[], patterns: string[]): string | undefined {
  return keys.find((k) => patterns.some((p) => normKey(k).includes(normKey(p))));
}

async function main() {
  // Read Excel
  const excelBuffer = readFileSync("/home/ubuntu/upload/Order.toship.order_creation_date.20260416_20260516(1).xlsx");
  const wb = XLSX.read(excelBuffer);
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: "" });
  const keys = Object.keys(rows[0]);
  
  const pedidoKey = encontrarChave(keys, ["iddopedido", "numerodopedido", "orderno", "pedido", "orderid"]);
  const rastreioKey = encontrarChave(keys, ["numeroderastreamento", "tracking", "rastreio", "rastreamento"]);
  const nomeKey = encontrarChave(keys, ["nomedodestinatario", "nomededestinatario", "destinatario", "recipient"]);
  const skuVariacaoKey = encontrarChave(keys, ["numerodereferenciasku", "referenciasku", "skuvariacao"]);
  const skuPrincipalKey = encontrarChave(keys, ["nºdereferenciadoskuprincipal", "ndereferenciadoskuprincipal", "ndereferenciado", "skuprincipal"]);
  const skuKey = skuVariacaoKey || skuPrincipalKey;
  const qtyKey = encontrarChave(keys, ["quantidade", "qty", "quantity", "qtd"]);
  const fbsKey = encontrarChave(keys, ["pedidofbs", "fbs"]);
  const shippingKey = encontrarChave(keys, ["opcaodeenvio", "shippingoption", "envio"]);
  
  console.log("Keys found:", { pedidoKey, rastreioKey, nomeKey, skuKey, qtyKey, fbsKey, shippingKey });
  
  const pedidosMap = new Map<string, { numeroPedido: string; tracking: string; nome: string; sku: string; qty: number }>();
  
  for (const row of rows) {
    const numeroPedido = String(pedidoKey ? row[pedidoKey] : "").trim();
    if (!numeroPedido || numeroPedido === "nan") continue;
    const fbsVal = String(fbsKey ? row[fbsKey] : "").trim().toLowerCase();
    const shippingVal = String(shippingKey ? row[shippingKey] : "").trim().toLowerCase();
    if (fbsVal === "yes" || fbsVal === "sim" || shippingVal === "full") {
      console.log(`  Skipping FBS/Full: ${numeroPedido}`);
      continue;
    }
    const tracking = rastreioKey ? String(row[rastreioKey]).trim() : "";
    const nome = nomeKey ? String(row[nomeKey]).trim() : "Cliente";
    const sku = skuKey ? String(row[skuKey]).trim() : "";
    const qty = qtyKey ? Number(row[qtyKey]) || 1 : 1;
    
    if (!pedidosMap.has(numeroPedido)) {
      pedidosMap.set(numeroPedido, { numeroPedido, tracking, nome, sku, qty });
    }
  }
  
  const orders = Array.from(pedidosMap.values()).map(p => ({
    order_id: p.numeroPedido,
    recipient: p.nome,
    sku: p.sku,
    qty: p.qty,
    tracking: p.tracking,
  }));
  
  console.log(`\nOrders to process: ${orders.length}`);
  for (const o of orders.slice(0, 5)) {
    console.log(`  ${o.order_id}: tracking=${o.tracking}, trackingNorm=${normalizarRastreio(o.tracking)}`);
  }
  
  // Read ZPL files
  const zplFiles = [
    { name: "1.txt", content: readFileSync("/home/ubuntu/upload/1.txt", "utf8") },
    { name: "2.txt", content: readFileSync("/home/ubuntu/upload/2.txt", "utf8") },
  ];
  
  console.log("\nRunning gerarEtiquetas...");
  try {
    const result = await gerarEtiquetas(orders, zplFiles);
    console.log(`\nResult: processados=${result.processados}, semEtiqueta=${result.semEtiqueta}, pdfSize=${result.pdfBuffer.length}`);
    console.log("Log:");
    for (const l of result.log) {
      console.log(`  [${l.posicao}] ${l.pedido}: ${l.status} (tracking=${l.trackingExcel}, origem=${l.origemVinculo})`);
    }
  } catch (e) {
    console.error("ERROR:", e);
  }
}

main().catch(console.error);
