import type { ReactNode } from 'react';
import { Switch, View } from 'react-native';
import { signInWithGoogle, useAuth } from '@/cloud/auth';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { AlertTriangle, ChevronRight, Info, type LucideIcon } from '@/ui/Icon';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';

/** A titled group of rows, Android-settings style. */
export function Panel({ title, children, danger, bare }: { title?: string | undefined; children: ReactNode; danger?: boolean | undefined; bare?: boolean | undefined }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: space.sm, marginBottom: space.md }}>
      {title ? (
        <Text variant="label" tone={danger ? 'debt' : 'primary'} style={{ paddingHorizontal: space.sm }} accessibilityRole="header">
          {title}
        </Text>
      ) : null}
      {bare ? children : <View style={{ backgroundColor: c.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: c.border, overflow: 'hidden' }}>{children}</View>}
    </View>
  );
}

function Divider() {
  const { c } = useTheme();
  return <View style={{ height: 1, backgroundColor: c.border, marginLeft: space.md }} />;
}

/** One row: an optional icon, a label and hint, and something on the right. */
export function Line({ icon: Icon, label, hint, children, first, stack, danger }: { icon?: LucideIcon | undefined; label: string; hint?: string | undefined; children?: ReactNode | undefined; first?: boolean | undefined; stack?: boolean | undefined; danger?: boolean | undefined }) {
  const { c } = useTheme();
  return (
    <>
      {first ? null : <Divider />}
      <View style={{ paddingHorizontal: space.md, paddingVertical: space.md, minHeight: 56, gap: space.sm, flexDirection: stack ? 'column' : 'row', alignItems: stack ? 'stretch' : 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, ...(stack ? {} : { flex: 1 }) }}>
          {Icon ? <Icon size={20} color={danger ? c.debt : c.mutedFg} /> : null}
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong" {...(danger ? { tone: 'debt' as const } : {})}>
              {label}
            </Text>
            {hint ? (
              <Text variant="caption" tone="muted">
                {hint}
              </Text>
            ) : null}
          </View>
        </View>
        {children}
      </View>
    </>
  );
}

export function SwitchLine({ icon, label, hint, value, onChange, first, disabled }: { icon?: LucideIcon | undefined; label: string; hint?: string | undefined; value: boolean; onChange: (v: boolean) => void; first?: boolean | undefined; disabled?: boolean | undefined }) {
  const { c } = useTheme();
  return (
    <Line icon={icon} label={label} hint={hint} first={first}>
      <Switch accessibilityLabel={label} value={value} disabled={disabled} onValueChange={onChange} trackColor={{ true: c.primary, false: c.muted }} thumbColor="#fff" {...({ activeThumbColor: "#ffffff" } as object)} />
    </Line>
  );
}

/** A row that opens another page. */
export function NavRow({ icon: Icon, label, hint, onPress, first, danger, right }: { icon?: LucideIcon | undefined; label: string; hint?: string | undefined; onPress: () => void; first?: boolean | undefined; danger?: boolean | undefined; right?: ReactNode | undefined }) {
  const { c } = useTheme();
  return (
    <>
      {first ? null : <Divider />}
      <PressableScale
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        {...(hint ? { accessibilityHint: hint } : {})}
        style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.md, paddingVertical: space.md, minHeight: 56 }}
      >
        {Icon ? <Icon size={20} color={danger ? c.debt : c.mutedFg} /> : null}
        <View style={{ flex: 1 }}>
          <Text variant="bodyStrong" {...(danger ? { tone: 'debt' as const } : {})}>
            {label}
          </Text>
          {hint ? (
            <Text variant="caption" tone="muted">
              {hint}
            </Text>
          ) : null}
        </View>
        {right}
        <ChevronRight size={18} color={c.mutedFg} />
      </PressableScale>
    </>
  );
}

export function Note({ children, tone }: { children: ReactNode; tone?: 'warn' | undefined }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: space.sm, padding: space.md, borderRadius: radius.lg, backgroundColor: tone === 'warn' ? c.warnSoft : c.muted, marginBottom: space.md }}>
      {tone === 'warn' ? <AlertTriangle size={18} color={c.warn} /> : <Info size={18} color={c.mutedFg} />}
      <View style={{ flex: 1 }}>{typeof children === 'string' ? <Text variant="caption">{children}</Text> : children}</View>
    </View>
  );
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function errorText(e: unknown): string {
  return e instanceof Error && e.message ? e.message : 'Something went wrong. Try again.';
}

/** Shown on cloud pages while signed out. */
export function SignInGate({ what, returnTo }: { what: string; returnTo: string }) {
  const status = useAuth((a) => a.status);
  if (status === 'signedIn') return null;
  return (
    <Panel>
      <View style={{ padding: space.md, gap: space.md }}>
        <Text variant="bodyStrong">Sign in to use {what}</Text>
        <Text variant="caption" tone="muted">
          FairShare works without an account. Sign in with Google to turn on {what}.
        </Text>
        <Button label="Sign in with Google" onPress={() => void signInWithGoogle(returnTo).catch((e: unknown) => toast(errorText(e)))} />
      </View>
    </Panel>
  );
}
