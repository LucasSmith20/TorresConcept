/**
 * Torres Concept – Gerador de Etiquetas em Node.js
 *
 * Replica fielmente a lógica do label_service.py (App.py):
 *  1. Decodificação Z64/GRF das etiquetas Shopee (ZPL)
 *  2. Geração da etiqueta personalizada Torres Concept (canvas + jimp)
 *  3. Intercalação: etiqueta personalizada + etiqueta oficial Shopee
 *  4. Exportação do PDF final (pdfkit)
 *
 * Dependências: canvas, jimp, qrcode, bwip-js, pdfkit
 */

import { Jimp } from "jimp";
import qrcode from "qrcode";
import * as bwipjs from "bwip-js/node";
import PDFDocument from "pdfkit";
import zlib from "zlib";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { promisify } from "util";
// Import dinâmico do canvas (módulo CJS em contexto ESM)
let createCanvas: (w: number, h: number) => CanvasElement;
let loadImage: (src: string | Buffer) => Promise<CanvasImageSource>;

async function initCanvas() {
  if (!createCanvas) {
    const canvasMod = await import("canvas");
    createCanvas = canvasMod.createCanvas as unknown as (w: number, h: number) => CanvasElement;
    loadImage = canvasMod.loadImage as unknown as (src: string | Buffer) => Promise<CanvasImageSource>;
  }
}

// Tipos mínimos para canvas
interface CanvasElement {
  width: number;
  height: number;
  getContext(ctx: "2d"): CanvasCtx;
  toBuffer(format: "image/png"): Buffer;
}
interface ImageDataLike {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}
interface CanvasCtx {
  fillStyle: string;
  strokeStyle: string;
  lineWidth: number;
  font: string;
  textAlign: "left" | "center" | "right";
  textBaseline: "top" | "middle" | "bottom" | "alphabetic";
  fillRect(x: number, y: number, w: number, h: number): void;
  strokeRect(x: number, y: number, w: number, h: number): void;
  fillText(text: string, x: number, y: number, maxWidth?: number): void;
  measureText(text: string): { width: number };
  drawImage(img: CanvasImageSource, sx: number, sy: number, sw?: number, sh?: number, dx?: number, dy?: number, dw?: number, dh?: number): void;
  beginPath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  stroke(): void;
  roundRect?(x: number, y: number, w: number, h: number, r: number): void;
  arc(x: number, y: number, r: number, start: number, end: number): void;
  clearRect(x: number, y: number, w: number, h: number): void;
  save(): void;
  restore(): void;
  createImageData(w: number, h: number): ImageDataLike;
  putImageData(imageData: ImageDataLike, x: number, y: number): void;
  getImageData(x: number, y: number, w: number, h: number): ImageDataLike;
}
type CanvasImageSource = unknown;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const inflate = promisify(zlib.inflate);
const inflateRaw = promisify(zlib.inflateRaw);

// ─── DIMENSÕES DA ETIQUETA (800 × 1200 px) ───────────────────────────────────
const W = 800;
const H = 1200;

// ─── CAMINHOS DE ASSETS ───────────────────────────────────────────────────────
const LOGO_TORRES_CANDIDATES = [
  path.resolve(__dirname, "../LogoLoja_Termica.png"),
  "/home/ubuntu/webdev-static-assets/LogoLoja_Termica.png",
];
const LOGO_SHOPEE_CANDIDATES = [
  path.resolve(__dirname, "../LogoShope.png"),
  "/home/ubuntu/webdev-static-assets/LogoShope.png",
];

const QR_URL = "https://shopee.com.br/user/purchase/";


// Total entries: 104
const SKU_MAP: Record<string, [string, string]> = {
  "DLUST-MINOXI-120ML": ["Tônico Ultra Minoxi D’lust 120ml", "Use compressa morna para abrir os\ poros e massageie bem para que os\ 15% de ativos atinjam a raiz e\ não fiquem apenas nos fios."],
  "DLUST-MINOXI-120ML-3(1)": ["Tônico Ultra Minoxi D’lust 120ml", "Use compressa morna para abrir os\ poros e massageie bem para que os\ 15% de ativos atinjam a raiz e\ não fiquem apenas nos fios."],
  "DLUST-MINOXI-120ML-3(2)": ["2 Tônicos Ultra Minoxi D’lust 120ml", "Use compressa morna para abrir os\ poros e massageie bem para que os\ 15% de ativos atinjam a raiz e\ não fiquem apenas nos fios."],
  "DLUST-MINOXI-120ML-3(3)": ["3 Tônicos Ultra Minoxi D’lust 120ml", "Use compressa morna para abrir os\ poros e massageie bem para que os\ 15% de ativos atinjam a raiz e\ não fiquem apenas nos fios."],
  "DLUST-MINOXI-120ML-2": ["Tônico Ultra Minoxi D’lust 120ml", "Use compressa morna para abrir os\ poros e massageie bem para que os\ 15% de ativos atinjam a raiz e\ não fiquem apenas nos fios."],
  "DLUST-MINOXI-120ML-3": ["Tônico Ultra Minoxi D’lust 120ml", "Use compressa morna para abrir os\ poros e massageie bem para que os\ 15% de ativos atinjam a raiz e\ não fiquem apenas nos fios."],
  "DLUST-MINOXI-120ML-4": ["Tônico Ultra Minoxi D’lust 120ml", "Use compressa morna para abrir os\ poros e massageie bem para que os\ 15% de ativos atinjam a raiz e\ não fiquem apenas nos fios."],
  "DLUST-MINOXI-120ML-5": ["Tônico Ultra Minoxi D’lust 120ml", "Use compressa morna para abrir os\ poros e massageie bem para que os\ 15% de ativos atinjam a raiz e\ não fiquem apenas nos fios."],
  "KIT-2-TONICO-DLUST": ["2 Tônicos Ultra Minoxi D’lust 120ml", "Use compressa morna para abrir os\ poros e massageie bem para que os\ 15% de ativos atinjam a raiz e\ não fiquem apenas nos fios."],
  "KIT-2-TONICO-DLUST-2": ["2 Tônicos Ultra Minoxi D’lust 120ml", "Use compressa morna para abrir os\ poros e massageie bem para que os\ 15% de ativos atinjam a raiz e\ não fiquem apenas nos fios."],
  "KIT-3-TONICO-DLUST": ["3 Tônicos Ultra Minoxi D’lust 120ml", "Use compressa morna para abrir os\ poros e massageie bem para que os\ 15% de ativos atinjam a raiz e\ não fiquem apenas nos fios."],
  "KIT-4-TONICO-DLUST-2": ["4 Tônicos Ultra Minoxi D’lust 120ml", "Use compressa morna para abrir os\ poros e massageie bem para que os\ 15% de ativos atinjam a raiz e\ não fiquem apenas nos fios."],
  "KIT-4-TONICO-DLUST": ["4 Tônicos Ultra Minoxi D’lust 120ml", "Use compressa morna para abrir os\ poros e massageie bem para que os\ 15% de ativos atinjam a raiz e\ não fiquem apenas nos fios."],
  "KIT-2-TON-DLUST-FEM": ["2 Tônicos Capilar Feminino [NOVO]", "Massageie com as pontas dos dedos em\ movimentos circulares por 2 minutos;\ isso ativa a Cafeína no bulbo e\ acelera o nascimento de novos fios."],
  "TON-DLUST-FEM-120": ["Tônico Capilar Feminino [NOVO]", "Massageie com as pontas dos dedos em\ movimentos circulares por 2 minutos;\ isso ativa a Cafeína no bulbo e\ acelera o nascimento de novos fios."],
  "API-MASC-MALDADE-200-2": ["Sabonete Íntimo Masculino Na Maldade 200ml", "Deixe a espuma agir por 40 segundos\ para intensificar o frescor térmico e\ fixar a fragrância marcante; ideal para\ banhos antes de encontros ou treinos."],
  "API-MASC-MALDADE-200": ["Sabonete Íntimo Masculino Na Maldade 200ml", "Deixe a espuma agir por 40 segundos\ para intensificar o frescor térmico e\ fixar a fragrância marcante; ideal para\ banhos antes de encontros ou treinos."],
  "API-MASC-MALDADE-200-3": ["Sabonete Íntimo Masculino Na Maldade 200ml", "Deixe a espuma agir por 40 segundos\ para intensificar o frescor térmico e\ fixar a fragrância marcante; ideal para\ banhos antes de encontros ou treinos."],
  "APINIL-HAUS-PRETO-200ML": ["Sabonete Íntimo Haus Preto Apinil 200ml", "Use o Haus após o treino ou antes de\ eventos especiais; a fragrância premium\ e o barbatimão garantem proteção extra\ e frescor de luxo por muito mais tempo."],
  "APINIL-HAUS-PRETO-200ML-3": ["Sabonete Íntimo Haus Preto Apinil 200ml", "Use o Haus após o treino ou antes de\ eventos especiais; a fragrância premium\ e o barbatimão garantem proteção extra\ e frescor de luxo por muito mais tempo."],
  "SOUL-BLUE-MEN-200ML": ["Sabonete Íntimo Masculino Blue Men Soul", "Massageie bem a região e deixe a\ espuma agir por 30 segundos antes de\ enxaguar; isso ativa o refrescante e\ o barbatimão contra fungos e odores."],
  "SOUL-BLUE-MEN-200ML-2": ["Sabonete Íntimo Masculino Blue Men Soul", "Massageie bem a região e deixe a\ espuma agir por 30 segundos antes de\ enxaguar; isso ativa o refrescante e\ o barbatimão contra fungos e odores."],
  "SOU-BODY-SULT-200": ["Body Splash Masculino Sultão 200ml", "Borrife o Sultão logo após passar um\ hidratante sem cheiro; a umidade e a\ base cremosa seguram as notas do perfume,\ garantindo o aroma por muito mais tempo."],
  "MAY-CRINA-500G": ["Máscara Crina e Cauda Maycrene 500g", "Massageie bem a raiz e o comprimento\ para ativar a Biotina; o fortalecimento\ evita a quebra das pontas, garantindo\ um crescimento saudável e muito firme."],
  "MAY-ARGAN-500": ["Máscara Argan Premium Maycrene 500g", "Deixe agir por 10 minutos e finalize\ com secador; o calor ativa o Argan e\ sela as cutículas, prolongando o liso\ da progressiva e o brilho espelhado."],
  "MAY-COCO-500": ["Máscara Óleo de Coco Maycrene 500g", "Enluve bem as mechas e deixe agir por\ 10 minutos; a Proteína do Trigo fixa a\ nutrição do coco no fio, eliminando o\ frizz e as pontas duplas na hora."],
  "MAY-JABOR-500": ["Máscara Jaborandi Maycrene 500g", "Aplique e faça uma massagem vigorosa\ no comprimento para que a Biotina e\ o Jaborandi penetrem na fibra; isso\ blinda o fio contra a quebra diária."],
  "BIO-FISIO-GOLD-150G": ["Pomada Massageadora Fisiofort+ Gold", "Massageie a área até sentir o calor\ da fórmula; o efeito Gold penetra\ profundamente, relaxando a musculatura\ e aliviando tensões de forma imediata."],
  "MAX-PRIMER-ROSAM-30ML": ["Primer Facial Rosa Mosqueta Max Love", "Aplique focando nas áreas ressecadas\ para regenerar a pele sob a make;\ a Rosa Mosqueta evita o craquelado e\ deixa os poros com efeito invisível."],
  "API-MASC-APIMEN-200": ["Sabonete Íntimo Masculino Apimen", "Deixe a espuma agir por 30 segundos\ para ativar o mentol e garantir o\ efeito geladinho; isso prolonga a\ proteção contra odores do suor."],
  "API-MASC-APIMEN-200-2": ["Sabonete Íntimo Masculino Apimen", "Deixe a espuma agir por 30 segundos\ para ativar o mentol e garantir o\ efeito geladinho; isso prolonga a\ proteção contra odores do suor."],
  "BIO-AROEIRA-200ML-2": ["Sabonete Íntimo Aroeira Bio Instinto", "Aplique apenas na região externa e\ deixe agir por 1 minuto; isso garante\ o equilíbrio do pH e prolonga a ação\ protetora da aroeira contra odores."],
  "BIO-AROEIRA-200ML": ["Sabonete Íntimo Aroeira Bio Instinto", "Aplique apenas na região externa e\ deixe agir por 1 minuto; isso garante\ o equilíbrio do pH e prolonga a ação\ protetora da aroeira contra odores."],
  "BIO-FISIO-PREM-150": ["Pomada Fisiofort Premium Bio Instinto", "Massageie com pressão até a pele\ aquecer; isso ativa os extratos da\ flora brasileira e garante alívio\ muscular e proteção por 12 horas."],
  "API-INTIM-CHOCMENT-200": ["Sabonete Íntimo Chocolate e Menta", "Aplique na região externa e deixe\ agir por 30 segundos; o mentol ativa\ a circulação e o frescor, enquanto o\ barbatimão garante a higiene segura."],
  "MAY-DESMAIA-500": ["Máscara Desmaia Cabelo Maycrene", "Enluve as mechas até sentir o fio\ derreter; finalize com jato de ar\ frio após o enxágue para selar o\ alinhamento e o brilho espelhado."],
  "BEG-VERNIZ-300": ["Máscara Capilar Verniz Begônia", "Aplique e penteie com dentes finos\ para distribuir a película de brilho;\ enxágue com água morna para fria para\ ativar o efeito espelhado e o verniz."],
  "BEL-NUTRI-2EM1-1KG": ["Creme 2 em 1 Nutrição Belkit 1kg", "Como finalizador, aplique nos fios\ bem úmidos e amasse de baixo para\ cima; isso ativa a nutrição e a\ memória do cacho sem pesar o fio."],
  "FISIOFORT-TRAD-150G": ["Pomada Massageadora Fisiofort 150g", "Aplique após um banho morno e faça\ movimentos circulares firmes; o calor\ abre os poros e potencializa a absorção\ da Arnica para um alívio mais rápido."],
  "MAY-LAMANEG-500": ["Máscara Lama Negra Maycrene 500g", "Use uma touca térmica durante os\ 10 minutos de pausa; o calor ajuda\ a Proteína do Trigo a selar a cor,\ garantindo um brilho gloss intenso."],
  "MAY-QUIABO-500": ["Máscara Quiabo Maycrene 500g", "Aplique e enluve bem para liberar a\ viscosidade do quiabo; isso cria a\ emoliência perfeita que desata os\ nós e devolve o brilho de verniz."],
  "MAY-AFRO-SALON-500": ["Máscara Cabelo Afro Maycrene 500g", "Aplique a técnica de fitagem ainda com\ a máscara nos fios; isso ajuda a\ memorizar a curvatura e garante que\ os cachos sequem definidos e nutridos."],
  "SOUL-SELV-100ML": ["Óleo Soul Selvagem 100ml Rosa Mosqueta", "Aplique na pele levemente úmida pós-banho;\ isso potencializa a absorção da Niacinamida\ e da Rosa Mosqueta, tratando estrias e\ selando a hidratação por muito mais tempo."],
  "SOUL-SELV-100ML-2": ["Óleo Soul Selvagem 100ml Rosa Mosqueta", "Aplique na pele levemente úmida pós-banho;\ isso potencializa a absorção da Niacinamida\ e da Rosa Mosqueta, tratando estrias e\ selando a hidratação por muito mais tempo."],
  "MAX-PRIMER-VITC-30ML": ["Primer Facial Vitamina C Max Love 30ml", "Aplique com batidinhas nas áreas de\ maior brilho e poros abertos; espere\ 1 minuto para o Ácido Hialurônico\ assentar e garantir o efeito matte."],
  "MAX-SERUM-PREENCH-30ML": ["Sérum Preenchedor Natural Max Love 30ml", "Aplique fazendo movimentos de baixo\ para cima para potencializar o lifting;\ insista nos sulcos e linhas para que\ os ativos preencham a pele de imediato."],
  "MORANG-UNIT": ["1 Brilho Labial Moranguinho Retro", "Aplique com leves batidinhas para um\ efeito natural; a Cera de Abelha cria\ uma camada protetora que mantém o\ cheirinho e a hidratação por horas."],
  "MORANG-K02": ["2 Brilhos Labial Moranguinho Retro", "Aplique com leves batidinhas para um\ efeito natural; a Cera de Abelha cria\ uma camada protetora que mantém o\ cheirinho e a hidratação por horas."],
  "MORANG-K03": ["3 Brilhos Labial Moranguinho Retro", "Aplique com leves batidinhas para um\ efeito natural; a Cera de Abelha cria\ uma camada protetora que mantém o\ cheirinho e a hidratação por horas."],
  "MORANG-K04": ["4 Brilhos Labial Moranguinho Retro", "Aplique com leves batidinhas para um\ efeito natural; a Cera de Abelha cria\ uma camada protetora que mantém o\ cheirinho e a hidratação por horas."],
  "MORANG-K05": ["5 Brilhos Labial Moranguinho Retro", "Aplique com leves batidinhas para um\ efeito natural; a Cera de Abelha cria\ uma camada protetora que mantém o\ cheirinho e a hidratação por horas."],
  "MORANG-K06": ["6 Brilhos Labial Moranguinho Retro", "Aplique com leves batidinhas para um\ efeito natural; a Cera de Abelha cria\ uma camada protetora que mantém o\ cheirinho e a hidratação por horas."],
  "MORANG-K07": ["7 Brilhos Labial Moranguinho Retro", "Aplique com leves batidinhas para um\ efeito natural; a Cera de Abelha cria\ uma camada protetora que mantém o\ cheirinho e a hidratação por horas."],
  "MORANG-K08": ["8 Brilhos Labial Moranguinho Retro", "Aplique com leves batidinhas para um\ efeito natural; a Cera de Abelha cria\ uma camada protetora que mantém o\ cheirinho e a hidratação por horas."],
  "MORANG-K09": ["9 Brilhos Labial Moranguinho Retro", "Aplique com leves batidinhas para um\ efeito natural; a Cera de Abelha cria\ uma camada protetora que mantém o\ cheirinho e a hidratação por horas."],
  "MORANG-K10": ["10 Brilhos Labial Moranguinho Retro", "Aplique com leves batidinhas para um\ efeito natural; a Cera de Abelha cria\ uma camada protetora que mantém o\ cheirinho e a hidratação por horas."],
  "SWB-ESP-QXH21-UN": ["Esponja de Maquiagem com Cabo Cogumelo", "Molhe a esponja até expandir e tire o\ excesso de água; use o cabo para dar\ batidinhas leves, garantindo um\ acabamento polido e sem marcas."],
  "VIV2015-BLACK": ["Delineador Líquido Ultra Black", "Inicie o traço do meio para fora com\ o olho aberto; a secagem rápida evita\ que borre na pálpebra, garantindo um\ gatinho com ponta fina e ultra preta."],
  "MAQ-YAL-COL-01": ["Rímel Yalanni Colossal Volum Express", "Aplique em zigue-zague desde a raiz\ para separar os fios; passe a segunda\ camada com o rímel ainda úmido para\ obter o volume colossal sem grumos."],
  "BELL-BABABELL-TUTTI-200": ["Hidratante Corporal BaBaBell Tutti Frutti", "Aplique após o banho com a pele seca\ para fixar o cheirinho de infância;\ a Vitamina E cria um toque de seda\ que protege contra o ressecamento."],
  "API-INT-AMORA-200": ["Sabonete Íntimo Amora Negra Apinil", "Use apenas na região externa durante\ o banho; o pH equilibrado e o extrato\ de amora garantem proteção natural e\ frescor prolongado sem irritar a pele."],
  "API-INT-TALCO-200": ["Sabonete Íntimo Apinil Talco 200ml", "Aplique uma pequena quantidade e\ enxágue bem; a união do Barbatimão\ com a Aroeira mantém a proteção e\ o cheirinho de talco o dia inteiro."],
  "HM-LIPOIL-HONEY-UN": ["Gloss Lip Oil Mel Honey Hold Morning", "Use o aplicador de mel para depositar\ o óleo no centro dos lábios; isso\ cria um efeito espelhado de volume e\ trata o ressecamento instantaneamente."],
  "BARBA-FEB-PRETO": ["Caneta Preenchimento de Barba Fio a Fio\ (Preto Black)", "Desenhe traços curtos no sentido do\ crescimento dos pelos; a ponta quádrupla\ simula o fio real, preenchendo falhas\ com aspecto natural e sem borrar."],
  "BARBA-FEB-CESCU": ["Caneta Preenchimento de Barba Fio a Fio\ (Castanho Escuro)", "Desenhe traços curtos no sentido do\ crescimento dos pelos; a ponta quádrupla\ simula o fio real, preenchendo falhas\ com aspecto natural e sem borrar."],
  "BARBA-FEB-CCLAR": ["Caneta Preenchimento de Barba Fio a Fio\ (Castanho Claro)", "Desenhe traços curtos no sentido do\ crescimento dos pelos; a ponta quádrupla\ simula o fio real, preenchendo falhas\ com aspecto natural e sem borrar."],
  "FEB-CSL2013-PRETO": ["Caneta Fio a Fio Sobrancelha Febella\ (Preto Black)", "Incline a caneta e faça traços leves\ seguindo o arco natural; a ponta de\ 4 dentes cria o efeito microblading,\ preenchendo falhas com fios realistas."],
  "FEB-CSL2013-CESCU": ["Caneta Fio a Fio Sobrancelha Febella\ (Castanho Escuro)", "Incline a caneta e faça traços leves\ seguindo o arco natural; a ponta de\ 4 dentes cria o efeito microblading,\ preenchendo falhas com fios realistas."],
  "FEB-CSL2013-CCLAR": ["Caneta Fio a Fio Sobrancelha Febella\ (Castanho Claro)", "Incline a caneta e faça traços leves\ seguindo o arco natural; a ponta de\ 4 dentes cria o efeito microblading,\ preenchendo falhas com fios realistas."],
  "LR-4TIP-BROW-PR": ["Caneta Sobrancelha Meu Tint 4Tip Brow\ (Preto Black)", "Incline a caneta e faça traços leves\ seguindo o arco natural; a ponta de\ 4 dentes cria o efeito microblading,\ preenchendo falhas com fios realistas."],
  "LR-4TIP-BROW-CE": ["Caneta Sobrancelha Meu Tint 4Tip Brow\ (Castanho Escuro)", "Incline a caneta e faça traços leves\ seguindo o arco natural; a ponta de\ 4 dentes cria o efeito microblading,\ preenchendo falhas com fios realistas."],
  "LR-4TIP-BROW-CC": ["Caneta Sobrancelha Meu Tint 4Tip Brow\ (Castanho Claro)", "Incline a caneta e faça traços leves\ seguindo o arco natural; a ponta de\ 4 dentes cria o efeito microblading,\ preenchendo falhas com fios realistas."],
  "KIT-DLUST-MASC120-FEM100-PROMO": ["Kit Tônico Capilar (Masculino + Feminino)", "Aplique nas raízes e massageie bem;\ o Masculino 15% foca no preenchimento\ da barba e falhas, enquanto o Feminino\ usa Cafeína para reduzir a queda."],
  "BEGONIA-GOLD-300G": ["Máscara Hialurônico Gold Begônia", "Enluve os fios mecha a mecha para que o\ Ácido Hialurônico preencha a porosidade;\ deixe agir 15 minutos para um efeito\ diamante com brilho e maciez extrema."],
  "API-INT-MAS-200": ["Sabonete Intimo Masculino Mais Amor", "Use diariamente para equilibrar o pH\ e controlar odores; o Mentol garante\ refrescância imediata, mantendo a\ região limpa e protegida por horas."],
  "API-INT-ENL-200": ["Sabonete Intimo Masculino Enlouquece", "Sinta a ação refrescante por alguns\ segundos antes de enxaguar; o efeito\ gelado do Mentol revigora a pele e\ garante higiene máxima no pós-treino."],
  "ECO-INT-MEN-210": ["Sabonete Intimo Masculino For Men", "Aproveite o poder do Barbatimão e da\ Aroeira para uma limpeza antisséptica;\ a Aloe Vera acalma a pele enquanto o\ Mentol mantém o frescor por mais tempo."],
  "KIT-ULTRA-MINOXI-2UN": ["Kit 2 Tônicos Ultra Minoxi Original", "Aplique 2x ao dia e massageie em\ círculos para ativar o bulbo capilar;\ a fórmula de 15% acelera o preenchimento\ de falhas e fortalece fios enfraquecidos."],
  "MAX-10X1-30ML": ["Sérum Facial 10 em 1 Max Love 30ml", "Aplique 3 a 4 gotas no rosto limpo e\ massageie até a absorção; o blend de\ 10 ativos age como um escudo contra a\ poluição, hidratando e prevenindo rugas."],
  "YAL-RIMEL-COLOSSAL-01": ["Rímel Máscara de Cílios Yalanni\ The Colossal", "Aplique da raiz às pontas com o mega\ aplicador para 9x mais volume; a fórmula\ com colágeno e cera de abelha garante\ resistência total à água sem borrar."],
  "TON-CR-30ML-BIO": ["Tônico Capilar Antiqueda Cavalo De Raça\ Bio Instinto", "Aplique 8 gotas de manhã e à noite\ direto no couro cabeludo; a Biotina\ e o D-Pantenol fortalecem a raiz e\ combatem a queda em até 30 dias."],
  "BIO-INTIM-BARBAT-200": ["Sabonete Íntimo Barbatimão Bio Instinto", "Use diariamente para manter o pH\ equilibrado por até 24h; os extratos\ de Barbatimão e Aroeira protegem a\ região e reduzem odores indesejados."],
  "KIT-INT-CASAL-BLUE-TALCO": ["Kit Sabonete Íntimo Masculino Blue Men\ + Feminino Talco Apinil", "Garanta higiene completa para o casal;\ o Blue Men oferece frescor intenso,\ enquanto o Talco usa Barbatimão e\ Malva para acalmar e proteger a flora."],
  "DLUST-TONICO-CAP-120": ["Tônico Capilar Feminino\ (Biotina, Alecrim e Café)", "Aplique na raiz ou sobrancelhas e\ massageie; a união da Biotina com a\ Cafeína estimula novos fios e reduz a\ queda com nutrição botânica profunda."],
  "HM-LIP-HONEY-6286": ["Lip Oil Gloss Labial Mel Hidratante\ Hold Morning", "Aplique nos lábios para um brilho 3D\ sem pegajosidade; sua fórmula cria uma\ barreira protetora que mantém a umidade\ e trata o ressecamento com estilo."],
  "KIT-OLHO-VIVYAL-001": ["Kit Delineador Ultra Black + Rímel", "Use o delineador Vivai para traços\ precisos e ultra pretos; finalize com o\ rímel Yalanni para 9x mais volume,\ garantindo um olhar impactante e duradouro."],
  "TC-DERMA-100-PRO": ["Dermaroller 540 Agulhas 1.0mm Micro", "Use pressão leve em\ movimentos verticais, horizontais e\ diagonais. Sempre esterilize com álcool\ 70% antes e após o uso para segurança."],
  "KIT-TON-CRESC-001": ["Kit (Tônico Feminino + Cavalo de Raça)", "Dica de ouro: aplique o tônico à noite\ e massageie por 3 minutos; o aumento do\ fluxo sanguíneo potencializa a biotina,\ acelerando o preenchimento das falhas."],
  "DR-540-001": ["Dermaroller 540 Agulhas 1.0mm Micro", "Use pressão leve em\ movimentos verticais, horizontais e\ diagonais. Sempre esterilize com álcool\ 70% antes e após o uso para segurança."],
  "KIT-OLHAR-COLOSSAL-01": ["Kit Rímel The Colossal + Curvador Curvex", "Use o curvex antes do rímel para não\ quebrar os fios e aplique a máscara em\ zigue-zague; isso separa as camadas e\ deposita mais colágeno para volume máximo."],
  "KIT-DERMA-MAX-01": ["Kit Dermaroller + Sérum Antissinais", "Sempre higienize o rolo com álcool 70%\ e aplique o sérum logo após o uso; os\ microcanais abertos pelo roller fazem a\ Vitamina C e o Hialurônico agirem 10x mais."],
  "KIT-SKINCARE-MAX-01": ["Kit Sérum Anti-Rugas + Escova Facial", "Use a escova de silicone para massagear\ o rosto durante a limpeza; isso remove\ células mortas e ativa a circulação,\ preparando a pele para absorver a Vitamina C."],
  "KIT-MAXLOVE-PRIMER-VC-RM": ["Kit 2 Primers (Vitamina C + Rosa Mosqueta)", "Aplique o primer do centro para fora do\ rosto e espere 1 minuto antes da base;\ isso sela os poros e cria a película\ aveludada que impede a maquiagem de craquelar."],
  "KIT-3-SAB-APINIL-MEN-200": ["Kit 3 Sabonetes Líquido Masculino Íntimo", "Para um frescor duradouro, deixe a espuma\ agir por 30 segundos antes de enxaguar;\ isso ativa a sensação térmica e garante\ que o pH equilibrado proteja a região."],
  "UM-KIT5-001": ["Kit 5x Tônicos Ultra Minoxi Original", "Massageie a área por 2 minutos antes de\ aplicar para abrir os poros e use logo\ após o banho morno; o calor facilita a\ entrada dos ativos no bulbo capilar."],
  "KIT-MINOXI-ROLLER-001": ["Kit (Tônico Ultra Minoxi + Derma Roller)", "Use o roller à noite e espere 24h para\ aplicar o tônico; isso evita irritações\ pelo álcool da fórmula, permitindo que\ a pele se recupere antes da nutrição."],
  "TC-SKIN-MANUAL-AZ": ["Escova Limpeza Facial Silicone", "Foque em movimentos circulares nas áreas\ com cravos e oleosidade por 1 minuto;\ o silicone remove impurezas que as mãos\ não alcançam, deixando os poros livres."],
  "LR1022-PRETO": ["Caneta Preenchedora Barba Sobrancelha 4P\ (Preto Black)", "Desenhe traços curtos no sentido do\ crescimento dos pelos; a ponta quádrupla\ simula o fio real, preenchendo falhas\ com aspecto natural e sem borrar."],
  "LR1022-MESCURO": ["Caneta Preenchedora Barba Sobrancelha 4P\ (Castanho Escuro)", "Desenhe traços curtos no sentido do\ crescimento dos pelos; a ponta quádrupla\ simula o fio real, preenchendo falhas\ com aspecto natural e sem borrar."],
  "LR1022-MCLARO": ["Caneta Preenchedora Barba Sobrancelha 4P\ (Castanho Claro)", "Desenhe traços curtos no sentido do\ crescimento dos pelos; a ponta quádrupla\ simula o fio real, preenchendo falhas\ com aspecto natural e sem borrar."],
  "KIT-ANTIQ-MINOXI-CR-001": ["Kit (Tônico Ultra Minoxi + Cavalo de Raça)", "Aplique o Cavalo de Raça à noite e o\ Ultra Minoxi pela manhã; o uso alternado\ garante nutrição noturna profunda e\ estímulo diário sem sobrecarregar os fios."],
  "API-KIT-MNM-HAUS-02": ["Kit 2 Sabonetes (Na Maldade + Haus Preto)", "Use o Haus Preto após atividades físicas\ devido ao barbatimão antisséptico; deixe\ a espuma agir por 30 segundos para que o\ mentol garanta o frescor prolongado."],
  "CRV-PRO-01": ["Curvex Curvador de Cílios Profissional", "Aqueça o metal do curvex com um jato de\ secador por 5 segundos antes de usar;\ o calor funciona como um 'babyliss',\ fazendo a curvatura durar o dia inteiro."],
  "KIT-PREENCHIMENTO-DUPLO-002": ["Kit (2x Tônicos Ultra + 1 Derma roller)", "Use o roller à noite e aguarde 24h para\ aplicar o tônico; esse intervalo evita\ irritações pelo álcool e permite que os\ nutrientes entrem com a pele regenerada."],
};


// ─── LOOKUP INTELIGENTE DE SKU ──────────────────────────────────────────────
function lookupSku(sku: string): [string, string] {
  if (!sku) return ["Produto", "Obrigado pela sua compra! Seu pedido foi separado com carinho pela nossa equipe."];
  // 1. Lookup exacto
  if (SKU_MAP[sku]) return SKU_MAP[sku];
  // 2. Remover sufixo de variação tipo (1), (2), (3)
  const semVariacao = sku.replace(/\(\d+\)$/, "").trim();
  if (semVariacao !== sku && SKU_MAP[semVariacao]) return SKU_MAP[semVariacao];
  // 3. Procurar por prefixo: encontrar chave do mapa que começa com o SKU
  const prefixMatch = Object.keys(SKU_MAP).find((k) => k.startsWith(sku) || sku.startsWith(k));
  if (prefixMatch) return SKU_MAP[prefixMatch];
  // 4. Fallback genérico
  return [`Produto SKU: ${sku}`, "Obrigado pela sua compra! Seu pedido foi separado com carinho pela nossa equipe."];
}

// ─── UTILITÁRIOS ──────────────────────────────────────────────────────────────
export function normalizarRastreio(valor: string): string {
  if (!valor) return "";
  valor = String(valor).trim();
  if (valor.toLowerCase() === "nan" || valor.toLowerCase() === "none") return "";
  return valor.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}

function limparSku(sku: string): string {
  if (!sku) return "";
  sku = String(sku).trim().replace(/\s+/g, "");
  if (sku.toLowerCase() === "nan" || sku.toLowerCase() === "none") return "";
  return sku;
}

function primeiroNome(nome: string): string {
  if (!nome || nome.trim() === "" || nome.trim().toLowerCase() === "nan") return "Cliente";
  const partes = nome.trim().split(/\s+/);
  const primeiro = partes[0];
  return primeiro.charAt(0).toUpperCase() + primeiro.slice(1).toLowerCase();
}

function getLogoPath(candidates: string[]): string | null {
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function wrapText(ctx: CanvasCtx, text: string, maxWidth: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function fitFontSize(ctx: CanvasCtx, text: string, maxWidth: number, startSize: number, minSize = 12): number {
  for (let size = startSize; size >= minSize; size--) {
    ctx.font = `bold ${size}px sans-serif`;
    if (ctx.measureText(text).width <= maxWidth) return size;
  }
  return minSize;
}

// ─── DECODIFICAÇÃO Z64/GRF ────────────────────────────────────────────────────
async function decodificarZ64(dadosZ64: string): Promise<Buffer> {
  const cleaned = dadosZ64.replace(/[\r\n\s]/g, "");
  const compressed = Buffer.from(cleaned, "base64");
  try {
    return await inflate(compressed);
  } catch {
    return await inflateRaw(compressed);
  }
}

async function imagemGrfParaBuffer(
  bytesImagem: Buffer,
  bytesPorLinha: number,
  totalBytes: number
): Promise<Buffer> {
  await initCanvas();
  const altura = Math.floor(totalBytes / bytesPorLinha);
  const largura = bytesPorLinha * 8;

  const canvas = createCanvas(largura, altura);
  const ctx = canvas.getContext("2d");

  // Fundo branco
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, largura, altura);

  // Desenhar pixels pretos
  ctx.fillStyle = "#000000";
  for (let y = 0; y < altura; y++) {
    const inicio = y * bytesPorLinha;
    for (let xByte = 0; xByte < bytesPorLinha; xByte++) {
      const byte = bytesImagem[inicio + xByte] ?? 0;
      for (let bit = 0; bit < 8; bit++) {
        const x = xByte * 8 + bit;
        if (x < largura && (byte & (0x80 >> bit)) !== 0) {
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  }

  return canvas.toBuffer("image/png");
}

async function ajustarParaPadrao4x6(imgBuf: Buffer): Promise<Buffer> {
  const img = await Jimp.read(imgBuf);
  if (img.width === W && img.height === H) return imgBuf;

  const canvas = new Jimp({ width: W, height: H, color: 0xFFFFFFFF });
  const scaleX = W / img.width;
  const scaleY = H / img.height;
  const scale = Math.min(scaleX, scaleY);
  const newW = Math.round(img.width * scale);
  const newH = Math.round(img.height * scale);
  img.resize({ w: newW, h: newH });
  const x = Math.floor((W - newW) / 2);
  const y = Math.floor((H - newH) / 2);
  canvas.composite(img, x, y);
  return canvas.getBuffer("image/png");
}

// ─── EXTRAÇÃO DE ETIQUETAS SHOPEE DO ZPL ─────────────────────────────────────
// Padrão Z64: ~DGR:DEMO.GRF,<totalBytes>,<bytesPerLine>,:Z64:<base64data>:<crc4>
const ZPL_PATTERN = /~DG[^,]+,(\d+),(\d+),:Z64:([A-Za-z0-9+/=\r\n]+):[A-Fa-f0-9]{4}/g;

export interface EtiquetaShopee {
  imageBuffer: Buffer;
  trackingNorm: string;
  arquivo: string;
  sequencia: number;
}

/**
 * Lê o QR code da etiqueta Shopee renderizada usando jsQR.
 * O QR fica na metade superior direita da etiqueta (aprox.).
 * Tenta a imagem completa primeiro, depois crops progressivos.
 */
async function lerQrCodeDaEtiqueta(largura: number, altura: number, bytesImagem: Buffer, bytesPorLinha: number): Promise<string> {
  await initCanvas();

  // Montar ImageData RGBA directamente (mais rápido que canvas.toBuffer + reload)
  const totalPixels = largura * altura;
  const rgba = new Uint8ClampedArray(totalPixels * 4);

  // Fundo branco
  for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] = 255; rgba[i+1] = 255; rgba[i+2] = 255; rgba[i+3] = 255;
  }
  // Pixels pretos do GRF
  for (let y = 0; y < altura; y++) {
    const inicio = y * bytesPorLinha;
    for (let xByte = 0; xByte < bytesPorLinha; xByte++) {
      const byte = bytesImagem[inicio + xByte] ?? 0;
      for (let bit = 0; bit < 8; bit++) {
        const x = xByte * 8 + bit;
        if (x < largura && (byte & (0x80 >> bit)) !== 0) {
          const idx = (y * largura + x) * 4;
          rgba[idx] = 0; rgba[idx+1] = 0; rgba[idx+2] = 0; rgba[idx+3] = 255;
        }
      }
    }
  }

  // Import jsQR dinamicamente (CJS)
  let jsQR: (data: Uint8ClampedArray, w: number, h: number, opts?: { inversionAttempts?: string }) => { data: string } | null;
  try {
    const mod = await import("jsqr");
    jsQR = (mod.default ?? mod) as typeof jsQR;
  } catch {
    return "";
  }

  // Tentativa 1: imagem completa
  const r1 = jsQR(rgba, largura, altura, { inversionAttempts: "attemptBoth" });
  if (r1?.data) return normalizarRastreio(r1.data);

  // Tentativa 2: crop superior direito (onde a Shopee coloca o QR)
  const cropW = Math.floor(largura * 0.5);
  const cropH = Math.floor(altura * 0.4);
  const cropX = Math.floor(largura * 0.5);
  const canvas2 = createCanvas(cropW, cropH);
  const ctx2 = canvas2.getContext("2d");
  // Recriar canvas original para drawImage
  const canvasFull = createCanvas(largura, altura);
  const ctxFull = canvasFull.getContext("2d");
  const imgDataFull = ctxFull.createImageData(largura, altura);
  (imgDataFull.data as unknown as Uint8ClampedArray).set(rgba);
  ctxFull.putImageData(imgDataFull, 0, 0);
  ctx2.drawImage(canvasFull as unknown as Parameters<typeof ctx2.drawImage>[0], cropX, 0, cropW, cropH, 0, 0, cropW, cropH);
  const imgData2 = ctx2.getImageData(0, 0, cropW, cropH);
  const r2 = jsQR(imgData2.data as unknown as Uint8ClampedArray, cropW, cropH, { inversionAttempts: "attemptBoth" });
  if (r2?.data) return normalizarRastreio(r2.data);

  // Tentativa 3: crop superior esquerdo
  const canvas3 = createCanvas(cropW, cropH);
  const ctx3 = canvas3.getContext("2d");
  ctx3.drawImage(canvasFull as unknown as Parameters<typeof ctx3.drawImage>[0], 0, 0, cropW, cropH, 0, 0, cropW, cropH);
  const imgData3 = ctx3.getImageData(0, 0, cropW, cropH);
  const r3 = jsQR(imgData3.data as unknown as Uint8ClampedArray, cropW, cropH, { inversionAttempts: "attemptBoth" });
  if (r3?.data) return normalizarRastreio(r3.data);

  return "";
}

export async function extrairEtiquetasShopeeZpl(
  zplContents: Array<{ nome: string; conteudo: string }>,
  rastreiosResolvidos?: Record<string, string>
): Promise<EtiquetaShopee[]> {
  const etiquetas: EtiquetaShopee[] = [];
  let seqGlobal = 0;

  for (const { nome, conteudo } of zplContents) {
    const matches: RegExpExecArray[] = [];
    let m: RegExpExecArray | null;
    ZPL_PATTERN.lastIndex = 0;
    while ((m = ZPL_PATTERN.exec(conteudo)) !== null) {
      matches.push(m);
    }

    for (const match of matches) {
      seqGlobal++;
      const totalBytes = parseInt(match[1], 10);
      const bytesPorLinha = parseInt(match[2], 10);
      const dadosZ64 = match[3];

      try {
        const bytesImagem = await decodificarZ64(dadosZ64);

        // Usar rastreio já resolvido pelo frontend (jsQR no browser) se disponível
        // Chave: "arquivo:sequencia" (ex: "1.txt:3")
        const chaveResolvido = `${nome}:${seqGlobal}`;
        let trackingNorm: string;
        if (rastreiosResolvidos && rastreiosResolvidos[chaveResolvido] !== undefined) {
          trackingNorm = rastreiosResolvidos[chaveResolvido];
          console.log(`[labelGenerator] Etiqueta ${seqGlobal} (${nome}): rastreio via frontend = ${trackingNorm}`);
        } else {
          // Fallback: tentar ler QR no servidor (pode falhar em Cloud Run)
          const altura = Math.floor(totalBytes / bytesPorLinha);
          const largura = bytesPorLinha * 8;
          trackingNorm = await lerQrCodeDaEtiqueta(largura, altura, bytesImagem, bytesPorLinha);
          if (trackingNorm) {
            console.log(`[labelGenerator] Etiqueta ${seqGlobal} (${nome}): rastreio via QR servidor = ${trackingNorm}`);
          } else {
            console.warn(`[labelGenerator] Etiqueta ${seqGlobal} (${nome}): rastreio NÃO detectado`);
          }
        }

        // Renderizar imagem para o PDF
        const grfBuf = await imagemGrfParaBuffer(bytesImagem, bytesPorLinha, totalBytes);
        const imageBuffer = await ajustarParaPadrao4x6(grfBuf);

        etiquetas.push({ imageBuffer, trackingNorm, arquivo: nome, sequencia: seqGlobal });
      } catch (e) {
        console.error(`[labelGenerator] Erro ao extrair etiqueta ${seqGlobal} de ${nome}:`, e);
      }
    }
  }

  return etiquetas;
}

function montarIndicePorRastreio(etiquetas: EtiquetaShopee[]): Map<string, EtiquetaShopee[]> {
  const indice = new Map<string, EtiquetaShopee[]>();
  for (const etq of etiquetas) {
    if (etq.trackingNorm) {
      const lista = indice.get(etq.trackingNorm) ?? [];
      lista.push(etq);
      indice.set(etq.trackingNorm, lista);
    }
  }
  return indice;
}

function localizarEtiquetaPorRastreio(
  trackingExcel: string,
  indice: Map<string, EtiquetaShopee[]>
): { etiqueta: EtiquetaShopee | null; origem: string } {
  const tracking = normalizarRastreio(trackingExcel);
  if (!tracking) return { etiqueta: null, origem: "" };

  const lista = indice.get(tracking);
  if (lista && lista.length > 0) {
    return { etiqueta: lista.shift()!, origem: "rastreio_exato" };
  }

  for (const entry of Array.from(indice.entries())) {
    const rastreioEtq = entry[0];
    const listaEtq = entry[1];
    if (!listaEtq.length) continue;
    if (tracking.startsWith(rastreioEtq) || rastreioEtq.startsWith(tracking)) {
      return { etiqueta: listaEtq.shift()!, origem: "rastreio_prefixo" };
    }
  }

  return { etiqueta: null, origem: "" };
}

// ─── GERAÇÃO DA ETIQUETA PERSONALIZADA TORRES CONCEPT ────────────────────────
async function gerarQRCode(url: string, size: number): Promise<Buffer> {
  return qrcode.toBuffer(url, {
    type: "png",
    width: size,
    margin: 1,
    errorCorrectionLevel: "M",
  });
}

async function gerarBarcode(text: string, width: number, height: number): Promise<Buffer> {
  const safeText = text.trim() || "SEM-CODIGO";
  return new Promise<Buffer>((resolve) => {
    bwipjs.toBuffer(
      {
        bcid: "code128",
        text: safeText,
        scale: 3,
        height: Math.round(height / 10),
        includetext: false,
        backgroundcolor: "ffffff",
      },
      (err, buf) => {
        if (err || !buf) {
          const img = new Jimp({ width, height, color: 0xFFFFFFFF });
          img.getBuffer("image/png").then(resolve).catch(() => resolve(Buffer.alloc(0)));
        } else {
          resolve(buf);
        }
      }
    );
  });
}

export async function renderizarEtiquetaTorres(
  logoTorresPath: string | null,
  logoShopeePath: string | null,
  recipientFull: string,
  sku: string,
  qty: number,
  orderId: string
): Promise<Buffer> {
  await initCanvas();
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");

  // ── FUNDO BRANCO ─────────────────────────────────────────────────────────
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  // ── TOPO: Logos ──────────────────────────────────────────────────────────
  if (logoTorresPath) {
    try {
      const logoTorres = await loadImage(logoTorresPath);
      // Caber em 280×150 mantendo proporção
      const scale = Math.min(280 / (logoTorres as { width: number }).width, 150 / (logoTorres as { height: number }).height);
      const lw = (logoTorres as { width: number }).width * scale;
      const lh = (logoTorres as { height: number }).height * scale;
      ctx.drawImage(logoTorres, 190 - lw / 2, 22, lw, lh);
    } catch { /* sem logo */ }
  }
  if (logoShopeePath) {
    try {
      const logoShopee = await loadImage(logoShopeePath);
      const scale = Math.min(200 / (logoShopee as { width: number }).width, 150 / (logoShopee as { height: number }).height);
      const lw = (logoShopee as { width: number }).width * scale;
      const lh = (logoShopee as { height: number }).height * scale;
      ctx.drawImage(logoShopee, 610 - lw / 2, 22, lw, lh);
    } catch { /* sem logo */ }
  }

  // Linha divisória vertical
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(400, 30);
  ctx.lineTo(400, 170);
  ctx.stroke();

  // ── SAUDAÇÃO ─────────────────────────────────────────────────────────────
  const nome = primeiroNome(recipientFull);
  ctx.fillStyle = "#000000";
  ctx.font = "italic 36px serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`Olá, ${nome}!`, W / 2, 205);
  ctx.font = "italic 30px serif";
  ctx.fillText("Chegou tudo certinho?", W / 2, 248);

  // Linha horizontal
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(65, 320);
  ctx.lineTo(735, 320);
  ctx.stroke();

  // ── PRODUTO ───────────────────────────────────────────────────────────────
  const [produto, dica] = lookupSku(sku);
  const qtyInt = Math.max(1, Number(qty) || 1);
  const produtoTitulo = qtyInt > 1 ? `${qtyInt}x ${produto}` : produto;

  const prodFontSize = fitFontSize(ctx, produtoTitulo, 680, 30);
  ctx.font = `bold ${prodFontSize}px sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#000000";
  ctx.fillText(produtoTitulo, W / 2, 370);

  // ── CÓDIGO DE BARRAS ──────────────────────────────────────────────────────
  try {
    const barcodeBuf = await gerarBarcode(sku || orderId, 420, 86);
    const barcodeImg = await loadImage(barcodeBuf);
    ctx.drawImage(barcodeImg, (W - 420) / 2, 415, 420, 86);
  } catch { /* ignorar */ }

  // Linha horizontal
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(65, 525);
  ctx.lineTo(735, 525);
  ctx.stroke();

  // ── BOX CLIENTE / PRODUTO / QUANTIDADE ───────────────────────────────────
  const boxY = 545;
  const boxH = 108;
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 2;
  ctx.strokeRect(50, boxY, 700, boxH);
  // Divisórias
  ctx.beginPath();
  ctx.moveTo(210, boxY + 10); ctx.lineTo(210, boxY + boxH - 10); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(610, boxY + 10); ctx.lineTo(610, boxY + boxH - 10); ctx.stroke();

  // Labels
  ctx.font = "18px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#555555";
  ctx.fillText("Cliente", 130, boxY + 28);
  ctx.fillText("Produto", 410, boxY + 24);
  ctx.fillText("Quantidade", 680, boxY + 28);

  // Valores
  ctx.font = "bold 22px sans-serif";
  ctx.fillStyle = "#000000";
  const nomeBox = nome.length <= 12 ? nome : nome.substring(0, 12) + "...";
  ctx.fillText(nomeBox, 130, boxY + 72);
  ctx.fillText(String(qtyInt), 680, boxY + 72);

  // Produto no box (até 2 linhas)
  ctx.font = "bold 18px sans-serif";
  const prodLines = wrapText(ctx, produto, 380).slice(0, 2);
  const lineH = 22;
  const startY = prodLines.length === 1 ? boxY + 70 : boxY + 58;
  for (let i = 0; i < prodLines.length; i++) {
    ctx.fillText(prodLines[i], 410, startY + i * lineH);
  }

  // ── BOX DICA ─────────────────────────────────────────────────────────────
  const dicaY = 675;
  const dicaH = 125;
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 2;
  ctx.strokeRect(50, dicaY, 700, dicaH);

  // Ícone "pessoa" simplificado (bronze)
  ctx.strokeStyle = "#784f23";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(101, dicaY + 55, 21, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(101, dicaY + 76);
  ctx.lineTo(101, dicaY + 95);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(90, dicaY + 95);
  ctx.lineTo(113, dicaY + 95);
  ctx.stroke();

  // Título da dica
  ctx.font = "bold 22px sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = "#000000";
  ctx.fillText("Dica para melhores resultados:", 435, dicaY + 26);

  // Texto da dica (até 3 linhas)
  ctx.font = "17px sans-serif";
  ctx.fillStyle = "#333333";
  const dicaLines = wrapText(ctx, dica, 540).slice(0, 3);
  const dicaLineH = 22;
  const dicaStartY = dicaY + 65;
  for (let i = 0; i < dicaLines.length; i++) {
    ctx.fillText(dicaLines[i], 435, dicaStartY + i * dicaLineH);
  }

  // ── BOX AVALIAÇÃO ─────────────────────────────────────────────────────────
  const avalY = 820;
  const avalH = 190;
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 2;
  ctx.strokeRect(50, avalY, 700, avalH);

  // Linha 1: estrela + texto
  ctx.font = "38px sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = "#000000";
  ctx.fillText("☆", 95, avalY + 38);
  ctx.font = "bold 20px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("Gostou do produto?", 170, avalY + 25);
  ctx.font = "16px sans-serif";
  ctx.fillStyle = "#444444";
  ctx.fillText("Avalie com 5 estrelas e ajude nossa marca a crescer!", 170, avalY + 53);

  // Linha 2: balão + texto
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(95, avalY + 96, 22, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(85, avalY + 110);
  ctx.lineTo(75, avalY + 124);
  ctx.stroke();
  ctx.font = "bold 20px sans-serif";
  ctx.fillStyle = "#000000";
  ctx.fillText("Dúvidas ou problemas?", 170, avalY + 85);
  ctx.font = "16px sans-serif";
  ctx.fillStyle = "#444444";
  ctx.fillText("Fale com a gente no chat antes de avaliar.", 170, avalY + 113);

  // Linha 3: check + texto
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 2;
  ctx.strokeRect(75, avalY + 133, 40, 40);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(85, avalY + 153);
  ctx.lineTo(93, avalY + 162);
  ctx.lineTo(108, avalY + 143);
  ctx.stroke();
  ctx.font = "bold 20px sans-serif";
  ctx.fillStyle = "#000000";
  ctx.fillText("Sua opinião faz diferença!", 170, avalY + 140);
  ctx.font = "16px sans-serif";
  ctx.fillStyle = "#444444";
  ctx.fillText("Seu feedback é muito importante para nós.", 170, avalY + 168);

  // ── QR CODE SHOPEE ────────────────────────────────────────────────────────
  const qrY = 1035;
  const qrSize = 130;
  try {
    const qrBuf = await gerarQRCode(QR_URL, qrSize);
    const qrImg = await loadImage(qrBuf);
    ctx.drawImage(qrImg, 60, qrY, qrSize, qrSize);
    // Borda ao redor do QR
    ctx.strokeStyle = "#000000";
    ctx.lineWidth = 2;
    ctx.strokeRect(55, qrY - 5, qrSize + 10, qrSize + 10);
  } catch { /* ignorar */ }

  // Linha divisória após QR
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(245, qrY);
  ctx.lineTo(245, qrY + qrSize);
  ctx.stroke();

  // Texto ao lado do QR
  ctx.font = "19px sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#000000";
  ctx.fillText("Aponte a câmera do celular", 295, qrY + 35);
  ctx.fillText("para avaliar sua compra", 295, qrY + 65);
  ctx.fillText("na Shopee.", 295, qrY + 95);

  // ── RODAPÉ ────────────────────────────────────────────────────────────────
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(60, 1187);
  ctx.lineTo(300, 1187);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(500, 1187);
  ctx.lineTo(740, 1187);
  ctx.stroke();

  ctx.font = "bold 16px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#000000";
  ctx.fillText("TORRES CONCEPT", W / 2, 1187);

  return canvas.toBuffer("image/png");
}

// ─── GERAÇÃO DO PDF FINAL ─────────────────────────────────────────────────────
async function gerarPdfDeBuffers(imageBuffers: Buffer[]): Promise<Buffer> {
  if (imageBuffers.length === 0) throw new Error("Nenhuma imagem para gerar PDF");

  const PAGE_W = W;
  const PAGE_H = H;

  const doc = new PDFDocument({ size: [PAGE_W, PAGE_H], margin: 0, autoFirstPage: false });
  const chunks: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => chunks.push(chunk));

  const pdfBuffer = await new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    (async () => {
      for (const buf of imageBuffers) {
        doc.addPage({ size: [PAGE_W, PAGE_H], margin: 0 });
        doc.image(buf, 0, 0, { width: PAGE_W, height: PAGE_H });
      }
      doc.end();
    })().catch(reject);
  });

  return pdfBuffer;
}

// ─── TIPOS PÚBLICOS ───────────────────────────────────────────────────────────
export interface OrderItem {
  order_id: string;
  recipient: string;
  sku: string;
  qty: number;
  tracking: string;
}

export interface ZplFile {
  name: string;
  content: string;
}

export interface GenerateResult {
  pdfBuffer: Buffer;
  totalPedidos: number;
  processados: number;
  semEtiqueta: number;
  log: Array<{
    posicao: number;
    pedido: string;
    cliente: string;
    sku: string;
    trackingExcel: string;
    status: string;
    origemVinculo: string;
    arquivo: string;
  }>;
}

// ─── GERAÇÃO VIA API SHOPEE (documento oficial real, sem ZPL manual) ─────────
export interface PedidoParaEtiquetaApi {
  orderId: string;
  recipient: string;
  sku: string;
  qty: number;
}

export interface GenerateApiResult {
  pdfBuffer: Buffer;
  totalPedidos: number;
  log: Array<{ pedido: string; cliente: string; sku: string; status: string }>;
}

/**
 * Monta o PDF final intercalando, para cada pedido: 1) a etiqueta
 * personalizada Torres Concept (gerada como imagem, igual ao fluxo manual)
 * e 2) a página correspondente do PDF oficial já baixado da Shopee
 * (`download_shipping_document`).
 *
 * Diferente do fluxo ZPL manual, aqui não há decodificação de bitmap: a
 * Shopee já devolve um PDF real, então usamos pdf-lib para copiar as
 * páginas em vez de rasterizar. Assumimos que o PDF da Shopee tem uma
 * página por pedido, na mesma ordem em que os pedidos foram enviados em
 * `order_list` — validar isso no primeiro lote real e ajustar se a Shopee
 * devolver mais de uma página por pedido (ex: pedidos multi-pacote).
 */
export async function gerarEtiquetasViaApiShopee(
  pedidos: PedidoParaEtiquetaApi[],
  shopeePdfBuffer: Buffer
): Promise<GenerateApiResult> {
  const { PDFDocument: PDFLibDocument } = await import("pdf-lib");

  const logoTorresPath = getLogoPath(LOGO_TORRES_CANDIDATES);
  const logoShopeePath = getLogoPath(LOGO_SHOPEE_CANDIDATES);

  const shopeeDoc = await PDFLibDocument.load(shopeePdfBuffer);
  const outDoc = await PDFLibDocument.create();
  const totalPaginasShopee = shopeeDoc.getPageCount();

  const log: GenerateApiResult["log"] = [];

  for (let i = 0; i < pedidos.length; i++) {
    const pedido = pedidos[i];
    const sku = limparSku(pedido.sku);

    // 1) Etiqueta personalizada Torres Concept
    try {
      const personalizadaPng = await renderizarEtiquetaTorres(
        logoTorresPath,
        logoShopeePath,
        pedido.recipient || "Cliente",
        sku,
        pedido.qty,
        pedido.orderId
      );
      const pngImage = await outDoc.embedPng(personalizadaPng);
      const page = outDoc.addPage([W, H]);
      page.drawImage(pngImage, { x: 0, y: 0, width: W, height: H });
    } catch (e) {
      console.error(`[labelGenerator] Erro ao gerar etiqueta personalizada para pedido ${pedido.orderId}:`, e);
    }

    // 2) Página oficial Shopee (1:1 pela ordem enviada)
    let status = "OK";
    if (i < totalPaginasShopee) {
      try {
        const [copiedPage] = await outDoc.copyPages(shopeeDoc, [i]);
        outDoc.addPage(copiedPage);
      } catch (e) {
        console.error(`[labelGenerator] Erro ao copiar página Shopee do pedido ${pedido.orderId}:`, e);
        status = "ERRO_COPIA_PAGINA_SHOPEE";
      }
    } else {
      status = "SEM_PAGINA_SHOPEE_CORRESPONDENTE";
    }

    log.push({ pedido: pedido.orderId, cliente: pedido.recipient || "Cliente", sku, status });
  }

  const pdfBytes = await outDoc.save();
  return {
    pdfBuffer: Buffer.from(pdfBytes),
    totalPedidos: pedidos.length,
    log,
  };
}

// ─── GERAÇÃO EM MASSA — SÓ ETIQUETA PERSONALIZADA TORRES CONCEPT ─────────────
// Usada quando não há (ou não se quer usar) o documento oficial da Shopee —
// ex: pedidos de teste manuais, ou impressão rápida só da etiqueta interna.
export interface PedidoParaEtiquetaCustom {
  orderId: string;
  recipient: string;
  sku: string;
  qty: number;
}

export async function gerarEtiquetasCustomLote(pedidos: PedidoParaEtiquetaCustom[]): Promise<Buffer> {
  const logoTorresPath = getLogoPath(LOGO_TORRES_CANDIDATES);
  const logoShopeePath = getLogoPath(LOGO_SHOPEE_CANDIDATES);

  const buffers: Buffer[] = [];
  for (const pedido of pedidos) {
    const sku = limparSku(pedido.sku);
    const png = await renderizarEtiquetaTorres(
      logoTorresPath,
      logoShopeePath,
      pedido.recipient || "Cliente",
      sku,
      pedido.qty,
      pedido.orderId
    );
    buffers.push(png);
  }
  return gerarPdfDeBuffers(buffers);
}

// ─── FUNÇÃO PRINCIPAL ─────────────────────────────────────────────────────────
export async function gerarEtiquetas(
  orders: OrderItem[],
  zplFiles: ZplFile[],
  rastreiosResolvidos?: Record<string, string>
): Promise<GenerateResult> {
  const logoTorresPath = getLogoPath(LOGO_TORRES_CANDIDATES);
  const logoShopeePath = getLogoPath(LOGO_SHOPEE_CANDIDATES);

  // Extrair etiquetas Shopee dos ZPL
  // Se rastreiosResolvidos vier do frontend (jsQR no browser), usa esses valores
  const zplContents = zplFiles.map(f => ({ nome: f.name, conteudo: f.content }));
  const etiquetasShopee = await extrairEtiquetasShopeeZpl(zplContents, rastreiosResolvidos);
  const indiceRastreio = montarIndicePorRastreio(etiquetasShopee);
  const sequenciasUsadas = new Set<number>();

  const paginas: Buffer[] = [];
  const log: GenerateResult["log"] = [];
  let processados = 0;
  let semEtiqueta = 0;

  for (let pos = 0; pos < orders.length; pos++) {
    const order = orders[pos];
    const orderId = String(order.order_id).trim();
    const sku = limparSku(order.sku);
    const qty = Number(order.qty) || 1;
    const trackingExcel = normalizarRastreio(order.tracking);

    // Gerar etiqueta personalizada Torres Concept
    try {
      const personalizada = await renderizarEtiquetaTorres(
        logoTorresPath,
        logoShopeePath,
        order.recipient || "Cliente",
        sku,
        qty,
        orderId
      );
      paginas.push(personalizada);
    } catch (e) {
      console.error(`[labelGenerator] Erro ao gerar etiqueta personalizada para pedido ${orderId}:`, e);
    }

    // Localizar etiqueta oficial Shopee pelo rastreio
    const { etiqueta: etiquetaOficial, origem } = localizarEtiquetaPorRastreio(trackingExcel, indiceRastreio);

    let status: string;
    if (etiquetaOficial) {
      paginas.push(etiquetaOficial.imageBuffer);
      sequenciasUsadas.add(etiquetaOficial.sequencia);
      status = "OK";
      processados++;
    } else {
      status = "SEM_ETIQUETA_SHOPEE_PARA_O_RASTREIO";
      semEtiqueta++;
    }

    log.push({
      posicao: pos + 1,
      pedido: orderId,
      cliente: order.recipient || "Cliente",
      sku,
      trackingExcel,
      status,
      origemVinculo: origem,
      arquivo: etiquetaOficial?.arquivo ?? "",
    });
  }

  // Anexar sobras (etiquetas Shopee não vinculadas) no final
  for (const etq of etiquetasShopee) {
    if (!sequenciasUsadas.has(etq.sequencia)) {
      paginas.push(etq.imageBuffer);
    }
  }

  if (paginas.length === 0) {
    throw new Error("Nenhuma etiqueta gerada.");
  }

  const pdfBuffer = await gerarPdfDeBuffers(paginas);

  return {
    pdfBuffer,
    totalPedidos: orders.length,
    processados,
    semEtiqueta,
    log,
  };
}
