const { getDefaultConfig } = require('expo/metro-config');
const { join } = require('node:path');

/** The app shares the site's own source files of packages/shared (formats and limits), which are outside this folder. */
const config = getDefaultConfig(__dirname);
config.watchFolders = [join(__dirname, '../packages/shared/src')];
// Only this folder's packages: the site's React is another version.
config.resolver.nodeModulesPaths = [join(__dirname, 'node_modules')];
config.resolver.disableHierarchicalLookup = false;
module.exports = config;
