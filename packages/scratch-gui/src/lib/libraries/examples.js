// PlayData examples are kept in scratch-vm (src/extensions/scratch3_dataviewer/examples),
// so scratch-vm tests can use them too. Every .sb3 in that folder becomes an example and
// needs a .png with the same name (a stage screenshot, 480x360) as its thumbnail.
// To add an example, just add both files to that folder: the list is built by webpack.

import log from '../log';

const baseName = key => key.replace(/^\.\//, '').replace(/\.[^.]+$/, '');

let examples = null;

/**
 * @returns {Array<{name: string, fileName: string, thumbnailURL: string, projectURL: string}>}
 *     the examples, sorted by name.
 */
const getExamples = () => {
    if (examples) return examples;

    // `playdata-examples` is a webpack alias (see webpack.config.js). require.context is only
    // available in webpack builds, so it is called lazily, when the examples library opens.
    const context = require.context('playdata-examples', false, /\.(sb3|png)$/);
    const keys = context.keys();
    const thumbnails = {};
    keys.filter(key => key.endsWith('.png')).forEach(key => {
        thumbnails[baseName(key)] = context(key);
    });

    examples = keys
        .filter(key => key.endsWith('.sb3'))
        .filter(key => {
            if (thumbnails[baseName(key)]) return true;
            log.warn(`Example ${key} has no .png thumbnail and was left out of the examples library.`);
            return false;
        })
        .map(key => ({
            name: baseName(key),
            fileName: key.replace(/^\.\//, ''),
            thumbnailURL: thumbnails[baseName(key)],
            projectURL: context(key)
        }))
        .sort((a, b) => a.name.localeCompare(b.name));
    return examples;
};

/**
 * Downloads an example's project file.
 * @param {string} projectURL the example's projectURL.
 * @returns {Promise<ArrayBuffer>} the project data.
 */
const fetchExampleProject = projectURL => fetch(projectURL).then(response => {
    if (!response.ok) throw new Error(`Failed to load example: HTTP ${response.status} (${projectURL})`);
    return response.arrayBuffer();
});

export {
    getExamples as default,
    fetchExampleProject
};
