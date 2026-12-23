import { convertLookup, valoreVoto } from "@/utils";

/** Axios esclude dalla media i voti con peso o valore 0 (o vuoto) */
function faMedia(item) {
    const valore = item.votoValore ?? item.voto;
    return valoreVoto(valore) > 0 && valoreVoto(item.peso) > 0;
}

/**
 * Parsea i dati dei voti in una struttura più comoda
 * @param {Array} rawData - Dati grezzi dei voti presi dall'API di Axios
 * @returns {Array} Array contenente tutti i voti e altre informazioni riguardanti essi
 */
export default function parseVoti(rawData, periodi = []) {

    const result = [];

    const tipoVotoLettere = ['T', 'S', 'G', 'O', 'P', 'A']; // Axios usa un formato di merda per i tipi di voto, quindi li converto in qualcosa di leggibile
    const tipoVotoDesc = ['Tutti', 'Scritto', 'Grafico', 'Orale', 'Pratico', 'Unico'];

    for (const quadrimestre of rawData) { // Per ogni quadrimestre (2)

        // I voti hanno solo l'ID del periodo, il nome è nell'elenco dei periodi
        const nome = periodi.find((p) => String(p.id) === String(quadrimestre.idFrazione))?.quadrimestre ?? null;

        for (const item of quadrimestre.voti ?? []) {

            result.push({
                id: item.idVoto,
                materia: item.descMat,
                tipo: convertLookup(item.tipo, tipoVotoLettere, tipoVotoDesc), // Converte la lettera in un tipo di voto leggibile
                voto: item.voto,
                valore: valoreVoto(item.voto, item.votoValore), // null se il voto non è numerico (es. "+")
                faMedia: faMedia(item),
                quadrimestre: nome,
                peso: item.peso,
                data: item.data,
                commento: item.commento,
                info : {
                    professore: item.docente,
                    vistoDa: item.vistatoUtente || null,
                    vistoIl: item.vistatoData || null,
                }
            });
        }
    }

    return result;
}