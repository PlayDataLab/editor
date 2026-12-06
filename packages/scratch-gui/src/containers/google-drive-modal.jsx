import bindAll from 'lodash.bindall';
import PropTypes from 'prop-types';
import React from 'react';

import GoogleDriveModalComponent, {ERRORS, PHASES} from '../components/google-drive-modal/google-drive-modal.jsx';
import {loadGoogleScripts, signIn, SIGN_IN_ERRORS} from '../lib/google/google-drive-service.js';
import log from '../lib/log';

/**
 * Signs the user in to Google before a Drive action. Google's scripts are only loaded when this
 * opens, and the sign-in popup is opened from the "Connect" click, so browsers don't block it.
 */
class GoogleDriveModal extends React.Component {
    constructor (props) {
        super(props);
        bindAll(this, [
            'handleConnect',
            'handleTryAgain',
            'loadScripts'
        ]);
        this.state = {
            error: null,
            phase: PHASES.loading
        };
    }
    componentDidMount () {
        this.loadScripts();
    }
    componentWillUnmount () {
        this.unmounted = true;
    }
    setPhase (phase, error = null) {
        if (!this.unmounted) this.setState({phase, error});
    }
    loadScripts () {
        this.setPhase(PHASES.loading);
        loadGoogleScripts().then(
            () => this.setPhase(PHASES.ready),
            err => {
                log.warn('Could not load the Google scripts:', err);
                this.setPhase(PHASES.error, ERRORS.scriptsFailed);
            }
        );
    }
    handleConnect () {
        this.setPhase(PHASES.signingIn);
        signIn().then(
            () => {
                if (!this.unmounted) this.props.onConnected();
            },
            err => {
                if (err.type === SIGN_IN_ERRORS.POPUP_CLOSED) {
                    // The user gave up on signing in: let them choose again.
                    this.setPhase(PHASES.ready);
                    return;
                }
                log.warn('Google sign-in did not complete:', err);
                this.setPhase(PHASES.error, err.type === SIGN_IN_ERRORS.POPUP_FAILED_TO_OPEN ?
                    ERRORS.popupBlocked :
                    ERRORS.signInFailed);
            }
        );
    }
    handleTryAgain () {
        if (this.state.error === ERRORS.scriptsFailed) {
            this.loadScripts();
        } else {
            this.setPhase(PHASES.ready);
        }
    }
    render () {
        return (
            <GoogleDriveModalComponent
                error={this.state.error}
                phase={this.state.phase}
                onCancel={this.props.onCancel}
                onConnect={this.handleConnect}
                onTryAgain={this.handleTryAgain}
            />
        );
    }
}

GoogleDriveModal.propTypes = {
    onCancel: PropTypes.func.isRequired,
    onConnected: PropTypes.func.isRequired
};

export default GoogleDriveModal;
