#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { discoverTokenThemes, rootDir, runTokens, sourcePath } from './generator.mjs';

try {
  const { values: { app, check, watch } } = parseArgs({
    options: { app: { type: 'string' }, check: { type: 'boolean' }, watch: { type: 'boolean' } },
  });
  if (!app || (check && watch)) {
    throw new Error('用法：running-generate --app <' + Object.keys(discoverTokenThemes()).join('|') + '> [--check|--watch]');
  }
  const generate = () => {
    const changed = runTokens({ app, check });
    console.log(app + ' design tokens: ' + (check ? 'verified' : changed ? 'generated' : 'unchanged'));
  };
  if (watch) {
    const source = path.join(rootDir, sourcePath);
    let timer;
    const watcher = fs.watch(path.dirname(source), (_event, filename) => {
      if (filename && filename !== path.basename(source)) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        try {
          generate();
        } catch (error) {
          console.error(error.message);
        }
      }, 100);
    });
    try {
      generate();
    } catch (error) {
      watcher.close();
      throw error;
    }
  } else {
    generate();
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
