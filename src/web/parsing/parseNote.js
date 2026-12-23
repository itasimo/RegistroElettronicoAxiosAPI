import { htmlParser, querySelector, querySelectorAll, getRowsFromTable } from "../utils";
import { convertLookup } from "@/utils";

/**
 * Parsea la pagina delle note nella stessa struttura dell'API mobile
 * @param {String} htmlString - HTML della sezione note del registro di classe
 * @returns {Array} Un solo elemento con tutte le note: il portale non le divide per quadrimestre
 */
export default function parseNote(htmlString) {
    const table = querySelector(htmlParser(htmlString), "table#table-note");
    if (!table) return [];

    const note = [];
    for (const row of getRowsFromTable(table)) {
        const cells = querySelectorAll(row, "td");
        if (cells.length < 4) continue; // Riga senza note

        // Due etichette: tipo di nota e destinatario
        const [tipoNota, tipo] = querySelectorAll(cells[1], "span").map((span) => span.textContent.trim());

        note.push({
            data: cells[0].textContent.trim().substring(0, 10), // "10/01/2026" seguito dal giorno della settimana
            tipo: convertLookup(tipo?.toLowerCase(), ["tutta la classe", "solo alunno"], ["Classe", "Studente"]) ?? null,
            tipoNota: convertLookup(tipoNota, ["Annotazioni", "Note disciplinari"], ["Annotazione", "Nota disciplinare"]) ?? null,
            docente: cells[3].textContent.trim(),
            nota: cells[2].textContent.trim(),
            letta: null, // Non implementato nella API WEB (DISPONIBILE NELL'API MOBILE)
            lettaDa: null, // Non implementato nella API WEB (DISPONIBILE NELL'API MOBILE)
            lettaIl: null, // Non implementato nella API WEB (DISPONIBILE NELL'API MOBILE)
        });
    }

    return [{
        quadrimestre: null, // Non implementato nella API WEB (DISPONIBILE NELL'API MOBILE)
        note,
    }];
}
