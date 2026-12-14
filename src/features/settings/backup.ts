import { readPickedText, saveJsonFile } from '@/platform/files';
import { exportAll, exportFileName, parseBundle, previewImport, type ExportBundle, type ImportPreview } from '@/data/dataio';

/**
 * Writes every record to a JSON file in the cache folder and opens the share
 * sheet, so the person can save it to Files, Drive or send it to themselves.
 * The web app downloaded the same file; a phone has no Downloads button.
 */
export async function shareBackup(): Promise<void> {
  const bundle = await exportAll();
  await saveJsonFile(exportFileName(), JSON.stringify(bundle, null, 2), 'Save your FairShare backup');
}

export interface PickedBackup {
  bundle: ExportBundle;
  preview: ImportPreview;
  name: string;
}

/**
 * Lets the person choose a backup file and reads it. Returns null when they
 * close the picker. Throws with a plain message when the file isn't a backup.
 */
export async function pickBackup(): Promise<PickedBackup | null> {
  const DocumentPicker = await import('expo-document-picker');
  const res = await DocumentPicker.getDocumentAsync({
    // Some file apps label JSON as plain text or give no type at all.
    type: ['application/json', 'text/plain', 'application/octet-stream', '*/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  const asset = res.canceled ? undefined : res.assets[0];
  if (!asset) return null;
  if (asset.size != null && asset.size > 50 * 1024 * 1024) throw new Error('This file is too large to be a FairShare backup.');
  const text = await readPickedText(asset);
  const bundle = parseBundle(text);
  return { bundle, preview: await previewImport(bundle), name: asset.name };
}
