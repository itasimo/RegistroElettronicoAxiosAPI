import { encode, decode, toTitleCase } from '@/utils';
import { VendorToken } from '@/configs';

/**
 * Lancia un errore se Axios non ha eseguito la richiesta. Come nell'app
 * ufficiale decide `errorcode` (0 = riuscita); se manca conta il messaggio.
 * @param {Object} json - Risposta decodificata
 */
export function checkResponse(json) {
    const code = json?.errorcode;
    const failed = code == null || code === "" ? !!json?.errormessage : Number(code) !== 0;
    if (failed) {
        throw new Error(
            `Axios ha risposto con un errore: "${json.errormessage || `codice ${code}`}"`
        );
    }
}

/**
 * Client for making HTTP requests to Axios API
 */
export default class AxiosClient {
    constructor() {
        this.vendorToken = VendorToken;
        this.baseURL = 'https://wsalu.axioscloud.it/webservice/AxiosCloud_Ws_Rest.svc';
    }

    /**
     * Makes a GET request to retrieve data
     * @param {String} action - Action to perform
     * @param {Object} studentInfo - Student information (CodiceFiscale, SessionGuid, VendorToken)
     * @param {String} application - Application name (e.g., "FAM")
     * @param {Object} addedData - Additional data to pass
     * @returns {Object} Parsed response
     */
    async get(action, studentInfo, application, addedData = {}) {
        const myHeaders = new Headers();
        myHeaders.append("X-Requested-With", "com.axiositalia.re.students");
        
        const requestOptions = {
            method: "GET",
            headers: myHeaders,
            redirect: "follow"
        };

        const requestInfo = {
            sCodiceFiscale: studentInfo.CodiceFiscale,
            sSessionGuid: studentInfo.SessionGuid,
            sCommandJSON: {
                sApplication: application,
                sService: action,
                data: addedData
            },
            sVendorToken: studentInfo.VendorToken
        };

        const response = await fetch(
            `${this.baseURL}/RetrieveDataInformation?json=${encode(requestInfo)}`,
            requestOptions
        );

        const rawJSON = await response.text();
        const finalJSON = decode(rawJSON);

        checkResponse(finalJSON);

        return finalJSON.response;
    }

    /**
     * Makes a POST request to execute a command
     * @param {String} requestBody - Request body to send
     * @returns {Object} Parsed response
     */
    async post(requestBody) {
        const myHeaders = new Headers();
        myHeaders.append("Content-Type", "application/json");

        const requestOptions = {
            method: "POST",
            headers: myHeaders,
            body: JSON.stringify({ JsonRequest: requestBody }),
            redirect: "follow"
        };

        const response = await fetch(`${this.baseURL}/ExecuteCommand`, requestOptions);
        const rawJSON = await response.text();
        
        return decode(rawJSON);
    }

    /**
     * Performs login and returns user session
     * @param {String} codiceFiscale - School fiscal code
     * @param {String} codiceUtente - User code
     * @param {String} password - User password
     * @returns {Object} User session and student info
     */
    async login(codiceFiscale, codiceUtente, password) {
        const myHeaders = new Headers();
        myHeaders.append("X-Requested-With", "com.axiositalia.re.students");

        const credentials = {
            sCodiceFiscale: codiceFiscale,
            sUserName: codiceUtente,
            sPassword: password,
            sAppName: "ALU_APP",
            sVendorToken: this.vendorToken
        };

        const url = `${this.baseURL}/Login2?json=${encode(credentials, 2)}`;

        const requestOptions = {
            method: "GET",
            headers: myHeaders,
            redirect: "follow"
        };

        const response = await fetch(url, requestOptions);
        const rawJSON = await response.text();
        const studenteInfo = decode(rawJSON);

        if (studenteInfo.errormessage) {
            throw new Error(`Axios ha risposto con un errore: "${studenteInfo.errormessage}"`);
        }

        return {
            usersession: studenteInfo.response.usersession,
            studente: {
                nome: toTitleCase(studenteInfo.response.nome),
                cognome: toTitleCase(studenteInfo.response.cognome),
                dataNascita: studenteInfo.response.dataNascita,
                QRCode: studenteInfo.response.sQR,
                idAlunno: studenteInfo.response.idAlunno,
                idUtente: studenteInfo.response.id, // `userId` delle notifiche push (e di GET_STUDENTI)
                pin: {
                    SD: studenteInfo.response.userPinSd,
                    RE: studenteInfo.response.userPinRe
                }
            },
            utenteAttivo: studenteInfo.response.utenteAttivo,
            // Primo accesso, password scaduta o temporanea: va cambiata con cambiaPassword
            deveCambiarePassword: studenteInfo.response.bUserMustChangePassword === true,
        };
    }

    /**
     * Chiede ad Axios di inviare per email una password temporanea
     * @param {String} codiceFiscale - School fiscal code
     * @param {String} codiceUtente - User code
     * @param {String} email - Email registrata nell'anagrafica dello studente
     * @returns {String} Messaggio di conferma di Axios
     */
    async resetPassword(codiceFiscale, codiceUtente, email) {
        const richiesta = {
            sCodiceFiscale: codiceFiscale,
            sUserName: codiceUtente,
            sPrivateMail: email,
            sVendorToken: this.vendorToken
        };

        // Come l'app ufficiale: dati cifrati direttamente dopo il "?", senza "json="
        const response = await fetch(
            `${this.baseURL}/resetPassword?${encode(richiesta)}&_=${Date.now()}`,
            {
                method: "GET",
                headers: new Headers({ "X-Requested-With": "com.axiositalia.re.students" }),
                redirect: "follow"
            }
        );
        const json = decode(await response.text());
        checkResponse(json);

        // Se i dati non corrispondono la richiesta "riesce" comunque: conta l'esito interno
        const { errorcode, errormsg, result } = json.response ?? {};
        if (Number(errorcode || 0) !== 0 || !/inviat/i.test(result ?? "")) {
            throw new Error(`Axios ha risposto con un errore: "${errormsg || result || "password non inviata"}"`);
        }
        return result;
    }
}
