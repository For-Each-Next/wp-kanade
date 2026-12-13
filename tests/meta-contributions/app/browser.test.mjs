import assert from 'node:assert/strict';
import test from 'node:test';

import { addContributionsAction } from '../../../src/meta-contributions/app/main.ts';
import {
    META_PROFILE_URL,
    PROFILE_OWNER,
} from '../../../src/meta-contributions/config/profile.ts';

test('Meta-Wiki adds an Edit contributions link beside the native Edit action', async () => {
    const config = {
        wgAction: 'view',
        wgNamespaceNumber: 2,
        wgTitle: PROFILE_OWNER,
        wgUserName: PROFILE_OWNER,
        wgUserLanguage: 'en',
    };
    const nativeEdit = {
        matches: (selector) => selector === 'a',
        closest: (selector) =>
            selector === '.mw-portlet' ? { id: 'p-views' } : null,
    };
    const document = {
        location: new URL(META_PROFILE_URL),
        readyState: 'complete',
        getElementById: (id) => (id === 'ca-edit' ? nativeEdit : null),
    };
    const link = { querySelector: () => null, addEventListener() {} };
    const menuLinks = [];
    const mw = {
        config: { get: (key) => config[key] },
        loader: { async using() {} },
        util: {
            addPortletLink(...args) {
                menuLinks.push(args);
                return { querySelector: () => link };
            },
        },
    };

    assert.equal(await addContributionsAction(mw, document), link);
    assert.deepEqual(menuLinks, [
        [
            'p-views',
            META_PROFILE_URL,
            'Edit contributions',
            'ca-meta-contributions',
        ],
    ]);
});
