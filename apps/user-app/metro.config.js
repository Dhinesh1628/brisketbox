const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

// Allow Metro to watch and resolve packages outside apps/user-app
config.watchFolders = [
  path.resolve(monorepoRoot, 'packages/shared'),
];

config.resolver.extraNodeModules = {
  '@brisketbox/shared': path.resolve(monorepoRoot, 'packages/shared/src'),
};

// three's CommonJS build calls process.emitWarning() when it loads, which does not exist on the phone and crashed the
// 3D scenes with "undefined is not a function". Always use its ES-module build (one copy of three for everything).
const threeModule = path.resolve(projectRoot, 'node_modules/three/build/three.module.js');
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === 'three') return { type: 'sourceFile', filePath: threeModule };
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
