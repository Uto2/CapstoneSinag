const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');
const config = getDefaultConfig(__dirname);
config.watchFolders = [path.resolve(__dirname, '../sinag_shared')];
config.resolver.nodeModulesPaths = [path.resolve(__dirname, 'node_modules')];
config.resolver.assetExts = [...new Set([...config.resolver.assetExts, 'sinagpack'])];
const previousResolver=config.resolver.resolveRequest;
config.resolver.resolveRequest=(context,name,platform)=>{if(/^(jsxgraph|katex|mathlive)(\/|$)/.test(name)||/math_engine[\/\\](vendor|modes|bridge\.js)/.test(name))throw new Error('Web-only math engines must not enter Metro');return previousResolver?previousResolver(context,name,platform):context.resolveRequest(context,name,platform);};
module.exports = config;
