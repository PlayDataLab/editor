/* global google, gapi */ // loaded on demand by loadGoogleScripts()
import log from '../log';
import {getProjectFilename} from '../../containers/sb3-downloader.jsx';
import {projectTitleInitialState} from '../../reducers/project-title';

// Defined in the data viewer extension (scratch-vm) and injected by webpack.config.js.
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const GOOGLE_API_KEY = process.env.GOOGLE_API_KEY;
const GOOGLE_SCOPES = 'https://www.googleapis.com/auth/drive.file';

const DRIVE_FILES_URL = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_URL = 'https://www.googleapis.com/upload/drive/v3/files';
const SCRATCH_MIME_TYPE = 'application/x-scratch3';
const FOLDER_MIME_TYPE = 'application/vnd.google-apps.folder';
// Pickers show folders (to navigate) + .sb3 files only.
const BROWSE_MIME_TYPES = [FOLDER_MIME_TYPE, SCRATCH_MIME_TYPE, 'application/octet-stream'].join(',');
const UPLOAD_BOUNDARY = '---------------------------scratch_drive_boundary';
// Renew the token a bit before Google says it expires.
const TOKEN_EXPIRY_MARGIN_MS = 60 * 1000;

// One entry per picker tab. Order here is the order of the tabs.
const PICKER_TABS = [
    {label: 'My Drive', configure: view => view.setOwnedByMe(true)},
    {label: 'Shared with me', configure: view => view.setOwnedByMe(false)},
    {label: 'Shared drives', configure: view => view.setEnableDrives(true)},
    {label: 'Starred', configure: view => view.setStarred(true)}
];

const isSb3 = name => /\.sb3$/i.test(name);
const escapeDriveQuery = value => value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

/**
 * Calls the Drive API as the signed-in user.
 * @param {string} url Drive API url.
 * @param {object} options fetch options plus the user's `token`.
 * @returns {Promise<Response>} the successful response.
 */
const driveFetch = async (url, {token, headers, ...options}) => {
    const response = await fetch(url, {
        ...options,
        headers: {...headers, Authorization: `Bearer ${token}`}
    });
    if (!response.ok) {
        throw new Error(`Drive request failed: HTTP ${response.status} (${url})`);
    }
    return response;
};

// Returns the file named `name` inside the folder, or undefined.
const findFileInFolder = async (name, folderId, token) => {
    const params = new URLSearchParams({
        q: `'${folderId}' in parents and name = '${escapeDriveQuery(name)}' and trashed = false`,
        fields: 'files(id)',
        supportsAllDrives: 'true',
        includeItemsFromAllDrives: 'true'
    });
    const response = await driveFetch(`${DRIVE_FILES_URL}?${params}`, {token});
    const {files} = await response.json();
    return files[0];
};

const downloadFile = async (fileId, token) => {
    const response = await driveFetch(`${DRIVE_FILES_URL}/${fileId}?alt=media&supportsAllDrives=true`, {token});
    return response.arrayBuffer();
};

// ---------- Google scripts ----------

// Nothing is requested from Google until the user chooses a Drive action.
const GOOGLE_SIGN_IN_SCRIPT_URL = 'https://accounts.google.com/gsi/client';
const GOOGLE_API_SCRIPT_URL = 'https://apis.google.com/js/api.js';

const scriptPromises = {};

const loadScript = url => {
    if (!scriptPromises[url]) {
        scriptPromises[url] = new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = url;
            script.async = true;
            script.onload = resolve;
            script.onerror = () => {
                script.remove();
                delete scriptPromises[url]; // so that "Try again" requests it again
                reject(new Error(`Could not load ${url}`));
            };
            document.head.appendChild(script);
        });
    }
    return scriptPromises[url];
};

let pickerPromise = null;

const loadPicker = () => {
    if (!pickerPromise) {
        pickerPromise = new Promise((resolve, reject) => {
            gapi.load('picker', {
                callback: resolve,
                onerror: () => {
                    pickerPromise = null;
                    reject(new Error('Could not load the Google Picker API'));
                }
            });
        });
    }
    return pickerPromise;
};

/**
 * Loads Google's sign-in and picker scripts. Safe to call many times.
 * @returns {Promise} resolves once signIn() and the Drive pickers can be used.
 */
export const loadGoogleScripts = () => Promise.all([
    loadScript(GOOGLE_SIGN_IN_SCRIPT_URL),
    loadScript(GOOGLE_API_SCRIPT_URL).then(loadPicker)
]);

// ---------- Auth ----------

// Error types of an incomplete sign-in, as reported by Google Identity Services.
export const SIGN_IN_ERRORS = {
    POPUP_CLOSED: 'popup_closed',
    POPUP_FAILED_TO_OPEN: 'popup_failed_to_open'
};

let cachedToken = null;
let cachedTokenExpiresAt = 0;

/**
 * @returns {boolean} true if the user signed in and the access token has not expired yet.
 */
export const hasValidToken = () => Boolean(cachedToken) && Date.now() < cachedTokenExpiresAt;

const getToken = () => {
    if (!hasValidToken()) {
        throw new Error('Google Drive was used without a valid sign-in: call signIn() first');
    }
    return cachedToken;
};

const signInError = type => Object.assign(new Error(`Google sign-in did not complete: ${type}`), {type});

/**
 * Opens Google's sign-in popup. Browsers only allow popups right after a user action, so call this
 * directly from a click handler, after loadGoogleScripts() has resolved.
 * @returns {Promise} resolves when the user has signed in; rejects with an error whose `type` is
 *     one of SIGN_IN_ERRORS, or the OAuth error code (e.g. 'access_denied').
 */
export const signIn = () => new Promise((resolve, reject) => {
    const client = google.accounts.oauth2.initTokenClient({
        client_id: GOOGLE_CLIENT_ID,
        scope: GOOGLE_SCOPES,
        // Called when the authorization flow finishes, successfully or with an OAuth error.
        callback: response => {
            if (response.error) {
                reject(signInError(response.error));
                return;
            }
            cachedToken = response.access_token;
            cachedTokenExpiresAt = Date.now() + (Number(response.expires_in) * 1000) - TOKEN_EXPIRY_MARGIN_MS;
            resolve();
        },
        // Called when the popup never completes the flow (closed by the user, blocked by the browser...).
        error_callback: error => reject(signInError(error.type))
    });
    client.requestAccessToken();
});

// ---------- Picker ----------

// One tab per Drive area, showing folders and .sb3 files.
// selectFolders: true  -> clicking a folder selects it (save)
// selectFolders: false -> clicking a folder just navigates into it (open)
const createBrowseViews = selectFolders => PICKER_TABS.map(({label, configure}) => configure(
    new google.picker.DocsView(google.picker.ViewId.DOCS)
        .setIncludeFolders(true)
        .setSelectFolderEnabled(selectFolders)
        .setMode(google.picker.DocsViewMode.LIST)
        .setMimeTypes(BROWSE_MIME_TYPES)
).setLabel(label));

const showPicker = async ({token, title, selectFolders, onPicked}) => {
    await loadGoogleScripts();

    const builder = new google.picker.PickerBuilder()
        .setOAuthToken(token)
        .setDeveloperKey(GOOGLE_API_KEY)
        // The Cloud project number (the prefix of the client ID): with the drive.file scope,
        // it lets the app open the files picked here even if it did not create them.
        .setAppId(GOOGLE_CLIENT_ID.split('-')[0])
        .setTitle(title)
        .setLocale('en')
        .enableFeature(google.picker.Feature.SUPPORT_DRIVES)
        .setCallback(data => {
            if (data.action === google.picker.Action.PICKED) {
                onPicked(data.docs[0]);
            }
        });

    createBrowseViews(selectFolders).forEach(view => builder.addView(view));
    builder.build().setVisible(true);
};

// ---------- Save ----------

const buildMultipartBody = (metadata, blob) => new Blob([
    `--${UPLOAD_BOUNDARY}\r\n`,
    'Content-Type: application/json; charset=UTF-8\r\n\r\n',
    JSON.stringify(metadata),
    `\r\n--${UPLOAD_BOUNDARY}\r\n`,
    `Content-Type: ${SCRATCH_MIME_TYPE}\r\n\r\n`,
    blob,
    `\r\n--${UPLOAD_BOUNDARY}--`
]);

// Creates a new file in `folderId`, or overwrites `fileId` when given.
const uploadProject = async (vm, {fileName, folderId, fileId}, token, {onStarted, onSucceeded, onFailed}) => {
    const isUpdate = Boolean(fileId);
    const metadata = isUpdate ?
        {mimeType: SCRATCH_MIME_TYPE} :
        {name: fileName, mimeType: SCRATCH_MIME_TYPE, parents: [folderId]};

    onStarted();
    try {
        const blob = await vm.saveProjectSb3();
        const url = `${DRIVE_UPLOAD_URL}${isUpdate ? `/${fileId}` : ''}?uploadType=multipart&supportsAllDrives=true`;
        await driveFetch(url, {
            token,
            method: isUpdate ? 'PATCH' : 'POST',
            headers: {'Content-Type': `multipart/related; boundary=${UPLOAD_BOUNDARY}`},
            body: buildMultipartBody(metadata, blob)
        });
        onSucceeded();
    } catch (err) {
        log.error('Error uploading project to Drive:', err);
        // Hide the "saving" message before alert(), which blocks the page.
        onFailed();
        alert('The project could not be saved to Drive.'); // eslint-disable-line no-alert
    }
};

const handleSavePick = async (vm, fileName, doc, token, callbacks) => {
    // User picked an existing .sb3 file: overwrite it.
    if (doc.mimeType !== FOLDER_MIME_TYPE) {
        if (confirm(`Replace "${doc.name}" with the current project?`)) { // eslint-disable-line no-alert
            await uploadProject(vm, {fileName: doc.name, fileId: doc.id}, token, callbacks);
        }
        return;
    }

    // User picked a folder: check for a file with the same name first.
    let existing = null;
    try {
        existing = await findFileInFolder(fileName, doc.id, token);
    } catch (err) {
        log.warn('Could not check for an existing file in Drive:', err);
    }
    if (existing) {
        if (confirm(`"${fileName}" already exists in this folder. Replace it?`)) { // eslint-disable-line no-alert
            await uploadProject(vm, {fileName, fileId: existing.id}, token, callbacks);
        }
        return;
    }
    await uploadProject(vm, {fileName, folderId: doc.id}, token, callbacks);
};

const noop = () => {};

/**
 * Lets the user pick a Drive folder (or an existing .sb3) and saves the current project there.
 * Requires a valid sign-in (see hasValidToken and signIn).
 * @param {VirtualMachine} vm the Scratch VM holding the project.
 * @param {string} projectTitle the project title, which names the .sb3 file as "Save to your computer" does.
 * @param {object} callbacks progress callbacks, used to show Scratch's "saving" alerts:
 *     onStarted, onSucceeded and onFailed.
 */
export const saveToDrive = async (vm, projectTitle, {onStarted = noop, onSucceeded = noop, onFailed = noop} = {}) => {
    const fileName = getProjectFilename(projectTitle, projectTitleInitialState);
    const callbacks = {onStarted, onSucceeded, onFailed};
    try {
        const token = getToken();

        await showPicker({
            token,
            title: 'Click a folder to save into it (or a .sb3 file to replace it)',
            selectFolders: true,
            onPicked: doc => handleSavePick(vm, fileName, doc, token, callbacks)
        });
    } catch (err) {
        log.error('Error in save to Drive flow:', err);
    }
};

// ---------- Open ----------

/**
 * Lets the user pick a .sb3 from their Drive. Requires a valid sign-in (see hasValidToken and signIn).
 * @param {function} onLoadFromSource receives {name, fetchData}, the shape expected by
 *     SBFileUploaderHOC's onStartLoadingFromSource, which handles the actual loading.
 */
export const openFromDrive = async onLoadFromSource => {
    try {
        const token = getToken();

        await showPicker({
            token,
            title: 'Select a Scratch project',
            selectFolders: false,
            onPicked: file => {
                // The picker can't filter by extension, so double-check here.
                if (!file.name || !isSb3(file.name)) {
                    alert('Please select a .sb3 file.'); // eslint-disable-line no-alert
                    return;
                }
                onLoadFromSource({name: file.name, fetchData: () => downloadFile(file.id, token)});
            }
        });
    } catch (err) {
        log.error('Error opening Google Drive Picker:', err);
    }
};
