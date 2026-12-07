import classNames from 'classnames';
import PropTypes from 'prop-types';
import React from 'react';
import {defineMessages, FormattedMessage, useIntl} from 'react-intl';
import {connect} from 'react-redux';

import {openExamplesLibrary} from '../../reducers/modals';

import styles from './menu-bar.css';
import examplesIcon from './icon--examples.svg';

const messages = defineMessages({
    examples: {
        id: 'gui.menuBar.examplesLibrary',
        defaultMessage: 'Examples',
        description: 'accessibility text for the examples button'
    }
});

/**
 * PlayData menu bar button that opens the examples library, styled like the Tutorials button next to it.
 * @param {object} props Component props.
 * @param {function(): void} props.onOpenExamplesLibrary Opens the examples library.
 * @returns {React.ReactNode} The button.
 */
const ExamplesButton = ({onOpenExamplesLibrary}) => {
    const intl = useIntl();
    return (
        <button
            aria-label={intl.formatMessage(messages.examples)}
            className={classNames(styles.menuBarItem, styles.noOffset, styles.hoverable)}
            onClick={onOpenExamplesLibrary}
        >
            <img
                className={styles.helpIcon}
                src={examplesIcon}
            />
            <span className={styles.tutorialsLabel}>
                <FormattedMessage {...messages.examples} />
            </span>
        </button>
    );
};

ExamplesButton.propTypes = {
    onOpenExamplesLibrary: PropTypes.func
};

const mapDispatchToProps = dispatch => ({
    onOpenExamplesLibrary: () => dispatch(openExamplesLibrary())
});

export default connect(null, mapDispatchToProps)(ExamplesButton);
