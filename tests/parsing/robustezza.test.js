import parseCompiti from "@/parsing/parseCompiti.js";
import parseVerifiche from "@/parsing/parseVerifiche.js";
import parseNote from "@/parsing/parseNote.js";
import parseVoti from "@/parsing/parseVoti.js";
import parseComunicazioni from "@/parsing/parseComunicazioni.js";
import parsePagella from "@/parsing/parsePagella.js";
import parsePermessi from "@/parsing/parsePermessi.js";
import parseTimeline from "@/parsing/parseTimeline.js";
import parsePeriodi from "@/parsing/parsePeriodi.js";
import toLatin1 from "@/utils/toLatin1.js";

const riga = (id, tipo_nota, descCompiti) => ({
    idCompito: id, tipo_nota, descCompiti, descMat: "MATEMATICA",
    data: "10/01/2027 00:00:00", data_pubblicazione: "09/01/2027 08:00:00",
});

test("compiti e verifiche mescolati, verifica senza <b>", () => {
    const dati = [
        riga("1", "3", "pag. 10"),
        riga("2", "6", "<b>Verifica</b> derivate"),
        riga("3", "3", "pag. 11"),
        riga("4", "6", "Verifica scritta"),
    ];
    expect(parseCompiti(dati).map((c) => c.id)).toEqual(["1", "3"]);
    expect(parseVerifiche(dati).map((v) => v.verifica)).toEqual(["derivate", "Verifica scritta"]);
});

test("note: campi separati, HTML e solo testo", () => {
    const nota = (extra) => ({ data: "10/01/2027", tipo: "S", descDoc: "Rossi", isLetta: "True", vistatoUtente: "", vistatoData: "", ...extra });
    const [{ note }] = parseNote([{ descFrazione: "Q1", note: [
        nota({ fsTipoNota: "Annotazione", fsTestoNota: "uno", descNota: "x" }),
        nota({ descNota: "<span><b>Nota</b></span>&nbsp;due" }),
        nota({ descNota: "tre" }),
    ] }]);
    expect(note.map((n) => [n.tipoNota, n.nota])).toEqual([["Annotazione", "uno"], ["Nota", "due"], [null, "tre"]]);
});

test("voti: valore, media, periodo e presa visione", () => {
    const voti = parseVoti([{ idFrazione: "7", voti: [
        { voto: "6½", votoValore: "6,5", peso: "100", vistatoUtente: "Tizio", vistatoData: "10/01/2027 08:00:00" },
        { voto: "+", votoValore: "0", peso: "100" },
        { voto: "8-", votoValore: "0", peso: "0" },
        { voto: "8", votoValore: "8", peso: "" },
        { voto: "8", peso: "30" },
    ] }], [{ id: 7, quadrimestre: "PRIMO QUADRIMESTRE" }]);
    expect(voti.map((v) => [v.valore, v.faMedia])).toEqual([[6.5, true], [null, false], [7.75, false], [8, false], [8, true]]);
    expect(voti[0]).toMatchObject({ quadrimestre: "PRIMO QUADRIMESTRE", info: { vistoDa: "Tizio", vistoIl: "10/01/2027 08:00:00" } });
    expect(parseVoti([{ voti: [{ voto: "8" }] }])[0].quadrimestre).toBeNull();
});

test("comunicazioni: risposte e lettura permanente", () => {
    const base = { desc: "", allegati: [], opzioni: "", tipo_risposta: "0", risposta: "", risposta_testo: "", letta: "N" };
    const [nessuna, scelta, testo] = parseComunicazioni([
        { ...base, letta: "P" },
        { ...base, tipo_risposta: "1", opzioni: "Sì|No", risposta: "2" },
        { ...base, tipo_risposta: "2" },
    ], "1");
    expect(nessuna).toMatchObject({ letta: true, risposta: { prevedeRisposta: false, opzioniRisposta: [], isRisposta: false } });
    expect(scelta).toMatchObject({ letta: false, risposta: { prevedeRisposta: true, tipoRisposta: "Scelta", opzioniRisposta: ["Sì", "No"], scelta: "No", isRisposta: true } });
    expect(testo.risposta).toMatchObject({ prevedeRisposta: true, tipoRisposta: "Testo", scelta: null, isRisposta: false });
});

test("risposte vuote o incomplete", () => {
    expect(parsePermessi({}).permessiAutorizzati).toEqual([]);
    expect(parsePagella([{ materie: [{ mediaVoti: "" }, { mediaVoti: "7,5" }] }])[0].media).toBe(7.5);
    expect(parseTimeline({}).eventi).toEqual([]);
    expect(parseTimeline({ today: [{ type: "N", desc: { title: "Nota", subtitle: "solo testo" } }] }).eventi[0])
        .toMatchObject({ titolo: "Nota", sottoTitolo: "solo testo" });
    expect(parsePeriodi(null)).toEqual([]);
});

test("toLatin1", () => {
    expect(toLatin1({ motivo: "l’ora “è” 5€…" })).toEqual({ motivo: "l'ora \"è\" 5euro..." });
    expect(() => toLatin1("ciao 😀")).toThrow("carattere non supportato");
});
