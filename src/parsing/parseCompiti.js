import { splitDateTime } from "@/utils";

/**
 * Parsea i dati dei compiti in una struttura più comoda
 * @param {Array} rawData - Dati grezzi dei compiti presi dall'API di Axios
 * @returns {Array} Array contenente tutti i compiti e altre informazioni riguardanti essi
 */
export default function parseCompiti(rawData) {

    // Array che conterrà tutti i compiti
    const result = [];

    // Compiti e verifiche arrivano nello stesso elenco: le verifiche hanno tipo_nota 6
    const compitiData = rawData.filter((item) => item.tipo_nota != '6');

    for (const item of compitiData) {
        const [perGiorno] = splitDateTime(item.data); // data: "27/11/2025 00:00:00" => "27/11/2025"
        const [pubblicatoData, pubblicatoOra] = splitDateTime(item.data_pubblicazione); // data_pubblicazione: "27/11/2025 08:15:45" => ["27/11/2025", "08:15:45"]

        result.push({
            id: item.idCompito,
            materia: item.descMat,
            compito: item.descCompiti,
            perGiorno: perGiorno,
            pubblicato: [pubblicatoData, pubblicatoOra],
        });
    }

    return result;
}
