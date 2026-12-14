import React from 'react';
import { Linking, Platform, ScrollView, StyleSheet, Text } from 'react-native';
import { Bell, CircleHelp, FileText, Headphones, MapPin, MessageCircle, ShieldCheck, UserRound, Wallet } from 'lucide-react-native';
import { Button, Group, LinkRow } from './ui';
import { PAGES, SITE_URL } from '../../config/support';
import { ob, font } from '../../config/onboardingTheme';

interface Props {
  signedIn: boolean;
  onProfile: () => void;
  onAddresses: () => void;
  onWallet: () => void;
  onSupport?: () => void;
  onChat?: () => void;
  onLogout: () => void;
}

const web = (path: string) => { Linking.openURL(SITE_URL + path).catch(() => {}); };

// Only settings that do something. There is no language, theme, saved-card or wishlist feature yet.
export function SettingsTab({ signedIn, onProfile, onAddresses, onWallet, onSupport, onChat, onLogout }: Props) {
  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      {signedIn && (
        <Group title="Account">
          <LinkRow icon={UserRound} label="Personal information" onPress={onProfile} />
          <LinkRow icon={MapPin} label="Saved addresses" onPress={onAddresses} />
          <LinkRow icon={Wallet} label="Wallet" onPress={onWallet} last />
        </Group>
      )}
      {Platform.OS !== 'web' && (
        <Group title="Preferences">
          <LinkRow icon={Bell} label="Notifications" hint="Phone settings" onPress={() => { Linking.openSettings().catch(() => {}); }} last />
        </Group>
      )}
      <Group title="Help">
        {!!onSupport && <LinkRow icon={Headphones} label="Customer support and FAQs" onPress={onSupport} />}
        {!!onChat && <LinkRow icon={MessageCircle} label="Ask BrisketBox Assistant" onPress={onChat} />}
        <LinkRow icon={CircleHelp} label="About delivery" onPress={() => web(PAGES.delivery)} />
        <LinkRow icon={FileText} label="Terms and Conditions" onPress={() => web(PAGES.terms)} />
        <LinkRow icon={ShieldCheck} label="Privacy Policy" onPress={() => web(PAGES.privacy)} last />
      </Group>
      {signedIn && <Button label="Log out" kind="ghost" onPress={onLogout} />}
      <Text style={styles.version}>BrisketBox v1.0.0</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, gap: 16, paddingBottom: 96, width: '100%', maxWidth: ob.maxWidth, alignSelf: 'center' },
  version: { textAlign: 'center', fontSize: 12, fontFamily: font.regular, color: ob.muted },
});
