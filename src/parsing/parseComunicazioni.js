import { convertLookup, removeHtmlTags, toBool } from "@/utils";

/**
 * Parsea i dati delle comunicazioni in una struttura più comoda
 * @param {Array} rawData - Dati grezzi delle comunicazioni presi dall'API di Axios
 * @param {String} alunnoID - ID dell'alunno necessario per richieste di conferma di lettura o risposta
 * @returns {Array} Array contenente tutte le comunicazioni compresi i link ai file allegati
 */
export default function parseComunicazioni(rawData, alunnoID) {

    const tipoNum = ['1', '2', '3', '4', '5'];
    const tipoStr = ['Scuola/Famiglia', 'Avviso', 'Modulistica', 'Circolare', 'Comunicazione'];
    const tipiRisposta = { 1: 'Scelta', 2: 'Testo', 3: 'Scelta e testo' };
    const result = [];

    for (const item of rawData) {

        const allegatiCircolare = [];
        const opzioni = item.opzioni ? item.opzioni.split('|').map((opzione) => opzione.trim()) : [];

        for (const allegato of item.allegati ?? []) {

            allegatiCircolare.push({
                nome: allegato.sourceName,
                desc: allegato.desc,
                downloadLink: allegato.URL
            });
        }

        result.push({
            data: item.data,
            titolo: item.titolo,
            autore: item.ownerName,
            testo: removeHtmlTags(item.desc ?? ""), // Estrae il testo dal codice HTML
            intId: null, // Non implementato nella API Mobile (DISPONIBILE NELL'API WEB)
            id: item.id,
            idAlunno: alunnoID,
            tipo: convertLookup(item.tipo, tipoNum, tipoStr), // Converte la lettera in un tipo di voto leggibile
            letta: ["S", "P"].includes(item.letta),
            obbligatoria: toBool(item.flgObbl, "S"),
            pin: item.pin,
            modificabile: toBool(item.modificabile, "1"),
            allegati: allegatiCircolare,
            risposta: {
                prevedeRisposta: !["", "0"].includes(String(item.tipo_risposta ?? "")),
                tipoRisposta: tipiRisposta[item.tipo_risposta] ?? null, // null se non è prevista
                opzioniRisposta: opzioni,
                scelta: opzioni[Number(item.risposta) - 1] ?? null, // Axios manda la posizione, da 1
                isRisposta: !!Number(item.risposta) || !!item.risposta_testo,
                rispostaTesto: item.risposta_testo || null,
            },
            annullata: null // Non implementato nella API Mobile (DISPONIBILE NELL'API WEB)
        });
    }

    return result;
}