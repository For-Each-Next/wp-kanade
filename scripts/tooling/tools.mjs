/** Kanade's public install location and distribution metadata. */

export const repository = 'For-Each-Next/wp-kanade';
export const homepage = `https://github.com/${repository}`;
export const matchHosts = (hosts) => hosts.map((host) => `https://${host}/*`);

export function getMatchHost(match) {
    const host =
        /^https:\/\/((?:[a-z\d-]+|[a-z\d-]*\*)(?:\.[a-z\d-]+)+)\/\*$/u.exec(
            match,
        )?.[1];
    if (!host) throw new Error(`Unsupported tool match: ${match}`);
    return host;
}

function collectIntegratedMatches(tools) {
    const matches = new Map(
        collectToolValues(tools, 'matches').map((match) => [
            getMatchHost(match),
            match,
        ]),
    );
    const wildcards = [...matches.keys()].filter((host) =>
        host.startsWith('*.'),
    );
    return [...matches]
        .filter(
            ([host]) =>
                !wildcards.some((wildcard) => {
                    const domain = wildcard.slice(2);
                    return (
                        host !== wildcard &&
                        (host === domain || host.endsWith(`.${domain}`))
                    );
                }),
        )
        .map(([, match]) => match);
}

function collectToolValues(tools, field) {
    return [...new Set(tools.flatMap((tool) => tool[field] ?? []))];
}

export function createIntegratedTool(tools) {
    const review = tools.filter((tool) => tool.grants?.length);
    return {
        id: 'kanade',
        name: 'Kanade',
        basename: 'kanade',
        description:
            'Edit and copy wikitext, review video game article assessments, and label game review sources.',
        license: [
            ...new Set(tools.flatMap(({ license }) => license.split(' AND '))),
        ].join(' AND '),
        matches: collectIntegratedMatches(tools),
        packages: collectToolValues(tools, 'packages'),
        noticeSections: collectToolValues(tools, 'noticeSections'),
        attribution: collectToolValues(tools, 'attribution'),
        grants: [
            ...collectToolValues(review, 'grants'),
            'unsafeWindow',
            'GM_addElement',
        ],
        connect: collectToolValues(review, 'connect'),
        sandbox: 'raw',
        compactUserscript: true,
    };
}

export function distributionArtifactNames({ basename }) {
    return [`${basename}.min.js`, `${basename}.user.js`];
}
