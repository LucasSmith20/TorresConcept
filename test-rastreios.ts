/**
 * Testa o novo fluxo: rastreios resolvidos passados diretamente ao gerarEtiquetas
 * Simula o que o frontend faz (jsQR no browser) passando os rastreios já conhecidos
 */
import { gerarEtiquetas } from "./server/labelGenerator";
import * as fs from "fs";
import * as path from "path";

// Rastreios que o Python/jsQR encontrou nos ficheiros de teste
// (obtidos anteriormente via análise dos ZPL files)
const rastreiosResolvidos: Record<string, string> = {
  "1.txt:1": "BR2626694250454",
  "1.txt:2": "BR2626694250454",
  "2.txt:1": "BR2626694250454",
  "2.txt:2": "BR2626694250454",
};

// Carregar ficheiros
const zpl1 = fs.readFileSync("/home/ubuntu/upload/1.txt", "utf-8");
const zpl2 = fs.readFileSync("/home/ubuntu/upload/2.txt", "utf-8");

// Simular dados do Excel
const orders = [
  {
    order_id: "250416BQKJRPXT",
    recipient: "Cliente Teste",
    sku: "DLUST-MINOXI-120ML",
    qty: 1,
    tracking: "BR2626694250454SPXLM14907342",
  },
];

const zplFiles = [
  { name: "1.txt", content: zpl1 },
  { name: "2.txt", content: zpl2 },
];

console.log("Testando gerarEtiquetas com rastreiosResolvidos...");

// Primeiro: testar SEM rastreios resolvidos (simula falha em Cloud Run)
console.log("\n--- Teste 1: SEM rastreiosResolvidos (simula Cloud Run sem canvas) ---");
// Não vamos testar isso pois usa canvas

// Segundo: testar COM rastreios resolvidos (novo fluxo)
console.log("\n--- Teste 2: COM rastreiosResolvidos (novo fluxo frontend) ---");

// Precisamos de rastreios reais dos ficheiros - vamos extrair via Python primeiro
import { execSync } from "child_process";
const pythonResult = execSync(`python3 -c "
import re, base64, zlib
from PIL import Image
import io

def decode_zpl_qr(content, filename):
    pattern = r'~DG[^,]+,(\\\\d+),(\\\\d+),:Z64:([A-Za-z0-9+/=\\\\r\\\\n]+):[A-Fa-f0-9]{4}'
    matches = list(re.finditer(pattern, content))
    results = []
    for i, m in enumerate(matches, 1):
        total_bytes = int(m.group(1))
        bytes_per_line = int(m.group(2))
        z64_data = m.group(3).replace('\\\\n', '').replace('\\\\r', '').replace(' ', '')
        try:
            compressed = base64.b64decode(z64_data)
            try:
                data = zlib.decompress(compressed)
            except:
                data = zlib.decompress(compressed, -15)
            height = total_bytes // bytes_per_line
            width = bytes_per_line * 8
            img = Image.new('L', (width, height), 255)
            pixels = img.load()
            for y in range(height):
                for xb in range(bytes_per_line):
                    byte = data[y * bytes_per_line + xb] if y * bytes_per_line + xb < len(data) else 0
                    for bit in range(8):
                        x = xb * 8 + bit
                        if x < width and (byte & (0x80 >> bit)):
                            pixels[x, y] = 0
            from pyzbar.pyzbar import decode as pyzbar_decode
            decoded = pyzbar_decode(img)
            tracking = decoded[0].data.decode() if decoded else ''
            print(f'{filename}:{i}={tracking}')
        except Exception as e:
            print(f'{filename}:{i}=ERROR:{e}')

with open('/home/ubuntu/upload/1.txt') as f:
    decode_zpl_qr(f.read(), '1.txt')
with open('/home/ubuntu/upload/2.txt') as f:
    decode_zpl_qr(f.read(), '2.txt')
"`, { encoding: "utf-8" });

console.log("Rastreios extraídos via Python/pyzbar:", pythonResult);
