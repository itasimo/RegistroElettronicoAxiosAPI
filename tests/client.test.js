import { jest } from "@jest/globals";
import AxiosAPI from "@/index.js";
import AxiosClient, { checkResponse } from "@/AxiosClient.js";
import encode from "@/utils/encode.js";
import decode from "@/utils/decode.js";

const cifra = (dati) => JSON.stringify(encode(dati)); // come risponde Axios
const rispondi = (...risposte) => {
    const coda = [...risposte];
    globalThis.fetch = jest.fn(async () => ({ text: async () => cifra(coda.shift()) }));
};
const fetchOriginale = globalThis.fetch;
afterEach(() => (globalThis.fetch = fetchOriginale));

const LOGIN = {
    errorcode: 0, errormessage: "",
    response: {
        usersession: "sessione", nome: "ADA", cognome: "PROVA", dataNascita: "01/01/2008",
        idAlunno: "1", id: "99", userPinSd: "1111", userPinRe: "2222", utenteAttivo: true, sQR: "qr",
    },
};

describe("checkResponse", () => {
    test.each([
        [{ errorcode: 0, errormessage: "" }], [{ errorcode: "0", errormessage: "Operazione eseguita" }], [{}], [null],
    ])("successo: %j", (risposta) => expect(() => checkResponse(risposta)).not.toThrow());

    test.each([
        [{ errorcode: -1, errormessage: "Sessione scaduta" }, "Sessione scaduta"],
        [{ errorcode: 5, errormessage: "" }, "codice 5"],
        [{ errormessage: "Errore generico" }, "Errore generico"],
        [{ errorcode: "", errormessage: "Errore generico" }, "Errore generico"],
    ])("errore: %j", (risposta, testo) => expect(() => checkResponse(risposta)).toThrow(testo));
});

test("get: richiesta cifrata, risposta decifrata, errori lanciati", async () => {
    const client = new AxiosClient();
    rispondi({ errorcode: 0, response: [{ testo: "è" }] }, { errorcode: 1, errormessage: "No" });
    const studente = { CodiceFiscale: "CF", SessionGuid: "S", VendorToken: "V" };

    expect(await client.get("GET_NOTE_MASTER", studente, "FAM", { alunnoId: "1" })).toEqual([{ testo: "è" }]);
    const richiesta = decode(new URL(fetch.mock.calls[0][0]).search.slice("?json=".length), false);
    expect(richiesta).toEqual({
        sCodiceFiscale: "CF", sSessionGuid: "S", sVendorToken: "V",
        sCommandJSON: { sApplication: "FAM", sService: "GET_NOTE_MASTER", data: { alunnoId: "1" } },
    });
    await expect(client.get("GET_NOTE_MASTER", studente, "FAM")).rejects.toThrow('"No"');
});

test("login: memorizza sessione, studente e PIN", async () => {
    const api = new AxiosAPI();
    expect(api.isLoggedIn).toBe(false);
    rispondi(LOGIN);
    await api.login("CF", "utente", "password");
    expect(api.isLoggedIn).toBe(true);
    expect(api.usersession).toBe("sessione");
    expect(api.pin).toEqual({ SD: "1111", RE: "2222" });
    expect(api.getStudentInfo).toMatchObject({ nome: "Ada", cognome: "Prova" });
});

test("login: lo studente scelto resta con lo stesso utente e si azzera con un altro", async () => {
    const api = new AxiosAPI();
    rispondi(LOGIN, LOGIN, LOGIN);
    await api.login("CF", "utente", "p");
    api.alunnoId = "2";
    await api.login("CF", "utente", "p");
    expect(api.alunnoId).toBe("2");
    await api.login("CF", "altro", "p");
    expect(api.alunnoId).toBeNull();
});

test("login rifiutato: errore e nessuna sessione", async () => {
    const api = new AxiosAPI();
    rispondi({ errorcode: 1, errormessage: "Credenziali errate", response: null });
    await expect(api.login("CF", "utente", "p")).rejects.toThrow("Credenziali errate");
    expect(api.isLoggedIn).toBe(false);
});

test("senza login i metodi non inviano niente", async () => {
    const api = new AxiosAPI();
    globalThis.fetch = jest.fn();
    await expect(api.getOpzioni("motivi")).rejects.toThrow("Effettuare il login");
    await expect(api.eliminaPermesso(1)).rejects.toThrow();
    await expect(api.web.get("voti")).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
});

test("get: azione sconosciuta, risposte vuote, solo lo studente scelto", async () => {
    const api = new AxiosAPI();
    api.codiceFiscale = "CF";
    api.usersession = "S";
    await expect(api.get("inesistente")).rejects.toThrow("Azione non supportata");

    const get = jest.spyOn(api.client, "get").mockResolvedValue(null);
    await expect(api.get("studente")).rejects.toThrow("nessuno studente");
    get.mockImplementation(async (azione) => (azione === "GET_STUDENTI" ? [{ idAlunno: "1", nome: "A", cognome: "B" }] : null));
    for (const azione of ["compiti", "verifiche", "voti", "comunicazioni", "orario", "argomenti", "assenze", "note", "curriculum", "pagella"]) {
        expect(await api.get(azione)).toEqual(azione === "orario" ? expect.anything() : []);
    }

    get.mockResolvedValue([
        { idAlunno: "1", assenze: [] },
        { idAlunno: "2", descFrazione: "Q1", assenze: [] },
    ]);
    api.alunnoId = "2";
    expect(await api.get("assenze")).toEqual([{ quadrimestre: "Q1", assenze: [] }]);
    expect(get.mock.calls.at(-1)[3]).toEqual({ alunnoId: "2" });
});

test("le letture mandano sempre lo studente, chiesto una volta per sessione", async () => {
    const api = new AxiosAPI();
    Object.assign(api, { codiceFiscale: "CF", usersession: "S1" });
    const studenti = { S1: "1", S2: "7" };
    const get = jest.spyOn(api.client, "get").mockImplementation(async (azione, { SessionGuid }) =>
        azione === "GET_STUDENTI" ? [{ idAlunno: studenti[SessionGuid], nome: "ANNA", cognome: "ROSSI", security: "" }] : [],
    );
    await Promise.all([api.get("assenze"), api.get("note"), api.getTimeline("07/10/2026")]);
    const dati = (azione) => get.mock.calls.filter(([a]) => a === azione).map((c) => c[3]);
    expect(dati("GET_STUDENTI")).toEqual([{ appName: "ALU_APP" }]); // come l'app ufficiale
    expect(dati("GET_ASSENZE_MASTER")).toEqual([{ alunnoId: "1" }]);
    expect(dati("GET_NOTE_MASTER")).toEqual([{ alunnoId: "1" }]);
    expect(dati("GET_TIMELINE")).toEqual([{ dataGiorno: "07/10/2026", alunnoId: "1" }]);
    await api.get("pagella");
    expect(dati("GET_PAGELLA_MASTER_V3")).toEqual([{ alunnoId: "1" }]);
    await api.get("note", "CF", "S2"); // un'altra sessione ha il suo studente
    expect(dati("GET_NOTE_MASTER").at(-1)).toEqual({ alunnoId: "7" });
});

test("login: segnala la password da cambiare", async () => {
    const api = new AxiosAPI();
    rispondi(LOGIN, { ...LOGIN, response: { ...LOGIN.response, bUserMustChangePassword: true } });
    expect((await api.login("CF", "utente", "p")).deveCambiarePassword).toBe(false);
    expect((await api.login("CF", "utente", "p")).deveCambiarePassword).toBe(true);
});

describe("resetPassword", () => {
    const esito = (response) => ({ errorcode: 0, errormessage: "", response });
    const reset = () => new AxiosAPI().resetPassword("CF", "utente", "ada@example.com");

    test("stessa richiesta dell'app ufficiale, senza login", async () => {
        rispondi(esito({ errorcode: "0", errormsg: "", result: "La password è stata inviata all'indirizzo mail indicato." }));
        expect(await reset()).toMatch("inviata");
        const [url, opzioni] = fetch.mock.calls[0];
        expect(opzioni.method).toBe("GET");
        expect(url).toMatch(/\/resetPassword\?(?!json=)[^&]+&_=\d+$/);
        expect(decode(url.match(/\?([^&]+)&/)[1], false)).toEqual({
            sCodiceFiscale: "CF", sUserName: "utente", sPrivateMail: "ada@example.com",
            sVendorToken: expect.any(String),
        });
    });

    test.each([
        [esito({ errorcode: "0", errormsg: "", result: "Non è stato possibile trovare l'utente." }), "trovare l'utente"],
        [esito({ errorcode: "-1", errormsg: "Servizio non attivo", result: "" }), "Servizio non attivo"],
        [esito(null), "non inviata"],
        [{ errorcode: 5, errormessage: "Errore" }, "Errore"],
    ])("errore: %j", async (risposta, testo) => {
        rispondi(risposta);
        await expect(reset()).rejects.toThrow(testo);
    });
});

test("cambiaPassword: comando SD con le password inalterate", async () => {
    const api = new AxiosAPI();
    await expect(api.cambiaPassword("a", "b")).rejects.toThrow("login");
    rispondi(LOGIN, { errorcode: 0, response: {} }, { errorcode: 1, errormessage: "Password errata" });
    await api.login("CF", "utente", "p");
    await api.cambiaPassword("vecchia£1", "Nuova.Pass1");
    const [url, opzioni] = fetch.mock.calls[1];
    expect(url).toMatch(/\/ExecuteCommand$/);
    expect(decode(JSON.parse(opzioni.body).JsonRequest, false)).toEqual({
        sCodiceFiscale: "CF", sSessionGuid: "sessione", sVendorToken: expect.any(String),
        sCommandJSON: {
            sApplication: "SD", sService: "UPDATE_PASSWORD", sModule: "",
            data: { fsOldPsw: "vecchia£1", fsPsw: "Nuova.Pass1" },
        },
    });
    await expect(api.cambiaPassword("x", "y")).rejects.toThrow("Password errata");
});
