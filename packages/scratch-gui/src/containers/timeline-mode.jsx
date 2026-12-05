import PropTypes from 'prop-types';
import React from 'react';
import {connect} from 'react-redux';

/**
 * Timeline Mode component passes toggleTimeline function to its child, which turns the
 * PlayData Timeline (the record of the user's actions saved with the project) on or off.
 * It also includes `timelineEnabled` in the props passed to the children.
 * It expects this child to be a function with the signature
 *     function (toggleTimeline, {timelineEnabled}) {}
 * @param {object} props Component props.
 * @param {function(): React.ReactNode} props.children Renders the menu item.
 * @param {object} props.vm The VM, which holds the Timeline.
 * @returns {React.ReactNode} What the child renders.
 */
const TimelineMode = ({children, vm}) => {
    // The VM keeps the state, so a remounted menu still shows it correctly.
    const [timelineEnabled, setTimelineEnabled] = React.useState(vm.timeline.enabled);
    const toggleTimeline = () => {
        vm.timeline.setEnabled(!timelineEnabled);
        setTimelineEnabled(!timelineEnabled);
    };
    return children(toggleTimeline, {timelineEnabled});
};

TimelineMode.propTypes = {
    children: PropTypes.func,
    vm: PropTypes.shape({
        timeline: PropTypes.shape({
            enabled: PropTypes.bool,
            setEnabled: PropTypes.func
        })
    })
};

const mapStateToProps = state => ({
    vm: state.scratchGui.vm
});

export default connect(
    mapStateToProps,
    () => ({}) // omit dispatch prop
)(TimelineMode);
