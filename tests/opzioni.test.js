import { jest } from "@jest/globals";
import AxiosAPI from "@/index.js";
import rc4 from "@/utils/rc4.js";
import { readFileSync } from "fs";

const { rc4key } = JSON.parse(readFileSync("src/configs/axios.json", "utf8"));

const SCUOLA = {
    annoScolastico: "2027/2028",
    motiviAssenza: [{ id: 11, desc: "Visita  medica" }, { id: 12, desc: "Altro \u0096 A" }],
    tipoAutorizzazioni: [{ tipo: "E", desc: "Ritardo" }, { tipo: "R", desc: "Rientro in classe" }],
};
const security = (cambi = {}) => Object.assign(Array(60).fill("1"), { 14: "0" }, cambi).join("");
const ASSENZA = { id: 5, tipo: "Uscita anticipata", giustificabile: true, giustificata: false };

function crea({ scuola = SCUOLA, flags = {}, giustifica = "S" } = {}) {
    const api = new AxiosAPI();
    api.codiceFiscale = "SCUOLA";
    api.usersession = "sessione1";
    api.pin = { RE: "0000" };
    const dati = {
        scuola,
        studenti: [
            { idAlunno: "1", nome: "Ada", cognome: "Uno", security: security(flags), flagGiustifica: giustifica },
            { idAlunno: "2", nome: "Bea", cognome: "Due", security: security(flags), flagGiustifica: giustifica },
        ],
    };
    const risposte = {
        GET_STRUCTURAL: () => dati.scuola,
        GET_STUDENTI: () => dati.studenti,
        GET_CURRICULUM_MASTER: () => [{ idAlunno: "1", curriculum: ["2024/2025", "2026/2027", "2024/2025"].map(
            (annoScolastico) => ({ annoScolastico, classe: 1, credito: "" })) }],
        GET_AUTORIZZAZIONI_MASTER: () => [{ permessiAutorizzati: [{ tipo: "R", dataAutorizzazione: null }, { tipo: "U", dataAutorizzazione: null }] }],
    };
    const letture = jest.spyOn(api.client, "get").mockImplementation(async (azione) => risposte[azione]());
    const inviati = [];
    jest.spyOn(api.client, "post").mockImplementation(async (body) => {
        inviati.push(JSON.parse(rc4(rc4key.new, Buffer.from(body, "base64").toString("binary"))).sCommandJSON.data);
        return { response: "OK", errorcode: 0 };
    });
    return { api, dati, inviati, letture };
}

test("motivi: l'indice diventa l'ID della scuola", async () => {
    const { api, inviati, letture } = crea();
    const motivi = await api.getOpzioni("motivi");
    expect(motivi).toEqual(["Visita medica", "Altro – A"]);
    await api.giustificaAssenza(ASSENZA, motivi.indexOf("Altro – A"));
    expect(inviati).toEqual([{ id: "5", pin: "0000", alunnoId: "1", tipo: "U", motivoId: "12" }]);
    expect(letture.mock.calls.filter(([azione]) => azione === "GET_STRUCTURAL")).toHaveLength(1);
});

test("motivi: non chiesti, facoltativi o account non autorizzato", async () => {
    const senza = crea({ flags: { 33: "0" } });
    expect(await senza.api.getOpzioni("motivi")).toEqual([]);
    await expect(senza.api.giustificaAssenza(ASSENZA, 0)).rejects.toThrow("Opzione non valida");
    await senza.api.giustificaAssenza(ASSENZA);
    expect(senza.inviati[0].motivoId).toBe("");

    const facoltativi = crea({ flags: { 33: "2" } });
    expect((await facoltativi.api.getOpzioni("motivi"))[0]).toBe("Non specificato");
    await facoltativi.api.giustificaAssenza(ASSENZA, 0);
    expect(facoltativi.inviati[0].motivoId).toBe("");

    await expect(crea({ giustifica: "N" }).api.getOpzioni("motivi")).rejects.toThrow("non è autorizzato");
});

test("scelte non valide: non viene inviato niente", async () => {
    const { api, dati, inviati } = crea();
    await expect(api.giustificaAssenza(ASSENZA, 0)).rejects.toThrow('getOpzioni("motivi")');
    await api.getOpzioni("motivi");
    for (const indice of [-1, 2, 0.5, "0", "Altro", null, undefined]) {
        await expect(api.giustificaAssenza(ASSENZA, indice)).rejects.toThrow("0 = Visita medica, 1 = Altro – A");
    }
    await expect(api.giustificaAssenza({ ...ASSENZA, giustificata: true }, 0)).rejects.toThrow("già giustificata");
    await expect(api.giustificaAssenza("5", 0)).rejects.toThrow("Assenza non valida");

    // Nuova sessione: stesso elenco ok, elenco diverso errore
    api.usersession = "sessione2";
    await api.giustificaAssenza(ASSENZA, 0);
    expect(inviati).toHaveLength(1);
    dati.scuola = { motiviAssenza: [{ id: 10, desc: "Nuovo" }, ...SCUOLA.motiviAssenza] };
    api.usersession = "sessione3";
    await expect(api.giustificaAssenza(ASSENZA, 0)).rejects.toThrow("Le opzioni sono cambiate");
    expect(inviati).toHaveLength(1);
});

test("permessi: nomi della scuola, anche in lettura, e scuola che non accetta richieste", async () => {
    const { api, inviati } = crea();
    const tipi = await api.getOpzioni("permessi");
    expect(tipi).toEqual(["Ritardo", "Uscita Anticipata", "Assenza"]);
    await api.modificaPermesso(7, { tipo: 0, data: "07/10/2026", orario: "09:00" });
    expect(inviati[0]).toMatchObject({ idPermesso: "7", tipo: "E", orario: "09:00" });
    const { permessiAutorizzati } = await api.get("permessi");
    expect(permessiAutorizzati.map((p) => p.tipo)).toEqual(["Rientro in classe", "Uscita Anticipata"]);

    for (const flags of [{ 14: "1" }, { 29: "0" }]) {
        const bloccata = crea({ flags });
        expect(await bloccata.api.getOpzioni("permessi")).toEqual([]);
        await expect(bloccata.api.inserisciPermesso({ tipo: 0, data: "07/10/2026" })).rejects.toThrow("nessuna opzione");
        expect(bloccata.inviati).toEqual([]);
    }
});

test("comunicazioni: Axios riceve la posizione da 1", async () => {
    const { api, inviati } = crea();
    const comunicazione = (tipoRisposta) => ({
        id: 9, idAlunno: 1, risposta: { tipoRisposta, opzioniRisposta: ["Sì", "No"], isRisposta: false },
    });
    await api.rispondiComunicazione(comunicazione("Scelta"), { scelta: 0 });
    await api.rispondiComunicazione(comunicazione("Scelta e testo"), { scelta: 1, testo: " ok " });
    expect(inviati).toEqual([
        { comunicazioneId: "9", alunnoId: "1", scelta: "1" },
        { comunicazioneId: "9", alunnoId: "1", scelta: "2", risposta: "ok" },
    ]);
    await expect(api.rispondiComunicazione(comunicazione("Scelta"), { scelta: "Sì" })).rejects.toThrow("Opzione non valida");
    await expect(api.rispondiComunicazione(comunicazione("Scelta"), { scelta: -1 })).rejects.toThrow("0 = Sì, 1 = No");
});

test("studenti e anni", async () => {
    const { api } = crea();
    expect(await api.getOpzioni("studenti")).toEqual(["Ada Uno", "Bea Due"]);
    await api.selezionaAlunno(1);
    expect(api.alunnoId).toBe("2");
    await expect(api.selezionaAlunno(-1)).rejects.toThrow("Opzione non valida");
    expect(api.alunnoId).toBe("2");
    await api.selezionaAlunno(null);
    expect(api.alunnoId).toBeNull();

    const anni = await api.getOpzioni("anni");
    expect(anni).toEqual(["2027/2028", "2026/2027", "2024/2025"]);
    Object.assign(api.web, { sessionID: "s", axToken: "a", redirectUrl: "r" });
    const imposta = jest.spyOn(api.web.webclient, "setEnvironment").mockResolvedValue(true);
    await api.web.setEnvironment(anni.indexOf("2024/2025"));
    expect(imposta.mock.calls[0][0]).toBe("2024/2025");
    await expect(api.web.setEnvironment("2024/2025")).rejects.toThrow("Opzione non valida");
    await expect(api.getOpzioni("altro")).rejects.toThrow("Opzioni non disponibili");
});
