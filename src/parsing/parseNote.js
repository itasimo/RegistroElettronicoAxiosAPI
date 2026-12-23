import { convertLookup, removeHtmlTags, toBool, splitDateTime } from "@/utils";

/**
 * Tipo e testo di una nota. Axios li manda già separati (`fsTipoNota`,
 * `fsTestoNota`); in mancanza si ricavano da `descNota`:
 * `<span><b>Tipo</b></span>&nbsp;testo`, o solo testo.
 */
function parseTestoNota(item) {
    const desc = String(item.descNota ?? "");
    const tipoNota = item.fsTipoNota || /<b>(.*?)<\/b>/s.exec(desc)?.[1] || null;
    const testo = item.fsTestoNota
        || removeHtmlTags(desc.replace(/^.*?<\/span>(&nbsp;)?/s, "")).replace(/&nbsp;/g, " ");
    return { tipoNota, testo: testo.trim() };
}

/**
 * Parsea i dati delle note in una struttura più comoda
 * @param {Array} rawData - Dati grezzi delle note presi dall'API di Axios
 * @returns {Array} Array contenente tutte le note disciplinari divise per quadrimestre
 */
export default function parseNote(rawData) {

    const tipoLett = ['C', 'S']; // Axios usa un formato di merda per segnare note/ritardi/..., quindi li converto in qualcosa di leggibile
    const tipoStr = ['Classe', 'Studente'];

    const result = [];

    for (const quadrimestre of rawData) { // Per ogni quadrimestre (2)

        const note = [];

        for (const item of quadrimestre.note ?? []) { // Per ogni nota

            const { tipoNota, testo } = parseTestoNota(item);

            note.push({
                data: item.data,
                tipo: convertLookup(item.tipo, tipoLett, tipoStr),
                tipoNota,
                docente: item.descDoc,
                nota: testo,
                letta: toBool(item.isLetta, 'True'),
                lettaDa: item.vistatoUtente,
                lettaIl: splitDateTime(item.vistatoData),
            });

        }

        result.push({
            quadrimestre: quadrimestre.descFrazione,
            note: note
        });

    }

    return result;
}