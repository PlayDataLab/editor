import classNames from 'classnames';
import keyMirror from 'keymirror';
import PropTypes from 'prop-types';
import React from 'react';
import {defineMessages, FormattedMessage} from 'react-intl';

import Box from '../box/box.jsx';
import Dots from '../connection-modal/dots.jsx';
import Modal from '../../containers/modal.jsx';

import backIcon from '../connection-modal/icons/back.svg';
import driveIcon from './icon--google-drive.svg';

import connectionStyles from '../connection-modal/connection-modal.css';
import styles from './google-drive-modal.css';

const PHASES = keyMirror({
    loading: null,
    ready: null,
    signingIn: null,
    error: null
});

const ERRORS = keyMirror({
    scriptsFailed: null,
    popupBlocked: null,
    signInFailed: null
});

const STEP_COUNTER = {
    [PHASES.loading]: 0,
    [PHASES.ready]: 1,
    [PHASES.signingIn]: 2
};

const instructions = {
    [PHASES.loading]: (
        <FormattedMessage
            defaultMessage="Connecting to Google…"
            description="Shown while the Google sign-in is being prepared"
            id="gui.googleDriveModal.loading"
        />
    ),
    [PHASES.signingIn]: (
        <FormattedMessage
            defaultMessage="Finish signing in in the Google window."
            description="Shown while the Google sign-in window is open"
            id="gui.googleDriveModal.signingIn"
        />
    )
};

// Numbered steps shown before signing in, in the same style as the micro:bit connection help.
const signInSteps = Object.values(defineMessages({
    instructions: {
        defaultMessage: 'Sign in with your Google account to save and open projects on Google Drive.',
        description: 'Asks the user to sign in to Google before using Google Drive',
        id: 'gui.googleDriveModal.instructions'
    },
    popupNotice: {
        defaultMessage: 'Click Connect: a Google pop-up window will open for you to sign in.',
        description: 'Warns the user that the Google sign-in opens in a pop-up window',
        id: 'gui.googleDriveModal.popupNotice'
    }
}));

const SignInSteps = () => (
    <div className={connectionStyles.scratchLinkHelp}>
        {signInSteps.map((step, index) => (
            <div
                className={connectionStyles.scratchLinkHelpStep}
                key={step.id}
            >
                <div className={connectionStyles.helpStepNumber}>
                    {index + 1}
                </div>
                <div className={styles.stepText}>
                    <FormattedMessage {...step} />
                </div>
            </div>
        ))}
    </div>
);

const errorMessages = {
    [ERRORS.scriptsFailed]: (
        <FormattedMessage
            defaultMessage="Could not connect to Google. Check your internet connection."
            description="Shown when the Google sign-in could not be loaded"
            id="gui.googleDriveModal.error.scriptsFailed"
        />
    ),
    [ERRORS.popupBlocked]: (
        <FormattedMessage
            defaultMessage="Your browser blocked the Google sign-in window. Allow pop-ups for this site and try again."
            description="Shown when the browser blocked the Google sign-in popup"
            id="gui.googleDriveModal.error.popupBlocked"
        />
    ),
    [ERRORS.signInFailed]: (
        <FormattedMessage
            defaultMessage="Google sign-in did not complete."
            description="Shown when the Google sign-in failed or access was not granted"
            id="gui.googleDriveModal.error.signInFailed"
        />
    )
};

const GoogleDriveModalComponent = props => (
    <Modal
        className={connectionStyles.modalContent}
        contentLabel="Google Drive"
        headerClassName={connectionStyles.header}
        headerImage={driveIcon}
        id="googleDriveModal"
        onRequestClose={props.onCancel}
    >
        <Box className={connectionStyles.body}>
            <Box className={connectionStyles.activityArea}>
                {props.phase === PHASES.ready ? <SignInSteps /> : (
                    <div className={styles.message}>
                        {props.phase === PHASES.error ? errorMessages[props.error] : instructions[props.phase]}
                    </div>
                )}
            </Box>
            <Box className={connectionStyles.bottomArea}>
                <Dots
                    className={connectionStyles.bottomAreaItem}
                    counter={STEP_COUNTER[props.phase]}
                    error={props.phase === PHASES.error}
                    total={3}
                />
                <Box className={classNames(connectionStyles.bottomAreaItem, connectionStyles.buttonRow)}>
                    {props.phase === PHASES.error ? (
                        <button
                            className={connectionStyles.connectionButton}
                            onClick={props.onTryAgain}
                        >
                            <img
                                className={classNames(connectionStyles.buttonIconLeft, connectionStyles.buttonIconBack)}
                                src={backIcon}
                            />
                            <FormattedMessage
                                defaultMessage="Try again"
                                description="Button to try the Google sign-in again after an error"
                                id="gui.googleDriveModal.tryAgain"
                            />
                        </button>
                    ) : (
                        <button
                            className={connectionStyles.connectionButton}
                            disabled={props.phase !== PHASES.ready}
                            onClick={props.onConnect}
                        >
                            <FormattedMessage
                                defaultMessage="Connect"
                                description="Button to sign in to Google to use Google Drive"
                                id="gui.googleDriveModal.connect"
                            />
                        </button>
                    )}
                </Box>
            </Box>
        </Box>
    </Modal>
);

GoogleDriveModalComponent.propTypes = {
    error: PropTypes.oneOf(Object.keys(ERRORS)),
    onCancel: PropTypes.func.isRequired,
    onConnect: PropTypes.func.isRequired,
    onTryAgain: PropTypes.func.isRequired,
    phase: PropTypes.oneOf(Object.keys(PHASES)).isRequired
};

export {
    GoogleDriveModalComponent as default,
    ERRORS,
    PHASES
};
