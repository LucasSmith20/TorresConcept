/**
 * Testa o novo fluxo: rastreios resolvidos passados diretamente ao gerarEtiquetas
 * Simula o que o frontend faz (jsQR no browser) passando os rastreios já conhecidos
 */
import { gerarEtiquetas } from "./server/labelGenerator";
import * as fs from "fs";

// Rastreios que o jsQR no browser vai extrair dos ficheiros ZPL
// (estes são os rastreios curtos que o QR code contém)
const rastreiosResolvidos: Record<string, string> = {
  "1.txt:1":  "BR2626694250454",
  "1.txt:2":  "BR2628514893146",
  "1.txt:3":  "BR2670809772291",
  "1.txt:4":  "BR2638793106364",
  "1.txt:5":  "BR264197973699E",
  "1.txt:6":  "BR2664115987690",
  "1.txt:7":  "BR263556834864N",
  "1.txt:8":  "BR263579146333A",
  "2.txt:9":  "BR260027596209E",
  "2.txt:10": "BR263216027936L",
  "2.txt:11": "BR264339243212I",
  "2.txt:12": "BR265335719674C",
  "2.txt:13": "BR263544051574K",
  "2.txt:14": "BR267009540665G",
  "2.txt:15": "BR267992132200F",
  "2.txt:16": "BR269596524097I",
};

const zpl1 = fs.readFileSync("/home/ubuntu/upload/1.txt", "utf-8");
const zpl2 = fs.readFileSync("/home/ubuntu/upload/2.txt", "utf-8");

const orders = [
  { order_id: "260516GDWNH2YP", recipient: "Cliente 1", sku: "DLUST-MINOXI-120ML", qty: 1, tracking: "BR2626694250454SPXLM14907342" },
  { order_id: "260516GX3ME55U", recipient: "Cliente 2", sku: "DLUST-MINOXI-120ML", qty: 1, tracking: "BR2628514893146SPXLM16136849" },
  { order_id: "260516H45Y9NWU", recipient: "Cliente 3", sku: "DLUST-MINOXI-120ML", qty: 1, tracking: "BR2670809772291SPXLM14911305" },
  { order_id: "260516H5BF2B1X", recipient: "Cliente 4", sku: "DLUST-MINOXI-120ML", qty: 1, tracking: "BR2638793106364SPXLM14903546" },
  { order_id: "260516JQG8GSX9", recipient: "Cliente 5", sku: "DLUST-MINOXI-120ML", qty: 1, tracking: "BR264197973699E" },
  { order_id: "260517JWXFWTDN", recipient: "Cliente 6", sku: "DLUST-MINOXI-120ML", qty: 1, tracking: "BR2664115987690SPXLM14915128" },
  { order_id: "260517K1BT11XH", recipient: "Cliente 7", sku: "DLUST-MINOXI-120ML", qty: 1, tracking: "BR263556834864N" },
  { order_id: "260517K31AT2CW", recipient: "Cliente 8", sku: "DLUST-MINOXI-120ML", qty: 1, tracking: "BR263579146333A" },
  { order_id: "260517K3J7GMH1", recipient: "Cliente 9", sku: "DLUST-MINOXI-120ML", qty: 1, tracking: "BR260027596209E" },
  { order_id: "260517K4VGUFNM", recipient: "Cliente 10", sku: "DLUST-MINOXI-120ML", qty: 1, tracking: "BR263216027936L" },
  { order_id: "260517K8XNETAE", recipient: "Cliente 11", sku: "DLUST-MINOXI-120ML", qty: 1, tracking: "BR264339243212I" },
  { order_id: "260517KC6QPPFY", recipient: "Cliente 12", sku: "DLUST-MINOXI-120ML", qty: 1, tracking: "BR265335719674C" },
  { order_id: "260517KG2YJ989", recipient: "Cliente 13", sku: "DLUST-MINOXI-120ML", qty: 1, tracking: "BR263544051574K" },
  { order_id: "260517KGUUWN3N", recipient: "Cliente 14", sku: "DLUST-MINOXI-120ML", qty: 1, tracking: "BR267009540665G" },
  { order_id: "260517KMHSMDQ0", recipient: "Cliente 15", sku: "DLUST-MINOXI-120ML", qty: 1, tracking: "BR267992132200F" },
  { order_id: "260517KN20DUXS", recipient: "Cliente 16", sku: "DLUST-MINOXI-120ML", qty: 1, tracking: "BR269596524097I" },
];

const zplFiles = [
  { name: "1.txt", content: zpl1 },
  { name: "2.txt", content: zpl2 },
];

console.log("Testando gerarEtiquetas COM rastreiosResolvidos (novo fluxo frontend)...");

const result = await gerarEtiquetas(orders, zplFiles, rastreiosResolvidos);
console.log(`\nResultado: processados=${result.processados}, semEtiqueta=${result.semEtiqueta}, pdfSize=${result.pdfBuffer.length}`);
console.log("Log:");
for (const l of result.log) {
  console.log(`  [${l.posicao}] ${l.pedido}: ${l.status} (tracking=${l.trackingExcel}, origem=${l.origemVinculo})`);
}

if (result.processados === 16 && result.semEtiqueta === 0) {
  console.log("\n✅ SUCESSO: 16/16 etiquetas geradas com rastreiosResolvidos!");
  fs.writeFileSync("/tmp/test-rastreios-resolvidos.pdf", result.pdfBuffer);
  console.log("PDF salvo em /tmp/test-rastreios-resolvidos.pdf");
} else {
  console.log(`\n❌ FALHOU: apenas ${result.processados}/16 etiquetas geradas`);
  process.exit(1);
}
