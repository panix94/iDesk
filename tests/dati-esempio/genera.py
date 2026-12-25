# ============================================================
# iDesk — Generatore di situazioni inventate (backup versione 2)
# ------------------------------------------------------------
# Crea un file JSON da importare con Impostazioni -> Importa backup:
# 8 clienti, 11 immobili, 12 preventivi, 9 lavori, 26 interventi,
# 9 foto disegnate, magazzino, spese/entrate, listino.
# Tutte le righe hanno is_sample = true (dati di esempio).
# Le date sono relative a oggi (interventi passati, di oggi e futuri).
# Non contiene i dati dell'attivita' (non sostituisce quelli dell'utente).
#
# Uso:  python tests/dati-esempio/genera.py uscita.json
# Serve Pillow (pip install pillow) solo per disegnare le foto.
#
# QUANDO CAMBIA LA STRUTTURA DEI DATI (docs/PIANO-FUNZIONI.md) questo
# file va aggiornato nello stesso passo, insieme al formato del backup.
# ============================================================
import base64, io, json, sys, random
from datetime import date, timedelta
from PIL import Image, ImageDraw, ImageFont

random.seed(7)
OGGI = date.today()
def d(delta): return (OGGI + timedelta(days=delta)).isoformat()
def ts(delta, h=9): return f"{d(delta)}T{h:02d}:00:00Z"

# ---------- foto finte (disegno + scritta) ----------
def font(size):
    for f in ["C:/Windows/Fonts/segoeui.ttf", "C:/Windows/Fonts/arial.ttf"]:
        try: return ImageFont.truetype(f, size)
        except OSError: pass
    return ImageFont.load_default()

def foto(titolo, fase, tono):
    w, h = 640, 480
    img = Image.new("RGB", (w, h), tono)
    dr = ImageDraw.Draw(img)
    # venature del legno
    for y in range(0, h, 7):
        c = tuple(max(0, min(255, v + random.randint(-14, 10))) for v in tono)
        dr.line([(0, y), (w, y + random.randint(-6, 6))], fill=c, width=3)
    # mobile stilizzato
    x0, y0 = 150, 110
    dr.rectangle([x0, y0, x0 + 340, y0 + 260], outline=(60, 45, 30), width=6)
    dr.line([x0 + 170, y0, x0 + 170, y0 + 260], fill=(60, 45, 30), width=4)
    if fase != "prima":
        dr.rectangle([x0 + 148, y0 + 120, x0 + 160, y0 + 150], fill=(60, 45, 30))
        dr.rectangle([x0 + 180, y0 + 120, x0 + 192, y0 + 150], fill=(60, 45, 30))
    dr.rectangle([0, h - 70, w, h], fill=(30, 26, 22))
    dr.text((20, h - 58), f"{fase.upper()} · {titolo}", fill=(245, 238, 228), font=font(26))
    dr.text((20, 18), "Foto di esempio iDesk", fill=(255, 255, 255), font=font(18))
    buf = io.BytesIO(); img.save(buf, "JPEG", quality=68)
    return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode()

def foto_lista(titolo, fasi, tono, giorno):
    return [{"data_url": foto(titolo, f, tono), "caption": f"{f.capitalize()}: {titolo}", "created_at": ts(giorno, 10)} for f in fasi]

# ---------- clienti ----------
clients = [
    dict(id="c1", name="Giulia Conti", phones=["+39 347 112 3344", "+39 02 4455 6677"], email="giulia.conti@esempio.it",
         address="Via Washington 18, 20146 Milano", notes="Due figli piccoli: lavorare dopo le 9. Il marito Paolo decide sui colori."),
    dict(id="c2", name="Bar Centrale snc", phones=["+39 039 223 1188"], email="barcentrale@esempio.it",
         address="Corso Garibaldi 45, 20900 Monza", notes="Referente: Sig. Bruno. Chiusura il lunedì: lavori solo quel giorno."),
    dict(id="c3", name="Studio Dentistico Ferri", phones=["+39 0341 36 52 10"], email="segreteria@studioferri.esempio.it",
         address="Via Manzoni 10, 23900 Lecco", notes="Fattura intestata a Ferri Andrea. Chiedere sempre della segretaria Laura."),
    dict(id="c4", name="Hotel Bellavista", phones=["+39 0344 32 001", "+39 335 700 8899"], email="manutenzione@bellavista.esempio.it",
         address="Via Lungolago 22, 22017 Menaggio", notes="Contatto manutenzione: Davide (secondo numero). Interventi solo tra ottobre e marzo."),
    dict(id="c5", name="Marco Galli", phones=["+39 348 902 1122"], email="",
         address="Via Dante 3, 24122 Bergamo", notes="Paga in due rate. Saldo ancora da ricevere."),
    dict(id="c6", name="Elena Russo", phones=["+39 333 765 4321"], email="elena.russo@esempio.it",
         address="Viale Monza 120, 20127 Milano", notes="Ha anche un bilocale in affitto da sistemare tra un inquilino e l'altro."),
    dict(id="c7", name="Condominio Le Querce", phones=["+39 02 8899 1100"], email="studio.rinaldi@esempio.it",
         address="Via dei Pini 7, 20900 Monza", notes="Amministratore: Studio Rinaldi. Ogni lavoro va approvato in assemblea."),
    dict(id="c8", name="Panificio Mariani", phones=["+39 039 601 2233"], email="",
         address="Piazza Roma 2, 20862 Arcore", notes="Apre alle 6: si può lavorare solo dalle 14 alle 18."),
]
for i, c in enumerate(clients):
    c["phone"] = c["phones"][0]
    c["created_at"] = ts(-80 + i * 3)

# ---------- immobili ----------
apartments = [
    dict(id="a1", client_id="c1", label="Casa", floor="3", unit="7", address="Via Washington 18", city="Milano", postal_code="20146", notes="Citofono Conti-Riva. Ascensore stretto: pannelli max 2,40 m."),
    dict(id="a2", contact_name="Sig. Tosi", contact_phone="333 000 0002", client_id="c1", label="Casa al lago", address="Via Lungolago 4", city="Menaggio", postal_code="22017", notes="Chiavi dal vicino, Sig. Tosi."),
    dict(id="a3", kind="negozio", client_id="c2", label="Locale bar", address="Corso Garibaldi 45", city="Monza", postal_code="20900", notes="Carico/scarico dal retro, Via Carlo Alberto."),
    dict(id="a4", kind="ufficio", client_id="c3", label="Studio", floor="1", address="Via Manzoni 10", city="Lecco", postal_code="23900", notes="Parcheggio riservato pazienti: chiedere il permesso."),
    dict(id="a5", kind="struttura", client_id="c4", label="Corpo principale (32 camere)", address="Via Lungolago 22", city="Menaggio", postal_code="22017", notes="Montacarichi sul retro."),
    dict(id="a6", kind="struttura", client_id="c4", label="Dependance Villa Glicine", address="Via Lungolago 24", city="Menaggio", postal_code="22017", notes="8 camere, piano terra e primo."),
    dict(id="a7", client_id="c5", label="Appartamento", address="Via Dante 3", city="Bergamo", postal_code="24122", notes="ZTL: permesso da chiedere al cliente."),
    dict(id="a8", client_id="c6", label="Casa", address="Viale Monza 120", city="Milano", postal_code="20127", notes=""),
    dict(id="a9", client_id="c6", label="Bilocale in affitto", address="Via Padova 61", city="Milano", postal_code="20127", notes="Inquilino nuovo dal 1° febbraio."),
    dict(id="a10", kind="altro", client_id="c7", label="Parti comuni (portone e androne)", address="Via dei Pini 7", city="Monza", postal_code="20900", notes="Portineria aperta 8-12."),
    dict(id="a11", kind="negozio", client_id="c8", label="Negozio e laboratorio", address="Piazza Roma 2", city="Arcore", postal_code="20862", notes="Il laboratorio è sul retro, pavimento in pendenza."),
]
for i, a in enumerate(apartments):
    a.update(lat=None, lng=None, verified=False, source="", created_at=ts(-78 + i * 3))

# ---------- preventivi ----------
def L(desc, qty, price, vat=22): return dict(description=desc, qty=qty, price=price, vat=vat)
def tot(lines):
    sub = round(sum(round(l["qty"] * l["price"], 2) for l in lines), 2)
    iva = round(sum(round(l["qty"] * l["price"] * l["vat"] / 100, 2) for l in lines), 2)
    return sub, iva, round(sub + iva, 2)

quotes_def = [
    ("q1", "c1", "a1", "2026/101", -40, "Accettato", [L("Cucina su misura in rovere naturale, basi e pensili (6,20 m lineari)", 1, 7800, 10), L("Top in quarzo bianco con alzatina", 1, 1650, 10), L("Montaggio e posa elettrodomestici", 1, 950, 10), L("Smontaggio e smaltimento cucina esistente", 1, 380, 10)],
        [dict(date=d(-35), amount=3500, method="Bonifico", notes="Acconto 30%")], "Consegna entro metà dicembre. Prezzi con IVA agevolata 10% (ristrutturazione)."),
    ("q2", "c1", "a2", "2026/108", -12, "Inviato", [L("Cabina armadio angolare in nobilitato olmo", 1, 2900), L("Ante scorrevoli con specchio", 2, 420), L("Illuminazione LED interna", 1, 180)], [], "Validità 30 giorni."),
    ("q3", "c2", "a3", "2026/098", -55, "Accettato", [L("Bancone bar 4,5 m con fronte in listelli di noce", 1, 6200), L("Retrobanco con mensole in vetro e luci", 1, 2800), L("Smontaggio bancone esistente", 1, 450)],
        [dict(date=d(-50), amount=4000, method="Bonifico", notes="Acconto"), dict(date=d(-10), amount=2000, method="Assegno", notes="Secondo acconto")], "Lavori il lunedì (giorno di chiusura)."),
    ("q4", "c2", "a3", "2026/090", -70, "Accettato", [L("Riparazione e rinforzo sgabelli", 12, 35), L("Riverniciatura gambe", 12, 18)],
        [dict(date=d(-60), amount=775.92, method="Contanti", notes="Saldo")], ""),
    ("q5", "c3", "a4", "2026/110", -2, "Bozza", [L("Panca sala d'attesa con contenitori", 2, 980), L("Parete attrezzata con riviste e TV", 1, 1750), L("Bancone reception curvo", 1, 3400)], [], "Da rivedere con il dottore la finitura del bancone."),
    ("q6", "c4", "a5", "2026/095", -60, "Accettato", [L("Manutenzione porte camere: registrazione, cerniere, guarnizioni", 32, 65), L("Sostituzione maniglie (fornite dall'hotel)", 32, 15)],
        [dict(date=d(-30), amount=1500, method="Bonifico", notes="Primo SAL")], "Si lavora a blocchi di 8 camere."),
    ("q7", "c4", "a6", "2026/104", -25, "Accettato", [L("Testiere letto imbottite su misura", 8, 540), L("Comodini sospesi in rovere", 16, 190)], [], "Inizio a gennaio, a hotel chiuso."),
    ("q8", "c5", "a7", "2026/087", -75, "Accettato", [L("Libreria a muro in multistrato di betulla laccato (3,6 x 2,7 m)", 1, 4300), L("Scala scorrevole su binario", 1, 690)],
        [dict(date=d(-70), amount=3000, method="Bonifico", notes="Prima rata")], "Saldo alla consegna."),
    ("q9", "c6", "a9", "2026/106", -18, "Accettato", [L("Riparazione ante cucina e sostituzione 4 cassetti", 1, 520), L("Armadio a muro camera: nuove ante", 1, 860)],
        [dict(date=d(-3), amount=1683.6, method="Bonifico", notes="Saldo")], "Da finire prima del 31 gennaio."),
    ("q10", "c7", "a10", "2026/093", -50, "Rifiutato", [L("Restauro portone d'ingresso in legno massello", 1, 3800), L("Verniciatura protettiva esterna", 1, 650)], [], "Assemblea ha scelto un portone nuovo in alluminio."),
    ("q11", "c8", "a11", "2026/109", -3, "Inviato", [L("Scaffalature laboratorio in faggio, resistenti all'umidità", 6, 340), L("Bancone vendita con vetrina per pane", 1, 2600)], [], "Possibile inizio a fine gennaio."),
    ("q12", "c6", "a8", "2026/111", -1, "Bozza", [L("Scarpiera ingresso su misura", 1, 640)], [], ""),
]
quotes = []
for (qid, cid, aid, num, day, status, lines, pays, notes) in quotes_def:
    sub, iva, total = tot(lines)
    quotes.append(dict(id=qid, client_id=cid, apartment_id=aid, number=num, date=d(day), status=status,
                       lines=lines, subtotal=sub, vat_total=iva, total=total, payments=pays, notes=notes, created_at=ts(day)))

# ---------- lavori ----------
jobs = [
    dict(id="j1", client_id="c1", apartment_id="a1", quote_id="q1", title="Cucina su misura in rovere", status="In corso",
         notes="Basi montate. Pensili e top da completare. Elettricista del cliente il 19/12.",
         photos=foto_lista("Cucina Conti", ["prima", "durante"], (196, 160, 112), -20), work_date=d(0), created_at=ts(-38)),
    dict(id="j2", client_id="c2", apartment_id="a3", quote_id="q3", title="Bancone bar nuovo", status="In corso",
         notes="Fronte in noce pronto in laboratorio. Retrobanco da montare il prossimo lunedì.",
         photos=foto_lista("Bancone Bar Centrale", ["prima", "durante", "durante"], (150, 104, 70), -14), work_date=d(5), created_at=ts(-52)),
    dict(id="j3", client_id="c2", apartment_id="a3", quote_id="q4", title="Riparazione 12 sgabelli", status="Completato",
         notes="Consegnati e pagati.", photos=foto_lista("Sgabelli", ["dopo"], (120, 86, 60), -58), created_at=ts(-68)),
    dict(id="j4", client_id="c4", apartment_id="a5", quote_id="q6", title="Manutenzione porte 32 camere", status="In corso",
         notes="Fatte camere 101-116. Mancano 201-216.", photos=[], work_date=d(1), created_at=ts(-58)),
    dict(id="j5", client_id="c4", apartment_id="a6", quote_id="q7", title="Testiere e comodini Dependance", status="Da iniziare",
         notes="Tessuto scelto: velluto salvia. Ordine tessuto da fare entro il 20/12.", photos=[], work_date=d(22), created_at=ts(-24)),
    dict(id="j6", client_id="c5", apartment_id="a7", quote_id="q8", title="Libreria a muro con scala", status="Completato",
         notes="Consegnata. Saldo 2.988 € da incassare: sollecitare.",
         photos=foto_lista("Libreria Galli", ["prima", "dopo"], (225, 205, 170), -30), created_at=ts(-72)),
    dict(id="j7", client_id="c6", apartment_id="a9", quote_id="q9", title="Sistemazione cucina e armadio bilocale", status="Completato",
         notes="Tutto fatto, pagato con bonifico.", photos=foto_lista("Bilocale Russo", ["dopo"], (205, 180, 140), -5), created_at=ts(-16)),
    dict(id="j8", client_id="c3", apartment_id="a4", quote_id=None, title="Sopralluogo arredo sala d'attesa", status="Da iniziare",
         notes="Rilievo misure fatto. Preventivo in bozza da mandare.", photos=[], created_at=ts(-6)),
    dict(id="j9", client_id="c1", apartment_id="a1", quote_id=None, title="Regolazione ante armadio camera (garanzia)", status="Da iniziare",
         notes="Intervento in garanzia, nessun costo.", photos=[], created_at=ts(-2)),
]
for j in jobs:
    j["updated_at"] = j["created_at"]

# ---------- interventi ----------
I = []
def iv(job, title, day, time, status, notes=""):
    minuti = int(time[:2]) * 60 + int(time[3:5]) + (210 if title.split(" ")[0] in ("Montaggio", "Smontaggio", "Camere", "Posa") else 90)
    fine = f"{minuti // 60:02d}:{minuti % 60:02d}"
    I.append(dict(id=f"i{len(I)+1}", job_id=job, title=title, date=d(day), start_time=time, end_time=fine, status=status, notes=notes, created_at=ts(day - 3)))
iv("j1", "Rilievo misure e foto", -38, "09:30", "Completato", "Misure confermate dal cliente.")
iv("j1", "Smontaggio vecchia cucina", -6, "08:30", "Completato")
iv("j1", "Montaggio basi", -1, "08:30", "Completato", "Tutte le basi a livello.")
iv("j1", "Montaggio pensili e cappa", 0, "09:00", "In corso", "Portare la staffa lunga per la cappa.")
iv("j1", "Posa top in quarzo (con marmista)", 2, "14:00", "Programmato", "Il marmista arriva alle 14:30.")
iv("j1", "Collaudo e consegna", 6, "10:00", "Programmato")
iv("j2", "Smontaggio bancone esistente", -15, "07:30", "Completato")
iv("j2", "Montaggio struttura bancone", -8, "07:30", "Completato")
iv("j2", "Montaggio retrobanco e luci", 5, "07:30", "Programmato", "Lunedì: bar chiuso.")
iv("j2", "Rifiniture e consegna", 12, "07:30", "Programmato")
iv("j3", "Ritiro sgabelli", -66, "15:00", "Completato")
iv("j3", "Consegna sgabelli", -60, "15:00", "Completato")
iv("j4", "Camere 101-108", -20, "09:00", "Completato")
iv("j4", "Camere 109-116", -13, "09:00", "Completato")
iv("j4", "Camere 201-208", 1, "09:00", "Programmato", "Chiedere a Davide le chiavi passpartout.")
iv("j4", "Camere 209-216", 8, "09:00", "Programmato")
iv("j4", "Camere 301-316", 0, "14:30", "Annullato", "Rinviato: hotel pieno per evento.")
iv("j5", "Prova testiera campione", 21, "10:00", "Programmato")
iv("j5", "Montaggio testiere e comodini", 27, "08:30", "Programmato")
iv("j6", "Montaggio libreria", -35, "08:00", "Completato")
iv("j6", "Montaggio scala e consegna", -30, "09:00", "Completato")
iv("j7", "Sostituzione cassetti e ante", -7, "14:00", "Completato")
iv("j8", "Sopralluogo e misure", -6, "18:30", "Completato", "Dopo l'orario dello studio.")
iv("j8", "Presentazione proposta al dottore", 3, "13:00", "Programmato")
iv("j9", "Regolazione ante", 0, "17:30", "Programmato", "Passare dopo il montaggio pensili.")
iv("j9", "Controllo dopo una settimana", -9, "17:00", "Programmato", "Dimenticato: da riprogrammare.")

# ---------- magazzino ----------
materials = [
    dict(id="m1", name="Pannelli multistrato betulla 18 mm", unit="pz", unit_cost=58, supplier="Legnami Brianza", reorder_level=6, notes="2500 x 1250 mm"),
    dict(id="m2", name="Viti truciolare 4x40", unit="conf", unit_cost=7.5, supplier="Ferramenta Colombo", reorder_level=5, notes="Confezione da 500"),
    dict(id="m3", name="Cerniere a scatto 110°", unit="pz", unit_cost=3.2, supplier="Ferramenta Colombo", reorder_level=40, notes=""),
    dict(id="m4", name="Guide cassetti estrazione totale 50 cm", unit="paio", unit_cost=21, supplier="Ferramenta Colombo", reorder_level=8, notes=""),
    dict(id="m5", name="Colla vinilica D3", unit="kg", unit_cost=9.8, supplier="Legnami Brianza", reorder_level=3, notes=""),
    dict(id="m6", name="Bordo ABS rovere 22 mm", unit="m", unit_cost=0.9, supplier="Legnami Brianza", reorder_level=50, notes="Rotolo da 100 m"),
    dict(id="m7", name="Vernice all'acqua trasparente opaca", unit="l", unit_cost=24, supplier="Colorificio Sala", reorder_level=4, notes=""),
    dict(id="m8", name="Guarnizioni porte (rotolo)", unit="m", unit_cost=1.6, supplier="Ferramenta Colombo", reorder_level=30, notes="Per hotel"),
]
movements = [
    dict(material_id="m1", job_id=None, kind="acquisto", quantity=20, unit_cost=58, date=d(-45), supplier="Legnami Brianza", notes="Scorta"),
    dict(material_id="m1", job_id="j6", kind="uso", quantity=9, unit_cost=58, date=d(-36), supplier="", notes="Libreria Galli"),
    dict(material_id="m1", job_id="j1", kind="uso", quantity=8, unit_cost=58, date=d(-2), supplier="", notes="Fianchi cucina"),
    dict(material_id="m2", job_id=None, kind="acquisto", quantity=10, unit_cost=7.5, date=d(-45), supplier="Ferramenta Colombo", notes=""),
    dict(material_id="m2", job_id="j1", kind="uso", quantity=3, unit_cost=7.5, date=d(-1), supplier="", notes=""),
    dict(material_id="m3", job_id=None, kind="acquisto", quantity=100, unit_cost=3.2, date=d(-45), supplier="Ferramenta Colombo", notes=""),
    dict(material_id="m3", job_id="j1", kind="uso", quantity=38, unit_cost=3.2, date=d(-1), supplier="", notes=""),
    dict(material_id="m3", job_id="j7", kind="uso", quantity=8, unit_cost=3.2, date=d(-7), supplier="", notes=""),
    dict(material_id="m4", job_id=None, kind="acquisto", quantity=12, unit_cost=21, date=d(-20), supplier="Ferramenta Colombo", notes=""),
    dict(material_id="m4", job_id="j7", kind="uso", quantity=4, unit_cost=21, date=d(-7), supplier="", notes=""),
    dict(material_id="m4", job_id="j1", kind="uso", quantity=6, unit_cost=21, date=d(-1), supplier="", notes=""),
    dict(material_id="m5", job_id=None, kind="acquisto", quantity=5, unit_cost=9.8, date=d(-30), supplier="Legnami Brianza", notes=""),
    dict(material_id="m6", job_id=None, kind="acquisto", quantity=100, unit_cost=0.9, date=d(-30), supplier="Legnami Brianza", notes=""),
    dict(material_id="m6", job_id="j1", kind="uso", quantity=42, unit_cost=0.9, date=d(-2), supplier="", notes=""),
    dict(material_id="m7", job_id=None, kind="acquisto", quantity=4, unit_cost=24, date=d(-50), supplier="Colorificio Sala", notes=""),
    dict(material_id="m7", job_id="j3", kind="uso", quantity=2, unit_cost=24, date=d(-62), supplier="", notes="Sgabelli"),
    dict(material_id="m8", job_id=None, kind="acquisto", quantity=200, unit_cost=1.6, date=d(-22), supplier="Ferramenta Colombo", notes=""),
    dict(material_id="m8", job_id="j4", kind="uso", quantity=176, unit_cost=1.6, date=d(-13), supplier="", notes="Camere 101-116"),
]
# giacenze coerenti con i movimenti (la 5 e la 8 finiscono sotto scorta apposta)
for m in materials:
    q = 0
    for mv in movements:
        if mv["material_id"] != m["id"]: continue
        q += mv["quantity"] if mv["kind"] == "acquisto" else -mv["quantity"]
    m["quantity"] = q
    m["created_at"] = ts(-46)
for k, mv in enumerate(movements):
    mv["id"] = f"mv{k+1}"; mv["created_at"] = f"{mv['date']}T12:00:00Z"

# ---------- soldi (entrate/spese manuali) ----------
entries = [
    dict(kind="spesa", amount=1240.00, date=d(-28), category="Materiali", description="Listelli di noce per fronte bancone", contact_name="Legnami Brianza", method="Bonifico", job_id="j2"),
    dict(kind="spesa", amount=380.00, date=d(-9), category="Materiali", description="Vetri temperati retrobanco", contact_name="Vetreria Monzese", method="Bonifico", job_id="j2"),
    dict(kind="spesa", amount=1310.00, date=d(-21), category="Materiali", description="Ante e frontali cucina laccati", contact_name="Laccatura Brianza", method="Bonifico", job_id="j1"),
    dict(kind="spesa", amount=86.50, date=d(-1), category="Materiali", description="Maniglie in ottone (12 pz)", contact_name="Ferramenta Colombo", method="Carta", job_id="j1"),
    dict(kind="spesa", amount=640.00, date=d(-8), category="Materiali", description="Tessuto velluto salvia (anticipo)", contact_name="Tessuti Como", method="Bonifico", job_id="j5"),
    dict(kind="spesa", amount=210.00, date=d(-31), category="Subappalti", description="Trasporto libreria con furgone grande", contact_name="Trasporti Rota", method="Contanti", job_id="j6"),
    dict(kind="spesa", amount=95.40, date=d(-4), category="Carburante", description="Gasolio furgone", contact_name="", method="Carta", job_id=None),
    dict(kind="spesa", amount=88.20, date=d(-18), category="Carburante", description="Gasolio furgone", contact_name="", method="Carta", job_id=None),
    dict(kind="spesa", amount=349.00, date=d(-26), category="Attrezzatura", description="Lama nuova per sega circolare", contact_name="Utensileria Fumagalli", method="Carta", job_id=None),
    dict(kind="spesa", amount=180.00, date=d(-15), category="Varie", description="Commercialista (rata dicembre)", contact_name="Studio Brambilla", method="Bonifico", job_id=None),
    dict(kind="spesa", amount=42.00, date=d(-11), category="Varie", description="Parcheggio e ZTL Bergamo", contact_name="", method="Contanti", job_id="j6"),
    dict(kind="entrata", amount=150.00, date=d(-12), category="Varie", description="Piccola riparazione sedia (vicina di casa)", contact_name="Sig.ra Pozzi", method="Contanti", job_id=None),
    dict(kind="entrata", amount=320.00, date=d(-40), category="Varie", description="Vendita avanzi di legno massello", contact_name="Hobby Legno", method="Contanti", job_id=None),
]
for k, e in enumerate(entries):
    e.update(id=f"e{k+1}", quote_id=None, notes="", created_at=f"{e['date']}T18:00:00Z")

# ---------- listino ----------
priceItems = [
    dict(description="Ora di lavoro in cantiere", price=42, vat=22, notes=""),
    dict(description="Uscita e sopralluogo (entro 20 km)", price=45, vat=22, notes="Gratis se il lavoro viene confermato"),
    dict(description="Montaggio mobile componibile (a modulo)", price=55, vat=22, notes=""),
    dict(description="Registrazione ante e cassetti (a mobile)", price=35, vat=22, notes=""),
    dict(description="Sostituzione cerniera", price=12, vat=22, notes="Materiale incluso"),
    dict(description="Mensola su misura in rovere (al metro)", price=95, vat=22, notes=""),
    dict(description="Smaltimento mobili vecchi (a viaggio)", price=120, vat=22, notes=""),
    dict(description="Verniciatura all'acqua (al m²)", price=28, vat=22, notes=""),
]
for k, p in enumerate(priceItems): p.update(id=f"p{k+1}")

# Tutte le righe sono di esempio: l'app le elimina senza toccare quelle vere.
for collezione in (clients, apartments, quotes, jobs, I, entries, materials, movements, priceItems):
    for riga in collezione:
        riga["is_sample"] = True

backup = dict(app="iDesk", version=2, exported_at=f"{d(0)}T12:00:00Z",
              clients=clients, apartments=apartments, quotes=quotes, jobs=jobs, interventions=I,
              entries=entries, materials=materials, materialMovements=movements, priceItems=priceItems)
with open(sys.argv[1], "w", encoding="utf-8") as f:
    json.dump(backup, f, ensure_ascii=False, indent=1)
print({k: len(v) for k, v in backup.items() if isinstance(v, list)})
