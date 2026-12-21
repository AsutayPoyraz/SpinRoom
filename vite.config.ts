import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

function scanStaticAssets(rootDir: string): string[] {
  const out: string[] = [];
  const publicDir = path.resolve(rootDir, 'public');
  for (const sub of ['models', 'audio']) {
    const base = path.join(publicDir, sub);
    if (!fs.existsSync(base)) continue;
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
        } else if (entry.isFile()) {
          out.push('/' + path.relative(publicDir, full).replaceAll('\\', '/'));
        }
      }
    };
    walk(base);
  }
  return out;
}

export default defineConfig(() => {
  const rootDir = import.meta.dirname;
  return {
    define: {
      __STATIC_ASSETS__: JSON.stringify(scanStaticAssets(rootDir)),
    },
    plugins: [
      react(),
      tailwindcss(),
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(rootDir, '.'),
      },
    },
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'three',
                test: (id: string) =>
                  /node_modules[\\/]three[\\/]/.test(id) && !id.includes('GLTFLoader'),
              },
            ],
          },
        },
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
