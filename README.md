# Axios API

Parto dicendo che questa è un wrapper dell'API nativa di Axios con lo scopo di facilitare la richiesta di informazioni.
Per portare a termine questo progetto abbiamo dovuto decompilare le applicazioni Axios, [intercettare le richieste](https://github.com/httptoolkit) e perdere tanti neuroni nel processo. Quindi spero di riassumere tutto in questo documento, in caso di domande non esitate a [contattarmi](mailto:ita.simo013+axiosAPI@gmail.com)

## Python

È disponiblie un [implementazione in Python dell'API](https://github.com/Invy55/AxiosStAPI) fatta dal mio teammate [Invy55](https://github.com/Invy55)


## Crittografia Axios

La crittografia di Axios è poco sicura, essa consiste infatti da una cifratura RC4 una criptazione a Base64 e una cifratura URL.
Quindi per l'encoding il grafico sarà in questo modo
```
RC4 -> Base64 -> URL encoding
````
L'unico caso in cui l'encoding cambia è nel login dove per offuscare le credenziali nel modo più sicuro possibile hanno deciso di ripetere la cifratura url la bellezza di 2 volte complicando il grafico di molto:
```
RC4 -> Base64 -> URL encoding -> URL encoding
````
Se non si fosse capito sono ironico essendo che questo metodo è molto inefficiente basandosi sulla cifratura RC4 che è un algoritmo noto per le sue vulnerabilità.
Il codice per l'encoding è il seguente:
```js
function AxiosEncode(json, num = 1) {

    let encoded = rc4(rc4key, JSON.stringify(json));

    encoded = btoa(encoded);

    for (let i = 0; i < num; i++) {
        encoded = encodeURIComponent(encoded)
    }

    return encoded;
}

// Funzioni normali
AxiosEncode(requestJSON)

// Funzione di Login
AxiosEncode(requestJSON, 2)
```

Per decodificare bisogna solo riscriverei passaggi all'inverso

```js
function AxiosDecode(value, jsdec = true) {

    value = jsdec ? JSON.parse(value) : value;
    let newresp;

    // URL decode la risposta finché non è più possibile
    while (true) {
        newresp = decodeURIComponent(value);
        if (newresp == value) {
            break;
        } else {
            value = newresp;
        }
    }

    let decoded = rc4(rc4key, atob(value));

    decoded = JSON.parse(decoded);

    return decoded;
}
```
Abbiamo anche messo un loop che decodifica la cifratura URL finché non è più possibile in modo da non doverlo specificare nei parametri.

### Sito
Nel caso servisse abbiamo creato un sito per criptare e decriptare seguendo questi parametri ( [**sito**](https://invy55.win/axios/roba.html) )


## Login

Per effettuare il login bisogna fare una richiesta GET a questo endpoint.

```http
GET https://wsalu.axioscloud.it/webservice/AxiosCloud_Ws_Rest.svc/Login2
```

Come parametri vanno inseriti i seguenti:

```json
{
    "sCodiceFiscale":"{{CodiceFiscale}}",
    "sUserName":"{{UserName}}",
    "sPassword":"{{Password}}",
    "sAppName":"ALU_APP",
    "sVendorToken":"{{vendorAlu}}"
}
```

##### Ma perché fare il login in primo luogo?

Oltre a contenere informazioni rilevanti al customer (la scuola) e l'alunno (tra cui il JSON del QR Code) la risposta contiene un parametro chiamato `usersession` che è necessario per tutte le altre richieste, poiché serve ad axios per determinare lo studente e la classe.

## Richieste POST Login

Per tutte le richieste fatte dopo aver eseguito il login (poiché è necessario fare il login per ottenre il parametro `usersession`) l'endpoint[^1] cambia e diventa:

```http
GET https://wsalu.axioscloud.it/webservice/AxiosCloud_Ws_Rest.svc/RetrieveDataInformation
```

D'ora in poi l'API userà sempre questo endpoint.

### Dall'app al sito: `usersession`

Se si preferisce usare l'API della versione web del registro rispetto alla versione dell'APP si può convertire il parametro `usersession` nel cookie `SessionId` che andrà alla fine dell'endpoint della richiesta ([Guarda il documento rispettivo](./docs/WEB Conversion.md)).

Dunque la richiesta per convertire da `usersession` al cookie `SessionId` deve essere fatta all'endpoint[^1] con i parametri seguenti:

```json
{
    "sCodiceFiscale":"{{CodiceFiscale}}",
    "sSessionGuid":"{{usersession}}",
    "sCommandJSON":{
        "sApplication":"FAM",
        "sService":"GET_URL_WEB"
    },
    "sVendorToken":"{{vendorAlu}}"
}

```

Sono poi da estrarre dalla risposta i parametri `action`, `parameters` e `url`.

## Richieste
Dopo questa piccola intro su come funziona l'API nativa che spero non dovrete mai toccare è il momento di parlare sul come fare le richieste usando questa riscrittura.


In `index.js`
```js
import AxiosAPI from './index.js';

const api = new AxiosAPI();
```


La prima richiesta da fare è quella del login che avrà come valore di ritorno il parametro `usersession` necessario per le richieste a venire.

```js
const api = new AxiosAPI();
const loginResult = await api.login('CodiceFiscale', 'username', 'Password');
```

### Richieste generiche
```js
const compiti = await api.get('compiti');
const voti = await api.get('voti');
const orario = await api.get('orario');
```

### Timeline
```js
const timeline = await api.getTimeline('01/02/2024');
```

> L'istanza `api` conserva le informazioni della sessione internamente dopo il login, quindi non è necessario passare `codiceFiscale` e `usersession` a ogni chiamata.

### Mobile - scrittura

Oltre alle letture, l'API espone alcuni metodi di scrittura. Se Axios rifiuta il comando viene lanciato un errore.

#### Opzioni

Quando un metodo richiede una scelta vuole l'**indice** (da 0) in un elenco di testi preparato dall'API, che contiene solo le opzioni attive per la scuola. I codici di Axios restano interni.

```js
const motivi = await api.getOpzioni("motivi"); // ["Motivi familiari", "Visita medica", ...]
await api.giustificaAssenza(assenza, motivi.indexOf("Visita medica"));
```

| Elenco | Usato da |
| --- | --- |
| `getOpzioni("motivi")` | `giustificaAssenza` (vuoto se la scuola non chiede il motivo) |
| `getOpzioni("permessi")` | `inserisciPermesso`, `modificaPermesso` (vuoto se la scuola non accetta richieste) |
| `getOpzioni("studenti")` | `selezionaAlunno` |
| `getOpzioni("anni")` | `web.setEnvironment` |
| `getOpzioni("pagelle")` | `web.getPagellaPdfUrl` (solo le pagelle stampabili; richiede la sessione web) |
| `comunicazione.risposta.opzioniRisposta` | `rispondiComunicazione` |

Leggere l'elenco subito prima di usare l'indice, senza salvarlo: se è cambiato, o se l'indice non esiste (anche il `-1` di `indexOf`), viene lanciato un errore e non viene inviato niente.

#### Permessi

`inserisciPermesso` corrisponde alla richiesta mobile `APP_PROCESS_DIRECT` / `PERMESSO_INSERT`:

```js
const tipi = await api.getOpzioni("permessi"); // es. ["Ritardo/Entrata posticipata", "Uscita anticipata", "Assenza"]
const esito = await api.inserisciPermesso({
    tipo: tipi.indexOf("Uscita anticipata"),
    data: "07/10/2026",   // "dd/mm/yyyy" oppure "yyyy-mm-dd"
    orario: "12:30",      // solo per entrate e uscite
    ora: "5",             // ora di lezione (5 = quinta ora), NON una durata; solo per entrate e uscite
    motivo: "Uscita anticipata"
});
```

- `tipo`, `data` e la sessione sono obbligatori; `orario`, `ora` e `motivo` sono opzionali.
- `idAlunno` e `pin` vengono presi dalla sessione; se mancanti l'API recupera l'alunno con `get('studente')`.
- Gli errori di Axios (`errorcode` / `errormessage`) vengono lanciati come eccezioni.

Per le richieste non ancora autorizzate (`richiesteDaAutorizzare`) e per i permessi inseriti dalla scuola (`permessiDaAutorizzare`):

```js
await api.modificaPermesso(permesso.id, { tipo: 1, data: "07/10/2026", orario: "12:00", ora: "4", motivo: "Visita" });
await api.eliminaPermesso(permesso.id);
await api.autorizzaPermesso(permesso.id);
```

Comunicazioni:

```js
await api.segnaComunicazioneLetta(comunicazione); // servono `id` e `idAlunno`
await api.rispondiComunicazione(comunicazione, { scelta: 0, testo: "..." }); // secondo `comunicazione.risposta.tipoRisposta`
```

`giustificaAssenza` corrisponde alla richiesta mobile `APP_PROCESS_QUEUE` / `ASSENZE_GIUSTIFICA`:

```js
// assenza: un elemento restituito da api.get('assenze')
const motivi = await api.getOpzioni('motivi');
const esito = await api.giustificaAssenza(assenza, motivi.indexOf("Motivi di salute")); // "OK"
```

- Se `motivi` è vuoto la scuola non chiede il motivo: `api.giustificaAssenza(assenza)`.
- `idAlunno` e `pin` vengono presi dalla sessione, come per `inserisciPermesso`.
- Vale anche per ritardi, uscite e rientri. Se `giustificabile` è `false` viene lanciato un errore.

> **Attenzione**: si tratta di richieste di **scrittura** verso il registro. Verificare sempre di riferirsi alla scuola giusta prima di usarla.

### Password dimenticata o da cambiare

```js
// Senza login: Axios invia una password temporanea e quella attuale smette di funzionare
await api.resetPassword('CodiceFiscale', 'username', 'email registrata a scuola');

const { deveCambiarePassword } = await api.login('CodiceFiscale', 'username', 'Password temporanea');
if (deveCambiarePassword) {
    await api.cambiaPassword('Password temporanea', 'Nuova password');
    await api.login('CodiceFiscale', 'username', 'Nuova password');
}
```

### Account con più studenti

```js
const studenti = await api.getOpzioni('studenti'); // stesso ordine di api.get('studenti')
await api.selezionaAlunno(1); // vale per le richieste e i comandi mobile, non per api.web
```

### Azioni Supportate

Mobile (tramite `api.get`):
- [X] Argomenti
- [X] Assenze
- [X] Compiti
- [X] Comunicazioni
- [X] Curriculum
- [X] Note
- [X] Orario
- [X] Pagella
- [X] Permessi
- [X] Studente
- [X] Studenti (tutti quelli dell'account)
- [X] Periodi (quadrimestri con le date)
- [X] Timeline
- [X] Verifiche
- [X] Voti

Web (tramite `api.web` - richiede `await api.web.toWEBSession()`):
- [X] Comunicazioni (⚠️ tempo di esecuzione ~0.32s per comunicazione)
- [X] Anagrafico
- [X] Curriculum
- [X] Documenti
- [X] Orario
- [X] Assenze
- [X] Argomenti
- [X] Compiti
- [X] Verifiche
- [X] Note
- [X] Voti
- [X] Pagella
- [X] Pagoscuola (il link per pagare si chiede con `api.web.getPagoscuolaUrl(pagamento, email)`)
- [X] Libri

Non supportate / disabilitate (WEB):
- [ ] Deleghe
- [ ] Permessi (parser incompleto)
- [ ] Colloqui
- [ ] Collabora
- [ ] Sportello Digitale / Sportello Didattico
- [ ] Corsi e Laboratori
- [ ] ComUnica

## Conclusione
Speriamo di aver fatto risparmiare dei neuroni a chi si voglia usare l'API di axios. Vi ripeto che in caso di domande di non esitate a [contattarmi](mailto:ita.simo013+axiosAPI@gmail.com).
Con ❤ da Marco e Simo

[^1]: GET https://wsalu.axioscloud.it/webservice/AxiosCloud_Ws_Rest.svc/RetrieveDataInformation