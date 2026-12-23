import { jest } from "@jest/globals";
import {
    parseAnagrafico, parseArgomenti, parseAssenze, parseCompiti, parseCurriculum, parseDocumenti,
    parseLibri, parseNote, parseOrario, parsePermessi, parseTimeline, parseVerifiche, parseVoti,
} from "@/web/parsing";
import parseComunicazioni from "@/web/parsing/parseComunicazioni.js";
import parsePagella from "@/web/parsing/parsePagella.js";
import parsePagoscuola from "@/web/parsing/parsePagoscuola.js";

// Tutti i dati sono inventati; l'HTML ha la struttura delle pagine del portale
const celle = (...testi) => testi.map((t) => `<td>${t}</td>`).join("");
const tabella = (id, ...righe) =>
    `<table id="${id}" class="table"><tbody>${righe.map((r) => `<tr>${r}</tr>`).join("")}</tbody></table>`;

describe("voti", () => {
    const voto = (extra) => ({
        id: "1", materia: "ITALIANO E L&#39;ARTE", tipo: "Orale", voto: "<span class='label'>7,5</span>", giorno: "10/01/2026",
        commento: "bene &amp; chiaro", docente: "Prova", comandi: "<small>Tutore<br>11/01/2026 10:00:00</small>", ...extra,
    });
    test("testo, valore, periodo e presa visione", () => {
        const [v] = parseVoti({ "PRIMO QUADRIMESTRE": { data: [voto()] } });
        expect(v).toMatchObject({
            quadrimestre: "PRIMO QUADRIMESTRE", materia: "ITALIANO E L'ARTE", voto: "7,5", valore: 7.5, faMedia: null,
            commento: "bene & chiaro", info: { professore: "Prova", vistoDa: "Tutore", vistoIl: "11/01/2026 10:00:00" },
        });
    });
    test("voto vuoto e non visto, più periodi", () => {
        const voti = parseVoti({ Q1: { data: [voto({ voto: "<span></span>", comandi: "" })] }, Q2: { data: [voto({ id: "2" })] } });
        expect(voti[0]).toMatchObject({ voto: null, valore: null, info: { vistoDa: null, vistoIl: null } });
        expect(voti.map((v) => v.quadrimestre)).toEqual(["Q1", "Q2"]);
    });
});

test("assenze: giustificate e no, in ordine di data", () => {
    const pannello = (titolo, ...righe) => `<div class="panel"><div class="panel-heading">${titolo}</div>${tabella("t", ...righe)}</div>`;
    const { assenze } = parseAssenze(
        pannello("Assenze da giustificare", "<td>12/01/2026</td><td>Assente</td><td></td><td> NO</td>") +
        pannello("Assenze giustificate", "<td>10/01/2026</td><td>Ritardo [08:20]</td><td>Treno</td><td> SI</td>"),
    );
    expect(assenze).toMatchObject([
        { data: "10/01/2026", tipo: "Ritardo", orario: "08:20", motivo: "Treno", calcolata: true, giustificata: true },
        { data: "12/01/2026", tipo: "Assenza", orario: null, motivo: "", calcolata: false, giustificata: false },
    ]);
});

test("compiti e verifiche si separano dallo stesso elenco", () => {
    const inserito = "Prova il 09/01/2026 10:30:00";
    const dati = { data: [
        { giorno: "12/01/2026", materia: "FISICA", testo: "pag. 3 &lt; 5", verifica: "", inserito },
        { giorno: "13/01/2026", materia: "STORIA", testo: "", verifica: "Capitolo 2", inserito },
    ] };
    expect(parseCompiti(dati)).toEqual([
        { id: null, materia: "FISICA", compito: "pag. 3 < 5", perGiorno: ["12/01/2026", null], pubblicato: ["09/01/2026", "10:30:00"] },
    ]);
    expect(parseVerifiche(dati)).toMatchObject([{ materia: "STORIA", verifica: "Capitolo 2" }]);
});

test("argomenti: raggruppati per giorno", () => {
    const riga = (giorno, testo) => ({ giorno, testo, materia: "ARTE", inserito: "Prova" });
    const gruppi = parseArgomenti({ data: [riga("12/01/2026", "a"), riga("12/01/2026", "b"), riga("11/01/2026", "c")] });
    expect(gruppi.map((g) => g.map((a) => a.argomento))).toEqual([["a", "b"], ["c"]]);
    expect(parseArgomenti({ data: [] })).toEqual([]);
});

test("curriculum, orario e libri", () => {
    expect(parseCurriculum(`<div id="curriculum"><table><tr>${celle("2025/2026", "Liceo", "Scientifico", "4", "A", "<b>Ammesso</b>", "12", "")}</tr></table></div>`))
        .toEqual([{ annoScolastico: "2025/2026", scuola: "Liceo", indirizzo: "Scientifico", classe: "4", sezione: "A", esito: "Ammesso", creditoScolastico: "12", creditiFormativi: null }]);

    const orario = parseOrario(tabella("tableOrario", celle("intestazione"), celle("ARTE", "", "FISICA", "STORIA", "INGLESE", "")));
    expect(orario).toEqual({ lunedi: ["ARTE"], martedi: [null], mercoledi: ["FISICA"], giovedi: ["STORIA"], venerdi: ["INGLESE"], sabato: [null] });

    const libro = (codice) => celle("ARTE", "<img src='c.jpg'>", "978", "Autore", "<small>Titolo<br>Sottotitolo</small>", "1", "Editore", "10,00",
        "<i class='fa-times'></i>", "<i class='fa-check'></i>", "A", codice);
    expect(parseLibri(tabella("rLibriTesto", libro("F"), libro("")))).toMatchObject([
        { img: "c.jpg", titolo: "Titolo", sottotitolo: "Sottotitolo", nuovaAdozione: false, daAcquistare: true, approfondimento: true, disponibilita: "Fuori catalogo" },
        { disponibilita: "Disponibile" },
    ]);
});

test("anagrafico: coppie etichetta/valore, mappa e contatti", () => {
    const dati = parseAnagrafico(`<table><tr>${celle("Cognome", "Prova", "Nome", "Ada", "Comune di nascita", "Cremona", "<a href='https://w'>W</a>",
        "Residenza", "<a href='https://maps/x'><i class='fa'></i></a>", "Via Finta 1", "Domicilio", "Via Finta 2",
        "Telefoni ed Email", "0372 000000 333 0000000 ada@scuola.example ada@mim.example")}</tr></table>`);
    expect(dati).toMatchObject({
        cognome: "Prova", nome: "Ada", comuneNascita: "Cremona", codiceFiscale: null,
        residenza: { gMapsLink: "https://maps/x", indirizzo: "Via Finta 1" }, domicilio: { gMapsLink: null, indirizzo: "Via Finta 2" },
        emailScolastica: "ada@scuola.example", emailMIM: "ada@mim.example",
    });
});

test("timeline: tipi, orari di ritardi e uscite", () => {
    const evento = (titolo, testo) => `<div class="mt-action"><span class="mt-action-author">${titolo}</span><p class="mt-action-desc">${testo}</p></div>`;
    const { eventi } = parseTimeline(`<div class="mt-actions">${evento("Compito per FISICA", "pag. 3")}${evento("Ritardo", "08:20 [ora 1]")}${evento("Valutazione di ARTE", "8")}</div>`, "12/01/2026");
    expect(eventi).toMatchObject([
        { data: "12/01/2026", tipo: "Compito", titolo: "Compito per FISICA", descrizione: "pag. 3", ora: [null, null] },
        { tipo: "Ritardo", ora: ["1", "08:20"], titolo: null, descrizione: null },
        { tipo: "Voto", descrizione: "8" },
    ]);
});

test("note: stesso formato dell'API mobile", () => {
    const riga = (tipo, a, testo) => `<td>10/01/2026<br><small>sabato</small></td><td><span class="label">${tipo}</span><br><span class="label">${a}</span></td><td>${testo}</td><td>Prof&#46; Prova</td>`;
    expect(parseNote(`<select><option>Annotazioni</option></select>` + tabella("table-note",
        riga("Annotazioni", "tutta la classe", "Portare l&#39;atlante"), riga("Note disciplinari", "solo alunno", "Ritardo"), riga("Altro", "gruppo", "x")))).toEqual([{
        quadrimestre: null,
        note: [
            { data: "10/01/2026", tipo: "Classe", tipoNota: "Annotazione", docente: "Prof. Prova", nota: "Portare l'atlante", letta: null, lettaDa: null, lettaIl: null },
            expect.objectContaining({ tipo: "Studente", tipoNota: "Nota disciplinare" }),
            expect.objectContaining({ tipo: "gruppo", tipoNota: "Altro" }),
        ],
    }]);
    expect(parseNote(tabella("table-note"))).toEqual([{ quadrimestre: null, note: [] }]);
    expect(parseNote("<p></p>")).toEqual([]);
});

describe("permessi", () => {
    const pannello = (colore, titolo, corpo) => `<div class="panel panel-${colore}"><div class="panel-heading">${titolo}</div>${corpo}</div>`;
    const vuoto = "<div class='panel-body'>Nessuno</div>";
    const pagina = (autorizzati) => pannello("warning", "Richieste in attesa di autorizzazione", vuoto)
        + pannello("danger", "Richieste non autorizzate", tabella("n",
            `${celle("10/01/2026", "10/01/2026")}<td title="Inserito da: Ada">Assenza</td>${celle("", "Gita", "", "Preside - 09/01/2026 10:00:00")}`))
        + pannello("info", "Permessi da autorizzare", vuoto) + pannello("success", "Permessi Autorizzati", autorizzati);
    const riga = (dal, al) => `${celle(dal, al)}<td title="Inserito da: Scuola">Uscita Anticipata</td>${celle("<span class='badge'>5</span>&nbsp;12:10", "1", "Visita", "", "sì", "no", "sì", "Preside - 09/01/2026 10:00:00")}`;

    test("autorizzati e rifiutati", async () => {
        const p = await parsePermessi(pagina(tabella("s", riga("12/01/2026", "14/01/2026"))));
        expect(p.richiesteInAttesaAutorizzazione).toEqual([]);
        expect(p.richiesteNonAutorizzate).toEqual([{
            data: ["10/01/2026", "10/01/2026"], tipo: "Assenza", ora: null, motivo: "Gita", note: "",
            info: { inseritoDa: "Ada", rispostoDa: "Preside", rispostoIl: ["09/01/2026", "10:00:00"] },
        }]);
        expect(p.permessiAutorizzati[0]).toMatchObject({
            tipo: "Uscita Anticipata", ora: ["5", "12:10"], durataGiorni: 3, calcolato: true, giustificato: false, diClasse: true,
        });
    });
    test("la durata è intera anche col cambio dell'ora", async () => {
        const p = await parsePermessi(pagina(tabella("s", riga("28/03/2026", "30/03/2026"), riga("24/10/2026", "26/10/2026"))));
        expect(p.permessiAutorizzati.map((x) => x.durataGiorni)).toEqual([3, 3]);
    });
});

test("documenti: un link per riga", async () => {
    const handleFileDownload = jest.fn(async (a) => "https://file/" + a.dataFilename);
    const riga = `<td></td><td> Pagella </td><td><li class="btn-download" data-root="r" data-folder="f" data-filename="x.pdf" data-source-filename="s"></li></td>`;
    expect(await parseDocumenti(tabella("downloadTab", riga), { handleFileDownload })).toEqual([{ description: "Pagella", downloadLink: "https://file/x.pdf" }]);
    expect(handleFileDownload.mock.calls[0][0]).toMatchObject({ dataRoot: "r", dataFolder: "f", dataSourceFilename: "s" });
});

test("pagoscuola: il link per pagare non viene chiesto", async () => {
    const post = jest.fn();
    const avviso = (stato, bottone) => celle("1", "Ada", "Gita", "31/01/2026", `10,00<br><b>${stato}</b>`, "01/01/2026<br>S1", `<button id="download" data-filename="a"></button>${bottone}`);
    const { pagoscuola, eventiLiberali } = await parsePagoscuola(
        tabella("pagoscuola-eventi-liberali", celle("Contributo", "", "SI", "", "", "", "<a href='https://paga'>Paga</a>")),
        tabella("pagoscuola-pagamenti", avviso("Non pagato", `<button id="pagamentoSP" data-filename="token"></button>`), avviso("Pagato", "")),
        { handleFileDownload: async () => "https://avviso", post },
    );
    expect(pagoscuola).toMatchObject([
        { importo: "10,00", pagato: false, stato: "Non pagato", pagamento: "token", downloadLink: "https://avviso" },
        { pagato: true, pagamento: null },
    ]);
    expect(eventiLiberali).toMatchObject([{ descrizione: "Contributo", importoFlessibile: true, pagaUrl: "https://paga" }]);
    expect(post).not.toHaveBeenCalled();
});

describe("comunicazioni", () => {
    const pagina = ({ risposta = "", titolo = "" } = {}) => `<div class="modal-title"><div class="mt-comment-body">
        <div class="col-md-2"><div class="text-center"><b>12</b><b>gennaio</b><b>2026</b><b>Circolare</b></div></div>
        <div class="col-md-8"><b>Sciopero</b>${titolo}<small>Pubblicata da: Segreteria</small></div></div></div>
        <span class="badge badge-num">15</span>
        <div class="modal-body"><fieldset><div class="legend-com">Testo</div><div>Si avvisa</div></fieldset>${risposta}</div>
        <div class="mt-comment-details"><div mt-comment-status><button title="a.pdf" data-filename="f"></button></div></div>
        <div class="modal-footer"><span class="pull-left">Letta il 12/01/2026</span></div>`;
    const web = { handleFileDownload: async () => "https://file" };

    test("dati, allegati e nessuna risposta richiesta", async () => {
        const [c] = await parseComunicazioni([{ id: 7, detailsResponse: pagina() }], web);
        expect(c).toMatchObject({
            data: "12/01/2026", titolo: "Sciopero", autore: "Segreteria", testo: "Si avvisa", intId: 7, id: "15", tipo: "Circolare",
            letta: true, allegati: [{ nome: "a.pdf", downloadLink: "https://file" }], risposta: { prevedeRisposta: false, opzioniRisposta: [] },
            annullata: { isAnnullata: false },
        });
    });
    test("nuova: senza stato di lettura risulta non letta e non stampa niente", async () => {
        const log = jest.spyOn(console, "log");
        const [c] = await parseComunicazioni([{ id: 7, detailsResponse: pagina().replace(/<span class="pull-left">.*?<\/span>/, "") }], web);
        expect(c.letta).toBe(false);
        expect(log).not.toHaveBeenCalled();
        log.mockRestore();
    });
    test("con una scelta ancora da dare", async () => {
        const [c] = await parseComunicazioni([{ id: 7, detailsResponse: pagina({ risposta: `<select class="responseType"><option>Sì</option><option>No</option></select>` }) }], web);
        expect(c.risposta).toEqual({ prevedeRisposta: true, opzioniRisposta: ["Sì", "No"], isRisposta: false, rispostaTesto: null });
    });
});

describe("pagella", () => {
    const riga = (materia, voto) => celle(materia, voto, "3", "", "", "");
    const pagina = (righe, extra = "") => ({ errorcode: "0", html: extra + tabella("table-voti", ...righe) });

    test("voti in lettere, media, esito e crediti dell'ultimo periodo", async () => {
        const html = pagina([riga("ARTE", "SEX"), riga("FISICA", "NOVE")],
            `<div class="alert-info"><strong>Esito</strong> AMMESSO<br>Credito scolastico pari a punti: 11<br>Bene.</div>`);
        const [q1, q2] = await parsePagella([pagina([riga("ARTE", "OTTO")]), html], { Q1: "a", Q2: "b" }, {});
        expect(q1).toMatchObject({ quadrimestre: "Q1", media: 8, esito: null });
        expect(q2).toMatchObject({ media: 7.5, esito: "AMMESSO", crediti: 11, giudizio: "Bene." });
        expect(q2.materie[0]).toMatchObject({ materia: "ARTE", voto: 6, assenze: 3, debito: null });
    });
    test("materie senza voto numerico: fuori dalla media", async () => {
        const [p] = await parsePagella([pagina([riga("ARTE", "SETTE"), riga("RELIGIONE", "OTTIMO"), riga("FISICA", "")])], { Q1: "a" }, {});
        expect(p.materie.map((m) => m.voto)).toEqual([7, "OTTIMO", null]);
        expect(p.media).toBe(7);
    });
    test("scheda di carenza, anche quando manca il pulsante", async () => {
        const campo = (nome, testo) => `<div><label class="control-label">${nome}</label><p class="form-control-static">${testo}</p></div>`;
        const post = jest.fn(async () => campo("Modalità di recupero", "Corso") + campo("Data verifica", "15/febbraio/2026")
            + `<div><label class="control-label">Carenza recuperata</label><span class="badge">Sì</span></div>`);
        const conScheda = (materia, bottone) => celle(materia, "CINQUE", "0", "Corso", "", bottone, "");
        const [p] = await parsePagella([pagina([conScheda("FISICA", `<button data-action="A" data-others="9"></button>`), conScheda("STORIA", "")])], { Q1: "a" }, { post });
        expect(p.materie.map((m) => m.materia)).toEqual(["FISICA", "STORIA"]);
        expect(p.materie[0].debito).toMatchObject({ modRecupero: "Corso", dataVerifica: "15/02/2026", esitoRecupero: "Recuperato" });
        expect(p.materie[1].debito).toBeNull();
        expect(post).toHaveBeenCalledTimes(1);
    });
    test("non ancora pubblicata", async () => {
        const [p] = await parsePagella([{ errorcode: "0", html: `<div class="alert-danger">Non visibile. Lo sarà a partire dal 07/02/2027</div>` }], { Q1: "a" }, {});
        expect(p).toMatchObject({ materie: [], media: null, dataVisualizzazione: "07/02/2027" });
    });
});
