import os
import sys
import re
import textwrap
import unicodedata
import base64
import zlib
from io import BytesIO
from datetime import datetime
import pandas as pd
from PIL import Image, ImageDraw, ImageFont
import qrcode
import barcode
from barcode.writer import ImageWriter
from urllib import request as urllib_request
import tkinter as tk
from tkinter import filedialog

# =========================================================
# CONFIGURAÇÕES GERAIS
# =========================================================
W, H = 800, 1200
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
BASE_PATH = SCRIPT_DIR

def resolver_arquivo(nome_arquivo: str) -> str:
    """
    Procura o arquivo primeiro na pasta do script e depois na pasta padrão da Shopee.
    Assim funciona mesmo se o .py for executado de outra pasta.
    """
    caminhos = [
        os.path.join(BASE_PATH, nome_arquivo),
        os.path.join(r"C:\Users\lucas\OneDrive\Área de Trabalho\Shopee", nome_arquivo),
        os.path.join(r"C:\Users\lucas\OneDrive\Area de Trabalho\Shopee", nome_arquivo),
    ]

    for caminho in caminhos:
        if os.path.exists(caminho):
            return caminho

    return caminhos[0]  # Validado apenas quando o recurso for utilizado.

# Arquivos de apoio
LOGO_TORRES_PATH = resolver_arquivo("LogoLoja_Termica.png")
LOGO_SHOPEE_PATH = resolver_arquivo("LogoShope.png")
LOGO_MERCADO_LIVRE_PATH = resolver_arquivo("MercadoLivre.png")
LOGO_MD_PATH = resolver_arquivo("MD E-comShop.png")
FONT_SCRIPT_PATH = resolver_arquivo("Corinthia-Bold.ttf")

# QR para tela de compras/avaliação da Shopee
QR_URL = "https://shopee.com.br/user/purchase/"
QR_URL_MERCADO_LIVRE = "https://www.mercadolivre.com.br/my-reviews?origin=my-purchases-list&tab=PENDING"

# =========================================================
# MAPA SKU -> PRODUTO / DICA
# =========================================================
SKU_MAP = {
    "DLUST-MINOXI-120ML": (
        "Tônico Ultra Minoxi D’lust 120ml",
        "Use compressa morna para abrir os\n"
        "poros e massageie bem para que os\n"
        "15% de ativos atinjam a raiz e\n"
        "não fiquem apenas nos fios."
    ),
    "DLUST-MINOXI-120ML-3(1)": (
        "Tônico Ultra Minoxi D’lust 120ml",
        "Use compressa morna para abrir os\n"
        "poros e massageie bem para que os\n"
        "15% de ativos atinjam a raiz e\n"
        "não fiquem apenas nos fios."
    ),
    "DLUST-MINOXI-120ML-3(2)": (
        "2 Tônicos Ultra Minoxi D’lust 120ml",
        "Use compressa morna para abrir os\n"
        "poros e massageie bem para que os\n"
        "15% de ativos atinjam a raiz e\n"
        "não fiquem apenas nos fios."
    ),
    "DLUST-MINOXI-120ML-3(3)": (
        "3 Tônicos Ultra Minoxi D’lust 120ml",
        "Use compressa morna para abrir os\n"
        "poros e massageie bem para que os\n"
        "15% de ativos atinjam a raiz e\n"
        "não fiquem apenas nos fios."
    ),
    "DLUST-MINOXI-120ML-2": (
        "Tônico Ultra Minoxi D’lust 120ml",
        "Use compressa morna para abrir os\n"
        "poros e massageie bem para que os\n"
        "15% de ativos atinjam a raiz e\n"
        "não fiquem apenas nos fios."
    ),
    "DLUST-MINOXI-120ML-3": (
        "Tônico Ultra Minoxi D’lust 120ml",
        "Use compressa morna para abrir os\n"
        "poros e massageie bem para que os\n"
        "15% de ativos atinjam a raiz e\n"
        "não fiquem apenas nos fios."
    ),
    "DLUST-MINOXI-120ML-4": (
        "Tônico Ultra Minoxi D’lust 120ml",
        "Use compressa morna para abrir os\n"
        "poros e massageie bem para que os\n"
        "15% de ativos atinjam a raiz e\n"
        "não fiquem apenas nos fios."
    ),
    "DLUST-MINOXI-120ML-5": (
        "Tônico Ultra Minoxi D’lust 120ml",
        "Use compressa morna para abrir os\n"
        "poros e massageie bem para que os\n"
        "15% de ativos atinjam a raiz e\n"
        "não fiquem apenas nos fios."
    ),
    "KIT-2-TONICO-DLUST": (
        "2 Tônicos Ultra Minoxi D’lust 120ml",
        "Use compressa morna para abrir os\n"
        "poros e massageie bem para que os\n"
        "15% de ativos atinjam a raiz e\n"
        "não fiquem apenas nos fios."
    ),
    "KIT-2-TONICO-DLUST-2": (
        "2 Tônicos Ultra Minoxi D’lust 120ml",
        "Use compressa morna para abrir os\n"
        "poros e massageie bem para que os\n"
        "15% de ativos atinjam a raiz e\n"
        "não fiquem apenas nos fios."
    ),
    "KIT-3-TONICO-DLUST": (
        "3 Tônicos Ultra Minoxi D’lust 120ml",
        "Use compressa morna para abrir os\n"
        "poros e massageie bem para que os\n"
        "15% de ativos atinjam a raiz e\n"
        "não fiquem apenas nos fios."
    ),
    "KIT-4-TONICO-DLUST-2": (
        "4 Tônicos Ultra Minoxi D’lust 120ml",
        "Use compressa morna para abrir os\n"
        "poros e massageie bem para que os\n"
        "15% de ativos atinjam a raiz e\n"
        "não fiquem apenas nos fios."
    ),
    "KIT-4-TONICO-DLUST": (
        "4 Tônicos Ultra Minoxi D’lust 120ml",
        "Use compressa morna para abrir os\n"
        "poros e massageie bem para que os\n"
        "15% de ativos atinjam a raiz e\n"
        "não fiquem apenas nos fios."
    ),
    "KIT-2-TON-DLUST-FEM": (
    "2 Tônicos Capilar Feminino [NOVO]",
    "Massageie com as pontas dos dedos em\n"
    "movimentos circulares por 2 minutos;\n"
    "isso ativa a Cafeína no bulbo e\n"
    "acelera o nascimento de novos fios."
    ),
     "TON-DLUST-FEM-120": (
    "Tônico Capilar Feminino [NOVO]",
    "Massageie com as pontas dos dedos em\n"
    "movimentos circulares por 2 minutos;\n"
    "isso ativa a Cafeína no bulbo e\n"
    "acelera o nascimento de novos fios."
    ),
    "API-MASC-MALDADE-200-2": (
        "Sabonete Íntimo Masculino Na Maldade 200ml",
        "Deixe a espuma agir por 40 segundos\n"
        "para intensificar o frescor térmico e\n"
        "fixar a fragrância marcante; ideal para\n"
        "banhos antes de encontros ou treinos."
    ),
    "API-MASC-MALDADE-200": (
        "Sabonete Íntimo Masculino Na Maldade 200ml",
        "Deixe a espuma agir por 40 segundos\n"
        "para intensificar o frescor térmico e\n"
        "fixar a fragrância marcante; ideal para\n"
        "banhos antes de encontros ou treinos."
    ),
    "API-MASC-MALDADE-200-3": (
        "Sabonete Íntimo Masculino Na Maldade 200ml",
        "Deixe a espuma agir por 40 segundos\n"
        "para intensificar o frescor térmico e\n"
        "fixar a fragrância marcante; ideal para\n"
        "banhos antes de encontros ou treinos."
    ),
    "APINIL-HAUS-PRETO-200ML": (
        "Sabonete Íntimo Haus Preto Apinil 200ml",
        "Use o Haus após o treino ou antes de\n"
        "eventos especiais; a fragrância premium\n"
        "e o barbatimão garantem proteção extra\n"
        "e frescor de luxo por muito mais tempo."
    ),
    "APINIL-HAUS-PRETO-200ML-3": (
        "Sabonete Íntimo Haus Preto Apinil 200ml",
        "Use o Haus após o treino ou antes de\n"
        "eventos especiais; a fragrância premium\n"
        "e o barbatimão garantem proteção extra\n"
        "e frescor de luxo por muito mais tempo."
    ),
    "SOUL-BLUE-MEN-200ML": (
        "Sabonete Íntimo Masculino Blue Men Soul",
        "Massageie bem a região e deixe a\n"
        "espuma agir por 30 segundos antes de\n"
        "enxaguar; isso ativa o refrescante e\n"
        "o barbatimão contra fungos e odores."
    ),
    "SOUL-BLUE-MEN-200ML-2": (
        "Sabonete Íntimo Masculino Blue Men Soul",
        "Massageie bem a região e deixe a\n"
        "espuma agir por 30 segundos antes de\n"
        "enxaguar; isso ativa o refrescante e\n"
        "o barbatimão contra fungos e odores."
    ),
    "SOU-BODY-SULT-200": (
        "Body Splash Masculino Sultão 200ml",
        "Borrife o Sultão logo após passar um\n"
        "hidratante sem cheiro; a umidade e a\n"
        "base cremosa seguram as notas do perfume,\n"
        "garantindo o aroma por muito mais tempo."
    ),
    "MAY-CRINA-500G": (
        "Máscara Crina e Cauda Maycrene 500g",
        "Massageie bem a raiz e o comprimento\n"
        "para ativar a Biotina; o fortalecimento\n"
        "evita a quebra das pontas, garantindo\n"
        "um crescimento saudável e muito firme."
    ),
    "MAY-ARGAN-500": (
        "Máscara Argan Premium Maycrene 500g",
        "Deixe agir por 10 minutos e finalize\n"
        "com secador; o calor ativa o Argan e\n"
        "sela as cutículas, prolongando o liso\n"
        "da progressiva e o brilho espelhado."
    ),
    "MAY-COCO-500": (
        "Máscara Óleo de Coco Maycrene 500g",
        "Enluve bem as mechas e deixe agir por\n"
        "10 minutos; a Proteína do Trigo fixa a\n"
        "nutrição do coco no fio, eliminando o\n"
        "frizz e as pontas duplas na hora."
    ),
    "MAY-JABOR-500": (
    "Máscara Jaborandi Maycrene 500g",
    "Aplique e faça uma massagem vigorosa\n"
    "no comprimento para que a Biotina e\n"
    "o Jaborandi penetrem na fibra; isso\n"
    "blinda o fio contra a quebra diária."
    ),
    "BIO-FISIO-GOLD-150G": (
    "Pomada Massageadora Fisiofort+ Gold",
    "Massageie a área até sentir o calor\n"
    "da fórmula; o efeito Gold penetra\n"
    "profundamente, relaxando a musculatura\n"
    "e aliviando tensões de forma imediata."
    ),
    "MAX-PRIMER-ROSAM-30ML": (
        "Primer Facial Rosa Mosqueta Max Love",
        "Aplique focando nas áreas ressecadas\n"
        "para regenerar a pele sob a make;\n"
        "a Rosa Mosqueta evita o craquelado e\n"
        "deixa os poros com efeito invisível."
    ),
    "API-MASC-APIMEN-200": (
        "Sabonete Íntimo Masculino Apimen",
        "Deixe a espuma agir por 30 segundos\n"
        "para ativar o mentol e garantir o\n"
        "efeito geladinho; isso prolonga a\n"
        "proteção contra odores do suor."
    ),
    "API-MASC-APIMEN-200-2": (
        "Sabonete Íntimo Masculino Apimen",
        "Deixe a espuma agir por 30 segundos\n"
        "para ativar o mentol e garantir o\n"
        "efeito geladinho; isso prolonga a\n"
        "proteção contra odores do suor."
    ),
    "BIO-AROEIRA-200ML-2": (
        "Sabonete Íntimo Aroeira Bio Instinto",
        "Aplique apenas na região externa e\n"
        "deixe agir por 1 minuto; isso garante\n"
        "o equilíbrio do pH e prolonga a ação\n"
        "protetora da aroeira contra odores."
    ),
    "BIO-AROEIRA-200ML": (
        "Sabonete Íntimo Aroeira Bio Instinto",
        "Aplique apenas na região externa e\n"
        "deixe agir por 1 minuto; isso garante\n"
        "o equilíbrio do pH e prolonga a ação\n"
        "protetora da aroeira contra odores."
    ),
    "BIO-FISIO-PREM-150": (
        "Pomada Fisiofort Premium Bio Instinto",
        "Massageie com pressão até a pele\n"
        "aquecer; isso ativa os extratos da\n"
        "flora brasileira e garante alívio\n"
        "muscular e proteção por 12 horas."
    ),
    "API-INTIM-CHOCMENT-200": (
        "Sabonete Íntimo Chocolate e Menta",
        "Aplique na região externa e deixe\n"
        "agir por 30 segundos; o mentol ativa\n"
        "a circulação e o frescor, enquanto o\n"
        "barbatimão garante a higiene segura."
    ),
    "MAY-DESMAIA-500": (
        "Máscara Desmaia Cabelo Maycrene 500g",
        "Enluve as mechas até sentir o fio\n"
        "derreter; finalize com jato de ar\n"
        "frio após o enxágue para selar o\n"
        "alinhamento e o brilho espelhado."
    ),
    "MAY-DESMAIA-1kg": (
        "Máscara Desmaia Cabelo Maycrene 1KG",
        "Enluve as mechas até sentir o fio\n"
        "derreter; finalize com jato de ar\n"
        "frio após o enxágue para selar o\n"
        "alinhamento e o brilho espelhado."
    ),
    "BEG-VERNIZ-300": (
        "Máscara Capilar Verniz Begônia",
        "Aplique e penteie com dentes finos\n"
        "para distribuir a película de brilho;\n"
        "enxágue com água morna para fria para\n"
        "ativar o efeito espelhado e o verniz."
    ),
    "BEL-NUTRI-2EM1-1KG": (
        "Creme 2 em 1 Nutrição Belkit 1kg",
        "Como finalizador, aplique nos fios\n"
        "bem úmidos e amasse de baixo para\n"
        "cima; isso ativa a nutrição e a\n"
        "memória do cacho sem pesar o fio."
    ),
    "FISIOFORT-TRAD-150G": (
        "Pomada Massageadora Fisiofort 150g",
        "Aplique após um banho morno e faça\n"
        "movimentos circulares firmes; o calor\n"
        "abre os poros e potencializa a absorção\n"
        "da Arnica para um alívio mais rápido."
    ),
    "MAY-LAMANEG-500": (
        "Máscara Lama Negra Maycrene 500g",
        "Use uma touca térmica durante os\n"
        "10 minutos de pausa; o calor ajuda\n"
        "a Proteína do Trigo a selar a cor,\n"
        "garantindo um brilho gloss intenso."
    ),
    "MAY-QUIABO-500": (
        "Máscara Quiabo Maycrene 500g",
        "Aplique e enluve bem para liberar a\n"
        "viscosidade do quiabo; isso cria a\n"
        "emoliência perfeita que desata os\n"
        "nós e devolve o brilho de verniz."
    ),
    "MAY-AFRO-SALON-500": (
        "Máscara Cabelo Afro Maycrene 500g",
        "Aplique a técnica de fitagem ainda com\n"
        "a máscara nos fios; isso ajuda a\n"
        "memorizar a curvatura e garante que\n"
        "os cachos sequem definidos e nutridos."
    ),
    "SOUL-SELV-100ML": (
        "Óleo Soul Selvagem 100ml Rosa Mosqueta",
        "Aplique na pele levemente úmida pós-banho;\n"
        "isso potencializa a absorção da Niacinamida\n"
        "e da Rosa Mosqueta, tratando estrias e\n"
        "selando a hidratação por muito mais tempo."
    ),
    "SOUL-SELV-100ML-2": (
        "Óleo Soul Selvagem 100ml Rosa Mosqueta",
        "Aplique na pele levemente úmida pós-banho;\n"
        "isso potencializa a absorção da Niacinamida\n"
        "e da Rosa Mosqueta, tratando estrias e\n"
        "selando a hidratação por muito mais tempo."
    ),
    "MAX-PRIMER-VITC-30ML": (
        "Primer Facial Vitamina C Max Love 30ml",
        "Aplique com batidinhas nas áreas de\n"
        "maior brilho e poros abertos; espere\n"
        "1 minuto para o Ácido Hialurônico\n"
        "assentar e garantir o efeito matte."
    ),
    "MAX-SERUM-PREENCH-30ML": (
        "Sérum Preenchedor Natural Max Love 30ml",
        "Aplique fazendo movimentos de baixo\n"
        "para cima para potencializar o lifting;\n"
        "insista nos sulcos e linhas para que\n"
        "os ativos preencham a pele de imediato."
    ),
    "MORANG-UNIT": (
    "1 Brilho Labial Moranguinho Retro",
    "Aplique com leves batidinhas para um\n"
    "efeito natural; a Cera de Abelha cria\n"
    "uma camada protetora que mantém o\n"
    "cheirinho e a hidratação por horas."
    ),
    "MORANG-K02": (
    "2 Brilhos Labial Moranguinho Retro",
        "Aplique com leves batidinhas para um\n"
        "efeito natural; a Cera de Abelha cria\n"
        "uma camada protetora que mantém o\n"
        "cheirinho e a hidratação por horas."
    ),
    "MORANG-K03": (
    "3 Brilhos Labial Moranguinho Retro",
        "Aplique com leves batidinhas para um\n"
        "efeito natural; a Cera de Abelha cria\n"
        "uma camada protetora que mantém o\n"
        "cheirinho e a hidratação por horas."
    ),
    "MORANG-K04": (
        "4 Brilhos Labial Moranguinho Retro",
        "Aplique com leves batidinhas para um\n"
        "efeito natural; a Cera de Abelha cria\n"
        "uma camada protetora que mantém o\n"
        "cheirinho e a hidratação por horas."
    ),
    "MORANG-K05": (
        "5 Brilhos Labial Moranguinho Retro",
        "Aplique com leves batidinhas para um\n"
        "efeito natural; a Cera de Abelha cria\n"
        "uma camada protetora que mantém o\n"
        "cheirinho e a hidratação por horas."
    ),
    "MORANG-K06": (
        "6 Brilhos Labial Moranguinho Retro",
        "Aplique com leves batidinhas para um\n"
        "efeito natural; a Cera de Abelha cria\n"
        "uma camada protetora que mantém o\n"
        "cheirinho e a hidratação por horas."
    ),
    "MORANG-K07": (
        "7 Brilhos Labial Moranguinho Retro",
        "Aplique com leves batidinhas para um\n"
        "efeito natural; a Cera de Abelha cria\n"
        "uma camada protetora que mantém o\n"
        "cheirinho e a hidratação por horas."
    ),
    "MORANG-K08": (
        "8 Brilhos Labial Moranguinho Retro",
        "Aplique com leves batidinhas para um\n"
        "efeito natural; a Cera de Abelha cria\n"
        "uma camada protetora que mantém o\n"
        "cheirinho e a hidratação por horas."
    ),
    "MORANG-K09": (
        "9 Brilhos Labial Moranguinho Retro",
        "Aplique com leves batidinhas para um\n"
        "efeito natural; a Cera de Abelha cria\n"
        "uma camada protetora que mantém o\n"
        "cheirinho e a hidratação por horas."
    ),
    "MORANG-K10": (
        "10 Brilhos Labial Moranguinho Retro",
        "Aplique com leves batidinhas para um\n"
        "efeito natural; a Cera de Abelha cria\n"
        "uma camada protetora que mantém o\n"
        "cheirinho e a hidratação por horas."
    ),
    "SWB-ESP-QXH21-UN": (
        "Esponja de Maquiagem com Cabo Cogumelo",
        "Molhe a esponja até expandir e tire o\n"
        "excesso de água; use o cabo para dar\n"
        "batidinhas leves, garantindo um\n"
        "acabamento polido e sem marcas."
    ),
    "VIV2015-BLACK": (
        "Delineador Líquido Ultra Black",
        "Inicie o traço do meio para fora com\n"
        "o olho aberto; a secagem rápida evita\n"
        "que borre na pálpebra, garantindo um\n"
        "gatinho com ponta fina e ultra preta."
    ),
    "MAQ-YAL-COL-01": (
        "Rímel Yalanni Colossal Volum Express",
        "Aplique em zigue-zague desde a raiz\n"
        "para separar os fios; passe a segunda\n"
        "camada com o rímel ainda úmido para\n"
        "obter o volume colossal sem grumos."
    ),
    "BELL-BABABELL-TUTTI-200": (
        "Hidratante Corporal BaBaBell Tutti Frutti", 
        "Aplique após o banho com a pele seca\n"
        "para fixar o cheirinho de infância;\n"
        "a Vitamina E cria um toque de seda\n"
        "que protege contra o ressecamento."
    ),
    "API-INT-AMORA-200": (
        "Sabonete Íntimo Amora Negra Apinil", 
        "Use apenas na região externa durante\n"
        "o banho; o pH equilibrado e o extrato\n"
        "de amora garantem proteção natural e\n"
        "frescor prolongado sem irritar a pele."
    ),
    "API-INT-TALCO-200": (
        "Sabonete Íntimo Apinil Talco 200ml",
        "Aplique uma pequena quantidade e\n"
        "enxágue bem; a união do Barbatimão\n"
        "com a Aroeira mantém a proteção e\n"
        "o cheirinho de talco o dia inteiro."
    ),
    "HM-LIPOIL-HONEY-UN": (
        "Gloss Lip Oil Mel Honey Hold Morning",
        "Use o aplicador de mel para depositar\n"
        "o óleo no centro dos lábios; isso\n"
        "cria um efeito espelhado de volume e\n"
        "trata o ressecamento instantaneamente."
    ),
    "BARBA-FEB-PRETO": (
        "Caneta Preenchimento de Barba Fio a Fio\n"
        "(Preto Black)",
        "Desenhe traços curtos no sentido do\n"
        "crescimento dos pelos; a ponta quádrupla\n"
        "simula o fio real, preenchendo falhas\n"
        "com aspecto natural e sem borrar."
    ),
    "BARBA-FEB-CESCU": (
        "Caneta Preenchimento de Barba Fio a Fio\n"
        "(Castanho Escuro)",
        "Desenhe traços curtos no sentido do\n"
        "crescimento dos pelos; a ponta quádrupla\n"
        "simula o fio real, preenchendo falhas\n"
        "com aspecto natural e sem borrar."
    ),
    "BARBA-FEB-CCLAR": (
        "Caneta Preenchimento de Barba Fio a Fio\n"
        "(Castanho Claro)",
        "Desenhe traços curtos no sentido do\n"
        "crescimento dos pelos; a ponta quádrupla\n"
        "simula o fio real, preenchendo falhas\n"
        "com aspecto natural e sem borrar."
    ),
    "FEB-CSL2013-PRETO": (
        "Caneta Fio a Fio Sobrancelha Febella\n"
        "(Preto Black)",
        "Incline a caneta e faça traços leves\n"
        "seguindo o arco natural; a ponta de\n"
        "4 dentes cria o efeito microblading,\n"
        "preenchendo falhas com fios realistas."
    ),
    "FEB-CSL2013-CESCU": (
        "Caneta Fio a Fio Sobrancelha Febella\n"
        "(Castanho Escuro)",
        "Incline a caneta e faça traços leves\n"
        "seguindo o arco natural; a ponta de\n"
        "4 dentes cria o efeito microblading,\n"
        "preenchendo falhas com fios realistas."
    ),
     "FEB-CSL2013-CCLAR": (
        "Caneta Fio a Fio Sobrancelha Febella\n"
        "(Castanho Claro)",
        "Incline a caneta e faça traços leves\n"
        "seguindo o arco natural; a ponta de\n"
        "4 dentes cria o efeito microblading,\n"
        "preenchendo falhas com fios realistas."
    ),
        "CSL2013-PRETO2": (
        "2 Canetas Fio a Fio Sobrancelha Febella\n"
        "(Preto Black)",
        "Incline a caneta e faça traços leves\n"
        "seguindo o arco natural; a ponta de\n"
        "4 dentes cria o efeito microblading,\n"
        "preenchendo falhas com fios realistas."
    ),
    "FEB-CSL2013-CESCU2": (
        "2 Canetas Fio a Fio Sobrancelha Febella\n"
        "(Castanho Escuro)",
        "Incline a caneta e faça traços leves\n"
        "seguindo o arco natural; a ponta de\n"
        "4 dentes cria o efeito microblading,\n"
        "preenchendo falhas com fios realistas."
    ),
    "FEB-CSL2013-CCLAR2": (
        "2 Canetas Fio a Fio Sobrancelha Febella\n"
        "(Castanho Claro)",
        "Incline a caneta e faça traços leves\n"
        "seguindo o arco natural; a ponta de\n"
        "4 dentes cria o efeito microblading,\n"
        "preenchendo falhas com fios realistas."
    ),
    "FEB-CSL2013-1P1ME": (
        "2 Canetas Fio a Fio Sobrancelha Febella\n"
        "(1 Preto Black + Marrom Escuro)",
        "Incline a caneta e faça traços leves\n"
        "seguindo o arco natural; a ponta de\n"
        "4 dentes cria o efeito microblading,\n"
        "preenchendo falhas com fios realistas."
    ),
      "FEB-CSL2013-1P1MC": (
        "2 Canetas Fio a Fio Sobrancelha Febella\n"
        "(1 Preto Black + Marrom Claro)",
        "Incline a caneta e faça traços leves\n"
        "seguindo o arco natural; a ponta de\n"
        "4 dentes cria o efeito microblading,\n"
        "preenchendo falhas com fios realistas."
    ),
     "FEB-CSL2013-1MC1ME": (
        "2 Canetas Fio a Fio Sobrancelha Febella\n"
        "(1 Marrom Claro + Marrom Escuro)",
        "Incline a caneta e faça traços leves\n"
        "seguindo o arco natural; a ponta de\n"
        "4 dentes cria o efeito microblading,\n"
        "preenchendo falhas com fios realistas."
    ),
     "LR-4TIP-BROW-PR": (
        "Caneta Sobrancelha Meu Tint 4Tip Brow\n"
        "(Preto Black)",
        "Incline a caneta e faça traços leves\n"
        "seguindo o arco natural; a ponta de\n"
        "4 dentes cria o efeito microblading,\n"
        "preenchendo falhas com fios realistas."
    ),
    "LR-4TIP-BROW-CE": (
    "Caneta Sobrancelha Meu Tint 4Tip Brow\n"
    "(Castanho Escuro)",
    "Incline a caneta e faça traços leves\n"
    "seguindo o arco natural; a ponta de\n"
    "4 dentes cria o efeito microblading,\n"
    "preenchendo falhas com fios realistas."
    ),
    "LR-4TIP-BROW-CC": (
    "Caneta Sobrancelha Meu Tint 4Tip Brow\n"
    "(Castanho Claro)",
    "Incline a caneta e faça traços leves\n"
    "seguindo o arco natural; a ponta de\n"
    "4 dentes cria o efeito microblading,\n"
    "preenchendo falhas com fios realistas."
    ),
    "KIT-DLUST-MASC120-FEM100-PROMO": (
    "Kit Tônico Capilar (Masculino + Feminino)",
    "Aplique nas raízes e massageie bem;\n"
    "o Masculino 15% foca no preenchimento\n"
    "da barba e falhas, enquanto o Feminino\n"
    "usa Cafeína para reduzir a queda."
    ),
    "BEGONIA-GOLD-300G": (
    "Máscara Hialurônico Gold Begônia", 
    "Enluve os fios mecha a mecha para que o\n"
    "Ácido Hialurônico preencha a porosidade;\n"
    "deixe agir 15 minutos para um efeito\n"
    "diamante com brilho e maciez extrema."
    ),
    "API-INT-MAS-200": (
    "Sabonete Intimo Masculino Mais Amor",
    "Use diariamente para equilibrar o pH\n"
    "e controlar odores; o Mentol garante\n"
    "refrescância imediata, mantendo a\n"
    "região limpa e protegida por horas."
    ),
    "API-INT-ENL-200": (
    "Sabonete Intimo Masculino Enlouquece",
    "Sinta a ação refrescante por alguns\n"
    "segundos antes de enxaguar; o efeito\n"
    "gelado do Mentol revigora a pele e\n"
    "garante higiene máxima no pós-treino."
    ),
    "ECO-INT-MEN-210": (
    "Sabonete Intimo Masculino For Men",
    "Aproveite o poder do Barbatimão e da\n"
    "Aroeira para uma limpeza antisséptica;\n"
    "a Aloe Vera acalma a pele enquanto o\n"
    "Mentol mantém o frescor por mais tempo."
    ),
    "KIT-ULTRA-MINOXI-2UN": (
    "Kit 2 Tônicos Ultra Minoxi Original",
    "Aplique 2x ao dia e massageie em\n"
    "círculos para ativar o bulbo capilar;\n"
    "a fórmula de 15% acelera o preenchimento\n"
    "de falhas e fortalece fios enfraquecidos."
    ),
    "MAX-10X1-30ML": (
    "Sérum Facial 10 em 1 Max Love 30ml",
    "Aplique 3 a 4 gotas no rosto limpo e\n"
    "massageie até a absorção; o blend de\n"
    "10 ativos age como um escudo contra a\n"
    "poluição, hidratando e prevenindo rugas."
    ),
    "YAL-RIMEL-COLOSSAL-01": (
    "Rímel Máscara de Cílios Yalanni\n"
    "The Colossal",
    "Aplique da raiz às pontas com o mega\n"
    "aplicador para 9x mais volume; a fórmula\n"
    "com colágeno e cera de abelha garante\n"
    "resistência total à água sem borrar."
    ),
    "TON-CR-30ML-BIO": (
    "Tônico Capilar Antiqueda Cavalo De Raça\n"
    "Bio Instinto",
    "Aplique 8 gotas de manhã e à noite\n"
    "direto no couro cabeludo; a Biotina\n"
    "e o D-Pantenol fortalecem a raiz e\n"
    "combatem a queda em até 30 dias."
    ),
    "BIO-INTIM-BARBAT-200": (
    "Sabonete Íntimo Barbatimão Bio Instinto",
    "Use diariamente para manter o pH\n"
    "equilibrado por até 24h; os extratos\n"
    "de Barbatimão e Aroeira protegem a\n"
    "região e reduzem odores indesejados."
    ),
    "KIT-INT-CASAL-BLUE-TALCO": (
    "Kit Sabonete Íntimo Masculino Blue Men\n"
    "+ Feminino Talco Apinil",
    "Garanta higiene completa para o casal;\n"
    "o Blue Men oferece frescor intenso,\n"
    "enquanto o Talco usa Barbatimão e\n"
    "Malva para acalmar e proteger a flora."
    ),
    "DLUST-TONICO-CAP-120": (
    "Tônico Capilar Feminino\n"
    "(Biotina, Alecrim e Café)",
    "Aplique na raiz ou sobrancelhas e\n"
    "massageie; a união da Biotina com a\n"
    "Cafeína estimula novos fios e reduz a\n"
    "queda com nutrição botânica profunda."
    ),
    "HM-LIP-HONEY-6286": (
    "Lip Oil Gloss Labial Mel Hidratante\n"
    "Hold Morning",
    "Aplique nos lábios para um brilho 3D\n"
    "sem pegajosidade; sua fórmula cria uma\n"
    "barreira protetora que mantém a umidade\n"
    "e trata o ressecamento com estilo."
    ),
    "KIT-OLHO-VIVYAL-001": (
    "Kit Delineador Ultra Black + Rímel",
    "Use o delineador Vivai para traços\n"
    "precisos e ultra pretos; finalize com o\n"
    "rímel Yalanni para 9x mais volume,\n"
    "garantindo um olhar impactante e duradouro."
    ),
    "TC-DERMA-100-PRO": (
    "Dermaroller 540 Agulhas 1.0mm Micro",
    "Use pressão leve em\n"
    "movimentos verticais, horizontais e\n"
    "diagonais. Sempre esterilize com álcool\n"
    "70% antes e após o uso para segurança."
    ),
    "KIT-TON-CRESC-001": (
    "Kit (Tônico Feminino + Cavalo de Raça)",
    "Dica de ouro: aplique o tônico à noite\n"
    "e massageie por 3 minutos; o aumento do\n"
    "fluxo sanguíneo potencializa a biotina,\n"
    "acelerando o preenchimento das falhas."
    ),
    "DR-540-001": (
    "Dermaroller 540 Agulhas 1.0mm Micro",
    "Use pressão leve em\n"
    "movimentos verticais, horizontais e\n"
    "diagonais. Sempre esterilize com álcool\n"
    "70% antes e após o uso para segurança."
    ),
    "KIT-OLHAR-COLOSSAL-01": (
    "Kit Rímel The Colossal + Curvador Curvex",
    "Use o curvex antes do rímel para não\n"
    "quebrar os fios e aplique a máscara em\n"
    "zigue-zague; isso separa as camadas e\n"
    "deposita mais colágeno para volume máximo."
    ),
    "KIT-DERMA-MAX-01": (
    "Kit Dermaroller + Sérum Antissinais",
    "Sempre higienize o rolo com álcool 70%\n"
    "e aplique o sérum logo após o uso; os\n"
    "microcanais abertos pelo roller fazem a\n"
    "Vitamina C e o Hialurônico agirem 10x mais."
    ),
    "KIT-SKINCARE-MAX-01": (
    "Kit Sérum Anti-Rugas + Escova Facial",
    "Use a escova de silicone para massagear\n"
    "o rosto durante a limpeza; isso remove\n"
    "células mortas e ativa a circulação,\n"
    "preparando a pele para absorver a Vitamina C."
    ),
    "KIT-MAXLOVE-PRIMER-VC-RM": (
    "Kit 2 Primers (Vitamina C + Rosa Mosqueta)",
    "Aplique o primer do centro para fora do\n"
    "rosto e espere 1 minuto antes da base;\n"
    "isso sela os poros e cria a película\n"
    "aveludada que impede a maquiagem de craquelar."
    ),
    "KIT-3-SAB-APINIL-MEN-200": (
    "Kit 3 Sabonetes Líquido Masculino Íntimo",
    "Para um frescor duradouro, deixe a espuma\n"
    "agir por 30 segundos antes de enxaguar;\n"
    "isso ativa a sensação térmica e garante\n"
    "que o pH equilibrado proteja a região."
    ),
    "UM-KIT5-001": (
    "Kit 5x Tônicos Ultra Minoxi Original",
    "Massageie a área por 2 minutos antes de\n"
    "aplicar para abrir os poros e use logo\n"
    "após o banho morno; o calor facilita a\n"
    "entrada dos ativos no bulbo capilar."
    ),
    "KIT-MINOXI-ROLLER-001": (
    "Kit (Tônico Ultra Minoxi + Derma Roller)",
    "Use o roller à noite e espere 24h para\n"
    "aplicar o tônico; isso evita irritações\n"
    "pelo álcool da fórmula, permitindo que\n"
    "a pele se recupere antes da nutrição."
    ),
    "TC-SKIN-MANUAL-AZ": (
    "Escova Limpeza Facial Silicone",
    "Foque em movimentos circulares nas áreas\n"
    "com cravos e oleosidade por 1 minuto;\n"
    "o silicone remove impurezas que as mãos\n"
    "não alcançam, deixando os poros livres."
    ),
    "LR1022-PRETO": (
    "Caneta Preenchedora Barba Sobrancelha 4P\n"
    "(Preto Black)",
    "Desenhe traços curtos no sentido do\n"
    "crescimento dos pelos; a ponta quádrupla\n"
    "simula o fio real, preenchendo falhas\n"
    "com aspecto natural e sem borrar."
    ),
    "LR1022-MESCURO": (
    "Caneta Preenchedora Barba Sobrancelha 4P\n"
    "(Castanho Escuro)",
    "Desenhe traços curtos no sentido do\n"
    "crescimento dos pelos; a ponta quádrupla\n"
    "simula o fio real, preenchendo falhas\n"
    "com aspecto natural e sem borrar."
    ),
    "LR1022-MCLARO": (
    "Caneta Preenchedora Barba Sobrancelha 4P\n"
    "(Castanho Claro)",
    "Desenhe traços curtos no sentido do\n"
    "crescimento dos pelos; a ponta quádrupla\n"
    "simula o fio real, preenchendo falhas\n"
    "com aspecto natural e sem borrar."
),
"KIT-ANTIQ-MINOXI-CR-001": (
    "Kit (Tônico Ultra Minoxi + Cavalo de Raça)",
    "Aplique o Cavalo de Raça à noite e o\n"
    "Ultra Minoxi pela manhã; o uso alternado\n"
    "garante nutrição noturna profunda e\n"
    "estímulo diário sem sobrecarregar os fios."
),
"API-KIT-MNM-HAUS-02": (
    "Kit 2 Sabonetes (Na Maldade + Haus Preto)",
    "Use o Haus Preto após atividades físicas\n"
    "devido ao barbatimão antisséptico; deixe\n"
    "a espuma agir por 30 segundos para que o\n"
    "mentol garanta o frescor prolongado."
    ),
    "CRV-PRO-01": (
    "Curvex Curvador de Cílios Profissional",
    "Aqueça o metal do curvex com um jato de\n"
    "secador por 5 segundos antes de usar;\n"
    "o calor funciona como um 'babyliss',\n"
    "fazendo a curvatura durar o dia inteiro."
    ),
    "KIT-PREENCHIMENTO-DUPLO-002": (
    "Kit (2x Tônicos Ultra + 1 Derma roller)",
    "Use o roller à noite e aguarde 24h para\n"
    "aplicar o tônico; esse intervalo evita\n"
    "irritações pelo álcool e permite que os\n"
    "nutrientes entrem com a pele regenerada."
    ),
    "KIT-LR1022-PR-PR": (
    "Kit 2 Canetas Sobrancelha Fio A Fio\n"
    "(2 Preto Black)",
    "Incline a caneta e faça traços leves\n"
    "seguindo o arco natural; a ponta de\n"
    "4 dentes cria o efeito microblading,\n"
    "preenchendo falhas com fios realistas."
    ),
    "KIT-LR1022-PR-CE": (
    "Kit 2 Canetas Sobrancelha Fio A Fio\n"
    "(1 Preto + 1 Castanho Escuro)",
    "Incline a caneta e faça traços leves\n"
    "seguindo o arco natural; a ponta de\n"
    "4 dentes cria o efeito microblading,\n"
    "preenchendo falhas com fios realistas."
    ),
    "KIT-LR1022-PR-CC": (
    "Kit 2 Canetas Sobrancelha Fio A Fio\n"
    "(1 Preto + 1 Castanho Claro)",
    "Incline a caneta e faça traços leves\n"
    "seguindo o arco natural; a ponta de\n"
    "4 dentes cria o efeito microblading,\n"
    "preenchendo falhas com fios realistas."
    ),
    "KIT-LR1022-CE-CE": (
    "Kit 2 Canetas Sobrancelha Fio A Fio\n"
    "(2 Castanho Escuro)",
    "Incline a caneta e faça traços leves\n"
    "seguindo o arco natural; a ponta de\n"
    "4 dentes cria o efeito microblading,\n"
    "preenchendo falhas com fios realistas."
    ),
    "KIT-LR1022-CE-CC": (
    "Kit 2 Canetas Sobrancelha Fio A Fio\n"
    "(1 Cast Escuro + 1 Cast Claro)",
    "Incline a caneta e faça traços leves\n"
    "seguindo o arco natural; a ponta de\n"
    "4 dentes cria o efeito microblading,\n"
    "preenchendo falhas com fios realistas."
    ),
    "KIT-LR1022-CC-CC": (
    "Kit 2 Canetas Sobrancelha Fio A Fio\n"
    "(2 Castanho Claro)",
    "Incline a caneta e faça traços leves\n"
    "seguindo o arco natural; a ponta de\n"
    "4 dentes cria o efeito microblading,\n"
    "preenchendo falhas com fios realistas."
    ),
    "APN-BABBALOKO-TF-190G": (
    "Creme Loção Hidratante Corporal Babbaloko",
    "Aplique a loção logo após o banho, com\n"
    "a pele ainda levemente úmida; isso retém\n"
    "a água na derme e potencializa o brilho\n"
    "e a fixação do aroma de tutti-frutti."
    ),
    "KT-EYES-LR03-VV01": (
    "Kit Maquiagem Olhos Caneta + Delineador Black\n"
    "(1 Preto Black + Deliniador)",
    "Use a caneta de sobrancelha na pele bem\n"
    "limpa e seca, antes de bases ou pós, para\n"
    "o efeito fio a fio fixar; já o delineador\n"
    "Vivai deve secar sem piscar por 10 segundos."
    ),
    "KT-EYES-LR02-VV01": (
    "Kit Maquiagem Olhos Caneta + Delineador Black\n"
    "(1 Castanho Escuro + Deliniador)",
    "Use a caneta de sobrancelha na pele bem\n"
    "limpa e seca, antes de bases ou pós, para\n"
    "o efeito fio a fio fixar; já o delineador\n"
    "Vivai deve secar sem piscar por 10 segundos."
    ),
    "KT-EYES-LR01-VV01": (
    "Kit Maquiagem Olhos Caneta + Delineador Black\n"
    "(1 Castanho Claro + Deliniador)",
    "Use a caneta de sobrancelha na pele bem\n"
    "limpa e seca, antes de bases ou pós, para\n"
    "o efeito fio a fio fixar; já o delineador\n"
    "Vivai deve secar sem piscar por 10 segundos."
    ),
    "APN-ESF-BUMBUM-190G": (
    "Esfoliante Clareador Bumbum Tira Foliculite",
    "Massageie com movimentos circulares na\n"
    "pele úmida e espere 2 minutos antes de\n"
    "enxaguar; isso dá tempo para a rosa mosqueta\n"
    "e o murumuru agirem contra a foliculite."
    ),
    "KIT-OLHOS-PRETO": (
    "Kit Maquiagem Caneta + Rimel Colossal\n"
    "(1 Preto Black + Rimel)",
    "Aplique a caneta na sobrancelha limpa\n"
    "e sem resíduos de base para fixar o fio\n"
    "a fio; nos cílios, faça zigue-zague com\n"
    "o rímel da raiz às pontas para dar volume."
    ),
    "KIT-OLHOS-CESCURO": (
    "Kit Maquiagem Caneta + Rimel Colossal\n"
    "(1 Castanho Escuro + Rimel)",
    "Aplique a caneta na sobrancelha limpa\n"
    "e sem resíduos de base para fixar o fio\n"
    "a fio; nos cílios, faça zigue-zague com\n"
    "o rímel da raiz às pontas para dar volume."
    ),
    "KIT-OLHOS-CCLARO": (
    "Kit Maquiagem Caneta + Rimel Colossal\n"
    "(1 Castanho Claro + Rimel)",
    "Aplique a caneta na sobrancelha limpa\n"
    "e sem resíduos de base para fixar o fio\n"
    "a fio; nos cílios, faça zigue-zague com\n"
    "o rímel da raiz às pontas para dar volume."
    ),
    "ML-SRM-RETINOLQ10-30ML": (
    "Sérum Facial Retinol + Q10 Max Love",
    "Aplique este sérum apenas na rotina da\n"
    "noite devido ao retinol e, na manhã\n"
    "seguinte, use protetor solar; isso previne\n"
    "manchas e maximiza a renovação celular."
    ),
    "BLK-ESF-MOR-100G": (
    "Esfoliante Beijinhos (MORANGO) Belkit 100g",
    "Use no rosto com a pele úmida para uma\n"
    "esfoliação mais leve e, no corpo, com a\n"
    "pele seca para polir áreas ásperas; o óleo\n"
    "de coco mantém a maciez após o enxágue."
    ),
    "KIT-TORCEDOR-BR12-BR8888": (
    "Kit Torcedor Brasil 12 Itens",
    "Umedeça bem a pele antes de aplicar a\n"
    "tatuagem e pressione por 30 segundos;\n"
    "para a maquiagem facial, use um lenço\n"
    "demaquilante para remoção rápida pós-jogo."
    ),
    "KIT-TORCEDOR-BR12-BR8888-X2": (
    "2 Kits Torcedor Brasil 24 Itens",
    "Umedeça bem a pele antes de aplicar a\n"
    "tatuagem e pressione por 30 segundos;\n"
    "para a maquiagem facial, use um lenço\n"
    "demaquilante para remoção rápida pós-jogo."
    ),
    "KIT-MAY-ARGDEM-1KG": (
    "Kit Cronograma (Mascara Argan + Desmaia Cabelo)",
    "Alterne o uso: use a Desmaia Cabelo para\n"
    "hidratar e alinhar os fios rebeldes e a de\n"
    "Argan para nutrir e selar as cutículas;\n"
    "enxágue 100% para não pesar o cabelo."
    ),
    "TF-BR-01-BST": (
    "1 UN - Tinta Facial Brasil Bastão Retrátil",
    "Deslize o bastão com firmeza em uma única\n"
    "passada para as duas cores ficarem nítidas;\n"
    "para remover após a festa, use água morna\n"
    "e sabonete neutro ou um lenço umedecido."
    ),
   "TF-BR-02-BST": (
    "2 UN - Tinta Facial Brasil Bastão Retrátil",
    "Deslize o bastão com firmeza em uma única\n"
    "passada para as duas cores ficarem nítidas;\n"
    "para remover após a festa, use água morna\n"
    "e sabonete neutro ou um lenço umedecido."
    ),
  
    "KIT-APINIL-BUMBUM-TALCO": (
    "Kit Premium (Esf. Meu BumBum + Sabonete Talco)",
    "Use o esfoliante de 2 a 3 vezes por semana\n"
    "no bumbum e coxas para combater manchas e\n"
    "foliculite; o sabonete íntimo de talco deve\n"
    "ser usado diariamente só na região externa."
    ),
    "TF-BR-02-BST-OC": (
    "1 Bastão Tinta Facial Brasil + 1 Óculos",
    "Deslize o bastão com firmeza na bochecha\n"
    "para cores nítidas e use os óculos temáticos\n"
    "para completar o visual de torcedor; limpe\n"
    "a pintura com lenço umedecido após os jogos."
    ),
    "TF-BR-02-BST-FX": (
    "1 Bastão Tinta Facial Brasil + 1 Faixa Cabeça",  
    "Ajuste a faixa elástica na cabeça para prender\n"
    "os fios antes de aplicar a maquiagem; deslize\n"
    "o bastão com firmeza em uma única passada\n"
    "para um traço verde e amarelo perfeito."
    ),
    "TF-BR-02-BST-TT": (
    "1 Bastão Tinta Facial Brasil + Tattoo",  
    "Umedeça bem a pele antes de aplicar a\n"
    "tatuagem temporária e pressione por 30\n"
    "segundos; use o bastão retrátil para pintar\n"
    "as bochechas e completar a festa."
    ),
    "KIT-TORCEDOR-BR12-02": (
    "Kit Torcedor Brasil 12 Itens",
    "Umedeça bem a pele antes de aplicar a\n"
    "tatuagem e pressione por 30 segundos;\n"
    "para a maquiagem facial, use um lenço\n"
    "demaquilante para remoção rápida pós-jogo."
    ),
    "2-KIT-TORCEDOR-BR12-02": (
    "2 - Kits Torcedor Brasil 24 Itens",
    "Umedeça bem a pele antes de aplicar a\n"
    "tatuagem e pressione por 30 segundos;\n"
    "para a maquiagem facial, use um lenço\n"
    "demaquilante para remoção rápida pós-jogo."
    ),
    "TT-BR-01-CRT": (
    "1un - Tatuagem Temporária Brasil Cartela",
    "Recorte o desenho, retire a película e\n"
    "pressione na pele limpa com um pano úmido\n"
    "por 30 segundos; para remover sem dor após\n"
    "a vibrante torcida, use um óleo corporal."
    ),
    "TT-BR-02-CRT": (
    "2un - Tatuagem Temporária Brasil Cartela",
    "Recorte o desenho, retire a película e\n"
    "pressione na pele limpa com um pano úmido\n"
    "por 30 segundos; para remover sem dor após\n"
    "a vibrante torcida, use um óleo corporal."
    ),
    "TT-BR-03-CRT": (
    "3un - Tatuagem Temporária Brasil Cartela",
    "Recorte o desenho, retire a película e\n"
    "pressione na pele limpa com um pano úmido\n"
    "por 30 segundos; para remover sem dor após\n"
    "a vibrante torcida, use um óleo corporal."
    ),
    "TT-BR-04-CRT": (
    "4un - Tatuagem Temporária Brasil Cartela",
    "Recorte o desenho, retire a película e\n"
    "pressione na pele limpa com um pano úmido\n"
    "por 30 segundos; para remover sem dor após\n"
    "a vibrante torcida, use um óleo corporal."
    ),
    "TT-BR-05-CRT": (
    "5un - Tatuagem Temporária Brasil Cartela",
    "Recorte o desenho, retire a película e\n"
    "pressione na pele limpa com um pano úmido\n"
    "por 30 segundos; para remover sem dor após\n"
    "a vibrante torcida, use um óleo corporal."
    ),
    "CORNETA-BR-PAI": (
    "Corneta Retratil Brasil Copa Do Mundo 2026",
    "Estique totalmente os 3 estágios antes de\n"
    "soprar para garantir o som máximo; após a\n"
    "festa, desmonte o bocal branco para lavar\n"
    "e encolha a corneta para guardar na bolsa."
    ),
    "OC-BR-01-UN": (
    "1un Óculos Do Brasil Torcedor Copa Do Mundo",
    "Use este acessório leve e confortável para\n"
    "completar o seu visual de torcedor; as\n"
    "lentes microperfuradas garantem ótima visão\n"
    "para você não perder nenhum lance do jogo."
    ),
    "OC-BR-02-UN": (
    "2un Óculos Do Brasil Torcedor Copa Do Mundo",
    "Use este acessório leve e confortável para\n"
    "completar o seu visual de torcedor; as\n"
    "lentes microperfuradas garantem ótima visão\n"
    "para você não perder nenhum lance do jogo."
    ),
    "OC-BR-05-UN": (
    "5un Óculos Do Brasil Torcedor Copa Do Mundo",
    "Use este acessório leve e confortável para\n"
    "completar o seu visual de torcedor; as\n"
    "lentes microperfuradas garantem ótima visão\n"
    "para você não perder nenhum lance do jogo."
    ),
    "OC-BR-10-UN": (
    "10un Óculos Do Brasil Torcedor Copa Do Mundo",
    "Use este acessório leve e confortável para\n"
    "completar o seu visual de torcedor; as\n"
    "lentes microperfuradas garantem ótima visão\n"
    "para você não perder nenhum lance do jogo."
    ),
    "OC-BR-20-UN": (
    "20un Óculos Do Brasil Torcedor Copa Do Mundo",
    "Use este acessório leve e confortável para\n"
    "completar o seu visual de torcedor; as\n"
    "lentes microperfuradas garantem ótima visão\n"
    "para você não perder nenhum lance do jogo."
    ),
    "LADYB-MOUSSE-VITC-150": (
    "Mousse De Limpeza Facial Vitamina C",
    "Pressione o pump para liberar a espuma na\n"
    "escova de silicone e massageie o rosto\n"
    "úmido por 1 a 2 minutos; use de manhã e\n"
    "à noite para clarear e controlar a acne."
    ),
    "ISIS-PROG-CHUV-100ML": (
    "Progressiva De Chuveiro Liso Instantaneo",
    "Aplique nos fios úmidos após o shampoo e\n"
    "deixe agir de 15 a 30 minutos; após o enxágue\n"
    "total, use o secador e a chapinha, pois o\n"
    "calor ativa o alinhamento sem formol."
    ),
    "SAB-FACIAL-RM-ISIS-100ML": (
    "Sabonete Rosa Mosqueta La Belle",
    "Aplique nas mãos úmidas até formar espuma\n"
    "e massageie o rosto com movimentos circulares;\n"
    "use de manhã e à noite para aproveitar a\n"
    "ação regeneradora da rosa mosqueta."
    ),
    "KIT-MINOXI-FEB-PR01": (
    "Kit (Tônico Ultra + Caneta Fio a Fio)\n"
    "[Tônico + Caneta Preta]",
    "Aplique o tônico duas vezes ao dia nas\n"
    "falhas para tratar o crescimento; com a\n"
    "pele limpa e seca, use a caneta de 4\n"
    "pontas para camuflar imitando os fios."
    ),
    "KIT-MINOXI-FEB-CE02": (
    "Kit (Tônico Ultra + Caneta Fio a Fio)\n"
    "[Tônico + Caneta Cast Escuro]",
    "Aplique o tônico duas vezes ao dia nas\n"
    "falhas para tratar o crescimento; com a\n"
    "pele limpa e seca, use a caneta de 4\n"
    "pontas para camuflar imitando os fios."
    ),
    "KIT-MINOXI-FEB-CC03": (
    "Kit (Tônico Ultra + Caneta Fio a Fio)\n"
    "[Tônico + Caneta Cast Claro]",
    "Aplique o tônico duas vezes ao dia nas\n"
    "falhas para tratar o crescimento; com a\n"
    "pele limpa e seca, use a caneta de 4\n"
    "pontas para camuflar imitando os fios."
    ),
    "PISTOLA-CONFETE-BR-1": (
    "1un Lanca Confete Pistolinha Inflavel Brinquedo",
    "Aperte o sachê interno e agite bem para a\n"
    "pistolinha inflar sozinha; depois, basta\n"
    "apertar com força para disparar uma chuva\n"
    "de confetes coloridos com total segurança."
    ),
     "PISTOLA-CONFETE-BR-2": (
    "2un anca Confete Pistolinha Inflavel Brinquedo",
    "Aperte o sachê interno e agite bem para a\n"
    "pistolinha inflar sozinha; depois, basta\n"
    "apertar com força para disparar uma chuva\n"
    "de confetes coloridos com total segurança."
    ),
     "PISTOLA-CONFETE-BR-5": (
    "5un Lanca Confete Pistolinha Inflavel Brinquedo",
    "Aperte o sachê interno e agite bem para a\n"
    "pistolinha inflar sozinha; depois, basta\n"
    "apertar com força para disparar uma chuva\n"
    "de confetes coloridos com total segurança."
    ),
     "PISTOLA-CONFETE-BR-10": (
    "10un Lanca Confete Pistolinha Inflavel Brinquedo",
    "Aperte o sachê interno e agite bem para a\n"
    "pistolinha inflar sozinha; depois, basta\n"
    "apertar com força para disparar uma chuva\n"
    "de confetes coloridos com total segurança."
    ),
    "KIT-TORC-BR09": (
    "Kit (11 itens) Torcedor Copa Do Mundo",
    "Use a corneta, o bate-bate e a pistola de\n"
    "confete para fazer barulho nos gols; complete\n"
    "o visual de torcedor com o óculos, faixa,\n"
    "cachecol, bandeira e tatuagens da cartela."
    ),
    "APN-ESF-PITAYA-190G": (
    "Esfoliante Pitaya Corpo E Rosto Apinil",
    "Aplique na pele úmida durante o banho e\n"
    "faça movimentos circulares, caprichando nas\n"
    "áreas mais ásperas; use de 2 a 3 vezes por\n"
    "semana para renovar e clarear a pele."
    ),
    "KIT-ESF-APINIL-ESCOVA-01": (
    "Kit Esfoliante + Meu BumBum Pitaya + Escova Facial",
    "Aplique os esfoliantes na pele úmida do\n"
    "corpo em movimentos circulares para tratar\n"
    "a foliculite; no rosto, use a escova de\n"
    "silicone para massagear e limpar os poros."
    ),
    "LADYB-MOUSSE-MELANCIA-150ML": (
    "Mousse De Limpeza Facial Melancia",
    "Pressione a válvula para liberar a espuma\n"
    "na escova de silicone e massageie o rosto\n"
    "úmido por 1 a 2 minutos; use de manhã e\n"
    "à noite para controlar a oleosidade."
    ),
    "SAB-FACIAL-RM-ISIS-100ML": (
    "Sabonete (Rosa Mosqueta) La Belle",
    "Aplique nas mãos úmidas até formar espuma\n"
    "e massageie o rosto com movimentos circulares;\n"
    "use de manhã e à noite para aproveitar a\n"
    "ação regeneradora da rosa mosqueta."
    ),
     "ISIS-SAB-VITC-100ML": (
    "Sabonete Facial (Vitamina C) Clareador La Belle",
    "Aplique nas mãos úmidas até formar espuma\n"
    "e massageie o rosto com movimentos circulares;\n"
    "use de manhã e à noite para aproveitar a\n"
    "ação regeneradora da rosa mosqueta."
    ),
    "BANDEIRA-CAPA-90X150": (
    "Bandeira Do Brasil Capa De Vestir 90x150",
    "Vista a bandeira usando as alças internas\n"
    "para os braços ficarem livres durante a\n"
    "festa, ou prenda em janelas e paredes\n"
    "para usá-la como decoração de torcida."
    ),
    "TM-01-ALONE": (
        "Tônico Ultra D'Lust",
        "Aplique o tônico na pele limpa direto na\n"
        "região desejada e massageie em movimentos\n"
        "circulares; use diariamente e não enxágue\n"
        "para acelerar o crescimento dos fios."
    ),

    "TM-KIT-OCULOS": (
        "Kit (TÔnico + Óculos do Brasil)",
        "Massageie o tônico diariamente na barba ou\n"
        "cabelo para preencher as falhas; use o\n"
        "óculos de lentes microperfuradas para ver\n"
        "os jogos da seleção com muito estilo."
    ),

    "TM-KIT-CORNETA": (
        "Kit (TÔnico + Corneta Retrátil)",
        "Use o tônico todo dia para fortalecer a\n"
        "raiz e combater a queda; na hora do jogo,\n"
        "estique os 3 estágios da corneta retrátil\n"
        "para garantir o barulho máximo da torcida."
    ),

    "TM-KIT-TATTOO": (
        "Kit (TÔnico + Tattoo d'Água Brasil)",
        "Aplique o tônico de uso diário massageando\n"
        "suavemente a região; para aplicar a tatuagem,\n"
        "coloque-a na pele, molhe o verso com água\n"
        "por alguns segundos e retire a película."
    ),

    "TM-KIT-BANDEIRA": (
        "Kit (TÔnico + Bandeira do Brasil)",
        "Mantenha o uso diário do tônico na pele\n"
        "limpa para preencher as falhas; vista a\n"
        "bandeira pelas alças internas como capa ou\n"
        "use-a na parede para decorar sua festa."
    ),

    "TM-KIT-CONFETE": (
        "Kit (TÔnico + Pistolinha Confete)",
        "Aplique o tônico e massageie para ativar\n"
        "a circulação; para o confete, aperte o\n"
        "sachê interno da pistola, agite para inflar\n"
        "e pressione com força para estourar."
    ),
    "TM-02-COMBO": (
        "Kit (Combo 2 Tônicos)",
        "Garanta a continuidade do tratamento com\n"
        "este combo de 2 unidades; aplique o tônico\n"
        "diariamente nas falhas da barba ou cabelo\n"
        "para resultados mais rápidos e densos."
    ),

    "TM-KIT-FAIXA": (
        "Kit (TÔnico + Faixa de Cabeça)",
        "Massageie o tônico na região desejada para\n"
        "estimular os folículos; use a faixa de\n"
        "cabeça confortável para completar o seu\n"
        "visual de torcedor e prender os fios."
    ),

    "TM-KIT-PULSEIRAS": (
        "Kit (TÔnico + 2 Pulseiras Brasil)",
        "Use o tônico capilar todos os dias antes\n"
        "de dormir sem enxaguar; use as duas\n"
        "pulseiras verdes e amarelas no pulso para\n"
        "demonstrar sua paixão pelo Brasil."
    ),

    "TM-KIT-TINTA": (
        "Kit (TÔnico + Bastão Tinta Facial)",
        "Aplique o tônico diariamente para tratar e\n"
        "engrossar os fios; use o bastão de tinta\n"
        "facial para pintar o rosto de verde e amarelo\n"
        "com muita praticidade antes do jogo."
    ),

    "TM-KIT-INFLAVEL": (
        "Kit (TÔnico + Bastões Infláveis)",
        "Trate as falhas da barba ou cabelo com o\n"
        "uso diário do tônico; infle os dois bastões\n"
        "bate-bate e bata um contra o outro para\n"
        "fazer muito barulho na hora do gol."
    ),

    "TM-KIT-COMPLETO": (
        "Kit (TÔnico + 11 Itens Variados)",
        "Faça o tratamento diário com o tônico para\n"
        "crescimento dos fios; use o kit completo com\n"
        "óculos, corneta, bandeira e adereços para\n"
        "fazer a festa mais barulhenta da copa."
    ),
    "BR888-KIT10": (
    "Kit *10 Itens* Torcedor Brasil Copa Mundo",
    "Monte o visual com o óculos, a faixa,\n"
    "o cachecol e as pulseiras; faça barulho\n"
    "com o par de bastões infláveis, estoure as\n"
    "pistolas de confete e use a tabela de jogos."
    ),
    "PULSEIRA-BR-K10": (
        "Kit (10un) Pulseira Do Brasil Silicone",
        "Use a pulseira flexível para demonstrar sua\n"
        "torcida pelo Brasil; o material à prova d'água\n"
        "e em silicone macio garante conforto no pulso\n"
        "durante os jogos e festas comemorativas."
    ),
    "PULSEIRA-BR-K20": (
        "Kit (20un) Pulseira Do Brasil Silicone",
        "Use a pulseira flexível para demonstrar sua\n"
        "torcida pelo Brasil; o material à prova d'água\n"
        "e em silicone macio garante conforto no pulso\n"
        "durante os jogos e festas comemorativas."
    ),
    "PULSEIRA-BR-K30": (
        "Kit (30un) Pulseira Do Brasil Silicone",
        "Use a pulseira flexível para demonstrar sua\n"
        "torcida pelo Brasil; o material à prova d'água\n"
        "e em silicone macio garante conforto no pulso\n"
        "durante os jogos e festas comemorativas."
    ),
    "PULSEIRA-BR-K04": (
        "Kit (04un) Pulseira Do Brasil Silicone",
        "Use a pulseira flexível para demonstrar sua\n"
        "torcida pelo Brasil; o material à prova d'água\n"
        "e em silicone macio garante conforto no pulso\n"
        "durante os jogos e festas comemorativas."
    ),
    "CLA-PAST-INC-160G": (
    "Pomada Modeladora Classe A (Incolor)",
    "Aplique uma pequena quantidade da pasta\n"
    "nas mãos e distribua nos fios secos ou\n"
    "úmidos; modele o cabelo ou a barba com as\n"
    "mãos ou pente para fixar e dar brilho."
    ),
    "CLA-CARAMELITO-160G": (
    "Pomada Cera Classe A (Caramelito)",
    "Esfregue uma pequena quantidade nas mãos\n"
    "e aplique uniformemente nos fios limpos,\n"
    "secos ou úmidos; modele com as mãos ou\n"
    "pente para alta fixação com efeito matte."
    ),
    "FOX-PST-BLK-150G": (
    "Pasta Cabelo Masculina (Black Fox For Men)",
    "Espalhe a pasta nas mãos e aplique nos\n"
    "fios limpos, secos ou úmidos; modele para\n"
    "fixar o penteado com aspecto molhado e\n"
    "disfarçar os fios brancos na hora."
    ),
    "LABR-LA2184-UNI": (
    "Lápis De Sobrancelha Com Apontador Labranche",
    "Desenhe pequenos traços no sentido natural\n"
    "dos fios para preencher falhas; use o\n"
    "apontador acoplado na tampa sempre que\n"
    "precisar afinar a ponta para maior precisão."
    ),
    "ESP-FRUT-MANGA": (
    "Esponja Maquiagem Frutas Blender (Manga)",
    "Molhe a esponja e retire o excesso de\n"
    "água para aplicar base e corretivo, ou use\n"
    "seca para pó; o formato alongado é ideal\n"
    "para grandes áreas do rosto e contorno."
    ),
    "ESP-FRUT-MORANGO": (
    "Esponja Maquiagem Frutas Blender (Morango)",
    "Molhe a esponja e retire o excesso de\n"
    "água para aplicar base e corretivo, ou use\n"
    "seca para pó; a base arredondada uniformiza\n"
    "grandes áreas e a ponta corrige as olheiras."
    ),
    "ESP-FRUT-ABACATE": (
    "Esponja Maquiagem Frutas Blender (Abacate)",
    "Molhe a esponja e retire o excesso de\n"
    "água para aplicar base e corretivo, ou use\n"
    "seca para pó; as curvas anatômicas se\n"
    "adaptam perfeitamente aos contornos do rosto."
    ),
    "TC-SKIN-MANUAL-AZ": (
    "Escova Limpeza Facial Silicone - (Azul)",
    "Use a escova com seu sabonete facial na\n"
    "pele úmida, massageando em movimentos\n"
    "circulares com o cabo ergonômico; enxágue\n"
    "após o uso para uma limpeza profunda."
    ),
    "TC-SKIN-MANUAL-RS": (
    "Escova Limpeza Facial Silicone - (Rosa)",
    "Use a escova com seu sabonete facial na\n"
    "pele úmida, massageando em movimentos\n"
    "circulares com o cabo ergonômico; enxágue\n"
    "após o uso para uma limpeza profunda."
    ),
    "TC-SKIN-MANUAL-AZ-RS": (
    "Kit 2 Escovas Limpeza Facial (Azul + Rosa)",
    "Use a escova com seu sabonete facial na\n"
    "pele úmida, massageando em movimentos\n"
    "circulares com o cabo ergonômico; enxágue\n"
    "após o uso para uma limpeza profunda."
    ),
    "CRM-NIACIN-NATIVA-50G": (
    "Creme Rosa Mosqueta Clareador Anti-idade 50g",
    "Aplique uma pequena quantidade do creme na\n"
    "pele limpa e massageie até absorver; use\n"
    "diariamente à noite ou pela manhã, sempre\n"
    "seguido de protetor solar para clarear manchas."
    ),
    "RHN-MEULISO-200ML": (
    "Protetor Térmico (10 em 1) Meu Liso Rhenuks",
    "Borrife o spray do comprimento até as\n"
    "pontas dos cabelos úmidos ou secos e\n"
    "finalize como de costume; não necessita de\n"
    "enxágue para garantir proteção térmica."
    ),
    "MBS-HL-03UN": (
    "Molde De Sobrancelha Aplicador 3 Modelos",
    "Posicione o molde escolhido sobre a\n"
    "sobrancelha e preencha a área vazada com\n"
    "henna, sombra ou lápis; vire o mesmo molde\n"
    "e repita do outro lado para dar simetria."
    ),
    "FX-SKINCARE-PRETO": (
    "Faixa De Cabelo Skincare (Cor: Preto)",
    "Coloque a faixa de pelúcia na cabeça para\n"
    "prender os fios e a franja para trás;\n"
    "protege o cabelo contra a umidade e cremes\n"
    "durante o skincare ou aplicação de maquiagem."
    ),
    "FX-SKINCARE-BRANCO": (
    "Faixa De Cabelo Skincare (Cor: Branco)",
    "Coloque a faixa de pelúcia na cabeça para\n"
    "prender os fios e a franja para trás;\n"
    "protege o cabelo contra a umidade e cremes\n"
    "durante o skincare ou aplicação de maquiagem."
    ),
    "FX-SKINCARE-ROSA-BB": (
    "Faixa De Cabelo Skincare (Cor: Rosa bb)",
    "Coloque a faixa de pelúcia na cabeça para\n"
    "prender os fios e a franja para trás;\n"
    "protege o cabelo contra a umidade e cremes\n"
    "durante o skincare ou aplicação de maquiagem."
    ),
    "FX-SKINCARE-SORTIDO": (
    "Faixa De Cabelo Skincare (Cor: Sortido)",
    "Coloque a faixa de pelúcia na cabeça para\n"
    "prender os fios e a franja para trás;\n"
    "protege o cabelo contra a umidade e cremes\n"
    "durante o skincare ou aplicação de maquiagem."
    ),
    "FX-SKINCARE-ROSA-PK": (
    "Faixa De Cabelo Skincare (Cor: Rosa Choque)",
    "Coloque a faixa de pelúcia na cabeça para\n"
    "prender os fios e a franja para trás;\n"
    "protege o cabelo contra a umidade e cremes\n"
    "durante o skincare ou aplicação de maquiagem."
    ),
    "FX-SKINCARE-AZUL": (
    "Faixa De Cabelo Skincare (Cor: Azul)",
    "Coloque a faixa de pelúcia na cabeça para\n"
    "prender os fios e a franja para trás;\n"
    "protege o cabelo contra a umidade e cremes\n"
    "durante o skincare ou aplicação de maquiagem."
    ),
    "FX-SKINCARE-CINZA": (
    "Faixa De Cabelo Skincare (Cor: Cinza)",
    "Coloque a faixa de pelúcia na cabeça para\n"
    "prender os fios e a franja para trás;\n"
    "protege o cabelo contra a umidade e cremes\n"
    "durante o skincare ou aplicação de maquiagem."
    ),
    "TC-ROLO-JADE-VNC": (
    "Rolo Massageador Facial Pedra Jade",
    "Use o rolo maior nas bochechas e testa e\n"
    "o menor nos olhos, sempre em movimentos\n"
    "para cima; potencializa a absorção de\n"
    "cremes e reduz o inchaço do rosto."
    ),
    "BLC-SPY-LISO121-200M": (
    "Protetor Termico Spray (12 em 1) Antifrizz 200ml",
    "Borrife o spray uniformemente do comprimento\n"
    "até as pontas dos cabelos limpos e úmidos\n"
    "ou secos; penteie para distribuir e finalize\n"
    "com secador ou chapinha para proteção térmica."
    ),
    "VIVAI-DELIN-SUPERBLACK-8ML": (
    "Delineador Liquido A Prova D'Agua (Super Black)", 
    "Agite levemente e trace uma linha rente aos\n"
    "cílios do canto interno ao externo; conecte\n"
    "ao traço gatinho e aguarde alguns segundos\n"
    "para a secagem total à prova d'água."
    ),
    "RHK-MICONAZE-120ML": (
    "Creme Para Os Pes Miconaze Rhenuks",
    "Aplique o creme nos pés limpos e secos e\n"
    "massageie suavemente até a total absorção;\n"
    "use diariamente, de dia e à noite, para\n"
    "hidratar e combater os odores do chulé."
    ),
    "ESP-POLVO-ROS": (
    "Esponja Facial Polvo Massageador (Cor: Rosa Bebê)",
    "Insira sabonete na base da esponja úmida,\n"
    "aperte até espumar e use o topo com cerdas\n"
    "finas para limpar o rosto; use a base de\n"
    "cerdas grossas para massagear a pele."
    ),
    "ESP-POLVO-AZU": (
    "Esponja Facial Polvo Massageador (Cor: Azul Bebê)",
    "Insira sabonete na base da esponja úmida,\n"
    "aperte até espumar e use o topo com cerdas\n"
    "finas para limpar o rosto; use a base de\n"
    "cerdas grossas para massagear a pele."
    ),
    "ESP-POLVO-ROX": (
    "Esponja Facial Polvo Massageador (Cor: Roxo)",
    "Insira sabonete na base da esponja úmida,\n"
    "aperte até espumar e use o topo com cerdas\n"
    "finas para limpar o rosto; use a base de\n"
    "cerdas grossas para massagear a pele."
    ),
    "ESP-POLVO-PES": (
    "Esponja Facial Polvo Massageador (Cor: Pêssego)",
    "Insira sabonete na base da esponja úmida,\n"
    "aperte até espumar e use o topo com cerdas\n"
    "finas para limpar o rosto; use a base de\n"
    "cerdas grossas para massagear a pele."
    ),
    "ESP-POLVO-VER": (
    "Esponja Facial Polvo Massageador (Cor: Verde Menta)",
    "Insira sabonete na base da esponja úmida,\n"
    "aperte até espumar e use o topo com cerdas\n"
    "finas para limpar o rosto; use a base de\n"
    "cerdas grossas para massagear a pele."
    ),
    "KIT-SKIN-RM-EAZUL": (
    "Kit [Sabonete Rosa Mosqueta + Escova Limpeza] (Cor: Azul)",
    "Aplique o sabonete na escova azul úmida\n"
    "e massageie o rosto molhado com movimentos\n"
    "circulares por até 2 minutos, focando na\n"
    "zona T; enxágue com água em seguida."
    ),
    "KIT-SKIN-RM-EROSA": (
    "Kit [Sabonete Rosa Mosqueta + Escova Limpeza] (Cor: Rosa)",
    "Aplique o sabonete na escova rosa úmida\n"
    "e massageie o rosto molhado com movimentos\n"
    "circulares por até 2 minutos, focando na\n"
    "zona T; enxágue com água em seguida."
    ),
    "GOTA-MILAG-NATTY-30ML": (
    "Gota Milagrosa Natty Vida Creme 30ml",
    "Lave e seque os pés, aplique algumas gotas\n"
    "nas áreas ressecadas e massageie bem até\n"
    "a absorção; use todas as noites antes de\n"
    "deitar e coloque uma meia para potencializar."
    ),
    "KIT-POD-RHEN-NATTY-01": (
    "Kit (Sebo de Carneiro + Gota Milagrosa + Creme Miconaze)",
    "À noite, aplique a Gota Milagrosa nas áreas\n"
    "críticas e passe o Sebo de Carneiro em\n"
    "seguida para hidratar; pela manhã, use o\n"
    "Miconaze nos pés para combater o mau odor."
    ),
    "MEA-SIL-UN-AZ": (
    "Meia Silicone Pé Antirrachaduras (Cor: Azul Bebê)",
    "Vista as meias nos pés limpos e secos de\n"
    "forma que o silicone gel cubra o calcanhar;\n"
    "use por até 60 minutos ou durante a noite,\n"
    "com ou sem creme, para hidratação profunda."
    ),
    "MEA-SIL-UN-BR": (
    "Meia Silicone Pé Antirrachaduras (Cor: Branca)",
    "Vista as meias nos pés limpos e secos de\n"
    "forma que o silicone gel cubra o calcanhar;\n"
    "use por até 60 minutos ou durante a noite,\n"
    "com ou sem creme, para hidratação profunda."
    ),
    "MEA-SIL-UN-PR": (
    "Meia Silicone Pé Antirrachaduras (Cor: Preta)",
    "Vista as meias nos pés limpos e secos de\n"
    "forma que o silicone gel cubra o calcanhar;\n"
    "use por até 60 minutos ou durante a noite,\n"
    "com ou sem creme, para hidratação profunda."
    ),
    "MEA-SIL-UN-RS": (
    "Meia Silicone Pé Antirrachaduras (Cor: Lilás)",
    "Vista as meias nos pés limpos e secos de\n"
    "forma que o silicone gel cubra o calcanhar;\n"
    "use por até 60 minutos ou durante a noite,\n"
    "com ou sem creme, para hidratação profunda."
    ),
    "MEA-SIL-UN-VD": (
    "Meia Silicone Pé Antirrachaduras (Cor: Verde Pistache)",
    "Vista as meias nos pés limpos e secos de\n"
    "forma que o silicone gel cubra o calcanhar;\n"
    "use por até 60 minutos ou durante a noite,\n"
    "com ou sem creme, para hidratação profunda."
    ),
    "MEA-SIL-UN-RSBB": (
    "Meia Silicone Pé Antirrachaduras (Cor: Rosa Bebê)",
    "Vista as meias nos pés limpos e secos de\n"
    "forma que o silicone gel cubra o calcanhar;\n"
    "use por até 60 minutos ou durante a noite,\n"
    "com ou sem creme, para hidratação profunda."
    ),
    "MEA-SIL-UN-AZAZ": (
    "2 Meias Silicone Pé (Cor: 2x Azul)",
    "Vista as meias nos pés limpos e secos de\n"
    "forma que o silicone gel cubra o calcanhar;\n"
    "use por até 60 minutos ou durante a noite,\n"
    "com ou sem creme, para hidratação profunda."
    ),
    "MEA-SIL-UN-VDVD": (
    "2 Meias Silicone Pé (Cor: 2x Verde Pistache)",
    "Vista as meias nos pés limpos e secos de\n"
    "forma que o silicone gel cubra o calcanhar;\n"
    "use por até 60 minutos ou durante a noite,\n"
    "com ou sem creme, para hidratação profunda."
    ),
    "MEA-SIL-UN-RSRS": (
    "2 Meias Silicone Pé (Cor: 2x Lilás)",
    "Vista as meias nos pés limpos e secos de\n"
    "forma que o silicone gel cubra o calcanhar;\n"
    "use por até 60 minutos ou durante a noite,\n"
    "com ou sem creme, para hidratação profunda."
    ),
    "MEA-SIL-UN-BRBR": (
    "2 Meias Silicone Pé (Cor: 2x Branco)",
    "Vista as meias nos pés limpos e secos de\n"
    "forma que o silicone gel cubra o calcanhar;\n"
    "use por até 60 minutos ou durante a noite,\n"
    "com ou sem creme, para hidratação profunda."
    ),
    "MEA-SIL-UN-RSBBRSBB": (
    "2 Meias Silicone Pé (Cor: 2x Rosa Bebê)",
    "Vista as meias nos pés limpos e secos de\n"
    "forma que o silicone gel cubra o calcanhar;\n"
    "use por até 60 minutos ou durante a noite,\n"
    "com ou sem creme, para hidratação profunda."
    ),
    "MEA-SIL-UN-BRRS": (
    "2 Meias Silicone Pé (Cor: 1 Branco - 1 Lilás)",
    "Vista as meias nos pés limpos e secos de\n"
    "forma que o silicone gel cubra o calcanhar;\n"
    "use por até 60 minutos ou durante a noite,\n"
    "com ou sem creme, para hidratação profunda."
    ),
    "MEA-SIL-UN-AZRS": (
    "2 Meias Silicone Pé (Cor: 1 Azul - 1 Lilás)",
    "Vista as meias nos pés limpos e secos de\n"
    "forma que o silicone gel cubra o calcanhar;\n"
    "use por até 60 minutos ou durante a noite,\n"
    "com ou sem creme, para hidratação profunda."
    ),
    "MEA-SIL-UN-RSVD": (
    "2 Meias Silicone Pé (Cor: 1 Lilás - 1 Verde)",
    "Vista as meias nos pés limpos e secos de\n"
    "forma que o silicone gel cubra o calcanhar;\n"
    "use por até 60 minutos ou durante a noite,\n"
    "com ou sem creme, para hidratação profunda."
    ),
    "MEA-SIL-UN-PRRS": (
    "2 Meias Silicone Pé (Cor: 1 Preto - 1 Lilás)",
    "Vista as meias nos pés limpos e secos de\n"
    "forma que o silicone gel cubra o calcanhar;\n"
    "use por até 60 minutos ou durante a noite,\n"
    "com ou sem creme, para hidratação profunda."
    ),
    "MEA-SIL-UN-BRVD": (
    "2 Meias Silicone Pé (Cor: 1 Branco - 1 Verde)",
    "Vista as meias nos pés limpos e secos de\n"
    "forma que o silicone gel cubra o calcanhar;\n"
    "use por até 60 minutos ou durante a noite,\n"
    "com ou sem creme, para hidratação profunda."
    ),
    "MEA-SIL-UN-AZVD": (
    "2 Meias Silicone Pé (Cor: 1 Azul - 1 Verde)",
    "Vista as meias nos pés limpos e secos de\n"
    "forma que o silicone gel cubra o calcanhar;\n"
    "use por até 60 minutos ou durante a noite,\n"
    "com ou sem creme, para hidratação profunda."
    ),
    "MEA-SIL-UN-PRVD": (
    "2 Meias Silicone Pé (Cor: 1 Preto - 1 Verde)",
    "Vista as meias nos pés limpos e secos de\n"
    "forma que o silicone gel cubra o calcanhar;\n"
    "use por até 60 minutos ou durante a noite,\n"
    "com ou sem creme, para hidratação profunda."
    ),
    "MEA-SIL-UN-PRPR": (
    "2 Meias Silicone Pé (Cor: 2x Preto)",
    "Vista as meias nos pés limpos e secos de\n"
    "forma que o silicone gel cubra o calcanhar;\n"
    "use por até 60 minutos ou durante a noite,\n"
    "com ou sem creme, para hidratação profunda."
    ),
    "MEA-SIL-UN-BRAZ": (
    "2 Meias Silicone Pé (Cor: 1 Branco - 1 Azul)",
    "Vista as meias nos pés limpos e secos de\n"
    "forma que o silicone gel cubra o calcanhar;\n"
    "use por até 60 minutos ou durante a noite,\n"
    "com ou sem creme, para hidratação profunda."
    ),
    "MEA-SIL-UN-PRBR": (
    "2 Meias Silicone Pé  (Cor: 1 Preto - 1 Branco)",
    "Vista as meias nos pés limpos e secos de\n"
    "forma que o silicone gel cubra o calcanhar;\n"
    "use por até 60 minutos ou durante a noite,\n"
    "com ou sem creme, para hidratação profunda."
    ),
    "MEA-SIL-UN-PRAZ": (
    "2 Meias Silicone Pé (Cor: 1 Preto - 1 Azul)",
    "Vista as meias nos pés limpos e secos de\n"
    "forma que o silicone gel cubra o calcanhar;\n"
    "use por até 60 minutos ou durante a noite,\n"
    "com ou sem creme, para hidratação profunda."
    ),
    "MEA-SIL-UN-BRRSBB": (
    "2 Meias Silicone Pé (Cor: 1 Branco - 1 Rosa BB)",
    "Vista as meias nos pés limpos e secos de\n"
    "forma que o silicone gel cubra o calcanhar;\n"
    "use por até 60 minutos ou durante a noite,\n"
    "com ou sem creme, para hidratação profunda."
    ),
    "MEA-SIL-UN-RSBBVD": (
    "2 Meias Silicone Pé (Cor: 1 Rosa Bebê - 1 Verde)",
    "Vista as meias nos pés limpos e secos de\n"
    "forma que o silicone gel cubra o calcanhar;\n"
    "use por até 60 minutos ou durante a noite,\n"
    "com ou sem creme, para hidratação profunda."
    ),
    "MEA-SIL-UN-RSBBAZ": (
    "2 Meias Silicone Pé (Cor: 1 Rosa Bebê - 1 Azul)",
    "Vista as meias nos pés limpos e secos de\n"
    "forma que o silicone gel cubra o calcanhar;\n"
    "use por até 60 minutos ou durante a noite,\n"
    "com ou sem creme, para hidratação profunda."
    ),
    "MKZ-MELALEUCA-50G": (
    "Creme Mikoziu Melaleuca 50g",
    "Aplique o creme na região afetada limpa e\n"
    "seca, massageando suavemente até a total\n"
    "absorção; use diariamente para combater\n"
    "fungos, micoses, frieiras e coceiras."
    ),
    "KIT-ROSA-MOSQ-JADE-01": (
    "Kit (Hidratante Rosa Mosqueta + Rolo Pedra Jade)",
    "Aplique o creme no rosto limpo, massageie e\n"
    "use o rolo de jade em movimentos para cima\n"
    "e de dentro para fora; use diariamente à\n"
    "noite para clarear manchas e drenar a pele."
    ),
    "RHEN-SEBO-CARNEIRO-200G": (
    "Creme Sebo De Carneiro Rhenuks Hidratante 200g",
    "Aplique o creme sobre a pele limpa e\n"
    "ressecada de pés, mãos e cotovelos,\n"
    "massageando suavemente até a absorção;\n"
    "use diariamente para hidratação profunda."
    ),
    "ISIS-SAB-VITC-100ML": (
    "Sabonete Facial Vitamina C - La Belle",
    "Aplique nas mãos úmidas, esfregue até\n"
    "espumar e massageie o rosto com movimentos\n"
    "circulares; enxágue com água em abundância\n"
    "para limpar, iluminar e uniformizar a pele."
    ),
    "KIT-MAY-ARGDEM-1KG": (
    "Kit Cronograma (Argan PÓs Progre + Desmaia Cabelo)",
    "Alterne o uso das máscaras após o shampoo:\n"
    "use a Desmaia Cabelo por 5 minutos para\n"
    "hidratar e alinhar os fios; use a de Argan\n"
    "por 3 minutos para nutrir e pós-progressiva."
    ),
    "KIT-SKINCARE-MAX-01": (
    "Kit Skincare (Sérum Q10 + Escova Facial)",
    "Use a escova com seu sabonete habitual para\n"
    "limpar o rosto e enxágue; em seguida, aplique\n"
    "de 2 a 4 gotas do sérum, espalhando até a\n"
    "absorção para ação antioxidante e preenchedora."
    ),
    "KIT-SAB-ISIS-VCRM-01": (
    "Kit 2 Sabonetes Facial (Vitamina C + Rosa Mosqueta)",
    "Aplique o sabonete escolhido nas mãos úmidas\n"
    "e massageie o rosto em movimentos circulares;\n"
    "enxágue em seguida. Use a Vitamina C de\n"
    "manhã para iluminar e a Rosa Mosqueta à noite."
    ),
    "KIT-MAY-QUIABOLAMA-1KG": (
    "Kit Cronograma Capilar (Quiabo + Lama Negra)",
    "Alterne as máscaras após o shampoo:\n"
    "use a de Quiabo para hidratar e nutrir\n"
    "cabelos secos; use a de Lama Negra por\n"
    "3 a 15 minutos para revigorar e ativar\n"
    "o brilho de cabelos escuros; enxágue."
    ),
    "RHEN-INTIM-MEN-200ML": (
    "Sabonete Intimo Masc (For Men Rhenuks) 200ml",
    "Por conter Mentol, evite usar\n"
    "imediatamente após raspar os pelos ou com água\n"
    "muito quente, pois a pele sensível pode arder.\n"
    "Use com água morna para focar no frescor."
    ),
    "APT-SIL-01-BEGE": (
    "Almofada Metatarsal Apoio Plantar Protetor",
    "Calce a almofada ajustando-a nos dedos de\n"
    "forma que a base de silicone fique sob a\n"
    "planta do pé; use com saltos ou sapatos\n"
    "para amortecer o impacto e aliviar as dores."
    ),
    "FX-LACO-POA-RSBR": (
    "Faixa Skincare Com *Poá* (Cor: Rosa c/ Poá Branco)",
    "Coloque a faixa ao redor do pescoço e puxe-a\n"
    "para cima até a linha da testa, isolando o\n"
    "cabelo; use durante o skincare ou maquiagem\n"
    "para proteger os fios; lave quando necessário."
    ),
    "FX-LACO-POA-AZBR": (
    "Faixa Skincare Com *Poá* (Cor: Azul Claro c/ Poá Branco)",
    "Coloque a faixa ao redor do pescoço e puxe-a\n"
    "para cima até a linha da testa, isolando o\n"
    "cabelo; use durante o skincare ou maquiagem\n"
    "para proteger os fios; lave quando necessário."
    ),
    "FX-LACO-POA-RSPK": (
    "Faixa Skincare Com *Poá* (Cor: Rosa c/ Poá Pink)",
    "Coloque a faixa ao redor do pescoço e puxe-a\n"
    "para cima até a linha da testa, isolando o\n"
    "cabelo; use durante o skincare ou maquiagem\n"
    "para proteger os fios; lave quando necessário."
    ),
    "FX-LACO-POA-CRVM": (
    "Faixa Skincare Com *Poá* (Cor: Creme c/ Poá Vermelho)",
    "Coloque a faixa ao redor do pescoço e puxe-a\n"
    "para cima até a linha da testa, isolando o\n"
    "cabelo; use durante o skincare ou maquiagem\n"
    "para proteger os fios; lave quando necessário."
    ),
    "FX-LACO-POA-RSCL": (
    "Faixa Skincare Com *Poá* (Cor: Rosa Claro c/ Poá Colorido)",
    "Coloque a faixa ao redor do pescoço e puxe-a\n"
    "para cima até a linha da testa, isolando o\n"
    "cabelo; use durante o skincare ou maquiagem\n"
    "para proteger os fios; lave quando necessário."
    ),
    "FX-LACO-POA-PKAM": (
    "Faixa Skincare Com *Poá* (Cor: Pink c/ Poá Amarelo)",
    "Coloque a faixa ao redor do pescoço e puxe-a\n"
    "para cima até a linha da testa, isolando o\n"
    "cabelo; use durante o skincare ou maquiagem\n"
    "para proteger os fios; lave quando necessário."
    ),
    "VIVAI-DELIN-2189-UN": (
    "Caneta Delineadora Vivai Prova D'água",    
    "Deslize a ponta rente à raiz dos cílios,\n"
    "do canto interno ao externo da pálpebra;\n"
    "guarde sempre na horizontal para manter o\n"
    "fluxo de tinta perfeito e a longa duração."
    ),
    "BIO-CAVALO-30ML": (
    "Tônico Capilar Antiqueda Cavalo de Raça 30ml",
    "Aplique gotas diretamente no couro cabeludo\n"
    "limpo, seco ou úmido, e massageie suavemente\n"
    "com a ponta dos dedos para absorção;\n"
    "não enxágue para combater a queda."
    ),
    "PRT-GEL-HUGHEEL-01": (
    "Protetor Calcanhar (Silicone Gel Antiderrapante)",
    "Retire a película protetora da face adesiva\n"
    "e cole o protetor na parte interna do sapato\n"
    "no calcanhar. Para reutilizar e recuperar a\n"
    "aderência, lave com água e sabão neutro."
    ),
    "KIT-FAC-PITAYA-ESC": (
    "Kit (Pitaya Clareador + Escova Limpeza)",
    "Com a pele úmida, aplique o esfoliante e\n"
    "use a escova de silicone em movimentos\n"
    "circulares por 1 a 2 minutos; enxágue.\n"
    "Use de 2 a 3 vezes por semana no rosto e corpo."
    ),
    "KIT-MAKE-OLHOSBOCA-PP": (
    "Kit (Delineador + Rímel + Gloss Mel + Caneta: Preta)",
    "Aplique a caneta de sobrancelha imitando os\n"
    "fios, faça o delineado rente aos cílios com\n"
    "o delineador Vivai, passe o rímel Colossal\n"
    "para volume e finalize com o gloss nos lábios."
    ),
    "KIT-MAKE-OLHOSBOCA-CE": (
    "Kit (Delineador + Rímel + Gloss Mel + Caneta: M. Escuro)",
    "Aplique a caneta de sobrancelha imitando os\n"
    "fios, faça o delineado rente aos cílios com\n"
    "o delineador Vivai, passe o rímel Colossal\n"
    "para volume e finalize com o gloss nos lábios."
    ),
    "KIT-MAKE-OLHOSBOCA-CA": (
    "Kit (Delineador + Rímel + Gloss Mel + Caneta: M. Claro)",
    "Aplique a caneta de sobrancelha imitando os\n"
    "fios, faça o delineado rente aos cílios com\n"
    "o delineador Vivai, passe o rímel Colossal\n"
    "para volume e finalize com o gloss nos lábios."
    ),
    "RHN-SAB-INT-RM200": (
    "Sabonete Intimo Rosa Mosqueta Rhenuks 200ml",
    "Aplique uma pequena quantidade na região\n"
    "genital externa durante o banho e esfregue\n"
    "suavemente até formar espuma; em seguida,\n"
    "enxágue abundantemente com água corrente."
    ),
    "BEG-FORCA-CAP-300G": (
    "Máscara Força Capilar Begônia 300g",
    "Após lavar os cabelos, aplique a máscara no\n"
    "comprimento e pontas massageando as mechas;\n"
    "deixe agir por alguns minutos para restauração\n"
    "e enxágue bem até retirar todo o produto."
    ),
    "RHEN-BUMBUM-150G": (
    "Creme Firmador Bum Bum Rhenuks 150g",
    "Aplique na região desejada e faça massagem\n"
    "com movimentos circulares firmes até absorver;\n"
    "use 2 vezes ao dia. É normal a pele aquecer\n"
    "e ficar vermelha devido à ação térmica."
    ),
    "RHN-SAB-INT-200": (
    "Kit 2 Sabonetes Rhenuks (Masculino + Feminino) 200ml",
    "Aplique uma pequena quantidade na região\n"
    "genital externa durante o banho e esfregue\n"
    "suavemente até formar espuma; em seguida,\n"
    "enxágue abundantemente com água corrente."
    ),
    "KIT-RM-PREMIUM-5P": (
    "Kit Rs Mosq. (Sabonete + Serum + Escova + Faixa Poa + Hidratante)",
    "Coloque a tiara, lave o rosto com o sabonete\n"
    "usando a escova facial, enxágue, aplique o\n"
    "sérum massageando até absorver e finalize\n"
    "espalhando o creme para selar a hidratação."
    ),
    "LO-ARAB-KYARA-130ML": (
    "Hidratante Corporal (Kyara Arabian) 130ml",
    "Aplique a quantidade desejada sobre a pele\n"
    "limpa e massageie suavemente com movimentos\n"
    "circulares até a completa absorção para\n"
    "garantir maciez e perfumação prolongada."
    ),
    "ARB-ROUGGE-130ML": (
    "Creme Hidratante Corporal Rougge Arabian 130ml",
    "Aplique sobre a pele limpa e seca,\n"
    "massageando suavemente com movimentos\n"
    "circulares até a completa absorção para\n"
    "uma hidratação profunda e perfumada."
    ),
    "TC-KIT-SKINCARE-MEN-04": (
    "Kit Masc (Sabonete For Men + Vitamina C + Serum 10x1 + Escova)",
    "No banho, use o sabonete íntimo na região\n"
    "externa e enxágue; no rosto, lave com o\n"
    "sabonete de Vitamina C usando a escova e,\n"
    "com a pele seca, aplique o sérum 10x1."
    ),
    "TC-VIVAI-HG-C01": (
    "Gloss Labial Hidra Gloss (Cor: #01 Cristal Transp) [TP]",
    "Com o próprio aplicador, espalhe o gloss\n"
    "diretamente sobre os lábios do centro em\n"
    "direção aos cantos; reaplique camadas até\n"
    "atingir o brilho e a hidratação desejados."
    ),
    "TC-VIVAI-HG-C02": (
    "Gloss Labial Hidra Gloss (Cor: #02 Nude Neutro) [TP]",
    "Com o próprio aplicador, espalhe o gloss\n"
    "diretamente sobre os lábios do centro em\n"
    "direção aos cantos; reaplique camadas até\n"
    "atingir o brilho e a hidratação desejados."
    ),
    "TC-VIVAI-HG-C03": (
    "Gloss Labial Hidra Gloss (Cor: #03 Rosé Glow) [TP]",
    "Com o próprio aplicador, espalhe o gloss\n"
    "diretamente sobre os lábios do centro em\n"
    "direção aos cantos; reaplique camadas até\n"
    "atingir o brilho e a hidratação desejados."
    ),
    "TC-VIVAI-HG-C04": (
    "Gloss Labial Hidra Gloss (Cor: #04 Terracota Cobre) [TP]",
    "Com o próprio aplicador, espalhe o gloss\n"
    "diretamente sobre os lábios do centro em\n"
    "direção aos cantos; reaplique camadas até\n"
    "atingir o brilho e a hidratação desejados."
    ),
    "TC-VIVAI-HG-C05": (
    "Gloss Labial Hidra Gloss (Cor: #05 Caramelo) [TP]",
    "Com o próprio aplicador, espalhe o gloss\n"
    "diretamente sobre os lábios do centro em\n"
    "direção aos cantos; reaplique camadas até\n"
    "atingir o brilho e a hidratação desejados."
    ),
    "TC-VIVAI-HG-C06": (
    "Gloss Labial Hidra Gloss (Cor: #06 Chocolate Deep) [TP]",
    "Com o próprio aplicador, espalhe o gloss\n"
    "diretamente sobre os lábios do centro em\n"
    "direção aos cantos; reaplique camadas até\n"
    "atingir o brilho e a hidratação desejados."
    ),
    "KIT-RHEN-MIC-120ML-1UN": (
    "Creme Para Os Pés Miconaze Rhenuks 120ml",
    "Lave bem os pés e seque-os totalmente;\n"
    "em seguida, aplique o creme na região\n"
    "desejada e massageie suavemente com as\n"
    "mãos até a completa absorção do produto."
    ),
    "KIT-RHEN-MIC-120ML-2UN": (
    "2 Cremes Para Os Pés Miconaze Rhenuks 120ml",
    "Lave bem os pés e seque-os totalmente;\n"
    "em seguida, aplique o creme na região\n"
    "desejada e massageie suavemente com as\n"
    "mãos até a completa absorção do produto."
    ),
    "KIT-RHEN-MIC-120ML-3UN": (
    "3 Cremes Para Os Pés Miconaze Rhenuks 120ml",
    "Lave bem os pés e seque-os totalmente;\n"
    "em seguida, aplique o creme na região\n"
    "desejada e massageie suavemente com as\n"
    "mãos até a completa absorção do produto."
    ),
    "KIT-RHEN-MIC-120ML-4UN": (
    "4 Cremes Para Os Pés Miconaze Rhenuks 120ml",
    "Lave bem os pés e seque-os totalmente;\n"
    "em seguida, aplique o creme na região\n"
    "desejada e massageie suavemente com as\n"
    "mãos até a completa absorção do produto."
    ),
    "KIT-MIKOZIU-50G-1UN": (
    "Pomada Creme Mikoziu Melaleuca Original 50g",
    "Higienize a área com água e sabonete,\n"
    "seque bem a pele e aplique uma pequena\n"
    "quantidade do creme na região, massageando\n"
    "delicadamente até a completa absorção."
    ),
    "KIT-MIKOZIU-50G-2UN": (
    "2 Pomadas Creme Mikoziu Melaleuca Original 50g",
    "Higienize a área com água e sabonete,\n"
    "seque bem a pele e aplique uma pequena\n"
    "quantidade do creme na região, massageando\n"
    "delicadamente até a completa absorção."
    ),
    "KIT-MIKOZIU-50G-3UN": (
    "3 Pomadas Creme Mikoziu Melaleuca Original 50g",
    "Higienize a área com água e sabonete,\n"
    "seque bem a pele e aplique uma pequena\n"
    "quantidade do creme na região, massageando\n"
    "delicadamente até a completa absorção."
    ),
    "KIT-MIKOZIU-50G-4UN": (
    "4 Pomadas Creme Mikoziu Melaleuca Original 50g",
    "Higienize a área com água e sabonete,\n"
    "seque bem a pele e aplique uma pequena\n"
    "quantidade do creme na região, massageando\n"
    "delicadamente até a completa absorção."
    ),
    "RHEN-SEBOCAR-200G-KIT1": (
    "Creme Sebo De Carneiro Ureia Cacau 200g",
    "Aplique sobre a pele limpa e seca,\n"
    "especialmente nas áreas mais ressecadas,\n"
    "massageando suavemente até a completa\n"
    "absorção; use diariamente conforme necessário."
    ),
    "RHEN-SEBOCAR-200G-KIT2": (
    "2 Cremes Sebo De Carneiro Ureia Cacau 200g",
    "Aplique sobre a pele limpa e seca,\n"
    "especialmente nas áreas mais ressecadas,\n"
    "massageando suavemente até a completa\n"
    "absorção; use diariamente conforme necessário."
    ),
    "RHEN-SEBOCAR-200G-KIT3": (
    "3 Cremes Sebo De Carneiro Ureia Cacau 200g",
    "Aplique sobre a pele limpa e seca,\n"
    "especialmente nas áreas mais ressecadas,\n"
    "massageando suavemente até a completa\n"
    "absorção; use diariamente conforme necessário."
    ),
    "RHEN-SEBOCAR-200G-KIT4": (
    "4 Cremes Sebo De Carneiro Ureia Cacau 200g",
    "Aplique sobre a pele limpa e seca,\n"
    "especialmente nas áreas mais ressecadas,\n"
    "massageando suavemente até a completa\n"
    "absorção; use diariamente conforme necessário."
    ),
    "OLEO-ROSA-NIACIN-1UN": (
    "Óleos Corporal Soul Selvagem Rosa Mosqueta",
    "Após o banho, aplique com a pele levemente\n"
    "úmida em movimentos circulares pelo corpo,\n"
    "ou misture algumas gotas no seu creme\n"
    "hidratante para potencializar a maciez."
    ),
    "OLEO-ROSA-NIACIN-2UN": (
    "2 Óleos Corporal Soul Selvagem Rosa Mosqueta",
    "Após o banho, aplique com a pele levemente\n"
    "úmida em movimentos circulares pelo corpo,\n"  
    "ou misture algumas gotas no seu creme\n"
    "hidratante para potencializar a maciez."
    ),
    "OLEO-ROSA-NIACIN-3UN": (
    "3 Óleos Corporal Soul Selvagem Rosa Mosqueta",
    "Após o banho, aplique com a pele levemente\n"
    "úmida em movimentos circulares pelo corpo,\n"
    "ou misture algumas gotas no seu creme\n"
    "hidratante para potencializar a maciez."
    ),
    "OLEO-ROSA-NIACIN-4UN": (
    "4 Óleos Corporal Soul Selvagem Rosa Mosqueta",
    "Após o banho, aplique com a pele levemente\n"
    "úmida em movimentos circulares pelo corpo,\n"
    "ou misture algumas gotas no seu creme\n"
    "hidratante para potencializar a maciez."
    ),
    "PALM-ANTEPE-NUDE": (
    "Par Palmilha Meia Proteção Antepé Alívio Dor [NV]",
    "Calce a meia palmilha no antepé ajustando\n"
    "a almofada na planta do pé antes de colocar\n"
    "o calçado; lave à mão com sabão neutro\n"
    "e seque à sombra para higienizar."
    ),
    "LN-LPS-SOBR-UN": (
    "Lápis de Sobrancelha C/ Apontador Branco (Lua e Neve)",
    "Com a pele limpa e seca, faça pequenos traços\n"
    "no sentido dos pelos para preencher falhas e\n"
    "delimitar o formato; use o apontador da tampa\n"
    "sempre que precisar de uma ponta mais fina."
    ),
    "YOU-SCANDALOUS-130ML": (
    "Creme Hidratante Scandalous You 130ml ",
    "Aplique a quantidade desejada sobre a pele\n"
    "limpa e massageie suavemente com movimentos\n"
    "circulares até a completa absorção para\n"
    "garantir maciez e perfumação prolongada."
    ),
    "SOUL-INT-KIT-ROSA-BLUE-200": (
    "Kit Sabonetes Soul (Petalas De Rosa + Blue Men) 200ml",
    "Aplique uma pequena quantidade na região\n"
    "genital externa umedecida e espalhe até\n"
    "obter espuma; em seguida, enxágue\n"
    "abundantemente com água corrente."
    ),
    "ESP-GOTA-BEGE": (
    "Esponja De Maquiagem Gota (Cor:Bege / Off-White)",
    "Umedeça a esponja para produtos líquidos ou\n"
    "use-a seca para pós, aplicando o produto no\n"
    "rosto com suaves batidinhas até obter um\n"
    "acabamento uniforme e natural na pele."
    ),
    "ESP-GOTA-NUDE": (
    "Esponja De Maquiagem Gota (Cor:Nude / Tom Pele)",
    "Umedeça a esponja para produtos líquidos ou\n"
    "use-a seca para pós, aplicando o produto no\n"
    "rosto com suaves batidinhas até obter um\n"
    "acabamento uniforme e natural na pele."
    ),
    "ESP-GOTA-ROSA-CLARO": (
    "Esponja De Maquiagem Gota (Cor:Rosa Claro / Bebê)",
    "Umedeça a esponja para produtos líquidos ou\n"
    "use-a seca para pós, aplicando o produto no\n"
    "rosto com suaves batidinhas até obter um\n"
    "acabamento uniforme e natural na pele."
    ),
    "ESP-GOTA-CORAL": (
    "Esponja De Maquiagem Gota (Cor:Rosa Coral / Salmão)",
    "Umedeça a esponja para produtos líquidos ou\n"
    "use-a seca para pós, aplicando o produto no\n"
    "rosto com suaves batidinhas até obter um\n"
    "acabamento uniforme e natural na pele."
    ),
    "ESP-GOTA-PINK": (
    "Esponja De Maquiagem Gota (Cor:Pink / Rosa Choque)",
    "Umedeça a esponja para produtos líquidos ou\n"
    "use-a seca para pós, aplicando o produto no\n"
    "rosto com suaves batidinhas até obter um\n"
    "acabamento uniforme e natural na pele."
    ),
    "DLUST-MEN1-120ML": (
    "Body Splash Masculino (Dlust Men I) 120ml",
    "Brifar ou borrifar o body splash sobre a pele\n"
    "limpa e seca, focando nas áreas de maior\n"
    "circulação como pulsos, pescoço e tórax,\n"
    "para uma perfumação marcante e refrescante."
    ),
    "DLUST-MEN2-120ML": (
    "Body Splash Masculino (Dlust Men II) 120ml",   
    "Borrifar no pescoço, pulsos e tórax a uma\n"
    "distância de 15cm; para potencializar a\n"
    "fixação, aplique após o banho com a pele\n"
    "limpa e devidamente hidratada."
    ),
    "KIT-SKINCARE-VITC-ISISMAX-01": (
    "Kit (Sabonete VIT C + Primer Max VIT C + Escova Facial)",
    "Com o rosto úmido, aplique o sabonete usando\n"
    "a escova facial para massagear e enxágue;\n"
    "em seguida, com a pele limpa e seca,\n"
    "espalhe uma pequena quantidade do primer."
    ),
    "KIT-RHENUKS-PIMENTA200-BUMBUM150": (
    "Kit (Creme Pimenta Negra + Firmador Bum Bum)",
    "Aplique o creme Pimenta Negra na área desejada\n"
    "massageando até absorver; use o Firmador Bum Bum\n"
    "2x ao dia em movimentos circulares nas coxas,\n"
    "bumbum e abdômen (vermelhidão local é normal)."
    ),
   "KIT-RHENUKS-PIMENTA200-BUMBUM150": (
    "Kit (Creme Pimenta Negra + Firmador Bum Bum)",
    "Aplique o creme Pimenta Negra na área desejada\n"
    "massageando até absorver; use o Firmador Bum Bum\n"
    "2x ao dia em movimentos circulares nas coxas,\n"
    "bumbum e abdômen (vermelhidão local é normal)."
    ),
    "KIT-RHENUKS-CORP-3PCS": (
    "Kit 3 (Pimenta Negra + Firmador BumBum + Sebo Carneiro)",
    "Massageie o creme Pimenta Negra e a Pasta\n"
    "Firmadora nas áreas corporais desejadas até\n"
    "a absorção; em seguida, aplique o Sebo de\n"
    "Carneiro nos pés, mãos e regiões ressecadas."
    ),
    "RHE-CPM-PIN-200G": (
    "Creme Massagem Pimenta Negra Rhenuks 200g",
    "Aplique uma quantidade generosa na área desejada\n"
    "e massageie suavemente com movimentos circulares\n"
    "e ascendentes até a total absorção; use diariamente\n"
    "ou antes da sua rotina de exercícios."
    ),
    "MAY-SER-CRINA-30ML": (
    "Sérum Capilar Crina e Cauda Maycrene 30ml",
    "Aplique algumas gotas na palma das mãos,\n"
    "espalhe e distribua do comprimento às pontas\n"
    "no cabelo seco ou úmido, sem enxaguar;\n"
    "finalize como desejar."
    ),
    "SER-ESF-ML30ML": (
    "Serum Facial Esfoliante Clareador Max Love 30ml",
    "Com o rosto limpo e seco, aplique de 2 a 4 gotas\n"
    "no rosto e espalhe até completa absorção;\n"
    "use em dias alternados no início e utilize\n"
    "protetor solar durante o dia."
    ),
    "DLUST-KIT-MEN-120ML": (
    "Kit (2 Body Splash's Masculino Dlust) Men 120ml",
    "Borrifar o Dlust I durante o dia para frescor\n"
    "e o Dlust II à noite para maior sedução,\n"
    "aplicando sobre a pele limpa nas áreas de maior\n"
    "circulação como pulsos, pescoço e tórax."
    ),
    "SERUM-OLHEIRAS-ML-30ML": (
    "Sérum Suavizador Olheiras Max Love",
    "Com o rosto limpo e seco, aplique de 2 a 4 gotas\n"
    "na região dos olhos e espalhe suavemente com a\n"
    "ponta dos dedos até a completa absorção;\n"
    "durante o dia, finalize com protetor solar."
    ),
    "POM-FOX-TOQUESECO-80G": (
    "Pomada Efeito Matte Toque Seco Fox 80g (Cinza)",
    "Aplique uma pequena quantidade nas mãos,\n"
    "espalhe bem e distribua nos cabelos úmidos\n"
    "ou secos, modelando o penteado com as pontas\n"
    "dos dedos ou pente conforme desejado."
    ),
    "FOX-PASTA-KARITE-80G": (
    "Pasta Modeladora Manteiga Karité Fox 80g (Azul)",
    "Aplique uma pequena quantidade nas mãos,\n"
    "espalhe bem e distribua nos cabelos úmidos\n"
    "ou secos, modelando o penteado com os dedos\n"
    "ou pente conforme o estilo desejado."
    ),
    "TC-SAD-1P-PT": (
    "Sutiã Adesivo Levanta Seios Sem Alça (Cor: Preto)",
    "Aplique o adesivo sobre a pele limpa e seca,\n"
    "posicionando a parte inferior abaixo do seio,\n"
    "elevando-o até a posição desejada e pressionando\n"
    "por 15 segundos para garantir a fixação."
    ),
    "TC-SAD-1P-BG": (
    "Sutiã Adesivo Levanta Seios Sem Alça (Cor: Bege)",
    "Aplique o adesivo sobre a pele limpa e seca,\n"
    "posicionando a parte inferior abaixo do seio,\n"
    "elevando-o até a posição desejada e pressionando\n"
    "por 15 segundos para garantir a fixação."
    ),
    "DLUST-MEN-SAB-90G": (
    "Sabonete Vegetal Masculino 3x1 D'Lust 90g",
    "Aplique o sabonete sobre a pele e cabelos\n"
    "molhados, massageie suavemente até formar\n"
    "espuma e enxágue em seguida com água."
    ),
    "JOANETE-SEP-SIL-PAR": (
    "Par Protetor de Joanete c/ Separador de Dedos Pés",
    "Encaixe o protetor no dedão do pé,\n"  
    "posicionando o separador entre os dedos e a\n"
    "proteção lateral sobre o joanete; pode ser\n"
    "usado com meias e calçados no dia a dia."
    ),
    "FZ34024-PO-BANANA-15G": (
    "Pó Banana Solto Fenzza Translúcido Facial",
    "Com uma esponja ou pincel macio, aplique\n"
    "o pó suavemente selando as áreas desejadas;\n"
    "deixe agir por alguns instantes e remova o\n"
    "excesso varrendo delicadamente com um pincel."
    ),
    "MAY-ARG-500G": (
    "Oleo Argan Maycrene Hidratacao 500g [Lançamento]",
    "Com os cabelos limpos e úmidos, aplique a\n"
    "máscara do comprimento às pontas, penteie para\n"
    "espalhar, deixe agir por 5 minutos e enxágue\n"
    "abundantemente com água."
    ),
    "MAY-MAT-PLAT-500G": (
    "Mascara Matizadora Platinum Maycrene 500g",
    "Após lavar os cabelos, retire o excesso de água,\n"
    "aplique a máscara nos fios molhados e massageie;\n"
    "deixe agir por 3 minutos (ou até atingir o tom\n"
    "desejado) e enxágue abundantemente."
    ),
    "MAY-O-ALECRIM-60ML": (
    "Reparador de Pontas Alecrim Maycrene 60ml",
    "Aplique de 1 a 3 gotas na palma das mãos\n"
    "e distribua pelas pontas e comprimento do\n"
    "cabelo seco ou úmido; passe o restante no topo\n"
    "para alinhar o frizz e não enxágue."
    ),
    "FEB-DEL-CD3025-DISP36": (
    "Caneta Delineadora Preto Matte Febella Ponta",
    "Aplique o delineador suavemente ao longo da\n"
    "linha dos cílios, do canto interno ao externo\n"
    "dos olhos, ajustando a espessura do traço\n"
    "conforme desejado."
    ),
    "MAY-ARGAN-500G": (
    "Máscara Argan Premium Maycrene 500g",
    "Após lavar os cabelos, retire o excesso de água\n"
    "e aplique a máscara no comprimento e pontas;\n"
    "massageie mecha por mecha, deixe agir por\n"
    "3 minutos e enxágue abundantemente."
    ),
    "SP-PERF-CAB-MNGC-30ML": (
    "Perfume De Cabelo Manga Rosa Agua De Coco 30ml",
    "Borrife sobre os cabelos secos ou úmidos\n"
    "a uma distância de aproximadamente 15 cm,\n"
    "espalhando delicadamente com as mãos ou pente;\n"
    "reaplique sempre que desejar renovar o perfume."
),
    "GLOSS-VIVAI-3400-01": (
    "Gloss Labial Hidra Gloss (Cor: #01 Incolor Transparente) [TC]",
    "Com o próprio aplicador, espalhe o gloss\n"
    "diretamente sobre os lábios do centro em\n"
    "direção aos cantos; reaplique camadas até\n"
    "atingir o brilho e a hidratação desejados."
    ),
    "GLOSS-VIVAI-3400-02": (
    "Gloss Labial Hidra Gloss (Cor: #02 Nude Dourado) [TC]",
    "Com o próprio aplicador, espalhe o gloss\n"
    "diretamente sobre os lábios do centro em\n"
    "direção aos cantos; reaplique camadas até\n"
    "atingir o brilho e a hidratação desejados."
    ),
    "GLOSS-VIVAI-3400-03": (
    "Gloss Labial Hidra Gloss (Cor: #03 Nude Terracota) [TC]",
    "Com o próprio aplicador, espalhe o gloss\n"
    "diretamente sobre os lábios do centro em\n"
    "direção aos cantos; reaplique camadas até\n"
    "atingir o brilho e a hidratação desejados."
    ),
    "GLOSS-VIVAI-3400-04": (
    "Gloss Labial Hidra Gloss (Cor: #04 Rosa Suave) [TC]",
    "Com o próprio aplicador, espalhe o gloss\n"
    "diretamente sobre os lábios do centro em\n"
    "direção aos cantos; reaplique camadas até\n"
    "atingir o brilho e a hidratação desejados."
    ),
    "GLOSS-VIVAI-3400-05": (
    "Gloss Labial Hidra Gloss (Cor: #05 Vinho Fechado) [TC]",
    "Com o próprio aplicador, espalhe o gloss\n"
    "diretamente sobre os lábios do centro em\n"
    "direção aos cantos; reaplique camadas até\n"
    "atingir o brilho e a hidratação desejados."
    ),
    "GLOSS-VIVAI-3400-06": (
    "Gloss Labial Hidra Gloss (Cor: #06 Vermelho Vivo) [TC]",
    "Com o próprio aplicador, espalhe o gloss\n"
    "diretamente sobre os lábios do centro em\n"
    "direção aos cantos; reaplique camadas até\n"
    "atingir o brilho e a hidratação desejados."
    ),
    "MAY-ARG-KIT3-500": (
    "Kit Argan Shampoo, Condicionador e Mascara Pos Prog",
    "Lave os cabelos com o shampoo e enxágue;\n"
    "em seguida, aplique a máscara mecha por mecha,\n"
    "deixe agir por 3 minutos e enxágue; finalize\n"
    "aplicando o condicionador e enxágue bem."
    ),
    "BM-MMVC-150ML": (
    "Mousse Micelar Limpeza Facial (Vitamina C) Escova",
    "Pressione o aplicador sobre a pele úmida\n"
    "para liberar a espuma, massageie o rosto em\n"
    "movimentos circulares com a escova de silicone\n"
    "e enxágue abundantemente com água."
    ),
    "TC-MOUSSE-ROSAMOSQUETA-150": (
    "Mousse Micelar Limpeza Facial (Rosa Mosqueta) Escova",
    "Com o rosto úmido, pressione a válvula\n"
    "espumadora para liberar o mousse, faça movimentos\n"
    "circulares suaves com a escova de silicone por\n"
    "todo o rosto e enxágue abundantemente com água."
    ),
    "MAY-OLEO-UVA-100ML": (
    "Óleo Capilar Semente de Uva Maycrene 100ml",
    "Para umectação, aplique no cabelo seco, deixe\n"
    "agir 30 min e lave; como reparador, passe 2 a\n"
    "3 gotas nas pontas; ou misture algumas gotas\n"
    "na máscara de tratamento no momento do uso."
    ),
    "MAY-MASC-MAND-500G": (
    "Masc. Mandioca Oleo Ricino Maycrene 500g",
    "Após lavar os cabelos, retire o excesso de água,\n"
    "aplique a máscara enluvando mecha por mecha,\n"
    "massageie suavemente, deixe agir por 3 minutos\n"
    "e enxágue bem."
    ),
    "MAY-MAT-MAR-500G": (
    "Matizadora Marsala 500g Maycrene Vermelho",
    "Lave os cabelos e retire o excesso de água;\n"
    "com luvas, aplique mecha por mecha nos fios\n"
    "úmidos, deixe agir de 5 a 15 minutos e enxágue\n"
    "abundantemente até retirar todo o excesso."
    ),
    "MAY-MAT-MARSALA-500G": (
    "Matizadora Marsala 500g Maycrene Vermelho",
    "Lave os cabelos e retire o excesso de água;\n"
    "com luvas, aplique mecha por mecha nos fios\n"
    "úmidos, deixe agir de 5 a 15 minutos e enxágue\n"
    "abundantemente até retirar todo o excesso."
    ),
    "MAY-CC-M500G": (
    "Máscara Crina E Cauda Maycrene 500g",
    "Após lavar os cabelos, aplique a máscara nos\n"
    "fios úmidos massageando mecha por mecha,\n"
    "deixe agir por 5 minutos e enxágue bem;\n"
    "finalize como desejar."
    ),
    "SP-PC-PODER-SEDUTOR-60ML": (
    "Perfume De Cabelo Super Poderes Poder Sedução 60ml",
    "Borrife sobre os cabelos úmidos ou secos\n"
    "a uma distância de aproximadamente 15 cm;\n"
    "pode ser usado diariamente ou sempre que\n"
    "desejar renovar o perfume dos fios."
),
}   
# =========================================================
# UTILITÁRIOS
# =========================================================
STOPWORDS_NOME = {"sr", "sra", "srta", "senhor", "senhora", "dona", "dr", "dra", "de", "da", "do", "das", "dos", "e"}


def remover_acentos(txt: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", str(txt)) if unicodedata.category(c) != "Mn")


def chave_coluna(txt: str) -> str:
    txt = remover_acentos(str(txt)).lower().strip()
    return re.sub(r"[^a-z0-9]+", "", txt)


def nome_formatado(nome: str) -> str:
    if not isinstance(nome, str) or not nome.strip() or nome.strip().lower() in ("nan", "none"):
        return "Cliente"
    nome = re.sub(r"\s+", " ", nome.strip().lower())
    partes = nome.split(" ")
    saida = []
    for p in partes:
        if p in STOPWORDS_NOME:
            saida.append(p)
        else:
            saida.append(p[:1].upper() + p[1:])
    return " ".join(saida)


def primeiro_nome(nome: str) -> str:
    n = nome_formatado(nome)
    if not n or n.lower() == "cliente":
        return "Cliente"
    return n.split()[0]


def limpar_sku(sku: str) -> str:
    sku = "" if sku is None else str(sku).strip()
    sku = re.sub(r"\s+", "", sku)
    if sku.lower() in ("nan", "none"):
        return ""
    return sku


def parse_qtd(v):
    try:
        if pd.isna(v):
            return 1
        qtd = int(float(str(v).replace(",", ".")))
        return qtd if qtd > 0 else 1
    except Exception:
        return 1


def wrap_text(text: str, width: int) -> str:
    linhas = []
    for parte in str(text).split("\n"):
        linhas.extend(textwrap.wrap(parte, width=width) or [""])
    return "\n".join(linhas)

def formatar_dica_3_linhas(draw, texto, max_width_px=540, max_lines=3, font_name="arial.ttf", start_size=18, min_size=13):
    """
    Formata a dica para caber em até 3 linhas dentro do box.
    Remove quebras fixas do SKU_MAP, calcula a quebra por pixel
    e reduz a fonte automaticamente se precisar.
    """
    texto = re.sub(r"\s+", " ", str(texto).replace("\n", " ")).strip()

    for size in range(start_size, min_size - 1, -1):
        fonte = load_font(font_name, size)
        palavras = texto.split()
        linhas = []
        linha_atual = ""
        idx = 0

        while idx < len(palavras):
            palavra = palavras[idx]
            teste = palavra if not linha_atual else f"{linha_atual} {palavra}"
            bbox = draw.textbbox((0, 0), teste, font=fonte)
            largura = bbox[2] - bbox[0]

            if largura <= max_width_px:
                linha_atual = teste
                idx += 1
            else:
                if linha_atual:
                    linhas.append(linha_atual)
                    linha_atual = ""
                else:
                    linhas.append(palavra)
                    idx += 1

                if len(linhas) >= max_lines:
                    break

        if linha_atual and len(linhas) < max_lines:
            linhas.append(linha_atual)

        texto_usado = " ".join(linhas).replace("...", "").strip()
        coube_tudo = len(texto_usado) >= len(texto)

        if len(linhas) <= max_lines and coube_tudo:
            return "\n".join(linhas), fonte

    fonte = load_font(font_name, min_size)
    palavras = texto.split()
    linhas = []
    linha_atual = ""
    idx = 0

    while idx < len(palavras) and len(linhas) < max_lines:
        palavra = palavras[idx]
        teste = palavra if not linha_atual else f"{linha_atual} {palavra}"
        bbox = draw.textbbox((0, 0), teste, font=fonte)
        largura = bbox[2] - bbox[0]

        if largura <= max_width_px:
            linha_atual = teste
            idx += 1
        else:
            if linha_atual:
                linhas.append(linha_atual)
                linha_atual = ""
            else:
                linhas.append(palavra)
                idx += 1

    if linha_atual and len(linhas) < max_lines:
        linhas.append(linha_atual)

    if idx < len(palavras) and linhas:
        ultima = linhas[-1].rstrip()
        while draw.textbbox((0, 0), ultima + "...", font=fonte)[2] > max_width_px and len(ultima) > 5:
            ultima = ultima[:-1].rstrip()
        linhas[-1] = ultima + "..."

    return "\n".join(linhas[:max_lines]), fonte


    # fallback no menor tamanho com reticências
    fonte = load_font(font_name, min_size)
    palavras = texto.split()
    linhas = []
    linha_atual = ""

    for palavra in palavras:
        teste = palavra if not linha_atual else f"{linha_atual} {palavra}"
        bbox = draw.textbbox((0, 0), teste, font=fonte)
        largura = bbox[2] - bbox[0]

        if largura <= max_width_px:
            linha_atual = teste
        else:
            if linha_atual:
                linhas.append(linha_atual)
            linha_atual = palavra

        if len(linhas) == max_lines:
            break

    if linha_atual and len(linhas) < max_lines:
        linhas.append(linha_atual)

    if len(linhas) > max_lines:
        linhas = linhas[:max_lines]

    if linhas:
        ultima = linhas[-1]
        while draw.textbbox((0, 0), ultima + "...", font=fonte)[2] > max_width_px and len(ultima) > 5:
            ultima = ultima[:-1].rstrip()
        linhas[-1] = ultima + "..."

    return "\n".join(linhas), fonte



def draw_centered_multiline(draw, xy, text, font, fill="black", spacing=5):
    draw.multiline_text(xy, text, font=font, fill=fill, anchor="mm", align="center", spacing=spacing)


def load_font(path_or_name: str, size: int):
    try:
        return ImageFont.truetype(path_or_name, size)
    except Exception:
        return ImageFont.load_default()


def fit_font(draw, text, font_name, start_size, max_width, min_size=12):
    size = start_size
    while size >= min_size:
        font = load_font(font_name, size)
        bbox = draw.textbbox((0, 0), str(text), font=font)
        if bbox[2] - bbox[0] <= max_width:
            return font
        size -= 1
    return load_font(font_name, min_size)


def load_fonts():
    return {
        "script": load_font(FONT_SCRIPT_PATH, 44),
        "script_menor": load_font(FONT_SCRIPT_PATH, 36),
        "titulo": load_font("arialbd.ttf", 34),
        "titulo2": load_font("arialbd.ttf", 27),
        "bold": load_font("arialbd.ttf", 22),
        "bold_menor": load_font("arialbd.ttf", 18),
        "texto": load_font("arial.ttf", 21),
        "texto_menor": load_font("arial.ttf", 17),
        "mini": load_font("arial.ttf", 14),
    }



# =========================================================
# SKUs PRÉ-EMBALADOS: NÃO GERAR ETIQUETA DA LOJA
# Apenas marcar a etiqueta oficial da Shopee com produto + quantidade
# =========================================================

SKUS_PRE_EMBALADOS = {
    "CORNETA-BR-PAI",
    "KIT-TORC-BR09",
}

NOME_CURTO_PRE_EMBALADO = {
    "CORNETA-BR-PAI": "CORNETA RETRÁTIL BRASIL",
    "KIT-TORC-BR09": "KIT TORCEDOR BRASIL 11 ITENS",
}


def produto_curto_para_separacao(sku: str) -> str:
    sku = limpar_sku(sku)
    if sku in NOME_CURTO_PRE_EMBALADO:
        return NOME_CURTO_PRE_EMBALADO[sku]

    dados = SKU_MAP.get(sku)
    if dados:
        return str(dados[0]).replace("\n", " ")

    return sku or "PRODUTO NÃO IDENTIFICADO"


def marcar_etiqueta_shopee_pre_embalado(img: Image.Image, sku: str, qty=1) -> Image.Image:
    """
    Adiciona uma faixa no rodapé da etiqueta oficial da Shopee
    para identificar produtos que já ficam pré-embalados.

    Usado para:
    - CORNETA-BR-PAI
    - KIT-TORC-BR09
    """
    sku = limpar_sku(sku)
    produto = produto_curto_para_separacao(sku)
    qtd = parse_qtd(qty)

    etiqueta = ajustar_para_padrao_4x6(img).convert("RGB")
    draw = ImageDraw.Draw(etiqueta)

    # Faixa no rodapé, sem mexer no código de barras principal.
    y1, y2 = 1080, 1195
    draw.rectangle((35, y1, W - 35, y2), fill="white", outline="black", width=4)

    fonte_titulo = load_font("arialbd.ttf", 34)
    fonte_info = load_font("arialbd.ttf", 40)
    fonte_sku = load_font("arial.ttf", 18)

    draw.text((W // 2, y1 + 25), "ITEM PRÉ-EMBALADO", font=fonte_titulo, fill="black", anchor="mm")

    texto_produto = f"{produto}  |  QTD: {qtd}"
    fonte_produto = fit_font(draw, texto_produto, "arialbd.ttf", 40, W - 100, min_size=24)
    draw.text((W // 2, y1 + 68), texto_produto, font=fonte_produto, fill="black", anchor="mm")

    draw.text((W // 2, y1 + 100), f"SKU: {sku}", font=fonte_sku, fill="black", anchor="mm")

    return etiqueta


def pick_xlsx_file() -> str:
    root = tk.Tk()
    root.withdraw()
    return filedialog.askopenfilename(
        title="Selecione o Excel da Shopee, Mercado Livre ou TikTok Shop",
        filetypes=[("Excel files", "*.xlsx *.xls")],
        initialdir=BASE_PATH,
    )

# =========================================================
# LOGOS
# =========================================================

def load_logo(path: str, max_size: tuple[int, int]) -> Image.Image:
    if not os.path.exists(path):
        raise FileNotFoundError(f"Logo não encontrada: {path}")
    img = Image.open(path).convert("RGBA")
    img.thumbnail(max_size, Image.Resampling.LANCZOS)
    return img


def paste_center(canvas: Image.Image, img: Image.Image, center_x: int, top_y: int):
    x = int(center_x - img.width / 2)
    canvas.paste(img, (x, top_y), img)

# =========================================================
# QR / BARCODE
# =========================================================

def make_qr_img(url: str, size: int = 130) -> Image.Image:
    qr = qrcode.QRCode(version=None, error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=10, border=1)
    qr.add_data(url)
    qr.make(fit=True)
    img = qr.make_image(fill_color="black", back_color="white").convert("RGB")
    return img.resize((size, size), Image.Resampling.NEAREST)


def make_barcode_img(text: str, width: int = 420, height: int = 86) -> Image.Image:
    text = str(text).strip() or "SEM-CODIGO"
    code128 = barcode.get_barcode_class("code128")
    b = code128(text, writer=ImageWriter())
    mem = BytesIO()
    b.write(mem, options={
        "module_width": 0.2,
        "module_height": 12.0,
        "quiet_zone": 2.0,
        "font_size": 0,
        "write_text": False,
    })
    mem.seek(0)
    img = Image.open(mem).convert("RGB")
    return img.resize((width, height), Image.Resampling.LANCZOS)

# =========================================================
# LEITURA DA PLANILHA SHOPEE
# =========================================================

def achar_coluna(df: pd.DataFrame, candidatos: list[str]) -> str:
    mapa = {chave_coluna(c): c for c in df.columns}
    for cand in candidatos:
        key = chave_coluna(cand)
        if key in mapa:
            return mapa[key]
    return ""


def ler_excel_completo(xlsx_path, header=0, nrows=None):
    # Alguns exports TikTok declaram A1:A1 mesmo contendo dezenas de colunas.
    from openpyxl import load_workbook
    from itertools import islice
    workbook = load_workbook(xlsx_path, read_only=False, data_only=True)
    try:
        sheet = workbook.worksheets[0]
        rows = sheet.iter_rows(values_only=True)
        if header is None:
            return pd.DataFrame(list(islice(rows, nrows)) if nrows else list(rows))
        for _ in range(header):
            next(rows)
        columns = next(rows)
        values = list(islice(rows, nrows)) if nrows else list(rows)
        return pd.DataFrame(values, columns=columns).fillna("").astype(str)
    finally:
        workbook.close()


def detectar_marketplace_excel(xlsx_path: str) -> tuple[str, int]:
    """Retorna (marketplace, linha_do_cabecalho)."""
    previa = ler_excel_completo(xlsx_path, header=None, nrows=12)
    for linha in range(len(previa)):
        chaves = {chave_coluna(v) for v in previa.iloc[linha].dropna().tolist()}
        if {"orderid", "sellersku", "recipient", "packageid"}.issubset(chaves):
            return "tiktok", linha
        if "ndevenda" in chaves and "numeroderastreamento" in chaves:
            return "mercado_livre", linha
        if ("iddopedido" in chaves or "ndopedido" in chaves) and (
            "numerodereferenciasku" in chaves or "sellerSKU".lower() in chaves
        ):
            return "shopee", linha
    return "shopee", 0


def read_orders(xlsx_path: str, marketplace: str = "auto") -> pd.DataFrame:
    detectado, header_row = detectar_marketplace_excel(xlsx_path)
    if marketplace == "tiktok" or (marketplace == "auto" and detectado == "tiktok"):
        return read_orders_tiktok(xlsx_path, header_row)
    if marketplace == "auto":
        marketplace = detectado
    if marketplace == "mercado_livre" and detectado != "mercado_livre":
        raise Exception("O arquivo selecionado não parece ser o relatório de Vendas do Mercado Livre.")

    df = pd.read_excel(xlsx_path, engine="openpyxl", header=header_row)

    print("\n======================================================================")
    nome_marketplace = "Mercado Livre" if marketplace == "mercado_livre" else "Shopee"
    print(f"📥 Planilha {nome_marketplace} carregada com sucesso")
    print(f"📦 Total de linhas lidas: {len(df)}")
    print("======================================================================\n")

    print("📌 Colunas encontradas:")
    for c in df.columns:
        print(f"   - {c}")

    col_order = achar_coluna(df, ["ID do pedido", "N.º do pedido", "Nº do pedido", "Número do pedido", "Order ID", "N.º de venda"])
    if not col_order:
        col_order = "ID do pedido"
        df[col_order] = ""

    col_name = achar_coluna(df, ["Nome do destinatário", "Nome do Destinatário", "Destinatário", "Nome do comprador", "Comprador", "Dados pessoais ou da empresa", "Buyer Name"])
    col_sku = achar_coluna(df, ["Número de referência SKU", "Nº de referência do SKU principal", "Número de referência do SKU principal", "SKU", "Seller SKU"])
    col_qty = achar_coluna(df, ["Quantidade", "Quantity", "Qtd", "Unidades"])
    col_tracking = achar_coluna(df, ["Número de rastreamento", "Numero de rastreamento", "Código de rastreamento", "Codigo de rastreamento", "Tracking Number"])
    col_shipping_option = achar_coluna(df, ["Opção de envio", "Shipping Option", "Canal de envio"])
    col_fbs = achar_coluna(df, ["Pedido FBS", "FBS"])

    faltantes = []
    if not col_name:
        faltantes.append("Nome do destinatário")
    if not col_sku:
        faltantes.append("Número de referência SKU / Nº de referência do SKU principal")
    if not col_qty:
        faltantes.append("Quantidade")
    if faltantes:
        raise Exception(f"Colunas obrigatórias ausentes na planilha: {faltantes}")

    if col_shipping_option:
        envio_norm = df[col_shipping_option].fillna("").astype(str).str.strip().str.lower()
    else:
        envio_norm = pd.Series([""] * len(df), index=df.index)

    if col_fbs:
        fbs_norm = df[col_fbs].fillna("").astype(str).str.strip().str.lower()
    else:
        fbs_norm = pd.Series([""] * len(df), index=df.index)

    mask_full = envio_norm.eq("full") if marketplace == "shopee" else pd.Series([False] * len(df), index=df.index)
    mask_fbs = fbs_norm.eq("yes") if marketplace == "shopee" else pd.Series([False] * len(df), index=df.index)
    mask_excluir = mask_full | mask_fbs

    print("\n🔎 RESUMO DOS FILTROS")
    print(f"   - Opção de envio = Full: {int(mask_full.sum())}")
    print(f"   - Pedido FBS = Yes:      {int(mask_fbs.sum())}")
    print(f"   - Total excluído:        {int(mask_excluir.sum())}")

    if int(mask_excluir.sum()) > 0:
        print("\n🚫 PEDIDOS IGNORADOS (FULL / FBS):")
        for _, row in df[mask_excluir].iterrows():
            pedido = str(row.get(col_order, "")).strip()
            cliente = str(row.get(col_name, "")).strip()
            sku_info = str(row.get(col_sku, "")).strip()
            print(f"   - Pedido: {pedido} | Cliente: {cliente} | SKU: {sku_info}")
        print()

    df = df[~mask_excluir].copy()

    out = pd.DataFrame()
    out["order_id"] = df[col_order].fillna("").astype(str).str.strip()
    out["recipient"] = df[col_name].fillna("").astype(str).apply(nome_formatado)
    out["sku"] = df[col_sku].fillna("").astype(str).apply(limpar_sku)
    out["qty"] = df[col_qty].apply(parse_qtd)
    if col_tracking:
        out["tracking"] = df[col_tracking].fillna("").astype(str).str.strip()
    else:
        out["tracking"] = ""
    out = out[out["sku"] != ""].copy()

    print(f"\n✅ PEDIDOS QUE SEGUIRÃO PARA ETIQUETA: {len(out)}")
    print("======================================================================\n")
    return out.reset_index(drop=True)

# =========================================================
# RENDER DA ETIQUETA SHOPEE PREMIUM
# =========================================================

def render_label(logo_torres: Image.Image, logo_marketplace: Image.Image, fonts: dict,
                 recipient_full: str, sku: str, qty: int, order_id: str = "",
                 marketplace: str = "shopee") -> Image.Image:
    canvas = Image.new("RGB", (W, H), "white")
    draw = ImageDraw.Draw(canvas)

    # TOPO
    paste_center(canvas, logo_torres, 190, 22)
    paste_center(canvas, logo_marketplace, 610, 22)
    draw.line((400, 30, 400, 170), fill="black", width=2)

    nome = primeiro_nome(recipient_full)
    draw_centered_multiline(draw, (W // 2, 225), f"Olá, {nome}!\nChegou tudo certinho?", fonts["script"], spacing=5)
    draw.line((65, 320, 735, 320), fill="black", width=2)

    # Produto e código de barras
    produto, dica = SKU_MAP.get(
        sku,
        (f"Produto não mapeado\nSKU: {sku}", "Obrigado pela sua compra! Seu pedido foi separado com carinho pela nossa equipe.")
    )

    try:
        qty_int = int(qty)
    except Exception:
        qty_int = 1

    produto_titulo = f"{qty_int} {produto}" if qty_int > 1 else produto
    produto_titulo = produto_titulo.replace("\n", " ")

    fonte_produto = fit_font(draw, produto_titulo, "arialbd.ttf", 30, 700)
    draw.text((W // 2, 370), produto_titulo, font=fonte_produto, fill="black", anchor="mm")

    barcode_img = make_barcode_img(sku, width=420, height=86)
    canvas.paste(barcode_img, ((W - barcode_img.width) // 2, 415))
    draw.line((65, 525, 735, 525), fill="black", width=2)

    # Box Cliente / Produto / Quantidade
    box_y = 545
    box_h = 108
    draw.rounded_rectangle((50, box_y, 750, box_y + box_h), radius=10, outline="black", width=2)
    draw.line((210, box_y + 10, 210, box_y + box_h - 10), fill="black", width=1)
    draw.line((610, box_y + 10, 610, box_y + box_h - 10), fill="black", width=1)

    draw.text((130, box_y + 28), "Cliente", font=fonts["texto"], fill="black", anchor="mm")
    nome_box = nome if len(nome) <= 12 else nome[:12] + "..."
    draw.text((130, box_y + 72), nome_box, font=fonts["bold"], fill="black", anchor="mm")

    draw.text((410, box_y + 24), "Produto", font=fonts["texto"], fill="black", anchor="mm")
    produto_txt = "\n".join(wrap_text(produto, 33).split("\n")[:2])
    draw_centered_multiline(draw, (410, box_y + 70), produto_txt, fonts["bold_menor"], spacing=3)

    draw.text((680, box_y + 28), "Quantidade", font=fonts["texto"], fill="black", anchor="mm")
    draw.text((680, box_y + 72), str(qty_int), font=fonts["bold"], fill="black", anchor="mm")

    # Box Dica
    dica_y = 675
    dica_h = 125
    draw.rounded_rectangle((50, dica_y, 750, dica_y + dica_h), radius=10, outline="black", width=2)

    bronze = (120, 80, 35)
    draw.ellipse((80, dica_y + 34, 122, dica_y + 76), outline=bronze, width=3)
    draw.line((101, dica_y + 76, 101, dica_y + 95), fill=bronze, width=3)
    draw.line((90, dica_y + 95, 113, dica_y + 95), fill=bronze, width=3)
    draw.line((94, dica_y + 102, 109, dica_y + 102), fill=bronze, width=2)

    draw.text(
        (435, dica_y + 26),
        "Dica para melhores resultados:",
        font=fonts["titulo2"],
        fill="black",
        anchor="mm",
    )

    dica_formatada, fonte_dica_auto = formatar_dica_3_linhas(
        draw=draw,
        texto=dica,
        max_width_px=560,
        max_lines=3,
        font_name="arial.ttf",
        start_size=18,
        min_size=13
    )

    draw.multiline_text(
        (435, dica_y + 80),
        dica_formatada,
        font=fonte_dica_auto,
        fill="black",
        anchor="mm",
        align="center",
        spacing=4
    )

    # Box Avaliação
    aval_y = 820
    aval_h = 190
    draw.rounded_rectangle((50, aval_y, 750, aval_y + aval_h), radius=10, outline="black", width=2)

    icon_x = 95
    text_x = 170

    draw.text((icon_x, aval_y + 38), "☆", font=load_font("arial.ttf", 44), fill="black", anchor="mm")
    draw.text((text_x, aval_y + 25), "Gostou do produto?", font=fonts["bold"], fill="black", anchor="lm")
    draw.text((text_x, aval_y + 53), "Avalie com 5 estrelas e ajude nossa marca a crescer!", font=fonts["texto_menor"], fill="black", anchor="lm")

    bx, by = icon_x, aval_y + 96
    draw.ellipse((bx - 22, by - 15, bx + 22, by + 13), outline="black", width=2)
    draw.line((bx - 10, by + 10, bx - 20, by + 24), fill="black", width=2)
    draw.line((bx - 20, by + 24, bx - 2, by + 14), fill="black", width=2)
    draw.text((text_x, aval_y + 85), "Dúvidas ou problemas?", font=fonts["bold"], fill="black", anchor="lm")
    draw.text((text_x, aval_y + 113), "Fale com a gente no chat antes de avaliar.", font=fonts["texto_menor"], fill="black", anchor="lm")

    cx, cy = icon_x, aval_y + 153
    draw.rounded_rectangle((cx - 20, cy - 20, cx + 20, cy + 20), radius=6, outline="black", width=2)
    draw.line((cx - 10, cy, cx - 2, cy + 9), fill="black", width=3)
    draw.line((cx - 2, cy + 9, cx + 13, cy - 10), fill="black", width=3)
    draw.text((text_x, aval_y + 140), "Sua opinião faz diferença!", font=fonts["bold"], fill="black", anchor="lm")
    draw.text((text_x, aval_y + 168), "Seu feedback é muito importante para nós.", font=fonts["texto_menor"], fill="black", anchor="lm")

    if marketplace == "tiktok":
        draw.multiline_text((W // 2, 1095),
                            "Avalie sua compra no aplicativo TikTok\nShop > Pedidos > pedido recebido",
                            font=fonts["texto"], fill="black", anchor="mm", align="center", spacing=8)
        draw.text((W // 2, 1187), "MD E-comShop", font=fonts["bold_menor"], fill="black", anchor="mm")
        return canvas

    # QR da página de avaliações do marketplace selecionado
    qr_y = 1035
    qr_size = 130
    qr_url = QR_URL_MERCADO_LIVRE if marketplace == "mercado_livre" else QR_URL
    nome_marketplace = "Mercado Livre" if marketplace == "mercado_livre" else "Shopee"
    qr_img = make_qr_img(qr_url, size=qr_size)
    draw.rounded_rectangle((55, qr_y - 5, 55 + qr_size + 10, qr_y + qr_size + 5), radius=6, outline="black", width=2)
    canvas.paste(qr_img, (60, qr_y))
    draw.line((245, qr_y, 245, qr_y + qr_size), fill="black", width=2)

    draw.multiline_text(
        (295, qr_y + 65),
        f"Aponte a câmera do celular\npara avaliar sua compra\nno {nome_marketplace}.",
        font=fonts["texto"],
        fill="black",
        anchor="lm",
        spacing=6,
    )

    draw.line((60, 1187, 300, 1187), fill="black", width=2)
    draw.text((W // 2, 1187), "TORRES CONCEPT", font=fonts["bold_menor"], fill="black", anchor="mm")
    draw.line((500, 1187, 740, 1187), fill="black", width=2)

    return canvas

# =========================================================
# PDF
# =========================================================

def save_as_pdf(images, out_pdf: str):
    if not images:
        raise Exception("Nenhuma etiqueta para salvar.")
    imgs = [im.convert("RGB") for im in images]
    first, rest = imgs[0], imgs[1:]
    first.save(out_pdf, "PDF", resolution=203.0, save_all=True, append_images=rest)



def pick_zpl_files(nome_marketplace: str = "Shopee / Mercado Livre") -> list[str]:
    """
    Seleciona vários TXT/ZPL de uma vez.
    Se o Windows/VS Code não permitir seleção múltipla, use a opção de pasta no próximo passo.
    """
    root = tk.Tk()
    root.withdraw()
    arquivos = filedialog.askopenfilenames(
        title=f"Selecione TODOS os TXT/ZPL do {nome_marketplace} (segure CTRL)",
        filetypes=([("Etiquetas Shopee", "*.txt *.zpl *.pdf")] if nome_marketplace == "Shopee" else [("Arquivos ZPL/TXT", "*.txt *.zpl")]) + [("Todos os arquivos", "*.*")],
        initialdir=BASE_PATH,
    )
    root.destroy()
    return list(arquivos)


def pick_zpl_folder() -> str:
    """
    Alternativa mais segura: selecione uma pasta e o sistema pega todos os .txt/.zpl dela.
    """
    root = tk.Tk()
    root.withdraw()
    pasta = filedialog.askdirectory(
        title="OU selecione uma PASTA contendo todos os TXT/ZPL da Shopee",
        initialdir=BASE_PATH,
    )
    root.destroy()
    return pasta


def escolher_arquivos_zpl() -> list[str]:
    print("\n2) Selecione os TXT/ZPL oficiais da Shopee.")
    print("   Opção A: selecione vários arquivos segurando CTRL.")
    print("   Opção B: se não conseguir, cancele e escolha a pasta onde estão os TXT/ZPL.")

    zpl_paths = pick_zpl_files()

    if not zpl_paths:
        pasta = pick_zpl_folder()
        if pasta:
            zpl_paths = [
                os.path.join(pasta, f)
                for f in os.listdir(pasta)
                if f.lower().endswith((".txt", ".zpl"))
            ]

    # Ordenação natural: 1.txt, 2.txt, 10.txt
    def chave_natural(caminho):
        nome = os.path.basename(caminho).lower()
        return [int(t) if t.isdigit() else t for t in re.split(r"(\d+)", nome)]

    zpl_paths = sorted(list(dict.fromkeys(zpl_paths)), key=chave_natural)

    print("\n📄 Arquivos TXT/ZPL selecionados:")
    for i, arq in enumerate(zpl_paths, start=1):
        print(f"   {i:03d} - {os.path.basename(arq)}")

    return zpl_paths


def normalizar_id_pedido(valor: str) -> str:
    valor = "" if valor is None else str(valor)
    valor = valor.strip()
    if valor.lower() in ("nan", "none"):
        return ""
    return re.sub(r"[^A-Za-z0-9]", "", valor).upper()


def normalizar_rastreio(valor: str) -> str:
    valor = "" if valor is None else str(valor)
    valor = valor.strip()
    if valor.lower() in ("nan", "none"):
        return ""
    # Mercado Livre: Excel=MEL47962282461FMDOF01 e ZPL=47962282461.
    ml = re.search(r"MEL(\d{8,})", valor, flags=re.IGNORECASE)
    if ml:
        return ml.group(1)
    if re.fullmatch(r"\d{8,}", re.sub(r"\D", "", valor)) and not re.search(r"[A-Za-z]", valor):
        return re.sub(r"\D", "", valor)
    # Shopee: a planilha pode trazer um sufixo que não aparece no QR da etiqueta.
    # Mantemos tudo alfanumérico para comparar por prefixo.
    return re.sub(r"[^A-Za-z0-9]", "", valor).upper()


def extrair_rastreio_zpl_mercado_livre(bloco: str) -> str:
    """Extrai o shipment id, evitando confundir venda, NF e sort code."""
    padroes = [
        r"\^BC[^\^]*\^FD(?:>:)??(\d{8,})\^FS",
        r'"id"\s*:\s*"(\d{8,})"',
    ]
    for padrao in padroes:
        m = re.search(padrao, bloco, flags=re.IGNORECASE | re.DOTALL)
        if m:
            return normalizar_rastreio(m.group(1))
    return ""


def renderizar_zpl_labelary(bloco_zpl: str) -> Image.Image:
    """Renderiza uma etiqueta ZPL oficial em PNG 4x6 a 203 dpi."""
    url = "https://api.labelary.com/v1/printers/8dpmm/labels/4x6/0/"
    try:
        requisicao = urllib_request.Request(
            url,
            data=bloco_zpl.encode("utf-8"),
            headers={"Accept": "image/png", "Content-Type": "application/x-www-form-urlencoded"},
            method="POST",
        )
        with urllib_request.urlopen(requisicao, timeout=30) as resposta:
            conteudo = resposta.read()
    except Exception as e:
        raise RuntimeError(
            "Não foi possível converter o ZPL do Mercado Livre. "
            "Verifique a internet e se api.labelary.com está liberado. "
            f"Detalhe: {e}"
        ) from e
    return ajustar_para_padrao_4x6(Image.open(BytesIO(conteudo)).convert("RGB"))


def extrair_etiquetas_mercado_livre_zpl_multiplos(zpl_paths: list[str]) -> list[dict]:
    """Separa cada ^XA...^XZ, renderiza e indexa pelo shipment id."""
    etiquetas = []
    seq_global = 0
    for zpl_path in zpl_paths:
        print(f"\n📄 Lendo arquivo Mercado Livre: {os.path.basename(zpl_path)}")
        with open(zpl_path, "r", encoding="utf-8", errors="ignore") as f:
            zpl = f.read()
        blocos = re.findall(r"\^XA.*?\^XZ", zpl, flags=re.DOTALL | re.IGNORECASE)
        if not blocos:
            print("   ⚠️ Nenhum bloco ^XA...^XZ encontrado.")
            continue
        for i, bloco in enumerate(blocos, start=1):
            seq_global += 1
            rastreio = extrair_rastreio_zpl_mercado_livre(bloco)
            try:
                img = renderizar_zpl_labelary(bloco)
                etiquetas.append({
                    "image": img,
                    "tracking_norm": rastreio,
                    "arquivo": os.path.basename(zpl_path),
                    "sequencia": seq_global,
                    "codigos_detectados": rastreio,
                })
                print(f"   ✅ Etiqueta {i} renderizada | rastreio: {rastreio or 'NÃO IDENTIFICADO'}")
            except Exception as e:
                print(f"   ⚠️ Erro ao renderizar etiqueta {i}: {e}")
    return etiquetas


def decodificar_z64(dados_z64: str) -> bytes:
    dados_z64 = str(dados_z64).strip().replace("\n", "").replace("\r", "")
    return zlib.decompress(base64.b64decode(dados_z64))


def imagem_grf_para_pil(bytes_imagem: bytes, bytes_por_linha: int, total_bytes: int) -> Image.Image:
    altura = total_bytes // bytes_por_linha
    largura = bytes_por_linha * 8

    img = Image.new("1", (largura, altura), 1)
    pixels = img.load()

    for y in range(altura):
        inicio = y * bytes_por_linha
        linha = bytes_imagem[inicio:inicio + bytes_por_linha]

        for x_byte, byte in enumerate(linha):
            for bit in range(8):
                x = x_byte * 8 + bit
                pixels[x, y] = 0 if byte & (0x80 >> bit) else 1

    return img.convert("RGB")


def ajustar_faixa_jt(img: Image.Image) -> Image.Image:
    """Clareia os dois modelos J&T conhecidos, antes de redimensionar."""
    from PIL import ImageOps

    cinza = img.convert("L")
    largura, altura = cinza.size
    # O modelo original tem 816 x 1218 pixels. Aceita outras resoluções.
    if abs(largura / altura - 816 / 1218) > 0.015:
        return img
    sx, sy = largura / 816, altura / 1218
    caixa = (0, round(284 * sy), round(812 * sx), round(682 * sy))
    pixels = cinza.load()
    # Confere a faixa preta lateral contínua e seus limites.
    x = round(2 * sx)
    if any(pixels[x, y] > 80 for y in range(caixa[1], caixa[3])):
        return img
    if pixels[x, caixa[1] - 1] < 180 or pixels[x, caixa[3]] < 180:
        return img

    paineis = []
    for esquerda, topo, direita, base in [
        (96, 298, 337, 545),
        (357, 298, 798, 423),
        (357, 441, 798, 566),
    ]:
        # Localiza as bordas brancas dos painéis de QR e rota.
        px, py = round(esquerda * sx), round(topo * sy)
        if pixels[px, py] < 180:
            continue
        x0 = px
        while x0 > 0 and pixels[x0 - 1, py] > 180:
            x0 -= 1
        x1 = px
        while x1 < largura and pixels[x1, py] > 180:
            x1 += 1
        y1 = py
        while y1 < caixa[3] and pixels[px, y1] > 180:
            y1 += 1
        if x1 - x0 >= 200 * sx and y1 - py >= 100 * sy:
            paineis.append((x0, py, x1, y1))
    # Um painel isolado pode ser parte de outro layout.
    if paineis and len(paineis) != 3:
        return img
    resultado = img.convert("RGB")
    resultado.paste(ImageOps.invert(resultado.crop(caixa)), caixa)
    for painel in paineis:
        resultado.paste(img.crop(painel).convert("RGB"), painel)
    print("   J&T: faixa ajustada para fundo branco.")
    return resultado


def extrair_etiquetas_shopee_pdf(caminho: str) -> list[dict]:
    """Lê o PDF oficial e usa o mesmo vínculo por rastreio do fluxo ZPL."""
    try:
        import fitz
    except ImportError as exc:
        raise RuntimeError("Para ler PDF da Shopee, instale: pip install pymupdf") from exc
    etiquetas = []
    with fitz.open(caminho) as documento:
        for pagina in documento:
            imagens = pagina.get_image_info(xrefs=True)
            if len(imagens) == 1 and imagens[0]["xref"] and not pagina.get_text().strip():
                dados = documento.extract_image(imagens[0]["xref"])
                original = Image.open(BytesIO(dados["image"])).convert("RGB")
            else:
                pix = pagina.get_pixmap(matrix=fitz.Matrix(203 / 72, 203 / 72), alpha=False)
                original = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
            codigos = detectar_codigos_na_imagem(original)
            imagem = ajustar_para_padrao_4x6(ajustar_faixa_jt(original))
            etiquetas.append({
                "image": imagem,
                "tracking_norm": escolher_melhor_rastreio(codigos),
                "arquivo": os.path.basename(caminho),
                "sequencia": pagina.number + 1,
                "codigos_detectados": " | ".join(codigos),
            })
    return etiquetas


def ajustar_para_padrao_4x6(img: Image.Image, largura=W, altura=H) -> Image.Image:
    img = img.convert("RGB")

    if img.size == (largura, altura):
        return img

    canvas = Image.new("RGB", (largura, altura), "white")
    img_fit = img.copy()
    img_fit.thumbnail((largura, altura), Image.Resampling.LANCZOS)

    x = (largura - img_fit.width) // 2
    y = (altura - img_fit.height) // 2
    canvas.paste(img_fit, (x, y))
    return canvas


def detectar_codigos_na_imagem(img: Image.Image) -> list[str]:
    """
    Lê QR Codes da etiqueta oficial para descobrir o rastreio.
    A Shopee coloca o rastreio como QR/Code na etiqueta; isso permite casar com o Excel.
    """
    codigos = []

    # Opção 1: OpenCV, normalmente mais fácil de instalar no Windows.
    try:
        import cv2
        import numpy as np
        arr = np.array(img.convert("RGB"))
        detector = cv2.QRCodeDetector()
        ok, decoded_info, points, straight = detector.detectAndDecodeMulti(arr)
        if ok:
            for item in decoded_info:
                item = str(item).strip()
                if item:
                    codigos.append(item)
    except Exception:
        pass

    # Opção 2: pyzbar, quando disponível.
    try:
        from pyzbar.pyzbar import decode
        for obj in decode(img):
            try:
                item = obj.data.decode("utf-8", errors="ignore").strip()
            except Exception:
                item = str(obj.data).strip()
            if item:
                codigos.append(item)
    except Exception:
        pass

    # Remove duplicados preservando ordem.
    vistos = set()
    saida = []
    for c in codigos:
        c_norm = normalizar_rastreio(c)
        if c_norm and c_norm not in vistos:
            vistos.add(c_norm)
            saida.append(c_norm)

    return saida


def escolher_melhor_rastreio(codigos: list[str]) -> str:
    """
    Prioriza códigos de rastreio logístico, normalmente começam com BR.
    """
    brs = [c for c in codigos if c.startswith("BR") and len(c) >= 10]
    if brs:
        # Em geral o mais curto é o rastreio puro: BR264197973699E.
        return sorted(brs, key=len)[0]
    return codigos[0] if codigos else ""


def extrair_etiquetas_shopee_zpl_multiplos(zpl_paths: list[str]) -> list[dict]:
    """
    Lê N arquivos TXT/ZPL da Shopee e retorna etiquetas oficiais com rastreio detectado via QR.
    Cada item contém: image, tracking_norm, arquivo, sequencia, codigos_detectados.
    """
    padrao = re.compile(
        r"~DG[^,]+,(\d+),(\d+),:Z64:([A-Za-z0-9+/=\r\n]+):[A-Fa-f0-9]{4}",
        re.DOTALL
    )

    etiquetas = []
    seq_global = 0

    for zpl_path in zpl_paths:
        if zpl_path.lower().endswith(".pdf"):
            lote = extrair_etiquetas_shopee_pdf(zpl_path)
            for etiqueta in lote:
                seq_global += 1
                etiqueta["sequencia"] = seq_global
                etiquetas.append(etiqueta)
            continue

        print(f"\n📄 Lendo arquivo Shopee: {os.path.basename(zpl_path)}")

        with open(zpl_path, "r", encoding="utf-8", errors="ignore") as f:
            zpl = f.read()

        matches = list(padrao.finditer(zpl))

        if not matches:
            print("   ⚠️ Nenhuma imagem Z64 encontrada neste arquivo.")
            continue

        for i, match in enumerate(matches, start=1):
            seq_global += 1
            total_bytes = int(match.group(1))
            bytes_por_linha = int(match.group(2))
            dados_z64 = match.group(3)

            try:
                bytes_imagem = decodificar_z64(dados_z64)
                img = imagem_grf_para_pil(bytes_imagem, bytes_por_linha, total_bytes)
                img = ajustar_para_padrao_4x6(ajustar_faixa_jt(img))

                codigos = detectar_codigos_na_imagem(img)
                tracking_norm = escolher_melhor_rastreio(codigos)

                etiquetas.append({
                    "image": img,
                    "tracking_norm": tracking_norm,
                    "arquivo": os.path.basename(zpl_path),
                    "sequencia": seq_global,
                    "codigos_detectados": " | ".join(codigos),
                })

                if tracking_norm:
                    print(f"   ✅ Etiqueta {i} extraída | rastreio detectado: {tracking_norm}")
                else:
                    print(f"   ⚠️ Etiqueta {i} extraída | rastreio NÃO detectado; ficará para conferência")

            except Exception as e:
                print(f"   ⚠️ Erro ao extrair etiqueta {i}: {e}")

    return etiquetas


def montar_indice_por_rastreio(etiquetas_shopee: list[dict]) -> dict:
    indice = {}
    for etq in etiquetas_shopee:
        rastreio = etq.get("tracking_norm", "")
        if rastreio:
            indice.setdefault(rastreio, []).append(etq)
    return indice


def localizar_etiqueta_por_rastreio(tracking_excel: str, indice_rastreio: dict):
    """
    A planilha costuma ter rastreio maior que o QR da etiqueta.
    Exemplo:
    Excel:   BR2626694250454SPXLM14907342
    Etiqueta: BR2626694250454
    Então compara por prefixo nos dois sentidos.
    """
    tracking_excel = normalizar_rastreio(tracking_excel)
    if not tracking_excel:
        return None, ""

    # Match exato.
    if tracking_excel in indice_rastreio and indice_rastreio[tracking_excel]:
        return indice_rastreio[tracking_excel].pop(0), "rastreio_exato"

    # Match por prefixo.
    candidatos = []
    for rastreio_etq, lista in indice_rastreio.items():
        if not lista:
            continue
        if tracking_excel.startswith(rastreio_etq) or rastreio_etq.startswith(tracking_excel):
            candidatos.append(rastreio_etq)

    if candidatos:
        escolhido = sorted(candidatos, key=len, reverse=True)[0]
        return indice_rastreio[escolhido].pop(0), "rastreio_prefixo"

    return None, ""


def montar_pdf_por_pedido(orders: pd.DataFrame, personalizadas_por_pedido: dict, etiquetas_shopee: list[dict], out_pdf: str, log_csv: str, marketplace: str = "shopee"):
    """
    Monta o PDF na ordem do Excel.
    Para cada pedido:
      página 1: etiqueta personalizada
      página 2: etiqueta oficial Shopee correspondente pelo rastreio

    Se não conseguir achar a etiqueta por rastreio, NÃO mistura por sequência automaticamente.
    Ela entra no log como SEM_ETIQUETA_SHOPEE para evitar impressão errada.
    """
    paginas = []
    log = []
    indice_rastreio = montar_indice_por_rastreio(etiquetas_shopee)
    sequencias_usadas = set()
    chaves_shopee_usadas = set()
    pedidos_pre_embalados_ja_impressos = set()

    print("\n============================================================")
    print(" VALIDAÇÃO E MONTAGEM DO PDF POR RASTREIO")
    print("============================================================")
    nome_marketplace = "Mercado Livre" if marketplace == "mercado_livre" else "Shopee"
    print(f"✅ Vínculo principal: Número de rastreamento do Excel x rastreio da etiqueta {nome_marketplace}")
    print("✅ Isso evita misturar etiqueta personalizada de um cliente com etiqueta Shopee de outro.")

    for pos, row in orders.reset_index(drop=True).iterrows():
        order_id = str(row.get("order_id", "")).strip()
        order_norm = normalizar_id_pedido(order_id)
        cliente = str(row.get("recipient", "Cliente")).strip()
        tracking_excel = normalizar_rastreio(row.get("tracking", ""))
        sku = limpar_sku(row.get("sku", ""))
        qty = row.get("qty", 1)
        pre_embalado = sku in SKUS_PRE_EMBALADOS

        # Evita duplicar etiqueta de item pré-embalado quando a planilha vier com
        # mais de uma linha para o mesmo pedido/rastreio/SKU.
        chave_pre_embalado = (order_norm, tracking_excel, sku)
        if pre_embalado and chave_pre_embalado in pedidos_pre_embalados_ja_impressos:
            status = "DUPLICADO_PRE_EMBALADO_IGNORADO"
            origem = "duplicado_excel"
            etiqueta_oficial = None
            print(f"⚠️ Pedido {order_id} | SKU {sku} | Rastreio {tracking_excel} | pré-embalado já impresso. Ignorando duplicado.")
        else:
            personalizada = personalizadas_por_pedido.get(order_norm)
            if personalizada is not None and not pre_embalado:
                paginas.append(personalizada.convert("RGB"))

            etiqueta_oficial, origem = localizar_etiqueta_por_rastreio(tracking_excel, indice_rastreio)

            if etiqueta_oficial is not None:
                img_shopee = etiqueta_oficial["image"].convert("RGB")

                if pre_embalado:
                    img_shopee = marcar_etiqueta_shopee_pre_embalado(img_shopee, sku, qty)
                    pedidos_pre_embalados_ja_impressos.add(chave_pre_embalado)

                paginas.append(img_shopee)

                chave_etiqueta = (
                    etiqueta_oficial.get("arquivo", ""),
                    etiqueta_oficial.get("sequencia", ""),
                    etiqueta_oficial.get("tracking_norm", ""),
                )
                chaves_shopee_usadas.add(chave_etiqueta)
                sequencias_usadas.add(etiqueta_oficial.get("sequencia"))

                status = "OK_PRE_EMBALADO" if pre_embalado else "OK"
                print(f"✅ Pedido {order_id} | Cliente {cliente} | SKU {sku} | Qtd {qty} | Rastreio Excel {tracking_excel} | Etiqueta {etiqueta_oficial.get('tracking_norm')} | {origem}")
            else:
                status = "SEM_ETIQUETA_SHOPEE_PARA_O_RASTREIO"
                print(f"⚠️ Pedido {order_id} | Cliente {cliente} | Rastreio Excel {tracking_excel} | SEM etiqueta Shopee correspondente")

        log.append({
            "posicao_excel": pos + 1,
            "pedido_excel": order_id,
            "pedido_normalizado": order_norm,
            "cliente": cliente,
            "sku": sku,
            "quantidade": qty,
            "pre_embalado": "SIM" if pre_embalado else "NAO",
            "tracking_excel": tracking_excel,
            "status": status,
            "origem_vinculo": origem,
            "arquivo_zpl": etiqueta_oficial.get("arquivo", "") if etiqueta_oficial else "",
            "sequencia_zpl": etiqueta_oficial.get("sequencia", "") if etiqueta_oficial else "",
            "tracking_detectado_zpl": etiqueta_oficial.get("tracking_norm", "") if etiqueta_oficial else "",
            "codigos_detectados_zpl": etiqueta_oficial.get("codigos_detectados", "") if etiqueta_oficial else "",
        })

    sobras = []
    for etq in etiquetas_shopee:
        chave_etiqueta = (
            etq.get("arquivo", ""),
            etq.get("sequencia", ""),
            etq.get("tracking_norm", ""),
        )
        if chave_etiqueta not in chaves_shopee_usadas:
            sobras.append(etq)

    if sobras:
        print("\n⚠️ Etiquetas oficiais Shopee sobrando/não vinculadas. NÃO serão intercaladas no meio.")
        print("   Elas serão anexadas no final apenas para conferência, evitando bagunçar os pedidos.")
        for etq in sobras:
            paginas.append(etq["image"].convert("RGB"))
            print(f"   - Arquivo {etq.get('arquivo')} | Seq {etq.get('sequencia')} | Rastreio {etq.get('tracking_norm')}")
            log.append({
                "posicao_excel": "",
                "pedido_excel": "",
                "pedido_normalizado": "",
                "cliente": "",
                "tracking_excel": "",
                "status": "SOBRA_ETIQUETA_SHOPEE_NAO_VINCULADA",
                "origem_vinculo": "sobra",
                "arquivo_zpl": etq.get("arquivo", ""),
                "sequencia_zpl": etq.get("sequencia", ""),
                "tracking_detectado_zpl": etq.get("tracking_norm", ""),
                "codigos_detectados_zpl": etq.get("codigos_detectados", ""),
            })

    pd.DataFrame(log).to_csv(log_csv, index=False, encoding="utf-8-sig", sep=";")

    if not paginas:
        raise Exception("Nenhuma página encontrada para gerar o PDF.")

    paginas[0].save(
        out_pdf,
        "PDF",
        resolution=203.0,
        save_all=True,
        append_images=paginas[1:]
    )

# =========================================================
# MAIN
# =========================================================

def main():
    print("\n============================================================")
    print(" GERADOR DE ETIQUETAS TORRES CONCEPT + SHOPEE / MERCADO LIVRE")
    print("============================================================")
    print("\n1) Selecione o EXCEL da Shopee, Mercado Livre ou TikTok Shop.")
    xlsx_path = pick_xlsx_file()

    if not xlsx_path:
        print("Nenhum Excel selecionado. Cancelado.")
        sys.exit(0)

    if not os.path.exists(xlsx_path):
        print("Arquivo Excel não encontrado:", xlsx_path)
        sys.exit(1)

    marketplace, _ = detectar_marketplace_excel(xlsx_path)
    if marketplace == "tiktok":
        main_tiktok(xlsx_path)
        return
    nome_marketplace = "Mercado Livre" if marketplace == "mercado_livre" else "Shopee"
    print(f"\n✅ Marketplace detectado automaticamente: {nome_marketplace}")
    print(f"\n2) Agora selecione TODOS os arquivos de etiquetas oficiais do {nome_marketplace} (Shopee aceita PDF, TXT e ZPL).")
    print("   Pode selecionar 1, 2, 3 ou quantos arquivos precisar.")
    print("   Dica: segure CTRL para selecionar vários arquivos.")
    zpl_paths = pick_zpl_files(nome_marketplace)

    if not zpl_paths:
        print("Nenhum TXT/ZPL selecionado. Cancelado.")
        sys.exit(0)

    for zpl_path in zpl_paths:
        if not os.path.exists(zpl_path):
            print("Arquivo TXT/ZPL não encontrado:", zpl_path)
            sys.exit(1)

    fonts = load_fonts()
    logo_torres = load_logo(LOGO_TORRES_PATH, (265, 160))
    logo_marketplace_path = LOGO_MERCADO_LIVRE_PATH if marketplace == "mercado_livre" else LOGO_SHOPEE_PATH
    logo_marketplace = load_logo(logo_marketplace_path, (265, 160))

    orders = read_orders(xlsx_path, marketplace=marketplace)

    # Normaliza ID e rastreio para validação.
    orders["order_id_norm"] = orders["order_id"].apply(normalizar_id_pedido)
    orders["tracking_norm"] = orders["tracking"].apply(normalizar_rastreio)

    etiquetas_personalizadas_por_pedido = {}

    print("\n🏷️ Gerando etiquetas personalizadas...\n")

    for _, row in orders.iterrows():
        order_id = str(row.get("order_id", "")).strip()
        order_norm = normalizar_id_pedido(order_id)
        recipient = str(row.get("recipient", "Cliente")).strip()
        sku = limpar_sku(str(row.get("sku", "")))
        qty = row.get("qty", 1)

        if sku in SKUS_PRE_EMBALADOS:
            print(f"📦 Pré-embalado | Pedido: {order_id} | Cliente: {recipient} | SKU: {sku} | Qtd: {qty} | NÃO gera etiqueta personalizada")
            continue

        print(f"🏷️ Personalizada | Pedido: {order_id} | Cliente: {recipient} | SKU: {sku} | Qtd: {qty}")

        label = render_label(
            logo_torres=logo_torres,
            logo_marketplace=logo_marketplace,
            fonts=fonts,
            recipient_full=recipient,
            sku=sku,
            qty=qty,
            order_id=order_id,
            marketplace=marketplace,
        )

        if not order_norm:
            print(f"⚠️ Pedido sem número identificado no Excel para cliente: {recipient}")
        elif order_norm in etiquetas_personalizadas_por_pedido:
            print(f"⚠️ Pedido duplicado no Excel: {order_id}. Será mantida a última etiqueta personalizada.")

        etiquetas_personalizadas_por_pedido[order_norm] = label

    print(f"\n📦 Lendo etiquetas oficiais do {nome_marketplace}...")
    if marketplace == "mercado_livre":
        etiquetas_shopee = extrair_etiquetas_mercado_livre_zpl_multiplos(zpl_paths)
    else:
        etiquetas_shopee = extrair_etiquetas_shopee_zpl_multiplos(zpl_paths)

    print("\n============================================================")
    print(" RESUMO INICIAL")
    print("============================================================")
    print(f"✅ Pedidos no Excel/personalizadas: {len(orders)}")
    print(f"✅ Etiquetas oficiais {nome_marketplace} lidas: {len(etiquetas_shopee)}")
    print(f"✅ Arquivos TXT/ZPL selecionados:   {len(zpl_paths)}")

    if len(orders) != len(etiquetas_shopee):
        print("\n⚠️ ATENÇÃO:")
        print("A quantidade de pedidos no Excel e etiquetas oficiais Shopee está diferente.")
        print("O sistema vai montar o PDF mesmo assim, mas gerei um LOG CSV para conferência.")

    stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    out_pdf = os.path.join(BASE_PATH, f"ETIQUETAS_COMPLETAS_VALIDADAS_{stamp}.pdf")
    log_csv = os.path.join(BASE_PATH, f"LOG_VALIDACAO_ETIQUETAS_{stamp}.csv")

    montar_pdf_por_pedido(
        orders=orders,
        personalizadas_por_pedido=etiquetas_personalizadas_por_pedido,
        etiquetas_shopee=etiquetas_shopee,
        out_pdf=out_pdf,
        log_csv=log_csv,
        marketplace=marketplace,
    )

    print("\n✅ PDF final gerado com sucesso:")
    print(out_pdf)
    print("\n✅ Log de validação gerado:")
    print(log_csv)
    print("\nOrdem de impressão:")
    print(f"Pedido do Excel -> etiqueta personalizada -> etiqueta oficial {nome_marketplace} correspondente.")

    try:
        os.startfile(out_pdf)
    except Exception:
        pass



def read_orders_tiktok(xlsx_path, header_row=0):
    # dtype=str preserva IDs longos; o export pode ter dimensões XML incorretas.
    df = ler_excel_completo(xlsx_path, header=header_row)
    required = ["Order ID", "Seller SKU", "Quantity", "Recipient", "Zipcode", "Street Name", "Street Number"]
    missing = [c for c in required if c not in df.columns]
    if missing:
        raise ValueError(f"Colunas TikTok ausentes: {missing}")
    df = df[df["Order ID"].str.fullmatch(r"\d+", na=False)].copy()
    if df.empty:
        raise ValueError("Nenhum pedido TikTok válido na planilha.")
    if (df["Seller SKU"].str.strip() == "").any():
        raise ValueError("Há pedidos TikTok sem Seller SKU. Corrija antes de imprimir.")
    out = pd.DataFrame({
        "order_id": df["Order ID"].str.strip(),
        "recipient": df["Recipient"].apply(nome_formatado),
        "sku": df["Seller SKU"].apply(limpar_sku),
        "qty": df["Quantity"].apply(parse_qtd),
        "tracking": df.get("Tracking ID", pd.Series("", index=df.index)),
        "zipcode": df["Zipcode"], "street": df["Street Name"], "number": df["Street Number"],
    })
    print(f"✅ TikTok Shop / MD E-comShop: {len(out)} itens válidos (linha explicativa ignorada).")
    return out.reset_index(drop=True)


def extrair_etiquetas_tiktok_pdf(paths):
    try:
        import fitz
    except ImportError as exc:
        raise RuntimeError("Para ler etiquetas PDF do TikTok, instale: pip install pymupdf") from exc
    labels = []
    for path in paths:
        with fitz.open(path) as doc:
            for page in doc:
                text = page.get_text()
                if not text.strip():
                    raise ValueError(f"PDF sem texto na página {page.number + 1}: {path}. Exporte o PDF original do TikTok.")
                match = re.search(r"Pedido:\s*(\d+)", text)
                pix = page.get_pixmap(matrix=fitz.Matrix(203 / 72, 203 / 72), alpha=False)
                img = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
                labels.append({"text": text, "image": ajustar_para_padrao_4x6(img),
                               "arquivo": path, "pagina": page.number + 1,
                               "pedido_pdf": match.group(1) if match else ""})
    return labels


def vincular_tiktok(orders, labels):
    links, used = {}, set()
    for order_id, group in orders.groupby("order_id", sort=False):
        row = group.iloc[0]
        candidates = []
        for i, label in enumerate(labels):
            text = label["text"]
            tracking = normalizar_rastreio(row["tracking"])
            by_tracking = bool(tracking and tracking == label["pedido_pdf"])
            name = chave_coluna(row["recipient"])
            street = chave_coluna(row["street"])
            zipcode = re.sub(r"\D", "", str(row["zipcode"]))
            number = str(row["number"]).strip()
            by_address = (bool(name and street and zipcode and number)
                          and name in chave_coluna(text) and street in chave_coluna(text)
                          and zipcode in re.sub(r"\D", "", text)
                          and (street + chave_coluna(number)) in chave_coluna(text))
            if by_tracking or by_address:
                candidates.append(i)
        if len(candidates) != 1 or candidates[0] in used:
            raise ValueError(f"Pedido {order_id}: vínculo ausente ou ambíguo no PDF. Não foi gerado PDF para impressão. Confira destinatário, endereço e etiquetas.")
        links[order_id] = labels[candidates[0]]
        used.add(candidates[0])
    if len(used) != len(labels):
        raise ValueError("Há etiquetas PDF sem pedido correspondente na planilha. Selecione arquivos do mesmo lote.")
    return links


def main_tiktok(xlsx_path):
    orders = read_orders_tiktok(xlsx_path, detectar_marketplace_excel(xlsx_path)[1])
    root = tk.Tk(); root.withdraw()
    try:
        paths = list(filedialog.askopenfilenames(title="Selecione os PDFs oficiais do TikTok Shop", filetypes=[("Etiquetas PDF", "*.pdf")]))
    finally:
        root.destroy()
    if not paths:
        print("Nenhum PDF selecionado. Cancelado."); return
    labels = extrair_etiquetas_tiktok_pdf(paths)
    links = vincular_tiktok(orders, labels)  # Valida todo o lote antes de gerar.
    fonts = load_fonts()
    logo = load_logo(LOGO_MD_PATH, (265, 160))
    platform = Image.new("RGBA", (265, 160), "white")
    ImageDraw.Draw(platform).text((132, 80), "TikTok Shop", font=load_font("arialbd.ttf", 36), fill="black", anchor="mm")
    pages, log = [], []
    for order_id, group in orders.groupby("order_id", sort=False):
        for _, row in group.iterrows():
            pages.append(render_label(logo, platform, fonts, row["recipient"], row["sku"], row["qty"], order_id, marketplace="tiktok"))
        official = links[order_id]
        pages.append(official["image"])
        log.append({"pedido_excel": order_id, "pedido_pdf": official["pedido_pdf"], "pagina_pdf": official["pagina"], "arquivo_pdf": official["arquivo"], "status": "OK"})
    stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    out = os.path.join(BASE_PATH, f"ETIQUETAS_TIKTOK_MD_{stamp}.pdf")
    save_as_pdf(pages, out)
    pd.DataFrame(log).to_csv(os.path.join(BASE_PATH, f"LOG_TIKTOK_MD_{stamp}.csv"), index=False, sep=";", encoding="utf-8-sig")
    print(f"✅ {len(links)} pedidos validados. PDF: {out}")
    try:
        os.startfile(out)
    except (AttributeError, OSError):
        pass


if __name__ == "__main__":
    main()
