import { Eye, EyeOff } from 'lucide-react-native';
import { useState } from 'react';

import { FormField, IconButton, type FormFieldProps } from '@/components/ui';

export type PasswordFieldProps = Omit<FormFieldProps, 'secureTextEntry' | 'accessory'>;

/** A FormField that hides its value, with a show/hide toggle at the right edge. */
export function PasswordField(props: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  return (
    <FormField
      autoCapitalize="none"
      autoCorrect={false}
      spellCheck={false}
      {...props}
      secureTextEntry={!visible}
      accessory={
        <IconButton
          icon={visible ? EyeOff : Eye}
          iconSize="sm"
          accessibilityLabel={visible ? 'Hide password' : 'Show password'}
          onPress={() => setVisible((v) => !v)}
          backgroundColor="surface"
        />
      }
    />
  );
}
