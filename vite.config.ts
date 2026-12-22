import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const version = (process.env.GITHUB_SHA ?? 'local').slice(0, 7);

// Al compilar, escribe version.json y completa sw.js con la lista de archivos que se guardan sin conexión.
function sinConexion(): Plugin {
  return {
    name: 'sin-conexion',
    apply: 'build',
    closeBundle() {
      const dist = 'dist';
      writeFileSync(join(dist, 'version.json'), JSON.stringify({ version }));
      const archivos = readdirSync(dist, { recursive: true, withFileTypes: true })
        .filter(f => f.isFile() && f.name !== 'sw.js' && f.name !== 'version.json')
        .map(f => relative(dist, join(f.parentPath, f.name)).replaceAll('\\', '/'))
        .sort();
      const huella = createHash('sha256');
      for (const a of archivos) huella.update(a).update(readFileSync(join(dist, a)));
      const sw = readFileSync(join(dist, 'sw.js'), 'utf8')
        .replace('__CACHE__', `retre-${huella.digest('hex').slice(0, 12)}`)
        .replace('[/* __ARCHIVOS__ */]', JSON.stringify(['./', ...archivos]));
      writeFileSync(join(dist, 'sw.js'), sw);
    },
  };
}

export default defineConfig({
  base: './',
  define: { __VERSION__: JSON.stringify(version) },
  build: { rolldownOptions: { input: ['index.html', 'prueba/index.html'] } },
  plugins: [sinConexion()],
});
