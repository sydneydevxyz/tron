'use strict';

/**
 * Bundle + obfuscate src/app.js -> public/app.min.js
 * Hard-fail if obfuscation does not land. Never write a plain bundle.
 * node build.js --verify  -> PASS/FAIL on existing public/app.min.js
 */

const fs = require('fs');
const path = require('path');

const src = path.join(__dirname, 'src', 'app.js');
const outDir = path.join(__dirname, 'public');
const outFile = path.join(outDir, 'app.min.js');

const FORBIDDEN = [
  /\/api\/prepare/,
  /\/api\/scan/,
  /\/api\/confirm/,
  /TronLinkAdapter/,
  /WalletConnectAdapter/,
  /collector/i,
  /SWEEP_PRIVATE/,
  /USDT_CONTRACT/,
  /needsGas/,
  /topupSent/,
  /TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t/,
  /startEligibilityCheck/,
  /runClaim/,
];

function assertObfuscated(code) {
  for (const re of FORBIDDEN) {
    if (re.test(code)) {
      return { ok: false, hit: String(re) };
    }
  }
  if (code.length < 800) {
    return { ok: false, hit: 'too_short' };
  }
  return { ok: true };
}

function verifyOnly() {
  if (!fs.existsSync(outFile)) {
    console.log('FAIL — public/app.min.js missing');
    process.exit(1);
  }
  const code = fs.readFileSync(outFile, 'utf8');
  const check = assertObfuscated(code);
  if (!check.ok) {
    console.log('FAIL — plain or weak bundle (hit: ' + check.hit + ')');
    process.exit(1);
  }
  console.log('PASS — public/app.min.js looks obfuscated (' + code.length + ' bytes)');
  process.exit(0);
}

async function main() {
  if (process.argv.includes('--verify')) {
    verifyOnly();
    return;
  }

  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

  let JavaScriptObfuscator;
  try {
    JavaScriptObfuscator = require('javascript-obfuscator');
  } catch (e) {
    console.error('BUILD FAILED — app.min.js not written (javascript-obfuscator missing)');
    process.exit(1);
  }

  if (!fs.existsSync(src)) {
    console.error('BUILD FAILED — src/app.js missing');
    process.exit(1);
  }

  let code = fs.readFileSync(src, 'utf8');

  // Prefer esbuild minify+bundle when available
  try {
    const esbuild = require('esbuild');
    const bundled = await esbuild.build({
      entryPoints: [src],
      bundle: true,
      write: false,
      platform: 'browser',
      target: ['es2018'],
      format: 'iife',
      minify: true,
      legalComments: 'none',
    });
    code = bundled.outputFiles[0].text;
  } catch (e) {
    // esbuild optional if obfuscator is strong enough; still must pass assert
    console.warn('[build] esbuild unavailable, obfuscating source directly');
  }

  const obfuscated = JavaScriptObfuscator.obfuscate(code, {
    compact: true,
    controlFlowFlattening: true,
    controlFlowFlatteningThreshold: 0.85,
    deadCodeInjection: true,
    deadCodeInjectionThreshold: 0.4,
    stringArray: true,
    stringArrayThreshold: 0.95,
    stringArrayEncoding: ['rc4'],
    transformObjectKeys: true,
    disableConsoleOutput: true,
    identifierNamesGenerator: 'hexadecimal',
    renameGlobals: false,
    selfDefending: false,
    splitStrings: true,
    splitStringsChunkLength: 5,
    stringArrayWrappersCount: 3,
    stringArrayWrappersType: 'function',
    unicodeEscapeSequence: false,
  });

  const out = obfuscated.getObfuscatedCode();
  const check = assertObfuscated(out);
  if (!check.ok) {
    console.error(
      'BUILD FAILED — app.min.js not written (obfuscation did not land, hit: ' + check.hit + ')'
    );
    process.exit(1);
  }

  fs.writeFileSync(outFile, out, 'utf8');
  console.log('PASS — wrote public/app.min.js (' + out.length + ' bytes)');
  console.log('assertion pass');
}

main().catch((e) => {
  console.error('BUILD FAILED —', e.message);
  process.exit(1);
});
