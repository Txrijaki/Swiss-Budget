const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const repoRoot = path.resolve(projectRoot, '..');
const coreRoot = path.resolve(repoRoot, 'js/core');

const config = getDefaultConfig(projectRoot);

// Watch the shared platform-independent financial core without copying files.
config.watchFolders = [coreRoot, path.resolve(repoRoot, 'js/modules')];
config.resolver.nodeModulesPaths = [path.resolve(projectRoot, 'node_modules')];
if (!config.resolver.sourceExts.includes('mjs')) {
  config.resolver.sourceExts.push('mjs');
}

module.exports = config;
