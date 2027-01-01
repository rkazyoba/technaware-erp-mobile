import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { staffMailAttachmentUrl, type MailAttachmentItem } from '../api';

/**
 * Downloads an attachment and hands it to the phone, which offers the apps that can open or save it.
 * Only the latest attachment is kept in the app's temporary storage.
 */
export async function openMailAttachment(token: string, messageId: string, file: MailAttachmentItem): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('This device cannot open attachments from the app.');
  }

  const folder = new Directory(Paths.cache, 'mail-attachments');
  if (folder.exists) {
    folder.delete();
  }
  folder.create({ intermediates: true });

  // The sender chose the name, so it must not be able to point outside the folder.
  const safeName = file.filename.replace(/[^\p{L}\p{N}._ ()-]+/gu, '_').replace(/^\.+/, '').slice(-120) || 'attachment';
  let saved: File;
  try {
    saved = await File.downloadFileAsync(staffMailAttachmentUrl(messageId, file.id), new File(folder, safeName), {
      headers: { Authorization: `Bearer ${token}` },
      idempotent: true,
    });
  } catch {
    throw new Error('Could not download the attachment. Check your connection and try again.');
  }
  await Sharing.shareAsync(saved.uri, { mimeType: file.mime_type, dialogTitle: file.filename });
}
