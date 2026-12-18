// Use a disposable source copy. A matching AppID can share DevTools storage,
// so a separate project directory alone is not an isolation boundary.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

export function stageDevtoolsProject(root, config = path.join(root, 'project.config.json')) {
  const source = JSON.parse(fs.readFileSync(path.resolve(config), 'utf8'));
  const id = randomUUID();
  const prefix = `rotd:qa:${id}:`;
  const photoDir = `rotd-qa-photos-${id}`;
  const projectPath = fs.mkdtempSync(path.join(os.tmpdir(), 'rotd-devtools-qa-'));
  const dispose = () => fs.rmSync(projectPath, { force: true, recursive: true });

  function replace(file, from, to) {
    const target = path.join(projectPath, 'miniprogram', file);
    const code = fs.readFileSync(target, 'utf8');
    if (!code.includes(from)) throw new Error(`DevTools isolation anchor missing: ${file}`);
    fs.writeFileSync(target, code.replace(from, to));
  }

  try {
    fs.cpSync(path.join(root, 'miniprogram'), path.join(projectPath, 'miniprogram'), {
      recursive: true,
    });
    fs.writeFileSync(
      path.join(projectPath, 'project.config.json'),
      JSON.stringify({ ...source, projectname: 'ROTD QA', miniprogramRoot: 'miniprogram/' }),
    );
    replace('services/storage.ts', "const PREFIX = 'rotd:v1:';", `const PREFIX = '${prefix}';`);
    replace('services/photo-store.ts', '/photos`;', `/${photoDir}\`;`);
    replace('pages/poster/poster.ts', '/photos`;', `/${photoDir}\`;`);
    return { projectPath, prefix, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
