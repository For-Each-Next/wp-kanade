import { expect } from '@playwright/test';
import { readArtifact, test } from './offline-page';

const installations = [
    ['kanade', 'Kanade', 'kanade'],
    ['kanade-standalone', 'Kanade (self-contained)', 'kanade'],
    ['kanade-source-editor', 'Source Editor', 'source-editor'],
    ['kanade-rev-copy', 'Revision Copy', 'rev-copy'],
    ['draft-copy', 'Draft Copy', 'sumire'],
    ['meta-contributions', 'Meta Contributions Editor', 'sumire'],
    ['wpvg-assessor', 'Article Assessor', 'wpvg-assessor'],
    ['kanade-wpvg-assessor', 'Article Assessor', 'wpvg-assessor'],
    ['wpvg-source-labels', 'WPVG Source Labels', 'personal-gadgets'],
] as const;

function metadata(source: string, name: string) {
    return [...source.matchAll(new RegExp(`^// @${name} +(.+)$`, 'gmu'))].map(
        ([, value]) => value,
    );
}

test('all manager installations keep their identity and stable self-contained update route', async () => {
    for (const [basename, name, namespace] of installations) {
        const filename = `${basename}.user.js` as const;
        const installer = `https://github.com/For-Each-Next/wp-kanade/releases/latest/download/${filename}`;
        const source = await readArtifact(filename);
        expect(metadata(source, 'name')).toEqual([name]);
        expect(metadata(source, 'namespace')).toEqual([namespace]);
        expect(metadata(source, 'downloadURL')).toEqual([installer]);
        expect(metadata(source, 'updateURL')).toEqual([installer]);
        expect(metadata(source, 'require')).toEqual([]);
    }
});
