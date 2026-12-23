import { jest } from "@jest/globals";
import AxiosAPI from "@/index.js";
import extractCookie from "@/web/utils/extractCookie.js";
import { dataset, decodeHtmlEntities, innerText } from "@/web/utils/htmlHelpers.js";

const fetchOriginale = globalThis.fetch;
afterEach(() => (globalThis.fetch = fetchOriginale));

function conSessione() {
    const api = new AxiosAPI();
    Object.assign(api.web, { sessionID: "s", axToken: "a", redirectUrl: "https://r" });
    return api;
}
const rispondi = (testo) => (globalThis.fetch = jest.fn(async () => ({ ok: true, text: async () => testo, json: async () => JSON.parse(testo) })));

test("pagelle: solo quelle con la stampa, chieste una volta per anno", async () => {
    const api = conSessione();
    const web = api.web.webclient;
    jest.spyOn(web, "get").mockResolvedValue(`<select id="fiFrazId"><option></option>
        <option value="t1">PRIMO QUADRIMESTRE (14/09/2025 - 15/01/2026)</option><option value="t2">SCRUTINIO FINALE (16/01/2026 - 08/06/2026)</option></select>`);
    const post = jest.spyOn(web, "post").mockImplementation(async (azione, body) =>
        azione === "FAMILY_PAGELLA"
            ? { html: body.includes("t2") ? `<a class="export-family-stampa" data-action="STAMPA" data-mod="m" data-namef="n" data-others="o"></a>` : "<p></p>" }
            : { errorcode: "0", json: JSON.stringify({ cf: "CF", fileRef: "file.pdf" }) });

    expect(await api.getOpzioni("pagelle")).toEqual(["SCRUTINIO FINALE"]);
    await api.getOpzioni("pagelle");
    expect(post).toHaveBeenCalledTimes(2);

    expect(await api.web.getPagellaPdfUrl(0)).toMatch(/^https:\/\/.*file\.pdf/);
    expect(JSON.parse(post.mock.calls.at(-1)[1])).toEqual({ reportname: "m", filename: "n", fsOthers: "o" });
    await expect(api.web.getPagellaPdfUrl(1)).rejects.toThrow("Opzione non valida");
    await expect(new AxiosAPI().getOpzioni("pagelle")).rejects.toThrow();
});

test("risposte del portale: HTML, errori e testo inatteso", async () => {
    const { webclient } = conSessione().web;
    rispondi(JSON.stringify({ errorcode: "0", html: "<p>ok</p>" }));
    expect(await webclient.get("X")).toBe("<p>ok</p>");
    expect(fetch.mock.calls[0][1].headers.get("RVT")).toBe("a");
    rispondi(JSON.stringify({ errorcode: "-1", errormsg: "Sessione scaduta" }));
    await expect(webclient.get("X")).rejects.toThrow("Sessione scaduta");
    rispondi("Errore [-1] - No");
    await expect(webclient.post("X", "{}")).rejects.toThrow("Axios ha risposto con un errore");
    rispondi("<html>");
    await expect(webclient.get("X")).rejects.toThrow("Failed to parse");
});

test("setEnvironment: controlla l'anno confermato dal portale", async () => {
    const { webclient } = conSessione().web;
    const conferma = (anno) => rispondi(JSON.stringify({ errorcode: "0", json: btoa(`{"annoscolastico":"${anno}"}`) }));
    conferma("2024/2025");
    expect(await webclient.setEnvironment("2024/2025")).toBe(true);
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ TEXTanno_scolastico: "2024" });
    conferma("2026/2027");
    await expect(webclient.setEnvironment("2024/2025")).rejects.toThrow("Failed to set environment");
    await expect(webclient.setEnvironment("2024/2026")).rejects.toThrow("Invalid environment format");
});

test("getPagoscuolaUrl: servono avviso ed email", async () => {
    const api = conSessione();
    rispondi(JSON.stringify({ json: JSON.stringify({ data: { url: "https://paga" } }) }));
    expect(await api.web.getPagoscuolaUrl("token", "ada@example.com")).toBe("https://paga");
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({ pdf: "token", mail: "ada@example.com" });
    rispondi("{}");
    await expect(api.web.getPagoscuolaUrl("token", "ada@example.com")).rejects.toThrow("non disponibile");
    await expect(api.web.getPagoscuolaUrl("token", "")).rejects.toThrow("email");
    await expect(new AxiosAPI().web.getPagoscuolaUrl("token", "a@b.c")).rejects.toThrow();
});

test("cookie, attributi data- ed entità HTML", () => {
    expect(extractCookie("A=1; path=/, ASP.NET_SessionId=vecchio; path=/, ASP.NET_SessionId=nuovo; HttpOnly", "ASP.NET_SessionId")).toBe("nuovo");
    expect(extractCookie("A=1", "B")).toBeNull();
    expect(extractCookie(null, "B")).toBeNull();
    expect(dataset(`<a data-source-filename="x" data-root='y' class="z"></a>`)).toEqual({ sourceFilename: "x", root: "y" });
    expect(dataset(null)).toEqual({});
    expect(decodeHtmlEntities("L&#39;&#xE8; &lt;b&gt; &ignota;")).toBe("L'è <b> &ignota;");
    expect(innerText("<b>Ammesso</b><script>x</script>&nbsp;")).toBe("Ammesso");
});
