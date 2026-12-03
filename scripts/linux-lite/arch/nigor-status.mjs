import { spawn } from 'node:child_process';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readToken } from './run-service.mjs';
import { waitForGameMode } from './game-mode.mjs';

const failureExit = process.argv[2] === 'inspect' ? 3 : 1;

async function launch() {
  if (process.platform !== 'linux' || process.getuid() === 0) {
    throw new Error('Use uma sessão Linux sem privilégios.');
  }
  const config = process.env.XDG_CONFIG_HOME || join(homedir(), '.config');
  const token = readToken(join(config, 'cybersafe-assistant-linux-lite'), process.getuid());
  const args = process.argv.slice(2);
  if (args.length === 3 && args[0] === 'scheduled-scan' && args[1] === '--consent'
    && (args[2] === 'quick' || args[2] === 'full') && !await waitForGameMode()) {
    console.log(JSON.stringify({version: 1, accepted: false, reason: 'game-mode-deadline'}));
    process.exitCode = 1;
    return;
  }
  const app = dirname(fileURLToPath(import.meta.url));
  const entry = join(app, 'resources/app.asar/dist/nigor-client.js');
  const client = spawn(join(app, 'cybersafe-assistant-linux-lite'), [entry, ...args], {
    stdio: 'inherit',
    env: {
      PATH: '/usr/bin',
      HOME: homedir(),
      ELECTRON_RUN_AS_NODE: '1',
      CYBERSAFE_NIGOR_STATUS: '1',
      CYBERSAFE_PIPE_TOKEN: token,
    },
  });
  client.once('error', () => {
    console.error('Não foi possível iniciar o cliente CyberSafe.');
    process.exitCode = failureExit;
  });
  client.once('exit', (code) => { process.exitCode = code ?? failureExit; });
}

try {
  await launch();
} catch {
  console.error('Credencial CyberSafe indisponível ou inválida.');
  process.exitCode = failureExit;
}
