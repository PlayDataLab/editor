const GSI_URL = 'https://accounts.google.com/gsi/client';
const API_URL = 'https://apis.google.com/js/api.js';

// Fresh module for each test: the service caches the loaded scripts and the sign-in token.
const loadService = () => {
    let service;
    jest.isolateModules(() => {
        service = require('../../../src/lib/google/google-drive-service.js');
    });
    return service;
};

const findScript = url => document.head.querySelector(`script[src="${url}"]`);
const countScripts = url => document.head.querySelectorAll(`script[src="${url}"]`).length;

// Lets pending promise callbacks run.
const flushPromises = () => new Promise(resolve => setTimeout(resolve, 0));

describe('google-drive-service', () => {
    beforeEach(() => {
        document.head.innerHTML = '';
        global.gapi = {load: jest.fn((name, {callback}) => callback())};
    });
    afterEach(() => {
        delete global.gapi;
        delete global.google;
    });

    describe('loadGoogleScripts', () => {
        test('does not request anything from Google until it is called', () => {
            loadService();
            expect(document.head.querySelectorAll('script')).toHaveLength(0);
        });

        test('loads the scripts and the picker only once', async () => {
            const {loadGoogleScripts} = loadService();
            const loaded = loadGoogleScripts();
            loadGoogleScripts();
            findScript(GSI_URL).onload();
            findScript(API_URL).onload();
            await loaded;

            expect(countScripts(GSI_URL)).toBe(1);
            expect(countScripts(API_URL)).toBe(1);
            expect(global.gapi.load).toHaveBeenCalledTimes(1);
            expect(global.gapi.load.mock.calls[0][0]).toBe('picker');

            await loadGoogleScripts();
            expect(countScripts(GSI_URL)).toBe(1);
            expect(global.gapi.load).toHaveBeenCalledTimes(1);
        });

        test('requests a script again after it failed to load', async () => {
            const {loadGoogleScripts} = loadService();
            const failed = loadGoogleScripts();
            findScript(GSI_URL).onerror();
            findScript(API_URL).onload();
            await expect(failed).rejects.toThrow(GSI_URL);
            expect(findScript(GSI_URL)).toBeNull();

            const retried = loadGoogleScripts();
            expect(countScripts(GSI_URL)).toBe(1);
            expect(countScripts(API_URL)).toBe(1); // the one that loaded is kept
            findScript(GSI_URL).onload();
            await expect(retried).resolves.toBeDefined();
        });
    });

    describe('signIn', () => {
        let tokenClientConfig;

        beforeEach(() => {
            tokenClientConfig = null;
            global.google = {
                accounts: {
                    oauth2: {
                        initTokenClient: jest.fn(config => {
                            tokenClientConfig = config;
                            return {requestAccessToken: jest.fn()};
                        })
                    }
                }
            };
        });

        test('keeps the token when the user signs in', async () => {
            const {hasValidToken, signIn} = loadService();
            expect(hasValidToken()).toBe(false);

            const signedIn = signIn();
            tokenClientConfig.callback({access_token: 'token', expires_in: '3599'});
            await signedIn;

            expect(hasValidToken()).toBe(true);
        });

        test('rejects with the error type when the popup does not complete', async () => {
            const {hasValidToken, signIn, SIGN_IN_ERRORS} = loadService();

            const closed = signIn();
            tokenClientConfig.error_callback({type: SIGN_IN_ERRORS.POPUP_CLOSED});
            await expect(closed).rejects.toMatchObject({type: SIGN_IN_ERRORS.POPUP_CLOSED});

            const blocked = signIn();
            tokenClientConfig.error_callback({type: SIGN_IN_ERRORS.POPUP_FAILED_TO_OPEN});
            await expect(blocked).rejects.toMatchObject({type: SIGN_IN_ERRORS.POPUP_FAILED_TO_OPEN});

            expect(hasValidToken()).toBe(false);
        });

        test('rejects with the OAuth error when access is not granted', async () => {
            const {hasValidToken, signIn} = loadService();

            const denied = signIn();
            tokenClientConfig.callback({error: 'access_denied'});
            await expect(denied).rejects.toMatchObject({type: 'access_denied'});
            await flushPromises();

            expect(hasValidToken()).toBe(false);
        });
    });
});
