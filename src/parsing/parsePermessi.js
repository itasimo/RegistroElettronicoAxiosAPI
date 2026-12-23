import { convertLookup, toBool, splitDateTime, removeSeconds } from "@/utils";

// Axios usa un formato di merda per i tipi di uscite, quindi li converto in qualcosa di leggibile
const tipoLett = ['A', 'U', 'E', 'G', 'D', 'R', 'V', 'L'];
const tipoStr = ['Assenza', 'Uscita Anticipata', 'Entrata Posticipata', 'Uscita Didattica', 'DaD (Didattica a distanza)', 'Rientro', 'Viaggio di istruzione', 'Altro'];

/** Nome di un tipo di permesso: quello deciso dalla scuola o, se manca, quello generico */
export function nomeTipoPermesso(lettera, strutturali) {
    const dellaScuola = strutturali?.tipoAutorizzazioni?.find((tipo) => tipo.tipo === lettera)?.desc;
    return dellaScuola?.trim() || convertLookup(lettera, tipoLett, tipoStr);
}

/**
 * Crea la struttura dati per un permesso
 * @param {Object} item - Singolo permesso/richiesta
 * @param {Object} [strutturali] - Risposta di GET_STRUCTURAL
 * @returns {Object} Struttura dati formattata
 */
function createPermessoStructure(item, strutturali) {
    return {
        id: item.idPermesso ?? item.id,
        data: [
            item.dataInizio,
            item.dataFine
        ],
        tipo: nomeTipoPermesso(item.tipo, strutturali),
        ora: item.ora, // ora di lezione (non una durata); 0 = tutto il giorno
        orario: removeSeconds(item.orario),
        motivo: item.motivo,
        note: item.note,
        diClasse: toBool(item.classe, "True"),
        calcolata: toBool(item.calcolo, "True"),
        giustificata: toBool(item.giustificato, "True"),
        info: {
            inseritoDa: item.utenteInserimento,
            rispostoDa: item.utenteAutorizzazione,
            rispostoIl: splitDateTime(item.dataAutorizzazione)
        }
    };
}

/**
 * Parsea i dati dei permessi in una struttura più comoda
 * @param {Object} rawData - Dati grezzi dei permessi presi dall'API di Axios
 * @param {Object} [strutturali] - Risposta di GET_STRUCTURAL, con i nomi dei tipi decisi dalla scuola
 * @returns {Object} Oggetto contenente:
 *                  - richiesteDaAutorizzare: richieste di permessi da autorizzare; **+18**
 *                  - richiesteNonAutorizzate: richieste di permessi non autorizzate; **+18**
 *                  - permessiDaAutorizzare: permessi da autorizzare;
 *                  - permessiAutorizzati: permessi autorizzati;
 */
export default function parsePermessi(rawData, strutturali = null) {

    const result = {
        richiesteDaAutorizzare: [],
        richiesteNonAutorizzate: [],
        permessiDaAutorizzare: [],
        permessiAutorizzati: []
    };

    // *Richieste Da Autorizzare*
    for (const item of rawData.richiesteDaAutorizzare ?? []) {
        result.richiesteDaAutorizzare.push(createPermessoStructure(item, strutturali));
    }

    // *Richieste Non Autorizzate*
    for (const item of rawData.richiesteNonAutorizzate ?? []) {
        result.richiesteNonAutorizzate.push(createPermessoStructure(item, strutturali));
    }

    // *Permessi Non Autorizzate*
    for (const item of rawData.permessiDaAutorizzare ?? []) {
        result.permessiDaAutorizzare.push(createPermessoStructure(item, strutturali));
    }

    // *Permessi Autorizzati*
    for (const item of rawData.permessiAutorizzati ?? []) {
        result.permessiAutorizzati.push(createPermessoStructure(item, strutturali));
    }

    return result;
}