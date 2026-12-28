import path from 'path';
import { build } from 'esbuild';
import type { Plugin } from 'vite';

const PREFIX = 'virtual:messages/';

/**
 * Textes d'une seule langue : « virtual:messages/fr ». Les fichiers écrivent les trois langues côte à côte, pour
 * qu'un oubli ne compile pas ; sans cette séparation, chaque visiteur téléchargerait aussi les deux autres.
 */
export function messagesPlugin(): Plugin {
  const folder = path.resolve(__dirname, 'src/shared/i18n/messages');
  return {
    name: 'messages',
    resolveId: (id) => (id.startsWith(PREFIX) ? `\0${id}` : undefined),
    async load(id) {
      if (!id.startsWith(`\0${PREFIX}`)) return;
      const locale = id.slice(PREFIX.length + 1);
      const { outputFiles, metafile } = await build({
        entryPoints: [path.join(folder, `${locale}.ts`)],
        bundle: true,
        write: false,
        metafile: true,
        format: 'esm',
        logLevel: 'silent',
      });
      for (const file of Object.keys(metafile.inputs)) this.addWatchFile(path.resolve(file));
      const code = Buffer.from(outputFiles[0]?.contents ?? '').toString('base64');
      const module = (await import(`data:text/javascript;base64,${code}`)) as Record<
        string,
        object
      >;
      // Un navigateur lit un grand texte JSON plus vite que le même objet écrit en JavaScript
      return `export default JSON.parse(${JSON.stringify(JSON.stringify(module[locale]))});`;
    },
  };
}
