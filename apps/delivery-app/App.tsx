import React, { useState } from 'react';
import { StyleSheet, View, Text, Pressable, Platform, ActivityIndicator } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Wallet, Truck } from 'lucide-react-native';

import { theme } from './src/theme';
import { RiderProvider, useRider } from './src/context/RiderContext';
import { RiderHeader } from './src/components/RiderHeader';
import { DeliveriesScreen } from './src/screens/DeliveriesScreen';
import { LoginScreen } from './src/screens/LoginScreen';
import { EarningsScreen } from './src/screens/EarningsScreen';

type RiderTab = 'deliveries' | 'earnings';

function RiderApp() {
  const [activeTab, setActiveTab] = useState<RiderTab>('deliveries');
  const { signedIn } = useRider();

  if (signedIn === null) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar style="light" />
        <View style={styles.splashContainer}>
          <View style={styles.splashLogo}>
            <Truck size={32} color="#ffffff" />
          </View>
          <Text style={styles.splashTitle}>
            Brisket<Text style={styles.brandAccent}>Box</Text> Fleet
          </Text>
          <ActivityIndicator size="large" color={theme.colors.primary} style={styles.splashSpinner} />
          <Text style={styles.splashSubtitle}>Restoring rider session...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!signedIn) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar style="light" />
        <LoginScreen />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar style="light" />

      {/* Top Header */}
      <RiderHeader />

      {/* Screen Body */}
      <View style={styles.screenContainer}>
        {activeTab === 'deliveries' && <DeliveriesScreen />}
        {activeTab === 'earnings' && <EarningsScreen />}
      </View>

      {/* Bottom Fleet Tab Bar */}
      <View style={styles.tabBar}>
        <Pressable
          style={styles.tabBtn}
          onPress={() => setActiveTab('deliveries')}
        >
          <Truck
            size={22}
            color={activeTab === 'deliveries' ? theme.colors.primary : theme.colors.textMuted}
            strokeWidth={activeTab === 'deliveries' ? 2.5 : 2}
          />
          <Text
            style={[
              styles.tabLabel,
              activeTab === 'deliveries' && styles.tabLabelActive,
            ]}
          >
            Deliveries
          </Text>
        </Pressable>

        <Pressable
          style={styles.tabBtn}
          onPress={() => setActiveTab('earnings')}
        >
          <Wallet
            size={22}
            color={activeTab === 'earnings' ? theme.colors.primary : theme.colors.textMuted}
            strokeWidth={activeTab === 'earnings' ? 2.5 : 2}
          />
          <Text
            style={[
              styles.tabLabel,
              activeTab === 'earnings' && styles.tabLabelActive,
            ]}
          >
            Earnings
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <RiderProvider>
        <RiderApp />
      </RiderProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.colors.fleetCard,
  },
  splashContainer: {
    flex: 1,
    backgroundColor: theme.colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: theme.spacing.lg,
  },
  splashLogo: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  splashTitle: {
    fontSize: 24,
    fontWeight: theme.typography.weightBold,
    color: '#ffffff',
  },
  brandAccent: {
    color: theme.colors.primary,
  },
  splashSpinner: {
    marginTop: 24,
    marginBottom: 10,
  },
  splashSubtitle: {
    fontSize: 13,
    color: theme.colors.textMuted,
  },
  screenContainer: {
    flex: 1,
    backgroundColor: theme.colors.bg,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: theme.colors.fleetCard,
    borderTopWidth: 1,
    borderTopColor: theme.colors.fleetBorder,
    paddingVertical: 10,
    paddingBottom: Platform.OS === 'ios' ? 22 : 10,
    ...theme.shadow.card,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: theme.typography.weightMedium,
    color: theme.colors.textMuted,
  },
  tabLabelActive: {
    color: theme.colors.primary,
    fontWeight: theme.typography.weightBold,
  },
});
