export default {
    entry: ['scripts/*/capture-live.mjs', 'tests/**/*.test.mjs'],
    project: ['tests/**/*.{ts,mjs}', 'scripts/**/*.mjs'],
    // The installed Kanade library imports the compiler and bundlers.
    ignoreDependencies: ['@vue/compiler-sfc', 'esbuild', 'rolldown'],
    ignoreBinaries: ['scutil'],
    vue: false,
};
