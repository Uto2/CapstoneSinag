require('../../sinag_shared/testServerReads.cjs')(require, __dirname).catch(error => {
  console.error(error); process.exitCode = 1;
});
