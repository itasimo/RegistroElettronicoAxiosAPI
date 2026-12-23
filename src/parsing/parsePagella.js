import { removeHtmlTags, toBool } from "@/utils";

/**
 * Parsea i dati della pagella in una struttura più comoda
 * @param {Array} rawData - Dati grezzi della pagella presi dall'API di Axios
 * @returns {Array} Array contenente tutti i dati della pagella divisi per quadrimestre
 */
export default function parsePagella(rawData) {

    const result = [];

    for (const quadrimestre of rawData) { // Per ogni quadrimestre (2)
        
        const materie = [];
        const voti = [];

        for (const item of quadrimestre.materie ?? []) { // Per ogni materia (n)

            const materiaData = {
                materia: item.descMat,
                voto: item.mediaVoti, // Non è la media dei voti, ma il voto finale
                debito: item.schedaCarenza ? { // Se c'è un debito
                    motivo: item.schedaCarenza.motivo, // Motivo del debito
                    argomenti: item.schedaCarenza.rilevate, // Argomenti su cui si ha il debito
                    modRecupero: item.schedaCarenza.modalitaRecupero, // Modalità di recupero
                    tipoVerifica: item.schedaCarenza.verifica, // Tipo della verifica di recupero
                    dataVerifica: item.schedaCarenza.dataVerifica, // Data della verifica di recupero
                    argVerifica: item.schedaCarenza.verificaArgomenti, // Argomenti della verifica di recupero
                    giudizioVerifica: item.schedaCarenza.verificaGiudizio, // Giudizio della verifica di recupero
                    esitoRecupero: null // Non implementato nella API Mobile (DISPONIBILE NELL'API WEB) 
                } : {},
                giudizio: item.giudizio,
                assenze: Number(item.assenze)
            };

            materie.push(materiaData);
            const voto = Number(String(item.mediaVoti ?? "").replace(",", "."));
            if (voto > 0) voti.push(voto); // "" o 0 = nessun voto
        }

        result.push({
            quadrimestre: quadrimestre.descFrazione,
            media: Math.floor((voti.reduce((a, b) => a + b, 0) / voti.length) * 100) / 100, // Media dei voti arrotondata a 2 decimali
            esito: quadrimestre.esito,
            crediti: quadrimestre.crediti || null, // TODO: verificare se è corretto
            giudizio: removeHtmlTags(quadrimestre.giudizio ?? ""), // Rimuove i tag HTML
            materie: materie,
            dataVisualizzazione: quadrimestre.dataVisualizzazione,
            URL: quadrimestre.URL,
            letta: toBool(quadrimestre.letta, 'S'),
            visibile: toBool(quadrimestre.visibile, 'true') // Se false la scuola non l'ha pubblicata: non mostrarne i dati
        });
        
    }

    return result;
}