import { useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { Sheet } from '@/ui/Sheet';
import { TextField } from '@/ui/TextField';
import { Button } from '@/ui/Button';
import { CurrencySelect } from '@/ui/CurrencySelect';
import { useToast } from '@/ui/Toast';
import { createFriend, updateFriend } from '@/data/repos';
import { isNameTaken, friendNameTakenMessage } from '@/data/names';
import { useAppData } from '@/data/useData';
import { useSettings } from '@/features/settings/store';
import type { Friend } from '@/domain/types';
import { pickContact } from '@/lib/contacts';
import { BookUser } from 'lucide-react-native';

/** Add or edit a friend: name, default currency, phone for reminders, note. Opens on mount. */
export function FriendForm({ editing, onClose, onCreated }: { editing?: Friend; onClose: () => void; onCreated?: (id: string) => void }) {
  const sheet = useRef<BottomSheetModal>(null);
  const toast = useToast();
  const defaultCurrency = useSettings((s) => s.defaultCurrency);
  const data = useAppData();
  const [name, setName] = useState(editing?.name ?? '');
  const [currency, setCurrency] = useState(editing?.defaultCurrency ?? defaultCurrency);
  const [note, setNote] = useState(editing?.note ?? '');
  const [phone, setPhone] = useState(editing?.phone ?? '');
  const [saving, setSaving] = useState(false);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    sheet.current?.present();
  }, []);

  const fromContacts = async () => {
    const r = await pickContact();
    if (!r.ok) {
      if (r.reason === 'denied') toast('FairShare needs contacts access to pick someone. You can allow it in Android settings.');
      else if (r.reason === 'failed') toast("Contacts couldn't be opened.");
      return;
    }
    if (r.contact.name) setName(r.contact.name.slice(0, 60));
    if (r.contact.phone) setPhone(r.contact.phone);
    setTouched(true);
  };

  const trimmed = name.trim();
  const dup = isNameTaken(data.friends, trimmed, editing?.id);
  const valid = trimmed.length > 0 && trimmed.length <= 60 && !dup;
  const error = dup ? friendNameTakenMessage(trimmed) : touched && !valid ? 'Enter a name (up to 60 characters)' : undefined;

  const save = async () => {
    setTouched(true);
    if (!valid) return;
    setSaving(true);
    try {
      const input = {
        name: trimmed,
        defaultCurrency: currency,
        ...(note.trim() ? { note: note.trim() } : {}),
        ...(phone.trim() ? { phone: phone.trim() } : {}),
      };
      if (editing) {
        const res = await updateFriend(editing.id, input);
        if (!res.ok) return toast(res.reason);
        toast('Friend updated');
      } else {
        const res = await createFriend(input);
        if (!res.ok) return toast(res.reason);
        toast(`Added ${res.value.name}`);
        onCreated?.(res.value.id);
      }
      sheet.current?.dismiss();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet ref={sheet} title={editing ? 'Edit friend' : 'Add friend'} onDismiss={onClose}>
      <View className="gap-4">
        <TextField
          inSheet
          testID="friend-name"
          label="Name"
          value={name}
          onChangeText={setName}
          onBlur={() => setTouched(true)}
          placeholder="e.g. Sara"
          maxLength={60}
          autoFocus={!editing}
          autoCapitalize="words"
          returnKeyType="done"
          error={error}
        />
        {editing || Platform.OS === 'web' ? null : (
          <Button variant="ghost" icon={BookUser} label="Pick from contacts" onPress={() => void fromContacts()} testID="friend-from-contacts" />
        )}
        <CurrencySelect label="Default currency" value={currency} onChange={setCurrency} />
        <TextField
          inSheet
          label="Phone or handle"
          hint="Optional. Only used to fill in reminders, never uploaded."
          value={phone}
          onChangeText={setPhone}
          placeholder="+212…"
          keyboardType="phone-pad"
        />
        <TextField
          inSheet
          label="Note"
          hint="Optional"
          value={note}
          onChangeText={(t) => setNote(t.slice(0, 500))}
          placeholder="Anything to remember"
          multiline
          style={{ minHeight: 72, textAlignVertical: 'top', paddingTop: 12 }}
        />
        <View className="mt-1 flex-row gap-3">
          <Button variant="ghost" label="Cancel" className="flex-1" onPress={() => sheet.current?.dismiss()} />
          <Button testID="friend-save" label={editing ? 'Save' : 'Add friend'} className="flex-1" loading={saving} disabled={!valid} onPress={save} />
        </View>
      </View>
    </Sheet>
  );
}
