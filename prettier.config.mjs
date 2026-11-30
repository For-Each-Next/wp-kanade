import shared from '@for-each-next/wp/configs/prettier';

export default {
    ...shared,
    singleQuote: true,
    overrides: [
        {
            files: ['*.md', '*.yml', '*.yaml'],
            options: { tabWidth: 2 },
        },
    ],
};
