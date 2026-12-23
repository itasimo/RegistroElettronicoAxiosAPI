import { rc4key } from "@/configs";
import decode from "@/utils/decode.js";
import fromWindows1252 from "@/utils/fromWindows1252.js";
import rc4 from "@/utils/rc4.js";
import toLatin1 from "@/utils/toLatin1.js";
import toTitleCase from "@/utils/toTitleCase.js";

describe("toLatin1", () => {
    test("sostituisce i caratteri tipografici e lascia gli accenti", () => {
        expect(toLatin1("“Così” l’ora – 5 €…")).toBe("\"Così\" l'ora - 5 euro...");
        expect(toLatin1("a\u00A0b")).toBe("a b");
    });
    test("converte i testi dentro un oggetto e lascia il resto", () => {
        expect(toLatin1({ a: "’", b: { c: "—" }, n: 1, z: null })).toEqual({ a: "'", b: { c: "-" }, n: 1, z: null });
    });
    test("rifiuta quello che il registro non può scrivere", () => {
        expect(() => toLatin1("ok 👍")).toThrow("👍");
    });
});

describe("toTitleCase", () => {
    test.each([
        ["MARIO ROSSI", "Mario Rossi"], ["nicolò", "Nicolò"], ["D'ANGELO", "D'angelo"], ["", ""],
        ["ÈLIA", "Èlia"], // iniziale accentata
    ])("%s", (testo, atteso) => expect(toTitleCase(testo)).toBe(atteso));
});

test("i caratteri di Windows arrivano leggibili da ogni risposta", () => {
    const cifrato = Buffer.from(rc4(rc4key.new, JSON.stringify({ desc: "\u0093Gita\u0094 \u0096 l\u0092uscita costa 5\u0080\u0085", n: [1, null, "perché\u0081"] })), "binary").toString("base64");
    expect(decode(cifrato, false)).toEqual({ desc: "“Gita” – l’uscita costa 5€…", n: [1, null, "perché"] });
});

test("fromWindows1252: ogni codice come nella tabella di Windows", () => {
    const windows = new TextDecoder("windows-1252");
    for (let codice = 0x80; codice <= 0x9f; codice++) {
        const atteso = windows.decode(Uint8Array.of(codice));
        const assegnato = atteso.charCodeAt(0) !== codice;
        expect(fromWindows1252(String.fromCharCode(codice))).toBe(assegnato ? atteso : "");
    }
});
