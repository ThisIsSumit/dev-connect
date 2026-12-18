import { Alert, Platform } from 'react-native';

export type ConfirmOptions = {
  title: string;
  message?: string;
  confirmLabel: string;
  /** Red confirm button (iOS / Android). */
  destructive?: boolean;
};

/** Asks before doing something that can't be undone. `onConfirm` runs only on yes. */
export function confirmAction(
  { title, message, confirmLabel, destructive = false }: ConfirmOptions,
  onConfirm: () => void,
): void {
  if (Platform.OS === 'web') {
    // react-native-web has no Alert with buttons.
    if (globalThis.confirm?.(message ? `${title}\n\n${message}` : title)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: confirmLabel, style: destructive ? 'destructive' : 'default', onPress: onConfirm },
  ]);
}
