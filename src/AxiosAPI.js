import AxiosClient, { checkResponse } from "./AxiosClient.js";
import AxiosWEB from "./AxiosWEB.js";
import { encode, toLatin1 } from "@/utils";
import * as parsers from "@/parsing";
import packageInfo from "@/../package.json" with { type: "json" };

/**
 * Classe API principale per le interazioni con Axios
 */
export default class AxiosAPI {
    #memoria = { sessione: null, risposte: {} }; // Risposte che non cambiano durante la sessione
    #opzioni = {}; // Elenchi restituiti da getOpzioni: gli indici si riferiscono a questi

    constructor() {
        this.apiVersion = packageInfo.version;
        this.client = new AxiosClient();
        // pass a bound reference to the private #handleNoLogin so AxiosWEB can invoke it
        this.web = new AxiosWEB(this, this.#handleNoLogin.bind(this), this.#scegli.bind(this));
        this.codiceFiscale = null; // School fiscal code
        this.usersession = null; // User session identifier (APP)
        this.studentInfo = null; // Full student info object
        this.pin = null; // Student PIN
        this.isAccountActive = null; // Active account info
        this.alunnoId = null; // Studente scelto con selezionaAlunno (null = il primo dell'account)
        this.codiceUtente = null; // Utente dell'ultimo login
    }

    /**
     * Esegue il login e memorizza la sessione
     * @param {String} codiceFiscale - Codice fiscale della scuola
     * @param {String} codiceUtente - Codice utente
     * @param {String} password - Password dell'utente
     * @returns {Object} Risposta di login con sessione utente e informazioni dello studente
     */
    async login(codiceFiscale, codiceUtente, password) {
        const result = await this.client.login(
            codiceFiscale,
            codiceUtente,
            password
        );
        // Un nuovo login dello stesso utente (sessione scaduta) mantiene lo studente scelto
        if (this.codiceUtente !== codiceUtente || this.codiceFiscale !== codiceFiscale) {
            this.alunnoId = null;
        }
        this.codiceUtente = codiceUtente;
        this.codiceFiscale = codiceFiscale;
        this.usersession = result.usersession;
        this.studentInfo = result.studente;
        this.pin = result.studente.pin;
        this.isAccountActive = result.utenteAttivo;

        return result;
    }

    /**
     * Password dimenticata: Axios invia per email una password temporanea e quella
     * attuale smette di funzionare. Non serve il login. Al primo accesso con la
     * password temporanea `login` restituisce `deveCambiarePassword: true`.
     * @param {String} codiceFiscale - Codice fiscale della scuola
     * @param {String} codiceUtente - Codice utente
     * @param {String} email - Email registrata dalla scuola (scolastica o personale)
     * @returns {String} Messaggio di conferma di Axios
     */
    async resetPassword(codiceFiscale, codiceUtente, email) {
        return this.client.resetPassword(codiceFiscale, codiceUtente, email);
    }

    /**
     * Cambia la password dell'utente collegato. Dopo il cambio va rifatto il login.
     * @param {String} passwordAttuale - Password attuale (o temporanea)
     * @param {String} nuovaPassword - Nuova password
     */
    async cambiaPassword(passwordAttuale, nuovaPassword) {
        // Le password si inviano così come sono: niente sostituzioni di caratteri
        await this.#comando(
            "UPDATE_PASSWORD",
            "",
            { fsOldPsw: passwordAttuale, fsPsw: nuovaPassword },
            null,
            null,
            { application: "SD", prepara: (dati) => dati },
        );
    }

    /**
     * Opzioni tra cui scegliere, già filtrate: solo quelle attive per la scuola e lo studente.
     * I metodi che richiedono una scelta vogliono l'indice (da 0) in questo elenco.
     * @param {String} nome - Elenco richiesto (vedi sotto)
     * @param {String} codiceFiscale - Codice fiscale opzionale (usa quello memorizzato se non fornito)
     * @param {String} usersession - Usersession opzionale (usa quella memorizzata se non fornita)
     * @returns {Promise<Array<String>>} Testi delle opzioni; vuoto se la scuola non ne prevede
     *
     * @description
     * - motivi: per `giustificaAssenza`; vuoto se la scuola non chiede il motivo
     * - permessi: tipi per `inserisciPermesso` e `modificaPermesso`; vuoto se la scuola non accetta richieste
     * - studenti: per `selezionaAlunno`, nello stesso ordine di `get("studenti")`
     * - anni: per `web.setEnvironment`, dal più recente
     * - pagelle: per `web.getPagellaPdfUrl`; solo quelle stampabili dell'anno impostato (richiede la sessione web)
     *
     * Le opzioni di risposta a una comunicazione sono in `comunicazione.risposta.opzioniRisposta`.
     *
     * Usare l'indice subito dopo aver letto l'elenco: se nel frattempo l'elenco cambia,
     * il metodo che lo riceve lancia un errore senza inviare niente.
     *
     * @example
     * const motivi = await api.getOpzioni("motivi");
     * await api.giustificaAssenza(assenza, motivi.indexOf("Visita medica"));
     */
    async getOpzioni(nome, codiceFiscale = null, usersession = null) {
        const elenco = await this.#elencoOpzioni(nome, codiceFiscale, usersession);
        this.#opzioni[nome] = { elenco, codiceFiscale, usersession };
        return elenco.map((opzione) => opzione.testo);
    }

    /**
     * Sceglie lo studente a cui si riferiscono le richieste e i comandi mobile,
     * per gli account con più figli. Le richieste WEB non sono influenzate.
     * @param {Number|null} indice - Indice in `getOpzioni("studenti")`; null per tornare al primo
     */
    async selezionaAlunno(indice) {
        this.alunnoId = indice === null ? null : String(await this.#scegli("studenti", indice));
    }

    /**
     * Verifica se l'utente è loggato
     * @returns {Boolean} True se loggato, false altrimenti
     */
    get isLoggedIn() {
        return this.usersession !== null;
    }

    /**
     * Ottiene il codice fiscale della scuola
     * @returns {String|null} Il codice fiscale o null se non impostato
     */
    get getCodiceFiscale() {
        return this.codiceFiscale;
    }

    /**
     * Ottiene l'identificatore della sessione utente
     * @returns {String|null} La sessione utente o null se non loggato
     */
    get getUserSession() {
        return this.usersession;
    }

    /**
     * Ottiene il token del fornitore dal client
     * @returns {String} Il token del fornitore
     */
    get getVendorToken() {
        return this.client.vendorToken;
    }

    /**
     * Ottiene il PIN dello studente
     * @returns {Object|null} L'oggetto PIN dello studente
     */
    get getPIN() {
        return this.pin;
    }

    /**
     * Ottiene lo stato di attivazione dell'account
     * @returns {Boolean|null} True se attivo, false se no, null se sconosciuto
     */
    get getIsAccountActive() {
        return this.isAccountActive;
    }

    /**
     * Ottiene le informazioni dello studente
     * @returns {Object|null} L'oggetto informazioni dello studente
     */
    get getStudentInfo() {
        return this.studentInfo;
    }

    /**
     * Ottiene l'URL base dal client
     * @returns {String} L'URL base
     */
    get getBaseURL() {
        return this.client.baseURL;
    }

    /**
     * Ottiene la versione dell'API
     * @returns {String} La versione dell'API
     */
    get getAPIVersion() {
        return this.apiVersion;
    }

    /**
     * Ottiene l'istanza del client Axios
     * @returns {AxiosClient} L'istanza del client
     */
    get getClientInstance() {
        return this.client;
    }

    /**
     * Ottiene l'istanza di AxiosWEB
     * @returns {AxiosWEB} L'istanza web
     */
    get getWebInstance() {
        return this.web;
    }

    /**
     * Ottiene l'istanza dell'API (autoreferenza)
     * @returns {AxiosAPI} L'istanza dell'API
     */
    get getAPIInstance() {
        return this;
    }

    /**
     * Ottiene le informazioni dello studente insieme ai dettagli della sessione
     * @returns {Object|null} Le informazioni dello studente con i dettagli della sessione
     */
    get getSessionInfo() {
        if (!this.isLoggedIn) {
            return null;
        }
        return {
            ...this.studentInfo,
            vendorToken: this.client.vendorToken,
            codiceFiscale: this.codiceFiscale,
            usersession: this.usersession,
            utenteAttivo: this.isAccountActive,
        };
    }

    /**
     * Costruisce le informazioni dello studente per le richieste
     * @param {String} codiceFiscale - Codice fiscale opzionale (usa quello memorizzato se non fornito)
     * @param {String} usersession - Usersession opzionale (usa quella memorizzata se non fornita)
     * @returns {Object} Oggetto informazioni dello studente per le richieste
     */
    #getStudentSessionData(codiceFiscale = null, usersession = null) {
        if (!((codiceFiscale || this.codiceFiscale) && (usersession || this.usersession))) {
            this.#handleNoLogin();
        }
        return {
            CodiceFiscale: codiceFiscale || this.codiceFiscale,
            SessionGuid: usersession || this.usersession,
            VendorToken: this.client.vendorToken
        };
    }

    /**
     * Recupera i dati in base al tipo di azione
     * @param {String} azione - Azione da eseguire
     * @param {String} codiceFiscale - Codice fiscale opzionale (usa quello memorizzato se non fornito)
     * @param {String} usersession - Usersession opzionale (usa quella memorizzata se non fornita)
     * @returns {Object} Dati di risposta analizzati
     * 
     * @description
     * Azioni supportate:
     * - compiti (Mobile/WEB)
     * - verifiche (Mobile/WEB)
     * - voti (Mobile/WEB)
     * - comunicazioni (Mobile/WEB)
     * - orario (Mobile/WEB)
     * - argomenti (Mobile/WEB)
     * - assenze (Mobile/WEB)
     * - note (Mobile/WEB)
     * - curriculum (Mobile/WEB)
     * - pagella (Mobile/WEB)
     * - permessi (Mobile)
     * - studente (Mobile)
     * - studenti (Mobile): tutti gli studenti dell'account
     * - periodi (Mobile): quadrimestri con le date
     * 
     * Azioni disponibili solo in WEB:
     * - anagrafico (WEB)
     * - documenti (WEB)
     * - libri (WEB)
     * 
     * Azioni non supportate:
     * - deleghe (WEB, non supportata) - in attesa di contributo esterno
     * - colloqui (WEB, non supportata) - riservata ai genitori/tutori
     * - pagoscuola (WEB, non supportata) - in attesa di parser
     * - collabora (WEB, non supportata) - non ancora supportata
     * - sportello_digitale (WEB, non supportata) - non ancora supportata
     * - sportello_didattico (WEB, non supportata) - in attesa di parser
     * - corsi_e_laboratori (WEB, non supportata) - non dovrebbe essere accessibile agli studenti
     * - comUnica (WEB, non supportata) - in attesa di contributo esterno
     * 
     * @example
     * const api = new AxiosAPI();
     * await api.login(CODICE_FISCALE, CODICE_UTENTE, PASSWORD);
     * const compiti = await api.get('compiti');
     */
    async get(azione, codiceFiscale = null, usersession = null) {
        if (!((codiceFiscale || this.codiceFiscale) && (usersession || this.usersession))) {
            this.#handleNoLogin();
        }
        const session = usersession || this.usersession;
        const codiceFiscaleFinal = codiceFiscale || this.codiceFiscale;
        const studentSessionData = this.#getStudentSessionData(codiceFiscaleFinal, session);

        // Action configuration map
        const actions = {
            compiti: {
                action: "GET_COMPITI_MASTER",
                parser: parsers.parseCompiti,
                path: "[0].compiti",
            },
            verifiche: {
                action: "GET_COMPITI_MASTER",
                parser: parsers.parseVerifiche,
                path: "[0].compiti",
            },
            voti: {
                action: "GET_VOTI_LIST_DETAIL",
                parser: parsers.parseVoti
            },
            comunicazioni: {
                action: "GET_COMUNICAZIONI_MASTER",
                parser: parsers.parseComunicazioni,
                path: "[0]",
                customParse: true,
            },
            permessi: {
                action: "GET_AUTORIZZAZIONI_MASTER",
                parser: parsers.parsePermessi,
                path: "[0]",
            },
            orario: {
                action: "GET_ORARIO_MASTER",
                parser: parsers.parseOrario,
                path: "[0].orario",
            },
            argomenti: {
                action: "GET_ARGOMENTI_MASTER",
                parser: parsers.parseArgomenti,
                path: "[0].argomenti",
            },
            assenze: {
                action: "GET_ASSENZE_MASTER",
                parser: parsers.parseAssenze,
            },
            note: {
                action: "GET_NOTE_MASTER", 
                parser: parsers.parseNote
            },
            curriculum: {
                action: "GET_CURRICULUM_MASTER",
                parser: parsers.parseCurriculum,
                path: "[0].curriculum",
            },
            pagella: {
                action: "GET_PAGELLA_MASTER_V3",
                parser: parsers.parsePagella,
            },
            studente: {
                action: "GET_STUDENTI",
                parser: parsers.parseStudente,
                path: "[0]",
            },
            studenti: {
                action: "GET_STUDENTI",
                parser: (lista) => lista.map(parsers.parseStudente),
            },
            periodi: {
                strutturali: true,
                parser: parsers.parsePeriodi,
            },
        };

        const normalizedAction = azione.toLowerCase().replace(/\s/g, "");
        const config = actions[normalizedAction];

        if (!config) {
            throw new Error("Azione non supportata");
        }

        if (config.strutturali) {
            return config.parser(await this.#getStrutturali(studentSessionData));
        }

        // I nomi dei periodi e dei tipi di permesso arrivano da un'altra risposta: se manca, i dati restano validi
        const strutturali = ["voti", "permessi"].includes(normalizedAction)
            ? this.#getStrutturali(studentSessionData).catch(() => null)
            : null;

        const tutti = normalizedAction === "studenti";
        const elencoStudenti = config.action === "GET_STUDENTI"; // L'unica lettura che non riguarda uno studente
        const risposta = await this.client.get(
            config.action,
            studentSessionData,
            "FAM",
            elencoStudenti ? { appName: "ALU_APP" } : await this.#datiAlunno(studentSessionData),
        );
        const rawData = tutti ? risposta : this.#soloAlunno(risposta);

        // Axios può rispondere senza dati: equivale a un elenco vuoto
        const blocchi = Array.isArray(rawData) ? rawData : [];

        if (config.customParse) {
            return config.parser(blocchi[0]?.comunicazioni ?? [], blocchi[0]?.idAlunno);
        }
        if (normalizedAction === "voti") {
            return config.parser(blocchi, parsers.parsePeriodi(await strutturali));
        }
        if (normalizedAction === "permessi") {
            return config.parser(blocchi[0] ?? {}, await strutturali);
        }
        if (!config.path) {
            return config.parser(blocchi);
        }
        if (config.path === "[0]") {
            if (!blocchi[0] && normalizedAction === "studente") {
                throw new Error("Axios non ha restituito nessuno studente");
            }
            return config.parser(blocchi[0] ?? {});
        }
        return config.parser(blocchi[0]?.[config.path.split(".")[1]] ?? []);
    }

    /**
     * Recupera la timeline per una data specifica
     * @param {String} data - Data in formato "dd/mm/yyyy"
     * @param {String} codiceFiscale - Codice fiscale opzionale (usa quello memorizzato se non fornito)
     * @param {String} usersession - Usersession opzionale (usa quella memorizzata se non fornita)
     * @returns {Object} Dati della timeline analizzati
     */
    async getTimeline(data, codiceFiscale = null, usersession = null) {
        if (!((codiceFiscale || this.codiceFiscale) && (usersession || this.usersession))) {
            this.#handleNoLogin();
        }
        const session = usersession || this.usersession;
        const codiceFiscaleFinal = codiceFiscale || this.codiceFiscale;
        const studentSessionData = this.#getStudentSessionData(codiceFiscaleFinal, session);

        const rawData = await this.client.get(
            "GET_TIMELINE",
            studentSessionData,
            "FAM",
            { dataGiorno: data, ...(await this.#datiAlunno(studentSessionData)) }
        );

        return parsers.parseTimeline(this.#soloAlunno(rawData)?.[0] ?? {});
    }

    /**
     * Segna una comunicazione come letta
     * @param {Object} data - Comunicazione restituita da `get("comunicazioni")`: servono `id` e `idAlunno` (accettati anche `comunicazioneId` e `alunnoId`)
     * @param {String} codiceFiscale - Codice fiscale opzionale (usa quello memorizzato se non fornito)
     * @param {String} usersession - Usersession opzionale (usa quella memorizzata se non fornita)
     * @returns {String} Stato della risposta
     */
    async segnaComunicazioneLetta(data, codiceFiscale = null, usersession = null) {
        const response = await this.#comando(
            "APP_PROCESS_QUEUE",
            "COMUNICAZIONI_READ",
            this.#idComunicazione(data),
            codiceFiscale,
            usersession,
        );

        return response === null
            ? "Comunicazione già letta"
            : JSON.stringify(response);
    }

    /**
     * Risponde a una comunicazione
     * @param {Object} comunicazione - Comunicazione restituita da `get("comunicazioni")`
     * @param {Object} risposta - Risposta, secondo `comunicazione.risposta.tipoRisposta` ("Scelta", "Testo" o "Scelta e testo")
     * @param {Number} [risposta.scelta] - Indice (da 0) in `comunicazione.risposta.opzioniRisposta`
     * @param {String} [risposta.testo] - Testo libero
     * @param {String} codiceFiscale - Codice fiscale opzionale (usa quello memorizzato se non fornito)
     * @param {String} usersession - Usersession opzionale (usa quella memorizzata se non fornita)
     * @returns {Object} Risposta dal server
     *
     * @description
     * Se `comunicazione.pin` è "1" la scuola vuole che l'utente confermi con il PIN del registro
     * (`api.pin.RE`): il controllo spetta a chi usa la libreria, Axios non lo riceve.
     *
     * @example
     * const { opzioniRisposta } = comunicazione.risposta;
     * await api.rispondiComunicazione(comunicazione, { scelta: opzioniRisposta.indexOf("Sì") });
     */
    async rispondiComunicazione(comunicazione, { scelta, testo } = {}, codiceFiscale = null, usersession = null) {
        const richiesta = this.#idComunicazione(comunicazione);
        const { tipoRisposta, opzioniRisposta = [], isRisposta } = comunicazione.risposta ?? {};
        if (!tipoRisposta) {
            throw new Error("Questa comunicazione non prevede una risposta.");
        }
        if (isRisposta && !comunicazione.modificabile) {
            throw new Error("Risposta già inviata: non è più modificabile.");
        }
        if (tipoRisposta.startsWith("Scelta")) {
            this.#controllaIndice(scelta, opzioniRisposta);
            richiesta.scelta = String(scelta + 1); // Axios conta da 1
        }
        if (/testo/i.test(tipoRisposta)) {
            if (!String(testo ?? "").trim()) {
                throw new Error("Questa comunicazione richiede una risposta scritta (`testo`).");
            }
            richiesta.risposta = String(testo);
        }

        return this.#comando(
            "APP_PROCESS_QUEUE",
            "COMUNICAZIONI_RISPOSTA",
            richiesta,
            codiceFiscale,
            usersession,
        );
    }

    /**
     * Inserisce un permesso (entrata, uscita o assenza)
     * @param {Object} permesso - Dati del permesso da inserire
     * @param {Number} permesso.tipo - Indice in `getOpzioni("permessi")` (entrata, uscita o assenza)
     * @param {String} permesso.data - Data del permesso in formato "dd/mm/yyyy" o "yyyy-mm-dd"
     * @param {String} [permesso.orario] - Orario "HH:MM" del permesso, solo per entrate e uscite (per le assenze viene ignorato)
     * @param {String|Number} [permesso.ora] - Ora di lezione (1 = prima ora), non una durata; solo per entrate e uscite (per le assenze viene ignorato)
     * @param {String} [permesso.motivo] - Motivo del permesso
     * @param {String|Number} [permesso.idAlunno] - ID dell'alunno (usa quello della sessione se non fornito)
     * @param {String} [permesso.pin] - PIN dell'alunno (usa quello RE della sessione se non fornito)
     * @param {String} codiceFiscale - Codice fiscale opzionale (usa quello memorizzato se non fornito)
     * @param {String} usersession - Usersession opzionale (usa quella memorizzata se non fornita)
     * @returns {Object} Risposta di Axios: `{ response: "success", result: { fiId } }`
     *
     * @example
     * const api = new AxiosAPI();
     * await api.login(CODICE_FISCALE, CODICE_UTENTE, PASSWORD);
     * const tipi = await api.getOpzioni("permessi");
     * const esito = await api.inserisciPermesso({
     *     tipo: tipi.indexOf("Uscita anticipata"),
     *     data: "07/10/2026",
     *     orario: "12:30",
     *     ora: "5",
     *     motivo: "Visita medica"
     * });
     */
    async inserisciPermesso(permesso, codiceFiscale = null, usersession = null) {
        const data = await this.#datiPermesso(permesso, codiceFiscale, usersession);
        return this.#comando("APP_PROCESS_DIRECT", "PERMESSO_INSERT", data, codiceFiscale, usersession);
    }

    /**
     * Modifica una richiesta di permesso non ancora autorizzata (`richiesteDaAutorizzare`)
     * @param {String|Number} idPermesso - Campo `id` restituito da `get("permessi")`
     * @param {Object} permesso - Tutti i dati aggiornati, come per `inserisciPermesso`
     * @param {String} codiceFiscale - Codice fiscale opzionale (usa quello memorizzato se non fornito)
     * @param {String} usersession - Usersession opzionale (usa quella memorizzata se non fornita)
     * @returns {Object} Risposta di Axios
     */
    async modificaPermesso(idPermesso, permesso, codiceFiscale = null, usersession = null) {
        this.#richiediIdPermesso(idPermesso);
        const data = await this.#datiPermesso(permesso, codiceFiscale, usersession);
        return this.#comando(
            "APP_PROCESS_DIRECT",
            "PERMESSO_UPDATE",
            { ...data, idPermesso: String(idPermesso) },
            codiceFiscale,
            usersession,
        );
    }

    /**
     * Elimina una richiesta di permesso non ancora autorizzata (`richiesteDaAutorizzare`)
     * @param {String|Number} idPermesso - Campo `id` restituito da `get("permessi")`
     * @param {String} codiceFiscale - Codice fiscale opzionale (usa quello memorizzato se non fornito)
     * @param {String} usersession - Usersession opzionale (usa quella memorizzata se non fornita)
     * @returns {Object} Risposta di Axios
     */
    async eliminaPermesso(idPermesso, codiceFiscale = null, usersession = null) {
        return this.#comandoPermesso("PERMESSO_DELETE", idPermesso, codiceFiscale, usersession);
    }

    /**
     * Autorizza un permesso inserito dalla scuola (`permessiDaAutorizzare`)
     * @param {String|Number} idPermesso - Campo `id` restituito da `get("permessi")`
     * @param {String} codiceFiscale - Codice fiscale opzionale (usa quello memorizzato se non fornito)
     * @param {String} usersession - Usersession opzionale (usa quella memorizzata se non fornita)
     * @returns {Object} Risposta di Axios
     */
    async autorizzaPermesso(idPermesso, codiceFiscale = null, usersession = null) {
        return this.#comandoPermesso("PERMESSO_ACCEPT", idPermesso, codiceFiscale, usersession);
    }

    /**
     * Giustifica un'assenza, un ritardo, un'uscita o un rientro
     * @param {Object} assenza - Evento restituito da `get("assenze")`
     * @param {Number} [motivo] - Indice in `getOpzioni("motivi")`; da omettere se l'elenco è vuoto
     * @param {String} codiceFiscale - Codice fiscale opzionale (usa quello memorizzato se non fornito)
     * @param {String} usersession - Usersession opzionale (usa quella memorizzata se non fornita)
     * @returns {String} Risposta di Axios (`"OK"` se la giustificazione è stata accodata)
     *
     * @example
     * const [{ assenze }] = await api.get("assenze");
     * const motivi = await api.getOpzioni("motivi");
     * await api.giustificaAssenza(assenze[0], motivi.indexOf("Motivi di salute"));
     */
    async giustificaAssenza(assenza, motivo, codiceFiscale = null, usersession = null) {
        const tipo = parsers.codiceTipoAssenza(assenza?.tipo);
        if (!assenza?.id || !tipo) {
            throw new Error("Assenza non valida: serve un elemento di `get(\"assenze\")`.");
        }
        if (assenza.giustificata || assenza.giustificabile === false) {
            throw new Error(assenza.giustificata ? "Assenza già giustificata." : "Assenza non giustificabile.");
        }

        const motivoId = await this.#scegli("motivi", motivo, codiceFiscale, usersession);
        const { idAlunno, pin } = await this.#credenzialiComando(codiceFiscale, usersession);

        return this.#comando(
            "APP_PROCESS_QUEUE",
            "ASSENZE_GIUSTIFICA",
            { id: String(assenza.id), pin, alunnoId: idAlunno, tipo, motivoId },
            codiceFiscale,
            usersession,
        );
    }

    /** Invia un comando a ExecuteCommand e restituisce `response`, o lancia l'errore di Axios */
    async #comando(
        service, module, data, codiceFiscale = null, usersession = null,
        { application = "FAM", prepara = toLatin1 } = {},
    ) {
        if (!((codiceFiscale || this.codiceFiscale) && (usersession || this.usersession))) {
            this.#handleNoLogin();
        }
        const requestBody = encode({
            sCodiceFiscale: codiceFiscale || this.codiceFiscale,
            sSessionGuid: usersession || this.usersession,
            sCommandJSON: {
                sApplication: application,
                sService: service,
                sModule: module,
                data: prepara(data),
            },
            sVendorToken: this.client.vendorToken,
        }, 0);
        const response = await this.client.post(requestBody);
        checkResponse(response);
        return response.response;
    }

    /** Comando che richiede solo l'ID del permesso */
    async #comandoPermesso(module, idPermesso, codiceFiscale, usersession) {
        this.#richiediIdPermesso(idPermesso);
        const { idAlunno, pin } = await this.#credenzialiComando(codiceFiscale, usersession);
        return this.#comando(
            "APP_PROCESS_DIRECT",
            module,
            { idAlunno, idPermesso: String(idPermesso), pin },
            codiceFiscale,
            usersession,
        );
    }

    #richiediIdPermesso(idPermesso) {
        if (idPermesso == null || idPermesso === "") {
            throw new Error("ID del permesso mancante.");
        }
    }

    /** Controlla un permesso e lo converte nei campi di PERMESSO_INSERT / PERMESSO_UPDATE */
    async #datiPermesso(permesso, codiceFiscale, usersession) {
        if (!((codiceFiscale || this.codiceFiscale) && (usersession || this.usersession))) {
            this.#handleNoLogin();
        }

        const rawData = permesso.data ?? permesso.dataPermesso;
        const dataPermesso = this.#toIsoDate(rawData);
        if (!dataPermesso) {
            throw new Error(
                `Data del permesso non valida: "${rawData}" (usa il formato "dd/mm/yyyy" o "yyyy-mm-dd")`
            );
        }

        const tipo = await this.#scegli("permessi", permesso.tipo, codiceFiscale, usersession);

        const { idAlunno, pin } = await this.#credenzialiComando(
            codiceFiscale,
            usersession,
            permesso,
        );
        const isAssenza = tipo === "A";
        return {
            idAlunno,
            pin,
            dataPermesso,
            orario: isAssenza ? "" : String(permesso.orario ?? ""),
            ora: isAssenza ? "" : String(permesso.ora ?? ""),
            tipo,
            motivo: permesso.motivo ?? "",
        };
    }

    /** idAlunno e PIN del registro, richiesti dai comandi firmati */
    async #credenzialiComando(codiceFiscale, usersession, forniti = {}) {
        const idAlunno = forniti.idAlunno ?? await this.#getIdAlunno(
            codiceFiscale || this.codiceFiscale,
            usersession || this.usersession,
        );
        const pin = forniti.pin ?? this.pin?.RE;
        if (!idAlunno || !pin) {
            throw new Error(
                "Impossibile inviare il comando: idAlunno o pin mancanti (effettuare il login o fornirli esplicitamente)."
            );
        }
        return { idAlunno: String(idAlunno), pin: String(pin) };
    }

    /** Identificativi di una comunicazione con i nomi usati dall'app ufficiale */
    #idComunicazione(data) {
        const comunicazioneId = data?.comunicazioneId ?? data?.id;
        const alunnoId = data?.alunnoId ?? data?.idAlunno;
        if (!comunicazioneId || !alunnoId) {
            throw new Error("Comunicazione non valida: servono `id` e `idAlunno`.");
        }
        return { comunicazioneId: String(comunicazioneId), alunnoId: String(alunnoId) };
    }

    /** Elenco di opzioni con i valori che vuole Axios: [{ testo, valore }] */
    async #elencoOpzioni(nome, codiceFiscale, usersession) {
        if (nome === "pagelle") {
            return this.web.elencoPagelle();
        }

        const sessione = this.#getStudentSessionData(codiceFiscale, usersession);
        if (!sessione.CodiceFiscale || !sessione.SessionGuid) {
            this.#handleNoLogin();
        }
        const leggi = (azione) =>
            this.#unaVolta(`${azione}@${this.alunnoId}`, sessione, () => this.get(azione, codiceFiscale, usersession));

        switch (nome) {
            case "motivi": {
                const [studente, strutturali] = await Promise.all([leggi("studente"), this.#getStrutturali(sessione)]);
                return parsers.opzioniMotivi(studente, strutturali);
            }
            case "permessi": {
                // I testi della scuola sono facoltativi, i tipi sono sempre gli stessi
                const [studente, strutturali] = await Promise.all([
                    leggi("studente"),
                    this.#getStrutturali(sessione).catch(() => null),
                ]);
                return parsers.opzioniPermessi(studente, strutturali);
            }
            case "studenti":
                return (await leggi("studenti")).map((studente) => ({
                    testo: `${studente.nome} ${studente.cognome}`,
                    valore: studente.idAlunno,
                }));
            case "anni": {
                const [curriculum, strutturali] = await Promise.all([leggi("curriculum"), this.#getStrutturali(sessione)]);
                const anni = curriculum.map((anno) => anno.annoScolastico.join("/"));
                // A inizio anno il curriculum può non avere ancora quello in corso
                if (strutturali?.annoScolastico) anni.push(strutturali.annoScolastico);
                return [...new Set(anni)].sort().reverse().map((anno) => ({ testo: anno, valore: anno }));
            }
            default:
                throw new Error(`Opzioni non disponibili: "${nome}" (usa motivi, permessi, studenti, anni o pagelle)`);
        }
    }

    /**
     * Valore di Axios per l'opzione scelta
     */
    async #scegli(nome, indice, codiceFiscale = null, usersession = null) {
        const letto = this.#opzioni[nome];
        if (!letto) {
            throw new Error(`Leggere le opzioni con getOpzioni("${nome}") prima di sceglierne una.`);
        }
        const elenco = await this.#elencoOpzioni(
            nome,
            codiceFiscale ?? letto.codiceFiscale,
            usersession ?? letto.usersession,
        );
        if (JSON.stringify(elenco) !== JSON.stringify(letto.elenco)) {
            throw new Error(`Le opzioni sono cambiate: rileggerle con getOpzioni("${nome}").`);
        }
        if (nome === "motivi" && elenco.length === 0 && indice == null) {
            return ""; // La scuola non chiede il motivo
        }

        this.#controllaIndice(indice, elenco.map((opzione) => opzione.testo));
        return elenco[indice].valore;
    }

    #controllaIndice(indice, testi) {
        if (!Number.isInteger(indice) || !testi[indice]) {
            const elenco = testi.map((testo, i) => `${i} = ${testo}`).join(", ");
            throw new Error(`Opzione non valida: ${indice} (${elenco || "nessuna opzione disponibile"})`);
        }
    }

    /** Dati della scuola, uguali per tutta la sessione */
    async #getStrutturali(studentSessionData) {
        const dati = await this.#unaVolta("strutturali", studentSessionData, () =>
            this.client.get("GET_STRUCTURAL", studentSessionData, "FAM"),
        );
        return Array.isArray(dati) ? dati[0] : dati;
    }

    /** Esegue una richiesta una volta sola per sessione; se fallisce la prossima volta riprova */
    async #unaVolta(chiave, { SessionGuid }, richiesta) {
        if (this.#memoria.sessione !== SessionGuid) {
            this.#memoria = { sessione: SessionGuid, risposte: {} };
        }
        const { risposte } = this.#memoria;
        risposte[chiave] ??= richiesta();
        try {
            return await risposte[chiave];
        } catch (error) {
            delete risposte[chiave];
            throw error;
        }
    }

    /** Studente a cui si riferisce una lettura: come l'app ufficiale, si manda sempre */
    async #datiAlunno({ CodiceFiscale, SessionGuid }) {
        return { alunnoId: String(await this.#getIdAlunno(CodiceFiscale, SessionGuid)) };
    }

    /** Tiene solo i blocchi dello studente scelto */
    #soloAlunno(rawData) {
        if (!this.alunnoId || !Array.isArray(rawData)) return rawData;
        return rawData.filter(
            (blocco) => blocco?.idAlunno == null || String(blocco.idAlunno) === this.alunnoId,
        );
    }

    /**
     * Ottiene l'idAlunno dalla sessione, recuperandolo dal parser dello studente se non è ancora noto
     * @param {String} codiceFiscale - Codice fiscale da usare per la richiesta
     * @param {String} usersession - Usersession da usare per la richiesta
     * @returns {Promise<String|undefined>} idAlunno se disponibile
     */
    async #getIdAlunno(codiceFiscale, usersession) {
        if (this.alunnoId) return this.alunnoId;
        const { idAlunno } = await this.#unaVolta(`studente@${this.alunnoId}`, { SessionGuid: usersession }, () =>
            this.get("studente", codiceFiscale, usersession),
        );
        if (usersession === this.usersession) this.studentInfo = { ...this.studentInfo, idAlunno };
        return idAlunno;
    }

    /**
     * Converte una data "dd/mm/yyyy" in "yyyy-mm-dd", lasciando invariata una data già in ISO
     * @param {String} data - Data da convertire
     * @returns {String|null} Data in formato "yyyy-mm-dd" o null se il formato non è riconosciuto
     */
    #toIsoDate(data) {
        if (typeof data !== "string") return null;
        const slashMatch = data.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
        if (slashMatch) {
            const [, giorno, mese, anno] = slashMatch;
            return `${anno}-${mese}-${giorno}`;
        }
        if (/^\d{4}-\d{2}-\d{2}$/.test(data)) {
            return data;
        }
        return null;
    }

    #handleNoLogin() {
        throw new Error("Effettuare il login prima di chiamare questo metodo.");
    }
}
