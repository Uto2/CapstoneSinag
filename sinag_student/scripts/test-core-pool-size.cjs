const fs=require('fs'),path=require('path'),zlib=require('zlib'),assert=require('assert/strict');
const dir=path.resolve(__dirname,'../assets/core_pool');let size=0;
for(const file of fs.readdirSync(dir).filter(f=>f.endsWith('.sinagpack')||f==='manifest.json'))size+=zlib.deflateRawSync(fs.readFileSync(path.join(dir,file))).length;
assert.ok(size<=1024*1024,`Core Pool compressed content ${size} exceeds 1.0 MB`);
console.log(`Core Pool compressed content: ${size} bytes / 1048576-byte cap (DEFLATE content gate; APK overhead measured separately).`);
