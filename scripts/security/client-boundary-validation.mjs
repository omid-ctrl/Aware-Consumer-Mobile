import { lstat, readFile, readdir, realpath } from 'node:fs/promises';
import { relative, resolve, sep } from 'node:path';

const allowedPublicNames = new Set([
  'EXPO_PUBLIC_SUPABASE_URL',
  'EXPO_PUBLIC_SUPABASE_ANON_KEY',
  'EXPO_PUBLIC_API_BASE_URL',
  'EXPO_PUBLIC_POSTHOG_API_KEY',
  'EXPO_PUBLIC_POSTHOG_HOST',
]);
const forbiddenFragments = [
  /service.?role/i,
  /worker.?token/i,
  /admin.?key/i,
  /private.?key/i,
  /client.?secret/i,
  /\/kg(?:\/|['"`])/i,
  /franklin/i,
  /signals.?api/i,
  /good.?party/i,
  /assign-document-images/i,
  /delete-images/i,
];
const forbiddenDependencies = new Set([
  '@react-native-async-storage/async-storage',
  'posthog-react-native-session-replay',
  'posthog-react-native-surveys',
]);

async function listFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = resolve(directory, entry.name);
    const stats = await lstat(path);
    if (stats.isSymbolicLink())
      throw new Error(`Symbolic link is forbidden in client source: ${path}`);
    if (entry.isDirectory()) files.push(...(await listFiles(path)));
    else if (entry.isFile() && /\.(?:ts|tsx)$/.test(entry.name)) files.push(path);
  }
  return files;
}

function insideDirectory(displayPath, directory) {
  return displayPath === directory || displayPath.startsWith(`${directory}${sep}`);
}

export async function validateClientBoundaries({ repositoryRoot }) {
  const sourceRoot = resolve(repositoryRoot, 'src');
  const sourceRealPath = await realpath(sourceRoot);
  const findings = [];
  let files;
  try {
    files = await listFiles(sourceRoot);
  } catch (error) {
    return [{ code: 'security.source_inventory_invalid', path: 'src', detail: error.message }];
  }

  for (const path of files) {
    const realPath = await realpath(path);
    if (!realPath.startsWith(`${sourceRealPath}${sep}`)) {
      findings.push({ code: 'security.source_escape', path: realPath });
      continue;
    }
    const content = await readFile(realPath, 'utf8');
    const displayPath = relative(repositoryRoot, realPath);
    const isTransport = insideDirectory(displayPath, `src${sep}data${sep}clients`);
    const isAnalytics = insideDirectory(displayPath, `src${sep}analytics`);

    for (const pattern of forbiddenFragments) {
      if (pattern.test(content)) {
        findings.push({ code: 'security.forbidden_client_capability', path: displayPath });
        break;
      }
    }

    if (/\bfetch\s*\(/.test(content) && !isTransport) {
      findings.push({ code: 'security.raw_fetch_outside_transport', path: displayPath });
    }
    if (/(?:from\s+|require\s*\()['"]@supabase\/supabase-js['"]/.test(content) && !isTransport) {
      findings.push({ code: 'security.raw_supabase_import_outside_transport', path: displayPath });
    }
    if (/\.(?:from|rpc|channel)\s*\(|\.functions\.invoke\s*\(/.test(content) && !isTransport) {
      findings.push({ code: 'security.raw_supabase_call_outside_transport', path: displayPath });
    }
    if (/['"]@react-native-async-storage\/async-storage['"]/.test(content)) {
      findings.push({ code: 'security.insecure_session_storage_dependency', path: displayPath });
    }
    if (/['"]posthog-react-native['"]/.test(content) && !isAnalytics) {
      findings.push({ code: 'security.posthog_import_outside_analytics', path: displayPath });
    }
    if (/sessionReplay|capturePushNotification|captureAppLifecycleEvents/.test(content)) {
      findings.push({ code: 'security.unapproved_automatic_telemetry', path: displayPath });
    }

    for (const match of content.matchAll(/EXPO_PUBLIC_[A-Z0-9_]+/g)) {
      if (!allowedPublicNames.has(match[0])) {
        findings.push({ code: 'security.public_environment_name_forbidden', path: displayPath });
      }
    }
  }

  const packageJson = JSON.parse(await readFile(resolve(repositoryRoot, 'package.json'), 'utf8'));
  const dependencies = {
    ...(packageJson.dependencies ?? {}),
    ...(packageJson.devDependencies ?? {}),
  };
  for (const name of forbiddenDependencies) {
    if (Object.hasOwn(dependencies, name)) {
      findings.push({ code: 'security.forbidden_client_dependency', path: 'package.json', name });
    }
  }

  return findings;
}
