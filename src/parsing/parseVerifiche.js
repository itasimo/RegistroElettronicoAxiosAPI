import { splitDateTime } from "@/utils";

/**
 * Parsea i dati delle verifiche in una struttura più comoda
 * @param {Array} rawData - Dati grezzi delle verifiche presi dall'API di Axios
 * @returns {Array} Array contenente tutte le verifiche e altre informazioni riguardanti essi
 */
export default function parseVerifiche(rawData) {

    // Array che conterrà tutte le verifiche
    const result = [];

    // Compiti e verifiche arrivano nello stesso elenco: le verifiche hanno tipo_nota 6
    const verificheData = rawData.filter((item) => item.tipo_nota == '6');

    for (const item of verificheData) {
        const [perGiorno] = splitDateTime(item.data); // data: "27/11/2025 00:00:00" => "27/11/2025"
        const [pubblicatoData, pubblicatoOra] = splitDateTime(item.data_pubblicazione); // data_pubblicazione: "27/11/2025 08:15:45" => ["27/11/2025", "08:15:45"]

        result.push({
            materia: item.descMat,
            verifica: String(item.descCompiti ?? '').replace(/^\s*<b>[^<]*<\/b>/i, '').trim(),
            perGiorno: perGiorno,
            pubblicato: [pubblicatoData, pubblicatoOra],
        });
    }

    return result;
}