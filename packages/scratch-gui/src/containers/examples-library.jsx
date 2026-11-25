import bindAll from 'lodash.bindall';
import PropTypes from 'prop-types';
import React from 'react';
import {defineMessages, injectIntl} from 'react-intl';
import {connect} from 'react-redux';
import intlShape from '../lib/intlShape.js';

import LibraryComponent from '../components/library/library.jsx';
import getExamples, {fetchExampleProject} from '../lib/libraries/examples';
import {closeExamplesLibrary} from '../reducers/modals';

const messages = defineMessages({
    examplesLibraryTitle: {
        defaultMessage: 'Choose an Example',
        description: 'Heading for the examples library',
        id: 'gui.examplesLibrary.title'
    }
});

class ExamplesLibrary extends React.PureComponent {
    constructor (props) {
        super(props);
        bindAll(this, ['handleItemSelect']);
    }
    handleItemSelect (item) {
        // Same flow as "Load from your computer": confirmation, loading screen, project title.
        this.props.onStartLoadingFromSource({
            name: item.fileName,
            fetchData: () => fetchExampleProject(item.projectURL)
        });
    }
    render () {
        const examplesLibraryData = getExamples().map(example => ({
            ...example,
            rawURL: example.thumbnailURL,
            featured: true,
            tags: []
        }));
        return (
            <LibraryComponent
                filterable
                data={examplesLibraryData}
                id="examplesLibrary"
                title={this.props.intl.formatMessage(messages.examplesLibraryTitle)}
                onItemSelected={this.handleItemSelect}
                onRequestClose={this.props.onRequestClose}
            />
        );
    }
}

ExamplesLibrary.propTypes = {
    intl: intlShape.isRequired,
    onRequestClose: PropTypes.func,
    onStartLoadingFromSource: PropTypes.func.isRequired
};

const mapDispatchToProps = dispatch => ({
    onRequestClose: () => dispatch(closeExamplesLibrary())
});

export default injectIntl(connect(null, mapDispatchToProps)(ExamplesLibrary));
