param([string]$Project='D:\Sinag\dist\ap\visual0\app')
$ErrorActionPreference='Stop'
$repo=(Resolve-Path (Join-Path $PSScriptRoot '../../..')).Path
$resolved=(Resolve-Path -LiteralPath $Project).Path
if (!$resolved.StartsWith((Join-Path $repo 'dist\ap\'),[StringComparison]::OrdinalIgnoreCase)) { throw 'Isolated project only' }
if ((Get-Item (Join-Path $resolved 'node_modules')).LinkType) { throw 'Never install through a dependency junction' }
$artifacts=Join-Path $repo 'dist/visual-phase0'
New-Item -ItemType Directory -Force $artifacts | Out-Null
if (!(Test-Path (Join-Path $artifacts 'base.apk'))) {
  Copy-Item -LiteralPath (Join-Path $resolved 'android/app/build/outputs/apk/release/app-release.apk') -Destination (Join-Path $artifacts 'base.apk')
}
$env:JAVA_HOME='C:\Program Files\Android\Android Studio\jbr'
$env:ANDROID_HOME=Join-Path $env:LOCALAPPDATA 'Android/Sdk'
$env:GRADLE_USER_HOME=Join-Path $repo '.android-toolchain/gradle'
$env:TEMP=Join-Path $repo '.android-toolchain/tmp'; $env:TMP=$env:TEMP
$env:CI='1'; $env:NODE_ENV='production'; $env:npm_config_include='dev'
Push-Location $resolved
try {
  # Expo picks compatible native packages, only inside this disposable copy.
  node node_modules/expo/bin/cli install react-native-webview expo-linear-gradient
  if($LASTEXITCODE) { throw 'Expo dependency install failed' }
  npm install --save-exact react-native-gifted-charts@1.4.81
  if($LASTEXITCODE) { throw 'Chart install failed' }
  npm install --save-dev --save-exact jsxgraph@1.14.2 katex@0.19.1 mathlive@0.111.1
  if($LASTEXITCODE) { throw 'Vendor install failed' }
  node (Join-Path $PSScriptRoot 'build-assets.cjs') $resolved
  if($LASTEXITCODE) { throw 'Asset build failed' }
  Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'withMathEngineAssets.js') -Destination (Join-Path $resolved 'withMathEngineAssets.js')
  Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'Phase0Screen.tsx.template') -Destination (Join-Path $resolved 'Phase0Screen.tsx')
  @'
const fs=require('fs');const c=JSON.parse(fs.readFileSync('app.json'));
if(!c.expo.plugins.includes('./withMathEngineAssets.js')) c.expo.plugins.push('./withMathEngineAssets.js');fs.writeFileSync('app.json',JSON.stringify(c,null,2));
const p=JSON.parse(fs.readFileSync('package.json'));p.main='phase0-entry.tsx';fs.writeFileSync('package.json',JSON.stringify(p,null,2));
fs.writeFileSync('phase0-entry.tsx',`import React,{useState} from 'react';import {View,Pressable,Text} from 'react-native';import {registerRootComponent} from 'expo';import {App} from 'expo-router/build/qualified-entry';import Phase0Screen from './Phase0Screen';function Spike(){const [original,setOriginal]=useState(false);return original?<App/>:<View style={{flex:1}}><Phase0Screen/><Pressable onPress={()=>setOriginal(true)}><Text>Open original app (not part of timing)</Text></Pressable></View>};registerRootComponent(Spike);`);
'@ | node
  node node_modules/expo/bin/cli prebuild --platform android --no-install --template (Join-Path $resolved 'node_modules/expo/template.tgz') --skip-dependency-update react-native,react
  if($LASTEXITCODE) { throw 'Spike prebuild failed' }
  node (Join-Path $repo 'sinag_shared/scripts/prepare-android-performance.cjs') --finalize (Join-Path $resolved 'performance-build.json') --sdk $env:ANDROID_HOME
  if($LASTEXITCODE) { throw 'Finalize failed' }
  Push-Location android
  try { .\gradlew.bat :app:assembleRelease --console=plain --no-daemon --max-workers=1 '-PreactNativeArchitectures=arm64-v8a'; if($LASTEXITCODE) {throw 'Spike build failed'} }
  finally { Pop-Location }
  Copy-Item -LiteralPath 'android/app/build/outputs/apk/release/app-release.apk' -Destination (Join-Path $artifacts 'spike.apk')
  Copy-Item -LiteralPath 'assets/math_engine/manifest.json' -Destination (Join-Path $artifacts 'asset-manifest.json')
  Copy-Item -LiteralPath 'package-lock.json' -Destination (Join-Path $artifacts 'spike-package-lock.json')
} finally { Pop-Location }
