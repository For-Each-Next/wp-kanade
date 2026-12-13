import sourceEditor from './source-editor.mjs';
import revisionCopy from './rev-copy.mjs';
import draftCopy from './draft-copy.mjs';
import metaContributions from './meta-contributions.mjs';
import articleAssessor from './wpvg-assessor.mjs';
import sourceLabels from './wpvg-source-labels.mjs';

export const tools = [
    sourceEditor,
    revisionCopy,
    draftCopy,
    metaContributions,
    articleAssessor,
    sourceLabels,
];

const ids = new Set(['kanade', ...tools.map(({ id }) => id)]);
if (ids.size !== tools.length + 1)
    throw new Error(
        'Tool IDs must be unique across standalone and aggregate installations.',
    );
