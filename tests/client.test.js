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
    for (const azione of ["compiti", "verifiche", "voti", "comunicazioni", "orario", "argomenti", "assenze", "note", "curriculum", "pagella"]) {
        expect(await api.get(azione)).toEqual(azione === "orario" ? expect.anything() : []);
    }
    await expect(api.get("studente")).rejects.toThrow("nessuno studente");

    get.mockResolvedValue([
        { idAlunno: "1", assenze: [] },
        { idAlunno: "2", descFrazione: "Q1", assenze: [] },
    ]);
    api.alunnoId = "2";
    expect(await api.get("assenze")).toEqual([{ quadrimestre: "Q1", assenze: [] }]);
    expect(get.mock.calls.at(-1)[3]).toEqual({ alunnoId: "2" });
});
