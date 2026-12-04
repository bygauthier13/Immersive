/**
 * Hand a file to the viewer.
 *
 * On an ordinary web page this is a plain link download. Some hosts run the
 * page in a sandboxed frame that refuses downloads the page starts itself
 * (Claude's artifact viewer, for instance); those expose a save API on
 * `window.claude`, which asks the viewer to confirm.
 */
type Host = { use(name: string): Promise<unknown> };
type Saver = { save(req: { filename: string; data: Blob }): Promise<unknown> };

export type SaveOutcome = 'saved' | 'declined' | 'failed';

export async function saveFile(blob: Blob, filename: string): Promise<SaveOutcome> {
  const host = (window as unknown as { claude?: Host }).claude;
  if (host && typeof host.use === 'function') {
    const saver = (await host.use('downloads').catch(() => null)) as Saver | null;
    if (saver) {
      try {
        await saver.save({ filename, data: blob });
        return 'saved';
      } catch (err) {
        return (err as { code?: string })?.code === 'declined' ? 'declined' : 'failed';
      }
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return 'saved';
}
